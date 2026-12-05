// Lưu trữ cục bộ bằng IndexedDB: dùng được hoàn toàn khi không có mạng.
import type { NotebookMeta, Page, Project } from './types';

const DB_NAME = 'noterenderer';
const DB_VER = 1;
type StoreName = 'projects' | 'notebooks' | 'pages' | 'blobs' | 'kv';

let dbp: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VER);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const s of ['projects', 'notebooks', 'pages', 'blobs', 'kv']) {
        if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, s === 'kv' ? undefined : { keyPath: 'id' });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => { db.close(); dbp = null; };
      resolve(db);
    };
    req.onerror = () => { dbp = null; reject(req.error); };
    req.onblocked = () => console.warn('IndexedDB bị chặn bởi tab khác');
  });
  return dbp;
}

function wrap<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}

async function tx(stores: StoreName[], mode: IDBTransactionMode, fn: (t: IDBTransaction) => void): Promise<void> {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(stores, mode);
    t.oncomplete = () => res();
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error ?? new Error('Giao dịch bị huỷ (có thể hết dung lượng lưu trữ)'));
    fn(t);
  });
}

async function getAll<T>(store: StoreName): Promise<T[]> {
  const db = await open();
  return wrap(db.transaction(store).objectStore(store).getAll()) as Promise<T[]>;
}
async function get<T>(store: StoreName, key: string): Promise<T | undefined> {
  const db = await open();
  return wrap(db.transaction(store).objectStore(store).get(key)) as Promise<T | undefined>;
}

export interface BlobRec { id: string; blob: Blob; name?: string; type: string }

export const db = {
  projects: () => getAll<Project>('projects'),
  notebooks: () => getAll<NotebookMeta>('notebooks'),
  notebook: (id: string) => get<NotebookMeta>('notebooks', id),
  page: (id: string) => get<Page>('pages', id),
  async pages(ids: string[]): Promise<(Page | undefined)[]> {
    const d = await open();
    const s = d.transaction('pages').objectStore('pages');
    return Promise.all(ids.map((id) => wrap(s.get(id)) as Promise<Page | undefined>));
  },
  blob: (id: string) => get<BlobRec>('blobs', id),
  putProject: (p: Project) => tx(['projects'], 'readwrite', (t) => t.objectStore('projects').put(p)),
  deleteProject: (id: string) => tx(['projects'], 'readwrite', (t) => t.objectStore('projects').delete(id)),
  putBlob: (b: BlobRec) => tx(['blobs'], 'readwrite', (t) => t.objectStore('blobs').put(b)),
  putNotebookMeta: (m: NotebookMeta) => tx(['notebooks'], 'readwrite', (t) => t.objectStore('notebooks').put(m)),
  /** Lưu sổ: cập nhật meta, ghi các trang thay đổi, xoá các trang bị bỏ — trong một giao dịch */
  saveNotebook(meta: NotebookMeta, changed: Page[], removedIds: string[]) {
    return tx(['notebooks', 'pages'], 'readwrite', (t) => {
      t.objectStore('notebooks').put(meta);
      const ps = t.objectStore('pages');
      for (const p of changed) ps.put(p);
      for (const id of removedIds) ps.delete(id);
    });
  },
  deleteNotebook(meta: NotebookMeta) {
    return tx(['notebooks', 'pages'], 'readwrite', (t) => {
      t.objectStore('notebooks').delete(meta.id);
      for (const id of meta.pageIds) t.objectStore('pages').delete(id);
    });
  },
  /** Xoá các blob (ảnh, PDF) không còn trang nào dùng */
  async gcBlobs() {
    const d = await open();
    const used = new Set<string>();
    const notebooks = await getAll<NotebookMeta>('notebooks');
    for (const n of notebooks) if (n.template) used.add(n.template.blobId);
    await new Promise<void>((res, rej) => {
      const r = d.transaction('pages').objectStore('pages').openCursor();
      r.onsuccess = () => {
        const c = r.result;
        if (!c) return res();
        const p = c.value as Page;
        if (p.background) used.add(p.background.blobId);
        for (const it of p.items) if (it.type === 'image') used.add(it.blobId);
        c.continue();
      };
      r.onerror = () => rej(r.error);
    });
    const keys = (await wrap(d.transaction('blobs').objectStore('blobs').getAllKeys())) as string[];
    const dead = keys.filter((k) => !used.has(k));
    if (dead.length) await tx(['blobs'], 'readwrite', (t) => { for (const k of dead) t.objectStore('blobs').delete(k); });
    return dead.length;
  },
  getKV: <T>(key: string) => get<T>('kv', key),
  setKV: (key: string, v: unknown) => tx(['kv'], 'readwrite', (t) => t.objectStore('kv').put(v, key)),
};

/** Xin trình duyệt giữ dữ liệu lâu dài (không tự xoá khi máy thiếu dung lượng) */
export async function requestPersistence(): Promise<boolean> {
  try {
    if (navigator.storage?.persisted && (await navigator.storage.persisted())) return true;
    if (navigator.storage?.persist) return await navigator.storage.persist();
  } catch { /* bỏ qua */ }
  return false;
}
