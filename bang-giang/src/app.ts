// Giao diện ứng dụng: thư viện sổ, các tab, thanh công cụ, bảng trang, xuất file, cài đặt.
import { plotDialog } from './math/dialog';
import { solidDialog, isSolidDoc, type SolidDoc } from './solid/dialog';
import { lastSysCopy } from './clip';
import { toggleCalculator } from './calc/ui';
import type { NotebookMeta, Project, ToolId, PaperKind, PaperSpec, PageBackground, Page } from './types';
import { Editor } from './editor';
import { NotebookDoc, createNotebook, importPdfNotebook, duplicateNotebook, backupNotebook, restoreBackup, newPage, storeBlob, pagesFromPdf } from './store';
import { db, requestPersistence } from './db';
import { h, icon, iconBtn, toast, modal, confirmDialog, promptDialog, popupMenu, pickFile, busy } from './dom';
import { t, setLang, getLang, type TKey } from './i18n';
import { loadSettings, saveSettings, saveTools, type Settings, type ToolState } from './settings';
import { NIBS, WIDTH_PRESETS, WIDTH_RANGE, drawStroke } from './stroke';
import { FONTS } from './render';
import { defaultPaper, PAPER_COLORS, drawPaper, PAGE_W, PAGE_H } from './paper';
import { exportPdf, exportPng, parseRange, safeFileName, downloadBlob, canShareFile, shareBlob, renderPageToCanvas } from './export';
import { uid, escapeHtml, formatDate } from './util';
import { openPdfData, pdfPageSizes, closePdf } from './pdf';
import type { IconName } from './icons';
import LOGO_SVG from '../public/icons/icon.svg';
import { GEO_ICONS, GEO_GROUPS, GEO_NAMES, QUICK_LIST } from './geo/icons';
import type { InstKind } from './instruments';

declare const __APP_VERSION__: string;

interface Tab { id: string; doc: NotebookDoc }

const INK_TOOLS: ToolId[] = ['pen', 'highlighter', 'dashed', 'draft'];
const TOOL_LIST: { id: ToolId; icon: IconName; key: TKey; sc: string }[] = [
  { id: 'pen', icon: 'pen', key: 'pen', sc: 'P' },
  { id: 'highlighter', icon: 'highlighter', key: 'highlighter', sc: 'H' },
  { id: 'dashed', icon: 'dashed', key: 'dashed', sc: 'D' },
  { id: 'draft', icon: 'draft', key: 'draft', sc: 'N' },
  { id: 'laser', icon: 'laser', key: 'laser', sc: 'L' },
  { id: 'eraser', icon: 'eraser', key: 'eraser', sc: 'E' },
  { id: 'lasso', icon: 'lasso', key: 'lasso', sc: 'S' },
  { id: 'text', icon: 'text', key: 'text', sc: 'T' },
  { id: 'space', icon: 'space', key: 'space', sc: 'K' },
  { id: 'geo', icon: 'geo', key: 'geo', sc: 'G' },
  { id: 'hand', icon: 'hand', key: 'hand', sc: 'Space' },
];

export class App {
  settings!: Settings;
  tools!: ToolState;
  projects: Project[] = [];
  notebooks: NotebookMeta[] = [];
  tabs: Tab[] = [];
  active: Tab | null = null;
  view: 'library' | 'editor' = 'library';
  libFilter: string | null | 'all' = 'all';
  libSearch = '';

  private root: HTMLElement;
  private header!: HTMLElement;
  private body!: HTMLElement;
  private libEl!: HTMLElement;
  private edWrap!: HTMLElement;
  private toolbar!: HTMLElement;
  private optbar!: HTMLElement;
  private status!: HTMLElement;
  private pagesPanel!: HTMLElement;
  editor!: Editor;
  private installEvt: (Event & { prompt: () => Promise<void> }) | null = null;

  constructor(root: HTMLElement) { this.root = root; }

  async start() {
    const { settings, tools } = await loadSettings();
    this.settings = settings;
    this.tools = tools;
    setLang(settings.lang);
    this.buildShell();
    this.editor = new Editor(this.edWrap, this.settings, this.tools);
    this.editor.root.dataset.tool = this.tools.tool;
    this.editor.refreshCursor();
    this.editor.events.onState = () => this.refreshEditorChrome();
    this.editor.events.onRequestTool = (tl) => this.selectTool(tl);
    this.editor.events.onEditImage = (im) => { if (isSolidDoc(im.meta?.solid)) solidDialog((b, doc) => this.editor.replaceImage(im.id, b, { solid: doc }), im.meta!.solid as SolidDoc); };
    this.edWrap.append(this.status, this.pagesPanel);
    await this.reloadLibrary();
    // mở lại các tab lần trước
    const open = (await db.getKV<{ tabs: string[]; active?: string }>('tabs').catch(() => undefined)) ?? { tabs: [] };
    for (const id of open.tabs) { const d = await NotebookDoc.load(id); if (d) this.addTab(d, false); }
    const act = this.tabs.find((x) => x.id === open.active);
    if (act) this.activate(act); else this.showLibrary();
    this.bindGlobal();
    void requestPersistence();
    this.handleLaunchQueue();
  }

  // ================= Khung =================
  private buildShell() {
    this.root.textContent = '';
    this.header = h('header', { class: 'top' });
    this.body = h('main', { class: 'body' });
    this.libEl = h('section', { class: 'library' });
    this.edWrap = h('section', { class: 'editor-wrap' });
    this.toolbar = h('div', { class: 'toolbar', role: 'toolbar' });
    this.optbar = h('div', { class: 'optbar' });
    this.status = h('div', { class: 'pagestatus' });
    this.pagesPanel = h('aside', { class: 'pages-panel', hidden: true });
    const edCol = h('div', { class: 'editor-col' }, this.toolbar, this.optbar, this.edWrap);
    this.body.append(this.libEl, edCol);
    this.root.append(this.header, this.body);
  }

  private renderHeader() {
    const hd = this.header;
    hd.textContent = '';
    // về Bảng điều khiển Trợ lý giáo viên (khi chạy trong web Trợ lý giáo viên)
    if (location.pathname.startsWith('/bang-giang')) hd.append(h('a', { class: 'home-btn', href: '/', title: 'Về bảng điều khiển Trợ lý giáo viên' }, '⌂'));
    hd.append(h('button', { class: 'logo-btn' + (this.view === 'library' ? ' on' : ''), type: 'button', title: t('library'), onclick: () => this.showLibrary() },
      h('span', { class: 'logo-img', html: LOGO_SVG }), h('span', { class: 'logo-txt' }, t('library'))));
    const tabs = h('div', { class: 'tabs', role: 'tablist' });
    for (const tb of this.tabs) {
      const on = this.view === 'editor' && this.active === tb;
      const state = tb.doc.saveState;
      tabs.append(h('div', { class: 'tab' + (on ? ' on' : ''), role: 'tab', 'aria-selected': on ? 'true' : 'false', title: tb.doc.meta.title },
        h('button', { class: 'tab-title', type: 'button', onclick: () => this.activate(tb) },
          h('span', { class: 'dot ' + state, title: state === 'error' ? t('saveError', tb.doc.saveError) : state === 'saved' ? t('saved') : t('saving') }),
          tb.doc.meta.title),
        h('button', { class: 'tab-x', type: 'button', title: t('close'), 'aria-label': t('close'), onclick: () => void this.closeTab(tb) }, icon('close'))));
    }
    hd.append(tabs);
    hd.append(iconBtn('settings', t('settings'), () => this.openSettings(), 'hd-btn'));
  }

  // ================= Thư viện =================
  async reloadLibrary() {
    this.projects = (await db.projects()).sort((a, b) => a.createdAt - b.createdAt);
    this.notebooks = (await db.notebooks()).sort((a, b) => b.updatedAt - a.updatedAt);
    if (this.view === 'library') this.renderLibrary();
  }

  showLibrary() {
    this.view = 'library';
    this.root.classList.remove('mode-editor');
    this.root.classList.add('mode-library');
    this.editor?.commitText();
    void Promise.all(this.tabs.map((x) => x.doc.flush())).then(() => this.reloadLibrary());
    this.renderHeader();
    this.renderLibrary();
    this.saveTabs();
  }

