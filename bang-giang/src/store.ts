// Sổ đang mở: danh sách trang (bất biến), hoàn tác/làm lại, tự động lưu.
import type { NotebookMeta, Page, PaperSpec, PageBackground, Project } from './types';
import { db } from './db';
import { uid, debounce } from './util';
import { PAGE_W, PAGE_H, defaultPaper } from './paper';
import { openPdfData, pdfPageSizes, closePdf } from './pdf';

const UNDO_LIMIT = 150;

type Listener = () => void;

export class NotebookDoc {
  meta: NotebookMeta;
  pages: Page[];
  private undoStack: Page[][] = [];
  private redoStack: Page[][] = [];
  private savedPages = new Map<string, Page>();
  private savedIds = new Set<string>();
  private listeners = new Set<Listener>();
  saveState: 'saved' | 'dirty' | 'saving' | 'error' = 'saved';
  saveError = '';
  onSaveState?: () => void;
  private metaDirty = false;
  private thumbDirty = false;
  thumbnailer?: (p: Page) => Promise<string | undefined>;

  constructor(meta: NotebookMeta, pages: Page[], fresh = false) {
    this.meta = meta;
    this.pages = pages;
    if (!fresh) for (const p of pages) { this.savedPages.set(p.id, p); this.savedIds.add(p.id); }
    else { this.metaDirty = true; this.thumbDirty = true; }
  }

  static async load(id: string): Promise<NotebookDoc | null> {
    const meta = await db.notebook(id);
    if (!meta) return null;
    const pages = await db.pages(meta.pageIds);
    const ok: Page[] = pages.filter((p): p is Page => !!p);
    if (!ok.length) ok.push(newPage(meta.paper, meta.template));
    const d = new NotebookDoc(meta, ok);
    if (ok.length !== meta.pageIds.length) d.metaDirty = true;
    return d;
  }

  on(f: Listener) { this.listeners.add(f); return () => { this.listeners.delete(f); }; }
  private emit() { this.listeners.forEach((f) => f()); }

  /** Thay danh sách trang (có thể hoàn tác) */
  commit(pages: Page[]) {
    if (pages === this.pages) return;
    this.undoStack.push(this.pages);
    if (this.undoStack.length > UNDO_LIMIT) this.undoStack.shift();
    this.redoStack = [];
    this.pages = pages;
    this.changed();
  }
  /** Sửa một trang (có thể hoàn tác) */
  commitPage(index: number, page: Page) {
    const next = this.pages.slice();
    next[index] = page;
    this.commit(next);
  }
  /** Cập nhật tạm (không đưa vào hoàn tác) — dùng trong lúc tẩy liên tục; gọi commitFrom khi xong */
  replaceSilently(pages: Page[]) { this.pages = pages; }
  commitFrom(before: Page[]) {
    if (before === this.pages) return;
    this.undoStack.push(before);
    if (this.undoStack.length > UNDO_LIMIT) this.undoStack.shift();
    this.redoStack = [];
    this.changed();
  }

  canUndo() { return this.undoStack.length > 0; }
  canRedo() { return this.redoStack.length > 0; }
  undo() {
    const p = this.undoStack.pop();
    if (!p) return false;
    this.redoStack.push(this.pages);
    this.pages = p;
    this.changed();
    return true;
  }
  redo() {
    const p = this.redoStack.pop();
    if (!p) return false;
    this.undoStack.push(this.pages);
    this.pages = p;
    this.changed();
    return true;
  }

  updateMeta(patch: Partial<NotebookMeta>) {
    this.meta = { ...this.meta, ...patch };
    this.metaDirty = true;
    this.scheduleSave();
  }

  private changed() {
    this.thumbDirty = this.thumbDirty || this.pages[0] !== this.savedPages.get(this.pages[0]?.id);
    this.setState('dirty');
    this.emit();
    this.scheduleSave();
  }
  private setState(s: NotebookDoc['saveState']) { this.saveState = s; this.onSaveState?.(); }

  private scheduleSave = debounce(() => { void this.save(); }, 700);

  /** Lưu ngay những gì thay đổi */
  save(): Promise<void> {
    this.saveChain = this.saveChain.then(() => this.doSave()).catch(() => {});
    return this.saveChain;
  }
  private saveChain: Promise<void> = Promise.resolve();

  private async doSave(): Promise<void> {
    const pages = this.pages;
    const changed = pages.filter((p) => this.savedPages.get(p.id) !== p);
    const ids = pages.map((p) => p.id);
    const idSet = new Set(ids);
    const removed = [...this.savedIds].filter((id) => !idSet.has(id));
    const idsChanged = ids.length !== this.meta.pageIds.length || ids.some((id, i) => id !== this.meta.pageIds[i]);
    if (!changed.length && !removed.length && !idsChanged && !this.metaDirty) {
      if (this.saveState === 'dirty') this.setState('saved');
      return;
    }
    this.setState('saving');
    const run = (async () => {
      try {
        let thumbnail = this.meta.thumbnail;
        if (this.thumbDirty && this.thumbnailer && pages[0]) {
          try { thumbnail = (await this.thumbnailer(pages[0])) ?? thumbnail; } catch { /* bỏ qua */ }
        }
        const meta: NotebookMeta = { ...this.meta, pageIds: ids, updatedAt: Date.now(), thumbnail };
        await db.saveNotebook(meta, changed, removed);
        this.meta = meta;
        this.thumbDirty = false;
        for (const p of changed) this.savedPages.set(p.id, p);
        for (const id of removed) { this.savedPages.delete(id); this.savedIds.delete(id); }
        for (const id of ids) this.savedIds.add(id);
        this.metaDirty = false;
        this.saveError = '';
        // nếu trong lúc lưu có thay đổi mới thì vẫn là "dirty"
        this.setState(this.pages === pages ? 'saved' : 'dirty');
      } catch (e) {
        this.saveError = (e as Error)?.message || String(e);
        this.setState('error');
        console.error('Lưu lỗi', e);
      }
    })();
    await run;
    if (this.saveState === 'dirty') this.scheduleSave();
  }