  private renderLibrary() {
    const L = this.libEl;
    L.textContent = '';
    const side = h('nav', { class: 'lib-side' });
    const projBtn = (id: string | null | 'all', label: string, color?: string, p?: Project) => {
      const on = this.libFilter === id;
      const row = h('div', { class: 'proj' + (on ? ' on' : '') },
        h('button', { class: 'proj-name', type: 'button', onclick: () => { this.libFilter = id; this.renderLibrary(); } },
          h('span', { class: 'proj-dot', style: `background:${color ?? '#8a94a6'}` }), label,
          h('span', { class: 'count' }, String(this.notebooks.filter((n) => id === 'all' || n.projectId === id).length))));
      if (p) row.append(iconBtn('dots', t('more'), (e) => popupMenu(e.currentTarget as HTMLElement, [
        { label: t('rename'), icon: 'text', run: async () => { const n = await promptDialog(t('renameProject'), p.name); if (n) { await db.putProject({ ...p, name: n }); await this.reloadLibrary(); } } },
        { label: t('deleteProject'), icon: 'trash', danger: true, run: async () => {
          if (!(await confirmDialog(t('deleteProjectConfirm'), t('delete'), true))) return;
          for (const n of this.notebooks.filter((x) => x.projectId === p.id)) await db.putNotebookMeta({ ...n, projectId: null });
          for (const tb of this.tabs) if (tb.doc.meta.projectId === p.id) tb.doc.updateMeta({ projectId: null });
          await db.deleteProject(p.id);
          if (this.libFilter === p.id) this.libFilter = 'all';
          await this.reloadLibrary();
        } },
      ]), 'proj-more'));
      return row;
    };
    side.append(projBtn('all', t('allNotebooks'), '#1f3a68'), projBtn(null, t('unfiled')));
    side.append(h('div', { class: 'side-head' }, t('projects')));
    for (const p of this.projects) side.append(projBtn(p.id, p.name, p.color, p));
    side.append(h('button', { class: 'btn ghost small', type: 'button', onclick: () => void this.newProject() }, icon('plus'), t('newProject')));

    const main = h('div', { class: 'lib-main' });
    // chọn dự án trên màn hình hẹp (thanh bên bị ẩn)
    const projSel = h('select', { class: 'inp proj-select' },
      h('option', { value: '__all', selected: this.libFilter === 'all' }, t('allNotebooks')),
      h('option', { value: '__none', selected: this.libFilter === null }, t('unfiled')),
      this.projects.map((p) => h('option', { value: p.id, selected: this.libFilter === p.id }, p.name)),
      h('option', { value: '__new' }, '+ ' + t('newProject')));
    projSel.addEventListener('change', () => {
      const v = projSel.value;
      if (v === '__new') { void this.newProject(); return; }
      this.libFilter = v === '__all' ? 'all' : v === '__none' ? null : v;
      this.renderLibrary();
    });
    main.append(projSel);
    const search = h('input', { class: 'inp search', type: 'search', placeholder: t('search'), value: this.libSearch });
    search.addEventListener('input', () => { this.libSearch = search.value; this.renderGrid(grid); });
    main.append(h('div', { class: 'lib-actions' },
      h('button', { class: 'btn primary', type: 'button', onclick: () => void this.newNotebookDialog() }, icon('plus'), t('newNotebook')),
      h('button', { class: 'btn', type: 'button', onclick: () => void this.importPdf() }, icon('pdf'), t('importPdf')),
      h('button', { class: 'btn', type: 'button', onclick: () => void this.restore() }, icon('upload'), t('restoreBackup')),
      search));
    const grid = h('div', { class: 'grid' });
    main.append(grid);
    this.renderGrid(grid);
    L.append(side, main);
  }

  private renderGrid(grid: HTMLElement) {
    grid.textContent = '';
    const q = this.libSearch.trim().toLowerCase();
    const list = this.notebooks.filter((n) => (this.libFilter === 'all' || n.projectId === this.libFilter) && (!q || n.title.toLowerCase().includes(q)));
    if (!list.length) { grid.append(h('p', { class: 'empty' }, t('emptyLibrary'))); return; }
    for (const n of list) {
      const proj = this.projects.find((p) => p.id === n.projectId);
      const card = h('div', { class: 'card' },
        h('button', { class: 'card-thumb', type: 'button', title: t('open'), onclick: () => void this.openNotebook(n.id) },
          n.thumbnail ? h('img', { src: n.thumbnail, alt: '', loading: 'lazy' }) : h('div', { class: 'thumb-blank' }, icon('book'))),
        h('div', { class: 'card-info' },
          h('div', { class: 'card-title', title: n.title }, n.title),
          h('div', { class: 'card-sub' }, `${n.pageIds.length} ${t('pages')} · ${formatDate(n.updatedAt)}`),
          proj ? h('div', { class: 'card-proj' }, h('span', { class: 'proj-dot', style: `background:${proj.color}` }), proj.name) : null),
        iconBtn('dots', t('more'), (e) => this.notebookMenu(e.currentTarget as HTMLElement, n), 'card-more'));
      grid.append(card);
    }
  }

  private notebookMenu(anchor: HTMLElement, n: NotebookMeta) {
    popupMenu(anchor, [
      { label: t('open'), icon: 'book', run: () => void this.openNotebook(n.id) },
      { label: t('rename'), icon: 'text', run: async () => {
        const v = await promptDialog(t('rename'), n.title);
        if (!v) return;
        const tb = this.tabs.find((x) => x.id === n.id);
        if (tb) { tb.doc.updateMeta({ title: v }); await tb.doc.flush(); }
        else await db.putNotebookMeta({ ...n, title: v });
        await this.reloadLibrary();
      } },
      { label: t('moveToProject'), icon: 'folder', run: () => this.moveDialog(n) },
      { label: t('duplicate'), icon: 'duplicate', run: async () => { const tb = this.tabs.find((x) => x.id === n.id); await tb?.doc.flush(); await duplicateNotebook(n.id, getLang() === 'vi' ? ' (bản sao)' : ' (copy)'); await this.reloadLibrary(); } },
      { label: t('backup'), icon: 'export', run: async () => {
        const tb = this.tabs.find((x) => x.id === n.id); await tb?.doc.flush();
        const b = busy(t('loading'));
        try { const blob = await backupNotebook(n.id); downloadBlob(blob, safeFileName(n.title) + '.noterenderer.json'); }
        catch (e) { toast(String(e)); } finally { b.done(); }
      } },
      'sep',
      { label: t('delete'), icon: 'trash', danger: true, run: async () => {
        if (!(await confirmDialog(t('deleteNotebookConfirm', n.title), t('delete'), true))) return;
        const tb = this.tabs.find((x) => x.id === n.id);
        if (tb) await this.closeTab(tb, true);
        await db.deleteNotebook(n);
        void db.gcBlobs();
        await this.reloadLibrary();
      } },
    ]);
  }

  private moveDialog(n: NotebookMeta) {
    const sel = h('select', { class: 'inp' }, h('option', { value: '' }, t('unfiled')),
      this.projects.map((p) => h('option', { value: p.id, selected: p.id === n.projectId }, p.name)));
    modal(t('moveToProject'), sel, [
      { label: t('cancel') },
      { label: t('ok'), primary: true, run: async () => {
        const pid = sel.value || null;
        const tb = this.tabs.find((x) => x.id === n.id);
        if (tb) { tb.doc.updateMeta({ projectId: pid }); await tb.doc.flush(); } else await db.putNotebookMeta({ ...n, projectId: pid });
        await this.reloadLibrary();
      } },
    ]);
  }

  private async newProject() {
    const name = await promptDialog(t('newProject'), '', t('projectName'));
    if (!name) return;
    const colors = ['#2f7cf6', '#e0663a', '#2a9d62', '#8d4fd6', '#d63a76', '#c49a1a', '#2a9da3'];
    const p: Project = { id: uid(), name, createdAt: Date.now(), color: colors[this.projects.length % colors.length] };
    await db.putProject(p);
    this.libFilter = p.id;
    await this.reloadLibrary();
  }