  /** Lưu ngay (khi đóng tab, ẩn ứng dụng) */
  flush() { this.scheduleSave.flush(); return this.save(); }
}

export function newPage(paper: PaperSpec, template?: PageBackground, w = PAGE_W, h = PAGE_H): Page {
  return { id: uid(), width: w, height: h, paper, background: template ? { ...template } : undefined, items: [] };
}

export function newMeta(title: string, projectId: string | null, paper: PaperSpec, template?: PageBackground): NotebookMeta {
  const now = Date.now();
  return { id: uid(), title, projectId, createdAt: now, updatedAt: now, pageIds: [], paper, template };
}

export async function createNotebook(title: string, projectId: string | null, paper: PaperSpec, template?: PageBackground, templateSize?: { w: number; h: number }): Promise<NotebookDoc> {
  const meta = newMeta(title, projectId, paper, template);
  const p = newPage(paper, template, PAGE_W, templateSize ? Math.round((PAGE_W * templateSize.h) / templateSize.w) : PAGE_H);
  meta.pageIds = [p.id];
  const d = new NotebookDoc(meta, [p], true);
  await db.saveNotebook(meta, [p], []);
  return d;
}

/** Lưu tệp vào kho blob, trả về id */
export async function storeBlob(blob: Blob, name?: string): Promise<string> {
  const id = uid();
  await db.putBlob({ id, blob, name, type: blob.type });
  return id;
}

/** Tạo các trang từ tệp PDF (mỗi trang PDF là nền của một trang vở) */
export async function pagesFromPdf(file: Blob, name: string, paper: PaperSpec): Promise<Page[]> {
  const buf = await file.arrayBuffer();
  const doc = await openPdfData(buf.slice(0));
  const sizes = await pdfPageSizes(doc);
  closePdf(doc);
  const blobId = await storeBlob(new Blob([buf], { type: 'application/pdf' }), name);
  return sizes.map((s, i) => newPage(paper, { kind: 'pdf', blobId, pageNum: i + 1 }, PAGE_W, Math.round((PAGE_W * s.h) / s.w)));
}

export async function importPdfNotebook(file: File, projectId: string | null): Promise<NotebookDoc> {
  const paper = defaultPaper('blank');
  const pages = await pagesFromPdf(file, file.name, paper);
  const meta = newMeta(file.name.replace(/\.pdf$/i, ''), projectId, paper);
  meta.pageIds = pages.map((p) => p.id);
  const d = new NotebookDoc(meta, pages, true);
  await db.saveNotebook(meta, pages, []);
  return d;
}

export async function duplicateNotebook(id: string, suffix: string): Promise<NotebookMeta | null> {
  const src = await NotebookDoc.load(id);
  if (!src) return null;
  const pages = src.pages.map((p) => ({ ...p, id: uid() }));
  const meta: NotebookMeta = { ...src.meta, id: uid(), title: src.meta.title + suffix, createdAt: Date.now(), updatedAt: Date.now(), pageIds: pages.map((p) => p.id) };
  await db.saveNotebook(meta, pages, []);
  return meta;
}

// ---------- Sao lưu / khôi phục ----------
interface BackupFile {
  format: 'noterenderer';
  version: 1;
  meta: NotebookMeta;
  pages: Page[];
  blobs: { id: string; type: string; name?: string; data: string }[];
}

function blobToBase64(b: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1] ?? '');
    r.onerror = () => rej(r.error);
    r.readAsDataURL(b);
  });
}
function base64ToBlob(s: string, type: string): Blob {
  const bin = atob(s);
  const a = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
  return new Blob([a], { type });
}

export async function backupNotebook(id: string): Promise<Blob> {
  const d = await NotebookDoc.load(id);
  if (!d) throw new Error('not found');
  const ids = new Set<string>();
  if (d.meta.template) ids.add(d.meta.template.blobId);
  for (const p of d.pages) {
    if (p.background) ids.add(p.background.blobId);
    for (const it of p.items) if (it.type === 'image') ids.add(it.blobId);
  }
  const blobs: BackupFile['blobs'] = [];
  for (const bid of ids) {
    const rec = await db.blob(bid);
    if (rec) blobs.push({ id: bid, type: rec.type, name: rec.name, data: await blobToBase64(rec.blob) });
  }
  const file: BackupFile = { format: 'noterenderer', version: 1, meta: { ...d.meta, thumbnail: d.meta.thumbnail }, pages: d.pages, blobs };
  return new Blob([JSON.stringify(file)], { type: 'application/json' });
}

export async function restoreBackup(f: Blob, projects: Project[]): Promise<NotebookMeta> {
  const data = JSON.parse(await f.text()) as BackupFile;
  if (data?.format !== 'noterenderer' || !Array.isArray(data.pages) || !data.meta) throw new Error('format');
  for (const b of data.blobs ?? []) await db.putBlob({ id: b.id, type: b.type, name: b.name, blob: base64ToBlob(b.data, b.type) });
  const pages = data.pages.map((p) => ({ ...p, id: uid() }));
  const projectId = data.meta.projectId && projects.some((p) => p.id === data.meta.projectId) ? data.meta.projectId : null;
  const meta: NotebookMeta = { ...data.meta, id: uid(), projectId, pageIds: pages.map((p) => p.id), updatedAt: Date.now() };
  await db.saveNotebook(meta, pages, []);
  return meta;
}