  // ---------- Chọn giấy ----------
  private paperPicker(initial: PaperSpec, allowCustom: boolean): { el: HTMLElement; get: () => Promise<{ paper: PaperSpec; template?: PageBackground; size?: { w: number; h: number } } | null> } {
    let kind: PaperKind | 'custom' = initial.kind;
    let bg = initial.bg;
    let customFile: File | null = null;
    const kinds: (PaperKind | 'custom')[] = ['blank', 'lined', 'oly', 'grid', 'dot'];
    if (allowCustom) kinds.push('custom');
    const wrap = h('div', { class: 'paper-pick' });
    const kindRow = h('div', { class: 'paper-kinds' });
    const colorRow = h('div', { class: 'paper-colors' });
    const fileInfo = h('div', { class: 'file-info' });
    const preview = (k: PaperKind | 'custom') => {
      const c = h('canvas', { width: 120, height: 160, class: 'paper-prev' });
      const ctx = c.getContext('2d')!;
      if (k === 'custom') { ctx.fillStyle = '#f3f5f9'; ctx.fillRect(0, 0, 120, 160); ctx.fillStyle = '#7a8599'; ctx.font = '600 40px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('PDF', 60, 95); return c; }
      ctx.scale(120 / 420, 160 / 560); // phóng phần góc trên để thấy rõ dòng kẻ
      drawPaper(ctx, { id: '', width: PAGE_W, height: PAGE_H, paper: { ...defaultPaper(k, bg) }, items: [] });
      return c;
    };
    const draw = () => {
      kindRow.textContent = '';
      for (const k of kinds) kindRow.append(h('button', { class: 'paper-kind' + (k === kind ? ' on' : ''), type: 'button', onclick: async () => {
        kind = k;
        if (k === 'custom' && !customFile) {
          const [f] = await pickFile('application/pdf,image/*');
          if (f) customFile = f; else kind = initial.kind;
        }
        draw();
      } }, preview(k), h('span', null, t(('paper_' + k) as TKey))));
      colorRow.textContent = '';
      colorRow.append(h('span', { class: 'lbl' }, t('paperColor')));
      for (const pc of PAPER_COLORS) colorRow.append(h('button', { class: 'pc' + (pc.color === bg ? ' on' : ''), type: 'button', title: getLang() === 'vi' ? pc.vi : pc.en, style: `background:${pc.color}`, onclick: () => { bg = pc.color; draw(); } }));
      colorRow.style.display = kind === 'custom' ? 'none' : '';
      fileInfo.textContent = kind === 'custom' && customFile ? '📄 ' + customFile.name : '';
      if (kind === 'custom') fileInfo.append(h('button', { class: 'btn small', type: 'button', onclick: async () => { const [f] = await pickFile('application/pdf,image/*'); if (f) { customFile = f; draw(); } } }, t('chooseFile')));
    };
    draw();
    wrap.append(h('div', { class: 'lbl' }, t('paper')), kindRow, colorRow, fileInfo);
    return {
      el: wrap,
      get: async () => {
        if (kind !== 'custom') return { paper: { ...defaultPaper(kind, bg) } };
        if (!customFile) return null;
        try {
          if (customFile.type === 'application/pdf' || /\.pdf$/i.test(customFile.name)) {
            const buf = await customFile.arrayBuffer();
            const d = await openPdfData(buf.slice(0));
            const [size] = await pdfPageSizes(d);
            closePdf(d);
            const blobId = await storeBlob(new Blob([buf], { type: 'application/pdf' }), customFile.name);
            return { paper: defaultPaper('blank'), template: { kind: 'pdf', blobId, pageNum: 1 }, size };
          }
          const bmp = await createImageBitmap(customFile);
          const size = { w: bmp.width, h: bmp.height };
          bmp.close();
          const blobId = await storeBlob(customFile, customFile.name);
          return { paper: defaultPaper('blank'), template: { kind: 'image', blobId }, size };
        } catch (e) {
          toast(t('pdfError', (e as Error).message));
          return null;
        }
      },
    };
  }

  private async newNotebookDialog() {
    const title = h('input', { class: 'inp', value: t('untitled') + ' ' + new Date().toLocaleDateString('vi-VN'), type: 'text' });
    const proj = h('select', { class: 'inp' }, h('option', { value: '' }, t('unfiled')),
      this.projects.map((p) => h('option', { value: p.id, selected: p.id === this.libFilter }, p.name)));
    const picker = this.paperPicker(defaultPaper('oly'), true);
    const body = h('div', { class: 'form' },
      h('label', null, h('span', { class: 'lbl' }, t('title')), title),
      h('label', null, h('span', { class: 'lbl' }, t('projects')), proj),
      picker.el);
    modal(t('newNotebook'), body, [
      { label: t('cancel') },
      { label: t('create'), primary: true, run: async () => {
        const r = await picker.get();
        if (!r) return false;
        const d = await createNotebook(title.value.trim() || t('untitled'), proj.value || null, r.paper, r.template, r.size);
        this.addTab(d, true);
        void this.reloadLibrary();
      } },
    ], { wide: true });
  }

  private async importPdf(files?: File[]) {
    const list = files ?? await pickFile('application/pdf,.pdf', true);
    for (const f of list) {
      const b = busy(t('pdfImporting') + ' ' + f.name);
      try {
        const d = await importPdfNotebook(f, typeof this.libFilter === 'string' && this.libFilter !== 'all' ? this.libFilter : null);
        this.addTab(d, true);
      } catch (e) {
        toast(t('pdfError', (e as Error).message || String(e)), 5000);
      } finally { b.done(); }
    }
    void this.reloadLibrary();
  }

  private async restore() {
    const [f] = await pickFile('.json,application/json');
    if (!f) return;
    try {
      const meta = await restoreBackup(f, this.projects);
      toast(t('restored', meta.title));
      await this.reloadLibrary();
    } catch { toast(t('backupError')); }
  }

  // ================= Tab =================
  private addTab(doc: NotebookDoc, activate: boolean) {
    const existing = this.tabs.find((x) => x.id === doc.meta.id);
    if (existing) { if (activate) this.activate(existing); return; }
    doc.thumbnailer = async (p: Page) => {
      const c = await renderPageToCanvas(p, 220 / p.width);
      return c.toDataURL('image/jpeg', 0.72);
    };
    doc.onSaveState = () => this.renderHeader();
    const tb: Tab = { id: doc.meta.id, doc };
    this.tabs.push(tb);
    if (activate) this.activate(tb);
    else this.renderHeader();
    this.saveTabs();
  }

  async openNotebook(id: string) {
    const ex = this.tabs.find((x) => x.id === id);
    if (ex) { this.activate(ex); return; }
    const d = await NotebookDoc.load(id);
    if (d) this.addTab(d, true);
  }

  private resizeHooked = false;
  private activate(tb: Tab) {
    if (!this.resizeHooked) {
      this.resizeHooked = true;
      window.addEventListener('resize', () => { if (this.view === 'editor' && (window.innerWidth < 1180) !== this.compactBar) this.renderToolbar(); });
    }
    this.active = tb;
    this.view = 'editor';
    this.root.classList.add('mode-editor');
    this.root.classList.remove('mode-library');
    if (this.editor.doc !== tb.doc) this.editor.setDoc(tb.doc);
    this.renderHeader();
    this.renderToolbar();
    this.renderOptbar();
    this.refreshEditorChrome();
    if (!this.pagesPanel.hidden) this.renderPagesPanel();
    this.saveTabs();
    setTimeout(() => this.editor.root.focus({ preventScroll: true }), 0);
  }

  private async closeTab(tb: Tab, skipFlush = false) {
    if (this.active === tb) this.editor.commitText();
    if (!skipFlush) await tb.doc.flush();
    const idx = this.tabs.indexOf(tb);
    this.tabs.splice(idx, 1);
    if (this.active === tb) {
      this.active = null;
      this.editor.setDoc(null);
      const next = this.tabs[idx] ?? this.tabs[idx - 1];
      if (next && this.view === 'editor') this.activate(next); else this.showLibrary();
    } else this.renderHeader();
    this.saveTabs();
  }

  private saveTabs() {
    void db.setKV('tabs', { tabs: this.tabs.map((x) => x.id), active: this.view === 'editor' ? this.active?.id : undefined }).catch(() => {});
  }

  // ================= Thanh công cụ =================
  private compactBar = false;
  private renderToolbar() {
    const tb = this.toolbar;
    tb.textContent = '';
    const grp = h('div', { class: 'tgroup' });
    for (const tl of TOOL_LIST) {
      const on = this.tools.tool === tl.id;
      const b = h('button', { class: 'tool' + (on ? ' on' : ''), type: 'button', title: `${t(tl.key)} (${tl.sc})`, 'aria-label': t(tl.key), 'aria-pressed': on ? 'true' : 'false', onclick: () => this.selectTool(tl.id) }, icon(tl.icon));
      if (INK_TOOLS.includes(tl.id)) {
        const k = tl.id as 'pen';
        b.append(h('span', { class: 'tool-color', style: `background:${this.tools.colors[k][this.tools.colorIdx[k]]}` }));
      }
      grp.append(b);
    }
    const insImg = () => void this.insertImageFromFile();
    const insPlot = () => plotDialog((b) => this.editor.insertImage(b), this.settings);
    const insSolid = () => solidDialog((b, doc) => this.editor.insertImage(b, { solid: doc }));
    // màn hình hẹp (máy tính bảng dọc, laptop nhỏ): gom 3 nút chèn vào một menu để thanh công cụ không xuống dòng
    this.compactBar = window.innerWidth < 1180;
    if (this.compactBar) {
      grp.append(h('button', { class: 'tool insert-btn', type: 'button', title: 'Chèn ảnh, đồ thị, hình không gian', 'aria-label': 'Chèn', onclick: (e: MouseEvent) => popupMenu(e.currentTarget as HTMLElement, [
        { label: t('image'), icon: 'image', run: insImg },
        { label: 'Đồ thị, bảng biến thiên, miền nghiệm', icon: 'graph', run: insPlot },
        { label: 'Hình không gian, khối tròn xoay, Oxyz', icon: 'cube', run: insSolid },
      ]) }, icon('plus')));
    } else {
      grp.append(h('button', { class: 'tool', type: 'button', title: t('image'), 'aria-label': t('image'), onclick: insImg }, icon('image')));
      grp.append(h('button', { class: 'tool plot-btn', type: 'button', title: 'Đồ thị, bảng biến thiên, miền nghiệm', 'aria-label': 'Đồ thị, bảng biến thiên, miền nghiệm', onclick: insPlot }, icon('graph')));
      grp.append(h('button', { class: 'tool solid-btn', type: 'button', title: 'Hình không gian, khối tròn xoay, Oxyz', 'aria-label': 'Hình không gian', onclick: insSolid }, icon('cube')));
    }
    grp.append(h('button', { class: 'tool calc-btn', type: 'button', title: 'Máy tính khoa học', 'aria-label': 'Máy tính khoa học', onclick: () => toggleCalculator((t) => this.editor.insertText(t)) }, icon('calc')));
    grp.append(h('button', { class: 'tool inst-btn' + (this.editor.insts.length ? ' on' : ''), type: 'button', title: t('instruments'), 'aria-label': t('instruments'), onclick: (e: MouseEvent) => this.instrumentMenu(e.currentTarget as HTMLElement) }, icon('ruler')));
    const undo = iconBtn('undo', t('undo') + ' (Ctrl+Z)', () => this.editor.undo(), 'tool undo');
    const redo = iconBtn('redo', t('redo') + ' (Ctrl+Y)', () => this.editor.redo(), 'tool redo');
    const right = h('div', { class: 'tgroup right' },
      undo, redo,
      h('span', { class: 'tsep' }),
      iconBtn('minus', t('zoomOut'), () => this.editor.zoomBy(1 / 1.2), 'tool'),
      h('button', { class: 'zoom-lbl', type: 'button', title: t('fitWidth'), onclick: () => this.editor.fitWidth() }, '100%'),
      iconBtn('plus', t('zoomIn'), () => this.editor.zoomBy(1.2), 'tool'),
      h('span', { class: 'tsep' }),
      iconBtn('pages', t('pagesPanel'), () => this.togglePages(), 'tool pages-btn'),
      iconBtn('export', t('export'), (e) => this.exportMenu(e.currentTarget as HTMLElement), 'tool'),
      iconBtn('fullscreen', t('fullscreen'), () => this.toggleFullscreen(), 'tool'));
    tb.append(grp, right);
    this.refreshEditorChrome();
  }

  selectTool(tl: ToolId) {
    if (tl === this.tools.tool && INK_TOOLS.includes(tl)) { return; }
    this.editor.setTool(tl);
    this.tools.tool = tl;
    void saveTools(this.tools);
    this.renderToolbar();
    this.renderOptbar();
  }

  private renderOptbar() {
    const o = this.optbar;
    o.textContent = '';
    o.classList.remove('geo-opts');
    this.geoBar = null;
    const tl = this.tools.tool;
    if (INK_TOOLS.includes(tl)) {
      const k = tl as 'pen' | 'highlighter' | 'dashed' | 'draft';
      const colors = this.tools.colors[k];
      const sw = h('div', { class: 'swatches' });
      colors.forEach((c, i) => {
        const on = this.tools.colorIdx[k] === i;
        const b = h('button', { class: 'swatch' + (on ? ' on' : ''), type: 'button', title: on ? t('customColor') : t('color'), style: `--c:${c}`, onclick: () => {
          if (on) {
            // bấm lần nữa vào màu đang chọn để đổi màu
            const inp = h('input', { type: 'color', value: c, style: 'position:fixed;left:-100px;opacity:0' });
            document.body.append(inp);
            inp.addEventListener('input', () => { colors[i] = inp.value; this.renderOptbar(); this.renderToolbar(); this.editor.refreshCursor(); });
            inp.addEventListener('change', () => { inp.remove(); void saveTools(this.tools); });
            inp.click();
            return;
          }
          this.tools.colorIdx[k] = i; void saveTools(this.tools); this.renderOptbar(); this.renderToolbar(); this.editor.refreshCursor();
        } });
        sw.append(b);
      });
      o.append(sw, h('span', { class: 'tsep' }));
      // ngòi bút (bút viết, bút nháp)
      if (k === 'pen' || k === 'draft') {
        const nibs = h('div', { class: 'nibs' });
        for (const n of NIBS) {
          const on = (this.tools.nib[k] ?? 'fountain') === n.id;
          nibs.append(h('button', { class: 'nib' + (on ? ' on' : ''), type: 'button', title: n.name, 'aria-label': n.name, 'aria-pressed': on ? 'true' : 'false', onclick: () => { this.tools.nib[k] = n.id; void saveTools(this.tools); this.renderOptbar(); this.editor.refreshCursor(); } }, icon(('nib_' + n.id) as IconName)));
        }
        o.append(nibs, h('span', { class: 'tsep' }));
      }
      // độ dày: thanh trượt + mẫu nét
      const [mn, mx] = WIDTH_RANGE[k];
      const cur = this.tools.width[k];
      const val = h('span', { class: 'w-val' }, cur.toFixed(1).replace('.', ','));
      const preview = h('canvas', { class: 'w-prev', width: 120, height: 36 }) as HTMLCanvasElement;
      const drawPrev = () => {
        const g = preview.getContext('2d')!;
        const dpr = 2; preview.width = 120 * dpr; preview.height = 36 * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
        const pts: [number, number, number][] = [];
        for (let i = 0; i <= 40; i++) { const tt = i / 40; pts.push([8 + tt * 104, 18 + Math.sin(tt * Math.PI * 2) * 9, 0.35 + 0.6 * Math.sin(tt * Math.PI)]); }
        drawStroke(g, { type: 'stroke', id: 'p', tool: k === 'draft' ? 'pen' : k, color: colors[this.tools.colorIdx[k]], size: this.tools.width[k], points: pts, ...(k === 'pen' || k === 'draft' ? { nib: this.tools.nib[k] } : {}) });
      };
      // thang lôgarit để chỉnh mịn ở nét mảnh
      const toPos = (w: number) => Math.round((Math.log(w / mn) / Math.log(mx / mn)) * 1000);
      const fromPos = (p: number) => Math.round(mn * Math.pow(mx / mn, p / 1000) * 10) / 10;
      const range = h('input', { class: 'w-range', type: 'range', min: '0', max: '1000', step: '1', value: String(toPos(cur)), title: 'Độ dày nét', 'aria-label': 'Độ dày nét' }) as HTMLInputElement;
      range.addEventListener('input', () => { this.tools.width[k] = fromPos(+range.value); val.textContent = this.tools.width[k].toFixed(1).replace('.', ','); drawPrev(); });
      range.addEventListener('change', () => void saveTools(this.tools));
      range.addEventListener('keydown', (e) => e.stopPropagation());
      // nấc nhanh: rất mảnh → rất đậm
      const presets = h('div', { class: 'wpresets' });
      const setW = (w: number) => {
        this.tools.width[k] = w; range.value = String(toPos(w)); val.textContent = w.toFixed(1).replace('.', ',');
        presets.querySelectorAll('button').forEach((b) => b.classList.toggle('on', Math.abs(+(b as HTMLElement).dataset.w! - w) < 0.05));
        drawPrev(); void saveTools(this.tools);
      };
      for (const [name, w] of WIDTH_PRESETS[k]) {
        const dot = Math.max(2, Math.min(16, w * (k === 'highlighter' ? 0.5 : 2)));
        presets.append(h('button', { class: 'wp' + (Math.abs(cur - w) < 0.05 ? ' on' : ''), type: 'button', title: `${name} (${String(w).replace('.', ',')})`, 'aria-label': name, 'data-w': String(w), onclick: () => setW(w) },
          h('span', { class: 'wp-dot', style: `width:${dot}px;height:${dot}px` })));
      }
      range.addEventListener('input', () => presets.querySelectorAll('button').forEach((b) => b.classList.toggle('on', Math.abs(+(b as HTMLElement).dataset.w! - this.tools.width[k]) < 0.05)));
      o.append(h('div', { class: 'wbox' }, h('span', { class: 'w-lbl' }, 'Độ dày'), presets, range, val, preview));
      // độ mượt nét (chung cho mọi bút)
      if (k !== 'highlighter') {
        const smv = h('span', { class: 'w-val' }, `${Math.round((this.settings.smoothing ?? 0.5) * 100)}%`);
        const sm = h('input', { class: 'w-range sm', type: 'range', min: '0', max: '100', step: '5', value: String(Math.round((this.settings.smoothing ?? 0.5) * 100)), title: 'Độ mượt nét: thấp = bám sát tay, cao = nét tròn trịa (khử rung tay)', 'aria-label': 'Độ mượt nét' }) as HTMLInputElement;
        sm.addEventListener('input', () => { this.settings.smoothing = +sm.value / 100; smv.textContent = `${sm.value}%`; });
        sm.addEventListener('change', () => void saveSettings(this.settings));
        sm.addEventListener('keydown', (e) => e.stopPropagation());
        o.append(h('div', { class: 'wbox' }, h('span', { class: 'w-lbl' }, 'Độ mượt'), sm, smv));
      }
      requestAnimationFrame(drawPrev);
      if (this.settings.holdShape && k !== 'draft') o.append(h('span', { class: 'hint' }, t('holdHint')));
      if (k === 'draft') o.append(h('span', { class: 'hint' }, `${t('draftFade')}: ${this.settings.draftSeconds}s`));
    } else if (tl === 'eraser') {
      const seg = h('div', { class: 'seg' });
      for (const m of ['partial', 'stroke'] as const) seg.append(h('button', { class: 'seg-b' + (this.tools.eraserMode === m ? ' on' : ''), type: 'button', onclick: () => { this.tools.eraserMode = m; void saveTools(this.tools); this.renderOptbar(); } }, t(m === 'stroke' ? 'eraseStroke' : 'erasePartial')));
      o.append(seg, h('span', { class: 'tsep' }));
      const sz = h('div', { class: 'sizes' });
      [7, 15, 32].forEach((s, i) => sz.append(h('button', { class: 'size' + (this.tools.sizeIdx.eraser === i ? ' on' : ''), type: 'button', title: t('size') + ' ' + (i + 1), onclick: () => { this.tools.sizeIdx.eraser = i; void saveTools(this.tools); this.renderOptbar(); } },
        h('span', { class: 'size-ring', style: `width:${6 + s * 0.5}px;height:${6 + s * 0.5}px` }))));
      o.append(sz);
    } else if (tl === 'text') {
      this.renderTextOptions(o);
    } else if (tl === 'lasso') {
      o.append(
        h('button', { class: 'btn small', type: 'button', onclick: () => this.editor.selectAll() }, getLang() === 'vi' ? 'Chọn cả trang' : 'Select page'),
        h('button', { class: 'btn small', type: 'button', onclick: () => this.editor.paste(), disabled: !this.editor.hasClipboard() }, t('paste')),
        h('button', { class: 'btn small', type: 'button', onclick: () => this.editor.alignLines() }, icon('align'), t('alignLines')));
    } else if (tl === 'geo') {
      this.renderGeoOptions(o);
    } else if (tl === 'space') {
      o.append(h('span', { class: 'hint' }, t('spaceHint')));
    } else if (tl === 'laser') {
      o.append(h('span', { class: 'hint' }, getLang() === 'vi' ? 'Vệt laser tự biến mất – dùng khi trình chiếu' : 'Laser trail fades automatically'));
    } else if (tl === 'hand') {
      o.append(h('span', { class: 'hint' }, getLang() === 'vi' ? 'Kéo để cuộn trang. Mẹo: giữ phím Cách khi dùng chuột' : 'Drag to scroll. Tip: hold Space with a mouse'));
    }
  }

  private instrumentMenu(anchor: HTMLElement) {
    const kinds: InstKind[] = ['ruler', 'square', 'square45', 'protractor', 'compass', 'parabola'];
    popupMenu(anchor, kinds.map((k) => ({
      label: (this.editor.hasInstrument(k) ? '✓ ' : '') + t(('inst_' + k) as TKey),
      run: () => { this.editor.toggleInstrument(k); this.renderToolbar(); if (this.editor.insts.length) toast(t('instHint'), 6000); },
    })));
  }

  private geoBar: { hint: HTMLElement; props: HTMLElement } | null = null;
  private renderGeoOptions(o: HTMLElement) {
    const g = this.editor.geo;
    o.classList.add('geo-opts');
    const L = (k: keyof typeof GEO_NAMES) => GEO_NAMES[k][getLang() === 'vi' ? 0 : 1];
    for (const grp of GEO_GROUPS) {
      const box = h('div', { class: 'geo-grp' });
      for (const id of grp.tools) {
        const b = h('button', { class: 'gbtn' + (g.tool === id ? ' on' : ''), type: 'button', title: L(id), 'aria-label': L(id), html: GEO_ICONS[id], onclick: (e: MouseEvent) => {
          if (id === 'quick') { this.quickMenu(e.currentTarget as HTMLElement); return; }
          g.setTool(id); this.renderOptbar(); this.editor.requestRender(false);
        } });
        if (id === 'quick') b.innerHTML = QUICK_LIST.find((q) => q.id === g.quick)!.icon + '<span class="gcaret">▾</span>';
        box.append(b);
      }
      o.append(box);
    }
    const hint = h('span', { class: 'hint geo-hint' });
    const props = h('div', { class: 'geo-props' });
    o.append(props, hint);
    this.geoBar = { hint, props };
    this.refreshGeoBar();
  }

  private quickMenu(anchor: HTMLElement) {
    const g = this.editor.geo;
    popupMenu(anchor, QUICK_LIST.map((q) => ({ label: (g.quick === q.id ? '✓ ' : '') + (getLang() === 'vi' ? q.vi : q.en), run: () => { g.quick = q.id; g.setTool('quick'); this.renderOptbar(); } })));
  }

  private refreshGeoBar() {
    if (!this.geoBar || this.tools.tool !== 'geo') return;
    const g = this.editor.geo;
    this.geoBar.hint.textContent = g.hint();
    const P = this.geoBar.props;
    P.textContent = '';
    const o = g.tool === 'move' ? g.selectedObj() : null;
    if (!o) return;
    const isPt = ['pt', 'ptOn', 'mid', 'inter', 'foot', 'refl', 'trans', 'rot', 'para4', 'center'].includes(o.def.k);
    const isSeg = o.def.k === 'seg' || o.def.k === 'vec';
    const sw = h('div', { class: 'swatches small' });
    for (const c of ['#1b1b1f', '#1f4fd6', '#d62828', '#138a3c', '#7b2fbf', '#ffffff']) sw.append(h('button', { class: 'swatch' + ((o.color ?? '#1b1b1f') === c ? ' on' : ''), type: 'button', style: `--c:${c}`, title: t('color'), onclick: () => g.setProp({ color: c }) }));
    const tg = (label: string, on: boolean, patch: object) => h('button', { class: 'seg-b' + (on ? ' on' : ''), type: 'button', onclick: () => g.setProp(patch) }, label);
    const vi = getLang() === 'vi';
    P.append(sw);
    const seg = h('div', { class: 'seg' });
    if (!isPt) seg.append(tg(vi ? 'Nét đứt' : 'Dashed', !!o.dash, { dash: !o.dash }));
    seg.append(tg(vi ? 'Ẩn' : 'Hide', !!o.hidden, { hidden: !o.hidden }));
    if (isPt) seg.append(tg(vi ? 'Tên' : 'Label', o.showName !== false && !!o.name, { showName: !(o.showName !== false && !!o.name) }));
    if (isSeg) { seg.append(tg(vi ? 'Độ dài' : 'Length', !!o.showLen, { showLen: !o.showLen })); seg.append(tg(vi ? `Kí hiệu ${'|'.repeat(o.ticks ?? 0) || '–'}` : 'Ticks', !!o.ticks, { ticks: ((o.ticks ?? 0) + 1) % 4 })); }
    if (o.def.k === 'angle') seg.append(tg(vi ? 'Số đo' : 'Value', !!o.showVal, { showVal: !o.showVal }));
    P.append(seg);
    if (isPt) P.append(h('button', { class: 'btn small', type: 'button', onclick: async () => { const v = await promptDialog(vi ? 'Tên điểm' : 'Point name', o.name ?? ''); if (v !== null) g.setProp({ name: v.trim() || undefined, showName: !!v.trim() }); } }, vi ? 'Đổi tên' : 'Rename'));
    P.append(h('button', { class: 'btn small danger', type: 'button', onclick: () => { const s = g.selected; if (s) g.deleteObj(s.page, s.id); } }, t('delete')));
  }

  private renderTextOptions(o: HTMLElement) {
    const font = h('select', { class: 'inp small', title: t('font') }, FONTS.map((f) => h('option', { value: f.family, selected: f.family === this.tools.font, style: `font-family:"${f.family}"` }, getLang() === 'vi' ? f.vi : f.en)));
    font.addEventListener('change', () => { this.tools.font = font.value; void saveTools(this.tools); this.editor.applyTextStyle({ font: font.value }); });
    const size = h('select', { class: 'inp small', title: t('size') }, [14, 16, 18, 20, 24, 28, 32, 40, 48, 64].map((s) => h('option', { value: String(s), selected: s === this.tools.fontSize }, String(s))));
    size.addEventListener('change', () => { this.tools.fontSize = +size.value; void saveTools(this.tools); this.editor.applyTextStyle({ fontSize: +size.value }); });
    const tog = (key: 'bold' | 'italic', label: string) => h('button', { class: 'seg-b' + (this.tools[key] ? ' on' : ''), type: 'button', title: t(key), style: key === 'bold' ? 'font-weight:700' : 'font-style:italic', onclick: () => {
      this.tools[key] = !this.tools[key]; void saveTools(this.tools); this.editor.applyTextStyle({ [key]: this.tools[key] }); this.renderOptbar();
    } }, label);
    const sw = h('div', { class: 'swatches' });
    this.tools.colors.pen.forEach((c, i) => sw.append(h('button', { class: 'swatch' + (this.tools.colorIdx.pen === i ? ' on' : ''), type: 'button', style: `--c:${c}`, title: t('color'), onclick: () => {
      this.tools.colorIdx.pen = i; void saveTools(this.tools); this.editor.applyTextStyle({ color: c }); this.renderOptbar(); this.renderToolbar();
    } })));
    o.append(font, size, h('div', { class: 'seg' }, tog('bold', 'B'), tog('italic', 'I')), h('span', { class: 'tsep' }), sw);
  }

  private refreshEditorChrome() {
    if (!this.editor || !this.active) return;
    const d = this.active.doc;
    const u = this.toolbar.querySelector('.undo') as HTMLButtonElement | null;
    const r = this.toolbar.querySelector('.redo') as HTMLButtonElement | null;
    if (u) u.disabled = !d.canUndo();
    if (r) r.disabled = !d.canRedo();
    const z = this.toolbar.querySelector('.zoom-lbl');
    if (z) z.textContent = Math.round(this.editor.zoom * 100) + '%';
    if (this.tools.tool === 'geo') this.refreshGeoBar();
    const n = this.editor.pageCount();
    this.status.textContent = '';
    this.status.append(
      iconBtn('up', t('moveUp'), () => this.editor.goToPage(this.editor.currentPage - 1), 'ps-btn'),
      h('button', { class: 'ps-num', type: 'button', onclick: async () => {
        const v = await promptDialog(t('pageNo', '?', n), String(this.editor.currentPage + 1));
        if (v && /^\d+$/.test(v)) this.editor.goToPage(+v - 1);
      } }, t('pageNo', this.editor.currentPage + 1, n)),
      iconBtn('down', t('moveDown'), () => this.editor.goToPage(this.editor.currentPage + 1), 'ps-btn'),
      iconBtn('plus', t('addPage'), () => this.addPageAfter(this.editor.currentPage), 'ps-btn'));
    const pb = this.optbar.querySelector('button[disabled]');
    if (pb && this.tools.tool === 'lasso' && this.editor.hasClipboard()) this.renderOptbar();
    if (!this.pagesPanel.hidden) this.markCurrentInPanel();
  }

  // ================= Trang =================
  private togglePages() {
    this.pagesPanel.hidden = !this.pagesPanel.hidden;
    if (!this.pagesPanel.hidden) this.renderPagesPanel();
  }

  private thumbCache = new WeakMap<Page, string>();
  private renderPagesPanel() {
    const P = this.pagesPanel;
    P.textContent = '';
    const doc = this.active?.doc;
    if (!doc) return;
    P.append(h('div', { class: 'pp-head' }, h('strong', null, t('pagesPanel')), iconBtn('close', t('close'), () => this.togglePages())));
    P.append(h('div', { class: 'pp-actions' },
      h('button', { class: 'btn small', type: 'button', onclick: () => this.addPageAfter(this.editor.currentPage) }, icon('plus'), t('addPage')),
      h('button', { class: 'btn small', type: 'button', onclick: () => this.changePaperDialog() }, icon('paper'), t('changePaper')),
      h('button', { class: 'btn small', type: 'button', onclick: () => void this.insertPdfPages() }, icon('pdf'), t('insertPdfPages'))));
    const list = h('div', { class: 'pp-list' });
    doc.pages.forEach((p, i) => {
      const img = h('img', { alt: '', class: 'pp-img', style: `aspect-ratio:${p.width}/${p.height}` });
      const cached = this.thumbCache.get(p);
      if (cached) img.src = cached;
      else void renderPageToCanvas(p, 150 / p.width).then((c) => { const u = c.toDataURL('image/jpeg', 0.7); this.thumbCache.set(p, u); img.src = u; });
      list.append(h('div', { class: 'pp-item', 'data-i': String(i) },
        h('button', { class: 'pp-thumb', type: 'button', onclick: () => this.editor.goToPage(i) }, img, h('span', { class: 'pp-n' }, String(i + 1))),
        h('div', { class: 'pp-tools' },
          iconBtn('up', t('moveUp'), () => this.movePage(i, -1), 'mini'),
          iconBtn('down', t('moveDown'), () => this.movePage(i, 1), 'mini'),
          iconBtn('duplicate', t('duplicatePage'), () => this.duplicatePage(i), 'mini'),
          iconBtn('trash', t('deletePage'), () => void this.deletePage(i), 'mini danger'))));
    });
    P.append(list);
    this.markCurrentInPanel();
  }
  private markCurrentInPanel() {
    this.pagesPanel.querySelectorAll('.pp-item').forEach((el) => el.classList.toggle('on', Number((el as HTMLElement).dataset.i) === this.editor.currentPage));
  }
  private afterPagesChange() { if (!this.pagesPanel.hidden) this.renderPagesPanel(); }

  addPageAfter(i: number) {
    const d = this.active?.doc;
    if (!d) return;
    const ref = d.pages[i] ?? d.pages[d.pages.length - 1];
    const tpl = d.meta.template;
    const np = tpl
      ? newPage(d.meta.paper, tpl, PAGE_W, ref && ref.background?.blobId === tpl.blobId ? ref.height : PAGE_H)
      : newPage(ref && !ref.background ? ref.paper : d.meta.paper);
    const pages = d.pages.slice();
    pages.splice(i + 1, 0, np);
    d.commit(pages);
    this.editor.goToPage(i + 1);
    this.afterPagesChange();
  }
  private movePage(i: number, dir: number) {
    const d = this.active?.doc;
    if (!d) return;
    const j = i + dir;
    if (j < 0 || j >= d.pages.length) return;
    const pages = d.pages.slice();
    [pages[i], pages[j]] = [pages[j], pages[i]];
    d.commit(pages);
    this.afterPagesChange();
  }
  private duplicatePage(i: number) {
    const d = this.active?.doc;
    if (!d) return;
    const pages = d.pages.slice();
    pages.splice(i + 1, 0, { ...structuredClone(d.pages[i]), id: uid() });
    d.commit(pages);
    this.afterPagesChange();
  }
  private async deletePage(i: number) {
    const d = this.active?.doc;
    if (!d) return;
    if (d.pages[i].items.length && !(await confirmDialog(t('deletePageConfirm', i + 1), t('delete'), true))) return;
    const pages = d.pages.slice();
    pages.splice(i, 1);
    if (!pages.length) pages.push(newPage(d.meta.paper, d.meta.template));
    d.commit(pages);
    this.afterPagesChange();
  }

  private changePaperDialog() {
    const d = this.active?.doc;
    if (!d) return;
    const cur = d.pages[this.editor.currentPage];
    const picker = this.paperPicker(cur && !cur.background ? cur.paper : d.meta.paper, true);
    const scope = h('select', { class: 'inp' }, h('option', { value: 'this' }, t('applyThisPage')), h('option', { value: 'all' }, t('applyAllPages')));
    modal(t('changePaper'), h('div', { class: 'form' }, picker.el, h('label', null, h('span', { class: 'lbl' }, getLang() === 'vi' ? 'Áp dụng cho' : 'Apply to'), scope)), [
      { label: t('cancel') },
      { label: t('ok'), primary: true, run: async () => {
        const r = await picker.get();
        if (!r) return false;
        const pages = d.pages.map((p, i) => {
          const target = scope.value === 'all' ? !p.background || p.background.blobId === d.meta.template?.blobId : i === this.editor.currentPage;
          if (!target) return p;
          if (r.template) return { ...p, paper: r.paper, background: { ...r.template }, height: r.size ? Math.round((p.width * r.size.h) / r.size.w) : p.height };
          return { ...p, paper: r.paper, background: p.background?.kind === 'pdf' && p.background.blobId !== d.meta.template?.blobId ? p.background : undefined };
        });
        d.commit(pages);
        // giấy mặc định cho trang mới
        d.updateMeta({ paper: r.paper, template: r.template });
        this.afterPagesChange();
      } },
    ], { wide: true });
  }

  private async insertPdfPages(files?: File[]) {
    const d = this.active?.doc;
    if (!d) return;
    const [f] = files ?? await pickFile('application/pdf,.pdf');
    if (!f) return;
    const b = busy(t('pdfImporting'));
    try {
      const np = await pagesFromPdf(f, f.name, d.meta.paper);
      const pages = d.pages.slice();
      pages.splice(this.editor.currentPage + 1, 0, ...np);
      d.commit(pages);
      this.editor.goToPage(this.editor.currentPage + 1);
      this.afterPagesChange();
    } catch (e) { toast(t('pdfError', (e as Error).message), 5000); }
    finally { b.done(); }
  }

  private async insertImageFromFile() {
    const files = await pickFile('image/*', true);
    for (const f of files) await this.editor.insertImage(f);
  }

  // ================= Xuất =================
  private exportMenu(anchor: HTMLElement) {
    const d = this.active?.doc;
    if (!d) return;
    const all = () => d.pages;
    popupMenu(anchor, [
      { label: t('exportPdfAll'), icon: 'pdf', run: () => void this.doExportPdf(all(), d.meta.title) },
      { label: t('exportPdfCurrent'), icon: 'pdf', run: () => void this.doExportPdf([d.pages[this.editor.currentPage]], `${d.meta.title} - trang ${this.editor.currentPage + 1}`) },
      { label: t('exportPdfRange'), icon: 'pdf', run: async () => {
        const v = await promptDialog(t('rangePrompt'), `1-${d.pages.length}`);
        if (!v) return;
        const idx = parseRange(v, d.pages.length);
        if (!idx.length) return;
        await this.doExportPdf(idx.map((i) => d.pages[i]), `${d.meta.title} (${v})`);
      } },
      { label: t('exportPng'), icon: 'image', run: async () => {
        const b = busy(t('loading'));
        try { const blob = await exportPng(d.pages[this.editor.currentPage]); b.done(); this.offerFile(blob, safeFileName(`${d.meta.title} - trang ${this.editor.currentPage + 1}`) + '.png'); }
        catch (e) { b.done(); toast(String(e)); }
      } },
      'sep',
      { label: t('backup'), icon: 'export', run: async () => { await d.flush(); const blob = await backupNotebook(d.meta.id); downloadBlob(blob, safeFileName(d.meta.title) + '.noterenderer.json'); } },
    ]);
  }

  private async doExportPdf(pages: Page[], name: string) {
    this.editor.commitText();
    const b = busy(t('exporting', 0, pages.length));
    try {
      const blob = await exportPdf(pages, (i, n) => b.set(t('exporting', i, n)));
      b.done();
      this.offerFile(blob, safeFileName(name) + '.pdf');
    } catch (e) {
      b.done();
      toast(String((e as Error).message || e), 5000);
    }
  }

  /** Hỏi gửi sang ứng dụng khác hay lưu về máy */
  private offerFile(blob: Blob, name: string) {
    if (!canShareFile(blob, name)) { downloadBlob(blob, name); toast(t('exported')); return; }
    modal(t('exported'), h('p', null, `${name} (${(blob.size / 1024 / 1024).toFixed(2)} MB)`, h('br'), h('small', null, t('shareOrSave'))), [
      { label: t('download'), run: () => { downloadBlob(blob, name); } },
      { label: t('share'), primary: true, run: async () => { const ok = await shareBlob(blob, name); if (!ok) downloadBlob(blob, name); } },
    ]);
  }

  private toggleFullscreen() {
    const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
    if (document.fullscreenElement) void document.exitFullscreen();
    else if (el.requestFullscreen) void el.requestFullscreen().catch(() => {});
    else el.webkitRequestFullscreen?.();
  }

  // ================= Cài đặt =================
  private openSettings() {
    const s = this.settings;
    const lang = h('select', { class: 'inp' }, h('option', { value: 'vi', selected: s.lang === 'vi' }, 'Tiếng Việt'), h('option', { value: 'en', selected: s.lang === 'en' }, 'English'));
    const input = h('select', { class: 'inp' },
      h('option', { value: 'auto', selected: s.input === 'auto' }, t('inputAuto')),
      h('option', { value: 'pen', selected: s.input === 'pen' }, t('inputPenOnly')),
      h('option', { value: 'touch', selected: s.input === 'touch' }, t('inputTouch')));
    const hold = h('input', { type: 'checkbox', checked: s.holdShape });
    const holdMs = h('input', { class: 'inp', type: 'number', min: '250', max: '1500', step: '50', value: String(s.holdMs) });
    const draft = h('input', { class: 'inp', type: 'number', min: '2', max: '60', step: '1', value: String(s.draftSeconds) });
    const gkey = h('input', { class: 'inp', type: 'password', value: s.geminiKey, placeholder: 'AIza…', autocomplete: 'off' }) as HTMLInputElement;
    const storageInfo = h('div', { class: 'small-note' }, t('loading'));
    void (async () => {
      try {
        const est = await navigator.storage?.estimate?.();
        const pers = await navigator.storage?.persisted?.();
        const mb = (n?: number) => n ? (n / 1024 / 1024 >= 1024 ? (n / 1024 / 1024 / 1024).toFixed(1) + ' GB' : (n / 1024 / 1024).toFixed(1) + ' MB') : '?';
        storageInfo.textContent = (est ? t('storageInfo', mb(est.usage), mb(est.quota)) + '. ' : '') + (pers ? t('persisted') : t('notPersisted'));
      } catch { storageInfo.textContent = ''; }
    })();
    const body = h('div', { class: 'form' },
      h('label', null, h('span', { class: 'lbl' }, t('language')), lang),
      h('label', null, h('span', { class: 'lbl' }, t('inputMode')), input),
      h('label', { class: 'row' }, hold, h('span', null, t('holdShape'))),
      h('label', null, h('span', { class: 'lbl' }, t('holdDelay')), holdMs),
      h('label', null, h('span', { class: 'lbl' }, t('draftFade')), draft),
      h('label', null, h('span', { class: 'lbl' }, 'Khoá Gemini (để AI đọc ảnh hệ bất phương trình)'), gkey,
        h('small', { class: 'small-note' }, 'Tạo miễn phí tại aistudio.google.com › Get API key. Khoá chỉ lưu trên máy này.')),
      h('div', null, h('span', { class: 'lbl' }, t('storage')), storageInfo,
        h('button', { class: 'btn small', type: 'button', onclick: async () => { const n = await db.gcBlobs(); toast(t('cleaned', n)); } }, t('cleanup'))),
      this.installEvt ? h('button', { class: 'btn', type: 'button', onclick: () => { void this.installEvt?.prompt(); this.installEvt = null; } }, t('installApp')) : null,
      h('details', null, h('summary', null, t('shortcutsHelp')), h('div', { class: 'small-note', html: shortcutsHtml() })),
      h('div', { class: 'small-note' }, `${t('version')} ${__APP_VERSION__}`));
    modal(t('settings'), body, [
      { label: t('cancel') },
      { label: t('save'), primary: true, run: () => {
        s.lang = lang.value as Settings['lang'];
        s.input = input.value as Settings['input'];
        s.holdShape = hold.checked;
        s.holdMs = Math.min(1500, Math.max(250, Number(holdMs.value) || 550));
        s.draftSeconds = Math.min(60, Math.max(2, Number(draft.value) || 6));
        if (gkey.value.trim() !== s.geminiKey) { s.geminiKey = gkey.value.trim(); s.geminiModel = ''; }
        void saveSettings(s);
        setLang(s.lang);
        this.renderHeader();
        if (this.view === 'library') this.renderLibrary(); else { this.renderToolbar(); this.renderOptbar(); this.refreshEditorChrome(); }
      } },
    ]);
  }

  // ================= Phím tắt, dán, kéo thả =================
  private bindGlobal() {
    window.addEventListener('keydown', (e) => {
      if (this.view !== 'editor' || document.querySelector('.modal-back')) return;
      const tg = e.target as HTMLElement;
      if (tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.tagName === 'SELECT')) return;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (mod && k === 'z' && !e.shiftKey) { e.preventDefault(); this.editor.undo(); return; }
      if (mod && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); this.editor.redo(); return; }
      if (mod && k === 'c') { if (this.editor.sel) { e.preventDefault(); void this.editor.copySelection().then((ok) => { if (ok) toast('Đã chép — dán được vào Word (Ctrl+V)', 1400); }); } return; }
      if (mod && k === 'x') { if (this.editor.sel) { e.preventDefault(); this.editor.cutSelection(); } return; }
      if (mod && k === 'd') { e.preventDefault(); this.editor.duplicateSelection(); return; }
      if (mod && k === 'a') { e.preventDefault(); this.editor.selectAll(); return; }
      if (mod && (k === '=' || k === '+')) { e.preventDefault(); this.editor.zoomBy(1.2); return; }
      if (mod && k === '-') { e.preventDefault(); this.editor.zoomBy(1 / 1.2); return; }
      if (mod && k === '0') { e.preventDefault(); this.editor.fitWidth(); return; }
      if (mod && k === 'p') { e.preventDefault(); void this.doExportPdf(this.active!.doc.pages, this.active!.doc.meta.title); return; }
      if (mod) return;
      if (k === 'delete' || k === 'backspace') { if (this.editor.sel) { e.preventDefault(); this.editor.deleteSelection(); } return; }
      if (k === 'escape') { if (this.editor.isCropping()) this.editor.finishCrop(); else this.editor.clearSelection(); return; }
      if (k === 'pagedown') { e.preventDefault(); this.editor.goToPage(this.editor.currentPage + 1); return; }
      if (k === 'pageup') { e.preventDefault(); this.editor.goToPage(this.editor.currentPage - 1); return; }
      if (k === 'arrowdown') { e.preventDefault(); this.editor.scrollBy(0, 60); return; }
      if (k === 'arrowup') { e.preventDefault(); this.editor.scrollBy(0, -60); return; }
      if (k === 'f11' || (k === 'f' && e.shiftKey)) { /* trình duyệt tự xử lý F11 */ return; }
      const tool = TOOL_LIST.find((x) => x.sc.toLowerCase() === k);
      if (tool) { this.selectTool(tool.id); return; }
      if (k === 'i') { void this.insertImageFromFile(); return; }
      // [ ] : giảm / tăng độ dày bút đang dùng theo các nấc nhanh
      if ((k === '[' || k === ']') && INK_TOOLS.includes(this.tools.tool)) {
        const key = (this.tools.tool === 'highlighter' || this.tools.tool === 'dashed' || this.tools.tool === 'draft' ? this.tools.tool : 'pen') as keyof typeof WIDTH_PRESETS;
        const ws = WIDTH_PRESETS[key].map(([, w]) => w);
        const cur = this.tools.width[key];
        const next = k === ']' ? ws.find((w) => w > cur + 0.05) ?? ws[ws.length - 1] : [...ws].reverse().find((w) => w < cur - 0.05) ?? ws[0];
        this.tools.width[key] = next; void saveTools(this.tools); this.renderOptbar(); this.editor.refreshCursor();
        toast(`Độ dày: ${String(next).replace('.', ',')}`, 800);
        return;
      }
      if (/^[1-6]$/.test(k) && INK_TOOLS.includes(this.tools.tool) && +k <= (this.tools.colors[this.tools.tool as 'pen']?.length ?? 0)) {
        const key = this.tools.tool as 'pen';
        this.tools.colorIdx[key] = +k - 1; void saveTools(this.tools); this.renderOptbar(); this.renderToolbar();
      }
    });
    document.addEventListener('paste', (e) => {
      if (this.view !== 'editor' || this.editor.isEditingText() || document.querySelector('.modal-back')) return;
      const tg = e.target as HTMLElement;
      if (tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA')) return;
      const files = Array.from(e.clipboardData?.files ?? []).filter((f) => f.type.startsWith('image/'));
      if (files.length) {
        e.preventDefault();
        void (async () => {
          // ảnh vừa chép từ chính sổ này → dán lại bản gốc (giữ nét, hình sửa được)
          if (files.length === 1 && this.editor.hasClipboard() && lastSysCopy) {
            try {
              const bm = await createImageBitmap(files[0]);
              const same = bm.width === lastSysCopy.w && bm.height === lastSysCopy.h;
              bm.close?.();
              if (same) { this.editor.paste(); return; }
            } catch { /* ảnh lạ */ }
          }
          for (const f of files) await this.editor.insertImage(f);
        })();
        return;
      }
      if (this.editor.hasClipboard()) { e.preventDefault(); this.editor.paste(); }
    });
    this.root.addEventListener('dragover', (e) => { e.preventDefault(); });
    this.root.addEventListener('drop', (e) => {
      e.preventDefault();
      const files = Array.from(e.dataTransfer?.files ?? []);
      void this.handleFiles(files);
    });
    const flushAll = () => { this.editor.commitText(); for (const tb of this.tabs) void tb.doc.flush(); };
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushAll(); });
    window.addEventListener('pagehide', flushAll);
    window.addEventListener('beforeunload', (e) => {
      flushAll();
      if (this.tabs.some((tb) => tb.doc.saveState === 'error')) { e.preventDefault(); e.returnValue = ''; }
    });
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); this.installEvt = e as App['installEvt']; });
  }

  private async handleFiles(files: File[]) {
    const pdfs = files.filter((f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name));
    const imgs = files.filter((f) => f.type.startsWith('image/'));
    const backups = files.filter((f) => /\.json$/i.test(f.name));
    if (this.view === 'editor' && this.active) {
      for (const f of imgs) await this.editor.insertImage(f);
      if (pdfs.length) await this.insertPdfPages([pdfs[0]]);
    } else {
      if (pdfs.length) await this.importPdf(pdfs);
    }
    for (const f of backups) { try { await restoreBackup(f, this.projects); } catch { toast(t('backupError')); } }
    if (backups.length) await this.reloadLibrary();
  }

  private handleLaunchQueue() {
    const lq = (window as unknown as { launchQueue?: { setConsumer: (f: (p: { files: { getFile: () => Promise<File> }[] }) => void) => void } }).launchQueue;
    lq?.setConsumer(async (params) => {
      const files = await Promise.all(params.files.map((fh) => fh.getFile()));
      if (files.length) await this.importPdf(files.filter((f) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf'));
    });
  }
}

function shortcutsHtml(): string {
  const rows: [string, string][] = [
    ['P / H / D / N / L', 'Bút mực / Dạ quang / Nét đứt / Nháp / Laser'],
    ['E / S / T / K / G', 'Tẩy / Chọn vùng / Gõ chữ / Chèn khoảng trống / Hình học'],
    ['1 – 6', 'Chọn màu bút (6 = trắng)'],
    ['[ / ]', 'Giảm / tăng độ dày nét'],
    ['I', 'Chèn ảnh'],
    ['Ctrl+Z / Ctrl+Y', 'Hoàn tác / Làm lại'],
    ['Ctrl+C / X / V / D', 'Sao chép / Cắt / Dán / Nhân bản'],
    ['Ctrl+A', 'Chọn cả trang'],
    ['Delete', 'Xoá vùng chọn'],
    ['Ctrl + / Ctrl − / Ctrl 0', 'Phóng to / Thu nhỏ / Vừa bề ngang'],
    ['Ctrl+P', 'Xuất PDF cả sổ'],
    ['PageUp / PageDown', 'Trang trước / sau'],
    ['Giữ phím Cách + kéo', 'Cuộn trang bằng chuột'],
  ];
  return '<table class="sc">' + rows.map(([a, b]) => `<tr><td><kbd>${escapeHtml(a)}</kbd></td><td>${escapeHtml(b)}</td></tr>`).join('') + '</table>';
}
