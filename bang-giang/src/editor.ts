// Trình soạn thảo: khung nhìn (cuộn/thu phóng), vẽ trang với bộ nhớ đệm, xử lý bút/chuột/cảm ứng và mọi công cụ.
import type { Page, Item, Stroke, TextItem, ImageItem, Pt, ToolId, Crop, NibKind } from './types';
import type { NotebookDoc } from './store';
import type { Settings, ToolState } from './settings';
import { renderPage, drawItem, onImageLoaded, onBackgroundLoaded, putImageCache, loadBitmap, fontCss, LINE_H, getImage } from './render';
import { drawStroke, InkSmoother, PEN_SIZES, HIGHLIGHTER_SIZES, stabilize } from './stroke';
import { recognizeClosed, isClosedStroke, shapeToPoints, snapLine } from './recognize';
import { eraseFromStroke, strokeHit } from './erase';
import { computeLineAlign } from './align';
import { insertSpace } from './space';
import { ruleInfo, PAGE_GAP } from './paper';
import { storeBlob } from './store';
import { copyPngToSystem, canvasToPng } from './clip';
import {
  uid, clamp, itemBounds, rectUnion, inflate, pointInPolygon, translateItem, scaleItem,
  imageCorners, layoutTextItem, resetTextLayout, type Rect,
} from './util';
import { h, icon, toast, promptDialog } from './dom';
import { GeoController, getGeo } from './geo/tools';
import { drawGeo } from './geo/render';
import {
  type Inst, type InstKind, defaultInst, hitInst, drawInst, projectEdge, parabolaPath, toLocal, compassTip, protractorReading, label, CM,
} from './instruments';
import { t } from './i18n';
import { PRESET_COLORS } from './settings';

const MAX_CACHE_SCALE = 4.2;
const MIN_ZOOM = 0.25, MAX_ZOOM = 6;
const ERASER_PX = [7, 15, 32];

interface Cache { canvas: HTMLCanvasElement; scale: number; page: Page | null; hiddenKey: string }
interface Hint { from: Page; to: Page; rect: Rect }
interface Selection { page: number; ids: Set<string> }
interface Draft { pageId: string; stroke: Stroke; t: number }

type Action =
  | { kind: 'ink'; page: number; tool: ToolId; stroke: Stroke; smoother: InkSmoother; holdTimer: number; anchor: Pt; mode: 'free' | 'line' | 'shape'; lineStart?: Pt; startT: number; pointerType: string; snap?: Snap }
  | { kind: 'erase'; before: Page[]; last: { page: number; x: number; y: number } | null; mode: 'stroke' | 'partial' }
  | { kind: 'lasso'; page: number; pts: Pt[] }
  | { kind: 'transform'; page: number; mode: 'move' | 'scale' | 'rotate'; start: Pt; orig: Item[]; preview: Item[]; bounds: Rect; corner?: number; moved: boolean }
  | { kind: 'crop'; page: number; handle: number; start: Pt; orig: CropBox }
  | { kind: 'space'; page: number; y0: number; y: number }
  | { kind: 'laser' }
  | { kind: 'pan'; lastX: number; lastY: number; vx: number; vy: number; lastT: number }
  | { kind: 'pinch'; d0: number; z0: number; wx: number; wy: number }
  | { kind: 'textTap'; page: number; p: Pt; start: Pt }
  | { kind: 'geo'; page: number }
  | { kind: 'inst'; inst: Inst; mode: 'move' | 'rotate' | 'knob' | 'width'; start: Pt; orig: Inst }
  | { kind: 'compass'; inst: Inst; page: number; stroke: Stroke; last: number; sweep: number }
  | { kind: 'none' };

/** Bút đang kẻ bám theo đồ dùng */
type Snap = { type: 'edge'; a: Pt; b: Pt; start: Pt } | { type: 'curve'; inst: Inst; x0: number };

/** Khung cắt xén trong hệ toạ độ cục bộ (chưa xoay) của đối tượng */
interface CropBox { id: string; full: Rect; crop: Rect }

export interface EditorEvents {
  onState?: () => void;
  onRequestTool?: (t: ToolId) => void;
  /** mở lại hộp thoại sửa hình (ảnh có meta) */
  onEditImage?: (im: ImageItem) => void;
}

export class Editor {
  readonly root: HTMLDivElement;
  private main: HTMLCanvasElement;
  private over: HTMLCanvasElement;
  private mctx: CanvasRenderingContext2D;
  private octx: CanvasRenderingContext2D;
  private selBar: HTMLDivElement;
  private textArea: HTMLTextAreaElement;

  doc: NotebookDoc | null = null;
  private unsubDoc: (() => void) | null = null;
  zoom = 1;
  sx = 0; sy = 0;
  private vw = 1; private vh = 1; private dpr = 1;
  private tops: number[] = []; private lefts: number[] = [];
  private contentW = 800; private totalH = 1000;
  private caches = new Map<string, Cache>();
  private hints = new Map<string, Hint>();
  private zoomSettled = true;
  private settleTimer = 0;
  private orafPending = false;
  private needMain = true;

  tools: ToolState;
  settings: Settings;
  events: EditorEvents = {};

  sel: Selection | null = null;
  private hidden = new Set<string>();
  private hiddenPage = '';
  private drafts: Draft[] = [];
  geo: GeoController;
  /** đồ dùng đang bày trên sổ (toạ độ thế giới) */
  insts: Inst[] = [];
  private instReading = '';
  private laserPts: { x: number; y: number; t: number }[] = [];
  private hover: { x: number; y: number; type: string } | null = null;
  private action: Action = { kind: 'none' };
  private actionPointer = -1;
  private pointers = new Map<number, { x: number; y: number; type: string }>();
  private seenPen = false;
  private penActiveUntil = 0;
  private spaceKey = false;
  private overrideEraser = false;
  private cropBox: CropBox | null = null;
  private editing: { page: number; item: TextItem; isNew: boolean } | null = null;
  private clipboard: Item[] = [];
  private inertia = 0;
  currentPage = 0;

  constructor(parent: HTMLElement, settings: Settings, tools: ToolState) {
    this.settings = settings;
    this.tools = tools;
    let geoBefore: Page[] | null = null;
    this.geo = new GeoController({
      page: (i) => this.pages[i],
      commitPage: (i, p) => { this.applyPage(i, p); },
      replacePageSilently: (i, p) => {
        if (!this.doc) return;
        const ps = this.doc.pages.slice();
        ps[i] = p;
        this.doc.replaceSilently(ps);
        this.requestRender(false);
      },
      beginDrag: (i, gid) => { geoBefore = this.doc?.pages ?? null; this.hidden = new Set([gid]); this.hiddenPage = this.pages[i].id; this.requestRender(); },
      endDrag: (i, moved) => {
        this.hidden.clear(); this.hiddenPage = '';
        if (moved && geoBefore) this.doc?.commitFrom(geoBefore);
        geoBefore = null;
        this.invalidatePage(i);
      },
      zoom: () => this.zoom,
      toast: (m) => toast(m),
      prompt: (t, v) => promptDialog(t, v),
      changed: () => { this.requestRender(); this.emit(); },
    });
    this.main = h('canvas', { class: 'cv-main' });
    this.over = h('canvas', { class: 'cv-over' });
    this.textArea = h('textarea', { class: 'text-edit', spellcheck: false, autocapitalize: 'off', style: 'display:none' });
    this.selBar = h('div', { class: 'selbar', style: 'display:none' });
    this.root = h('div', { class: 'viewport', tabindex: '0' }, this.main, this.over, this.textArea, this.selBar);
    parent.append(this.root);
    this.mctx = this.main.getContext('2d', { alpha: false })!;
    this.octx = this.over.getContext('2d', { desynchronized: true } as CanvasRenderingContext2DSettings)!;

    new ResizeObserver(() => this.resize()).observe(this.root);
    this.bindInput();
    onImageLoaded(() => this.invalidateAll());
    onBackgroundLoaded(() => this.invalidateAll(true));
    document.fonts?.addEventListener?.('loadingdone', () => { resetTextLayout(); this.invalidateAll(); });
    this.textArea.addEventListener('input', () => this.autoSizeTextArea());
    this.textArea.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); this.commitText(); }
    });
    this.textArea.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== this.textArea) this.commitText(); }, 120));
    this.loop();
  }

  // ================= Tài liệu =================
  setDoc(doc: NotebookDoc | null) {
    this.commitText();
    this.unsubDoc?.();
    this.doc = doc;
    this.caches.clear();
    this.hints.clear();
    this.sel = null; this.cropBox = null;
    this.hidden.clear();
    this.drafts = [];
    this.action = { kind: 'none' };
    if (doc) {
      this.unsubDoc = doc.on(() => this.onDocChange());
      this.resize();
      this.relayout();
      this.fitWidth(false);
      const lp = clamp(doc.meta.lastPage ?? 0, 0, doc.pages.length - 1);
      this.sy = this.tops[lp] - 12 / this.zoom;
      this.clampScroll();
    }
    this.updateSelBar();
    this.requestRender();
    this.emit();
  }

  private onDocChange() {
    if (!this.doc) return;
    this.relayout();
    if (this.sel) {
      const pg = this.doc.pages[this.sel.page];
      if (!pg) this.sel = null;
      else {
        const ids = new Set(pg.items.map((i) => i.id));
        for (const id of [...this.sel.ids]) if (!ids.has(id)) this.sel.ids.delete(id);
        if (!this.sel.ids.size) this.sel = null;
      }
    }
    this.updateSelBar();
    this.requestRender();
    this.emit();
  }

  private emit() { this.events.onState?.(); }

  get pages(): Page[] { return this.doc?.pages ?? []; }

  /** Ghi một trang đã sửa (hoàn tác được); rect: vùng thay đổi để vẽ lại nhanh */
  private applyPage(i: number, page: Page, rect?: Rect) {
    if (!this.doc) return;
    const old = this.doc.pages[i];
    if (rect) this.addHint(old, page, rect);
    this.doc.commitPage(i, page);
  }
  private addHint(old: Page, page: Page, rect: Rect) {
    const prev = this.hints.get(page.id);
    if (prev && prev.to === old) this.hints.set(page.id, { from: prev.from, to: page, rect: rectUnion(prev.rect, rect) });
    else this.hints.set(page.id, { from: old, to: page, rect });
  }

  // ================= Bố cục & khung nhìn =================
  private relayout() {
    const ps = this.pages;
    this.contentW = Math.max(400, ...ps.map((p) => p.width));
    let y = PAGE_GAP;
    this.tops = []; this.lefts = [];
    for (const p of ps) {
      this.tops.push(y);
      this.lefts.push((this.contentW - p.width) / 2);
      y += p.height + PAGE_GAP;
    }
    this.totalH = y;
    // bỏ bộ nhớ đệm của trang không còn
    const ids = new Set(ps.map((p) => p.id));
    for (const k of [...this.caches.keys()]) if (!ids.has(k)) this.caches.delete(k);
    this.clampScroll();
  }

  private resize() {
    const r = this.root.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return; // đang ẩn (màn hình thư viện)
    const wasHidden = this.vw < 50;
    this.vw = r.width; this.vh = r.height;
    this.dpr = Math.min(3, window.devicePixelRatio || 1);
    for (const c of [this.main, this.over]) {
      c.width = Math.round(this.vw * this.dpr);
      c.height = Math.round(this.vh * this.dpr);
      c.style.width = this.vw + 'px';
      c.style.height = this.vh + 'px';
    }
    if (wasHidden && this.doc) {
      const keep = this.currentPage;
      this.fitWidth(false);
      this.goToPage(keep);
    }
    this.clampScroll();
    this.requestRender();
  }

  private clampScroll() {
    const viewW = this.vw / this.zoom, viewH = this.vh / this.zoom;
    if (this.contentW <= viewW) this.sx = (this.contentW - viewW) / 2;
    else this.sx = clamp(this.sx, -40 / this.zoom, this.contentW - viewW + 40 / this.zoom);
    this.sy = clamp(this.sy, -viewH * 0.4, Math.max(0, this.totalH - viewH * 0.6));
  }

  fitWidth(render = true) {
    const z = clamp((this.vw - 24) / this.contentW, MIN_ZOOM, 2.2);
    this.setZoom(z, this.vw / 2, 0, render);
  }

  setZoom(z: number, cx = this.vw / 2, cy = this.vh / 2, render = true) {
    z = clamp(z, MIN_ZOOM, MAX_ZOOM);
    const wx = this.sx + cx / this.zoom, wy = this.sy + cy / this.zoom;
    this.zoom = z;
    this.sx = wx - cx / z; this.sy = wy - cy / z;
    this.clampScroll();
    this.zoomSettled = false;
    clearTimeout(this.settleTimer);
    this.settleTimer = window.setTimeout(() => { this.zoomSettled = true; this.requestRender(); }, 180);
    if (render) this.requestRender();
    this.emit();
  }
  zoomBy(f: number) { this.setZoom(this.zoom * f); }

  goToPage(i: number) {
    if (!this.pages.length) return;
    i = clamp(i, 0, this.pages.length - 1);
    this.sy = this.tops[i] - 12 / this.zoom;
    this.clampScroll();
    this.requestRender();
  }

  scrollBy(dx: number, dy: number) {
    this.sx += dx / this.zoom; this.sy += dy / this.zoom;
    this.clampScroll();
    this.requestRender();
  }

  private toWorld(cx: number, cy: number): Pt { return { x: this.sx + cx / this.zoom, y: this.sy + cy / this.zoom }; }
  private clientToLocal(e: { clientX: number; clientY: number }): Pt {
    const r = this.root.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  /** Trang tại điểm thế giới; nếu ở khe giữa hai trang chọn trang gần nhất */
  private pageAtWorld(w: Pt): number {
    const ps = this.pages;
    if (!ps.length) return -1;
    let best = 0, bd = Infinity;
    for (let i = 0; i < ps.length; i++) {
      const top = this.tops[i], bot = top + ps[i].height;
      const d = w.y < top ? top - w.y : w.y > bot ? w.y - bot : 0;
      if (d < bd) { bd = d; best = i; }
      if (d === 0) break;
    }
    return best;
  }
  private toPage(i: number, w: Pt): Pt { return { x: w.x - this.lefts[i], y: w.y - this.tops[i] }; }
  private pageToScreen(i: number, p: Pt): Pt {
    return { x: (this.lefts[i] + p.x - this.sx) * this.zoom, y: (this.tops[i] + p.y - this.sy) * this.zoom };
  }

  private visibleRange(): [number, number] {
    const ps = this.pages;
    const y0 = this.sy, y1 = this.sy + this.vh / this.zoom;
    let a = -1, b = -1;
    for (let i = 0; i < ps.length; i++) {
      if (this.tops[i] + ps[i].height >= y0 && this.tops[i] <= y1) { if (a < 0) a = i; b = i; }
    }
    return [a, b];
  }

  // ================= Vẽ =================
  requestRender(mainToo = true) {
    if (mainToo) this.needMain = true;
    this.orafPending = true;
  }
  invalidateAll(keepScale = false) {
    for (const c of this.caches.values()) c.page = null;
    if (!keepScale) this.hints.clear();
    this.requestRender();
  }

  private loop = () => {
    requestAnimationFrame(this.loop);
    const now = performance.now();
    const animating = this.drafts.length > 0 || this.laserPts.length > 0;
    if (this.inertia) this.stepInertia();
    if (!this.orafPending && !this.needMain && !animating) return;
    if (this.needMain) { this.drawMain(); this.needMain = false; }
    this.drawOverlay(now);
    this.orafPending = false;
  };

  private cacheFor(i: number): HTMLCanvasElement | null {
    const page = this.pages[i];
    const want = Math.min(this.zoom * this.dpr, MAX_CACHE_SCALE);
    const hiddenKey = this.hiddenPage === page.id ? [...this.hidden].join(',') : '';
    let c = this.caches.get(page.id);
    if (c && c.page === page && c.hiddenKey === hiddenKey && (Math.abs(c.scale - want) < 0.01 || !this.zoomSettled)) return c.canvas;
    if (c && c.hiddenKey === hiddenKey && c.page && c.page !== page && Math.abs(c.scale - want) < 0.01) {
      const hint = this.hints.get(page.id);
      if (hint && hint.from === c.page && hint.to === page) {
        this.paintCache(c, page, inflate(hint.rect, 3));
        c.page = page;
        this.hints.delete(page.id);
        return c.canvas;
      }
    }
    if (c && !this.zoomSettled && c.page === page && c.hiddenKey === hiddenKey) return c.canvas;
    // vẽ lại toàn trang
    const canvas = c?.canvas ?? document.createElement('canvas');
    const W = Math.max(1, Math.round(page.width * want)), H = Math.max(1, Math.round(page.height * want));
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    c = { canvas, scale: want, page, hiddenKey };
    this.caches.set(page.id, c);
    this.paintCache(c, page);
    this.hints.delete(page.id);
    return canvas;
  }

  private paintCache(c: Cache, page: Page, rect?: Rect) {
    const ctx = c.canvas.getContext('2d')!;
    ctx.setTransform(c.scale, 0, 0, c.scale, 0, 0);
    const hidden = this.hiddenPage === page.id ? this.hidden : undefined;
    if (rect) {
      // làm tròn ra điểm ảnh nguyên để không lộ đường viền
      const x0 = Math.floor(rect.x * c.scale) / c.scale, y0 = Math.floor(rect.y * c.scale) / c.scale;
      const x1 = Math.ceil((rect.x + rect.w) * c.scale) / c.scale, y1 = Math.ceil((rect.y + rect.h) * c.scale) / c.scale;
      renderPage(ctx, page, { pxWidth: page.width * c.scale, clip: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, hidden });
    } else renderPage(ctx, page, { pxWidth: page.width * c.scale, hidden });
  }

  private drawMain() {
    const ctx = this.mctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = '#dfe4ec';
    ctx.fillRect(0, 0, this.vw, this.vh);
    const [a, b] = this.visibleRange();
    if (a < 0) return;
    const keep = new Set<string>();
    for (let i = Math.max(0, a - 1); i <= Math.min(this.pages.length - 1, b + 1); i++) keep.add(this.pages[i].id);
    for (let i = a; i <= b; i++) {
      const p = this.pages[i];
      const x = (this.lefts[i] - this.sx) * this.zoom, y = (this.tops[i] - this.sy) * this.zoom;
      const w = p.width * this.zoom, hh = p.height * this.zoom;
      ctx.fillStyle = 'rgba(30,40,60,0.10)';
      ctx.fillRect(x + 2, y + 3, w, hh);
      const cv = this.cacheFor(i);
      if (cv) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(cv, x, y, w, hh);
      }
    }
    for (const k of [...this.caches.keys()]) if (!keep.has(k)) this.caches.delete(k);
    // trang hiện tại = trang ở giữa màn hình
    const mid = this.pageAtWorld(this.toWorld(this.vw / 2, this.vh / 2));
    if (mid !== this.currentPage && mid >= 0) {
      this.currentPage = mid;
      this.saveLastPage();
      this.emit();
    }
    if (this.editing) this.positionTextArea();
    this.positionSelBar();
  }

  private saveLastPageTimer = 0;
  private saveLastPage() {
    clearTimeout(this.saveLastPageTimer);
    this.saveLastPageTimer = window.setTimeout(() => {
      if (this.doc && this.doc.meta.lastPage !== this.currentPage) this.doc.updateMeta({ lastPage: this.currentPage });
    }, 1500);
  }

  private setPageTransform(ctx: CanvasRenderingContext2D, i: number) {
    const s = this.dpr * this.zoom;
    ctx.setTransform(s, 0, 0, s, this.dpr * (this.lefts[i] - this.sx) * this.zoom, this.dpr * (this.tops[i] - this.sy) * this.zoom);
  }

  private drawOverlay(now: number) {
    const ctx = this.octx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.over.width, this.over.height);
    const A = this.action;

    // bút nháp mờ dần
    if (this.drafts.length) {
      const total = this.settings.draftSeconds * 1000, hold = total * 0.55;
      this.drafts = this.drafts.filter((d) => now - d.t < total);
      for (const d of this.drafts) {
        const i = this.pages.findIndex((p) => p.id === d.pageId);
        if (i < 0) continue;
        const age = now - d.t;
        const alpha = age < hold ? 1 : 1 - (age - hold) / (total - hold);
        this.setPageTransform(ctx, i);
        drawStroke(ctx, d.stroke, Math.max(0, alpha));
      }
    }

    // nét đang vẽ
    if (A.kind === 'ink') {
      this.setPageTransform(ctx, A.page);
      drawStroke(ctx, A.stroke);
    }
    if (A.kind === 'compass') {
      this.setPageTransform(ctx, A.page);
      drawStroke(ctx, A.stroke);
    }

    // hình học: hình đang kéo (ẩn khỏi bộ nhớ đệm) + phần đang dựng
    if (this.hiddenPage) {
      const i = this.pages.findIndex((p) => p.id === this.hiddenPage);
      const pg = this.pages[i];
      const g = pg && getGeo(pg);
      if (g && this.hidden.has(g.id)) { this.setPageTransform(ctx, i); drawGeo(ctx, g, { pageW: pg.width, pageH: pg.height }); }
    }
    if (this.tools.tool === 'geo') {
      const [a0, b0] = this.visibleRange();
      for (let i = Math.max(0, a0); i <= b0; i++) { this.setPageTransform(ctx, i); this.geo.drawOverlay(ctx, i, this.pages[i]); }
    }

    // đồ dùng (thước, ê-ke…)
    if (this.insts.length) {
      ctx.save();
      const s = this.dpr * this.zoom;
      ctx.setTransform(s, 0, 0, s, -this.sx * s, -this.sy * s);
      for (const inst of this.insts) drawInst(ctx, inst, this.zoom);
      // số đo đang thao tác
      if (this.instReading && this.hover) {
        const w = this.toWorld(this.hover.x, this.hover.y);
        label(ctx, w.x, w.y - 30 / this.zoom, this.instReading, this.zoom);
      } else if (this.instReading && A.kind === 'inst') {
        label(ctx, A.inst.x, A.inst.y - 30 / this.zoom, this.instReading, this.zoom);
      }
      // thước đo độ: hiện số đo theo con trỏ
      const pro = this.insts.find((x) => x.kind === 'protractor');
      if (pro && this.hover && A.kind !== 'inst') {
        const w = this.toWorld(this.hover.x, this.hover.y);
        const deg = protractorReading(pro, w);
        if (deg !== null) {
          ctx.strokeStyle = 'rgba(214,40,40,0.7)'; ctx.lineWidth = 1 / this.zoom; ctx.setLineDash([4 / this.zoom, 3 / this.zoom]);
          ctx.beginPath(); ctx.moveTo(pro.x, pro.y); ctx.lineTo(w.x, w.y); ctx.stroke(); ctx.setLineDash([]);
          label(ctx, w.x, w.y - 22 / this.zoom, `${String(deg).replace('.', ',')}°`, this.zoom);
        }
      }
      ctx.restore();
    }

    // vùng chọn đang kéo
    if (A.kind === 'transform') {
      this.setPageTransform(ctx, A.page);
      for (const it of A.preview) {
        if (it.type === 'stroke' && it.tool === 'highlighter') drawStroke(ctx, it);
      }
      for (const it of A.preview) if (!(it.type === 'stroke' && it.tool === 'highlighter')) drawItem(ctx, it);
    }

    // khung chọn
    if (this.sel && !this.editing) {
      const b = A.kind === 'transform' ? this.boundsOf(A.preview) : this.selectionBounds();
      if (b) {
        this.setPageTransform(ctx, this.sel.page);
        const z = this.zoom;
        if (this.cropBox) this.drawCropUI(ctx, z);
        else {
          ctx.save();
          ctx.strokeStyle = '#2f7cf6';
          ctx.lineWidth = 1.4 / z;
          ctx.setLineDash([6 / z, 4 / z]);
          ctx.strokeRect(b.x, b.y, b.w, b.h);
          ctx.setLineDash([]);
          ctx.fillStyle = '#fff';
          for (const c of this.cornerPts(b)) {
            ctx.beginPath(); ctx.arc(c.x, c.y, 7 / z, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          }
          const single = this.singleSelected();
          if (single?.type === 'image') {
            const r = this.rotateHandle(b);
            ctx.beginPath(); ctx.moveTo(b.x + b.w / 2, b.y); ctx.lineTo(r.x, r.y); ctx.stroke();
            ctx.beginPath(); ctx.arc(r.x, r.y, 7 / z, 0, Math.PI * 2); ctx.fillStyle = '#2f7cf6'; ctx.fill();
          }
          ctx.restore();
        }
      }
    }

    // đường lasso
    if (A.kind === 'lasso' && A.pts.length > 1) {
      this.setPageTransform(ctx, A.page);
      ctx.save();
      ctx.strokeStyle = '#2f7cf6';
      ctx.fillStyle = 'rgba(47,124,246,0.07)';
      ctx.lineWidth = 1.5 / this.zoom;
      ctx.setLineDash([5 / this.zoom, 4 / this.zoom]);
      ctx.beginPath();
      A.pts.forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.restore();
    }

    // chèn khoảng trống
    if (A.kind === 'space') {
      const p = this.pages[A.page];
      this.setPageTransform(ctx, A.page);
      const d = A.y - A.y0;
      ctx.save();
      ctx.fillStyle = d >= 0 ? 'rgba(47,124,246,0.13)' : 'rgba(214,40,40,0.13)';
      ctx.fillRect(0, Math.min(A.y0, A.y), p.width, Math.abs(d));
      ctx.strokeStyle = d >= 0 ? '#2f7cf6' : '#d62828';
      ctx.lineWidth = 2 / this.zoom;
      ctx.setLineDash([8 / this.zoom, 5 / this.zoom]);
      ctx.beginPath(); ctx.moveTo(0, A.y0); ctx.lineTo(p.width, A.y0); ctx.moveTo(0, A.y); ctx.lineTo(p.width, A.y); ctx.stroke();
      ctx.restore();
    }

    // bút laser
    if (this.laserPts.length) {
      this.laserPts = this.laserPts.filter((p) => now - p.t < 650);
      ctx.save();
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (let k = 1; k < this.laserPts.length; k++) {
        const a = this.laserPts[k - 1], b2 = this.laserPts[k];
        if (b2.t - a.t > 120) continue;
        const al = 1 - (now - b2.t) / 650;
        const pa = { x: (a.x - this.sx) * this.zoom, y: (a.y - this.sy) * this.zoom }, pb = { x: (b2.x - this.sx) * this.zoom, y: (b2.y - this.sy) * this.zoom };
        ctx.strokeStyle = `rgba(255,40,40,${0.25 * al})`; ctx.lineWidth = 12;
        ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
        ctx.strokeStyle = `rgba(255,60,60,${0.95 * al})`; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
      }
      ctx.restore();
    }
    const tool = this.effectiveTool();
    if (this.hover && (tool === 'laser' || tool === 'eraser')) {
      ctx.save();
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      if (tool === 'laser') {
        ctx.fillStyle = 'rgba(255,40,40,0.25)';
        ctx.beginPath(); ctx.arc(this.hover.x, this.hover.y, 11, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ff2a2a';
        ctx.beginPath(); ctx.arc(this.hover.x, this.hover.y, 4.5, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.strokeStyle = 'rgba(40,50,70,0.75)'; ctx.lineWidth = 1.2; ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.beginPath(); ctx.arc(this.hover.x, this.hover.y, ERASER_PX[this.tools.sizeIdx.eraser] ?? 15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      ctx.restore();
    }
  }

  // ================= Đầu vào =================
  private bindInput() {
    const el = this.root;
    el.addEventListener('pointerdown', this.onDown);
    el.addEventListener('pointermove', this.onMove);
    el.addEventListener('pointerup', this.onUp);
    el.addEventListener('pointercancel', this.onCancel);
    el.addEventListener('pointerleave', (e) => { if (!this.pointers.has(e.pointerId)) { this.hover = null; this.requestRender(false); } });
    el.addEventListener('lostpointercapture', (e) => { if (this.pointers.has(e.pointerId)) this.onCancel(e); });
    el.addEventListener('wheel', this.onWheel, { passive: false });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('dblclick', (e) => {
      const one = this.singleSelected();
      if (this.tools.tool === 'lasso' && one?.type === 'image' && one.meta?.solid) { this.events.onEditImage?.(one); return; }
      if (this.tools.tool !== 'lasso' && this.tools.tool !== 'text') return;
      const w = this.toWorld(...(Object.values(this.clientToLocal(e)) as [number, number]));
      const i = this.pageAtWorld(w);
      if (i < 0) return;
      const p = this.toPage(i, w);
      const ti = this.hitText(i, p);
      if (ti) this.startTextEdit(i, ti, false);
    });
    // Ngăn trình duyệt cuộn/thu phóng trang bằng cử chỉ (Safari)
    el.addEventListener('gesturestart', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => { if (e.code === 'Space' && !this.isTyping(e)) { this.spaceKey = true; } });
    window.addEventListener('keyup', (e) => { if (e.code === 'Space') this.spaceKey = false; });
  }
  private isTyping(e: Event) {
    const tg = e.target as HTMLElement | null;
    return !!tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.tagName === 'SELECT' || tg.isContentEditable);
  }

  /** Ngón tay có được dùng để viết không */
  private fingerDraws(): boolean {
    if (this.settings.input === 'touch') return true;
    if (this.settings.input === 'pen') return false;
    return !this.seenPen;
  }

  effectiveTool(): ToolId { return this.overrideEraser ? 'eraser' : this.tools.tool; }

  private onDown = (e: PointerEvent) => {
    if (e.target === this.textArea || this.selBar.contains(e.target as Node)) return;
    const local = this.clientToLocal(e);
    if (this.editing) { this.commitText(); if (this.tools.tool === 'text') { /* chạm ra ngoài: chỉ kết thúc gõ */ this.root.focus(); return; } }
    if (document.activeElement !== this.root) this.root.focus({ preventScroll: true });
    this.inertia = 0;
    if (e.pointerType === 'pen') { this.seenPen = true; this.penActiveUntil = performance.now() + 400; }
    // chống chạm lòng bàn tay khi đang viết bằng bút
    if (e.pointerType === 'touch' && (this.action.kind === 'ink' || this.action.kind === 'erase') && this.actionPointer >= 0 && this.pointers.get(this.actionPointer)?.type === 'pen') return;
    if (e.pointerType === 'touch' && performance.now() < this.penActiveUntil && !this.fingerDraws()) {/* vẫn cho cuộn */}
    this.pointers.set(e.pointerId, { x: local.x, y: local.y, type: e.pointerType });
    try { this.root.setPointerCapture(e.pointerId); } catch { /* bỏ qua */ }

    const touches = [...this.pointers.values()].filter((p) => p.type === 'touch');
    if (e.pointerType === 'touch' && touches.length >= 2) {
      // hai ngón: thu phóng; huỷ thao tác một ngón đang dở
      this.cancelAction(true);
      const [p1, p2] = touches;
      const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
      const w = this.toWorld(mid.x, mid.y);
      this.action = { kind: 'pinch', d0: Math.max(10, Math.hypot(p1.x - p2.x, p1.y - p2.y)), z0: this.zoom, wx: w.x, wy: w.y };
      this.actionPointer = -1;
      return;
    }
    if (this.action.kind !== 'none') return; // đã có thao tác khác đang chạy

    const tool = this.tools.tool;
    const panRequested = (e.pointerType === 'mouse' && (e.button === 1 || (e.button === 0 && this.spaceKey))) ||
      tool === 'hand' || (e.pointerType === 'touch' && !this.fingerDraws());
    if (panRequested) {
      this.action = { kind: 'pan', lastX: local.x, lastY: local.y, vx: 0, vy: 0, lastT: performance.now() };
      this.actionPointer = e.pointerId;
      return;
    }
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    // đầu tẩy của bút hoặc nút bên thân bút → tẩy tạm thời
    this.overrideEraser = e.pointerType === 'pen' && (e.button === 5 || (e.buttons & 32) !== 0 || (e.buttons & 2) !== 0);
    this.actionPointer = e.pointerId;
    this.beginToolAction(e, local);
  };

  private onMove = (e: PointerEvent) => {
    const local = this.clientToLocal(e);
    const ptr = this.pointers.get(e.pointerId);
    if (!ptr) {
      // di chuột / bút lơ lửng
      if (e.pointerType !== 'touch') {
        this.hover = { x: local.x, y: local.y, type: e.pointerType };
        if (this.tools.tool === 'laser' || this.tools.tool === 'eraser' || this.insts.some((s) => s.kind === 'protractor')) this.requestRender(false);
        if (this.tools.tool === 'geo' && this.pages.length) { const w = this.toWorld(local.x, local.y); const i = this.pageAtWorld(w); this.geo.move(i, this.toPage(i, w)); this.requestRender(false); }
      }
      return;
    }
    ptr.x = local.x; ptr.y = local.y;
    if (e.pointerType !== 'touch') this.hover = { x: local.x, y: local.y, type: e.pointerType };
    if (e.pointerType === 'pen') this.penActiveUntil = performance.now() + 400;
    const A = this.action;
    if (A.kind === 'pinch') {
      const touches = [...this.pointers.values()].filter((p) => p.type === 'touch');
      if (touches.length < 2) return;
      const [p1, p2] = touches;
      const d = Math.hypot(p1.x - p2.x, p1.y - p2.y);
      const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
      const z = clamp((A.z0 * d) / A.d0, MIN_ZOOM, MAX_ZOOM);
      this.zoom = z;
      this.sx = A.wx - mid.x / z; this.sy = A.wy - mid.y / z;
      this.clampScroll();
      this.zoomSettled = false;
      clearTimeout(this.settleTimer);
      this.settleTimer = window.setTimeout(() => { this.zoomSettled = true; this.requestRender(); }, 180);
      this.requestRender();
      this.emit();
      return;
    }
    if (e.pointerId !== this.actionPointer) return;
    if (A.kind === 'pan') {
      const now = performance.now();
      const dx = local.x - A.lastX, dy = local.y - A.lastY;
      const dt = Math.max(1, now - A.lastT);
      A.vx = A.vx * 0.6 + (dx / dt) * 0.4; A.vy = A.vy * 0.6 + (dy / dt) * 0.4;
      A.lastX = local.x; A.lastY = local.y; A.lastT = now;
      this.scrollBy(-dx, -dy);
      return;
    }
    const evs = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
    const list = evs.length ? evs : [e];
    for (const ce of list) this.moveToolAction(ce, this.clientToLocal(ce));
    this.requestRender(false);
  };

  private onUp = (e: PointerEvent) => {
    const had = this.pointers.delete(e.pointerId);
    if (!had) return;
    const A = this.action;
    if (A.kind === 'pinch') {
      if (![...this.pointers.values()].some((p) => p.type === 'touch')) this.action = { kind: 'none' };
      else if ([...this.pointers.values()].filter((p) => p.type === 'touch').length < 2) this.action = { kind: 'none' };
      return;
    }
    if (e.pointerId !== this.actionPointer) return;
    if (A.kind === 'pan') {
      if (e.pointerType === 'touch' && performance.now() - A.lastT < 60 && Math.hypot(A.vx, A.vy) > 0.15) { this.inertiaV = { x: A.vx, y: A.vy }; this.inertia = performance.now(); }
      this.action = { kind: 'none' };
      this.actionPointer = -1;
      return;
    }
    this.endToolAction(e, this.clientToLocal(e));
    this.action = { kind: 'none' };
    this.actionPointer = -1;
    this.overrideEraser = false;
    if (e.pointerType === 'touch') this.hover = null;
    this.requestRender(false);
  };

  private onCancel = (e: PointerEvent) => {
    if (!this.pointers.delete(e.pointerId)) return;
    if (e.pointerId === this.actionPointer) {
      // bút: vẫn giữ nét; ngón tay: bỏ (thường là chạm nhầm lòng bàn tay)
      if (this.action.kind === 'ink' && e.pointerType === 'pen') this.endToolAction(e, this.clientToLocal(e));
      else this.cancelAction(false);
      this.action = { kind: 'none' };
      this.actionPointer = -1;
      this.overrideEraser = false;
    }
    if (this.action.kind === 'pinch' && [...this.pointers.values()].filter((p) => p.type === 'touch').length < 2) this.action = { kind: 'none' };
    this.requestRender(false);
  };

  private inertiaV = { x: 0, y: 0 };
  private stepInertia() {
    const v = this.inertiaV;
    v.x *= 0.94; v.y *= 0.94;
    if (Math.hypot(v.x, v.y) < 0.02) { this.inertia = 0; return; }
    this.scrollBy(-v.x * 16, -v.y * 16);
  }

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? this.vh : 1;
    if (e.ctrlKey || e.metaKey) {
      const l = this.clientToLocal(e);
      this.setZoom(this.zoom * Math.exp(-e.deltaY * k * 0.0022), l.x, l.y);
    } else if (e.shiftKey && !e.deltaX) this.scrollBy(e.deltaY * k, 0);
    else this.scrollBy(e.deltaX * k, e.deltaY * k);
  };

  /** Huỷ thao tác đang dở. keepInk: nếu là nét dài thì vẫn giữ */
  private cancelAction(keepInk: boolean) {
    const A = this.action;
    if (A.kind === 'ink') {
      clearTimeout(A.holdTimer);
      const long = performance.now() - A.startT > 250 && A.stroke.points.length > 6;
      if (keepInk && long && A.pointerType !== 'touch') this.finishInk(A);
    } else if (A.kind === 'erase') {
      // giữ phần đã tẩy
      this.doc?.commitFrom(A.before);
    } else if (A.kind === 'transform') {
      this.hidden.clear(); this.hiddenPage = '';
    }
    this.action = { kind: 'none' };
    this.actionPointer = -1;
    this.requestRender();
  }

  // ================= Công cụ =================
  private beginToolAction(e: PointerEvent, local: Pt) {
    const tool = this.effectiveTool();
    const w = this.toWorld(local.x, local.y);
    const i = this.pageAtWorld(w);
    if (i < 0) return;
    const p = this.toPage(i, w);
    if (tool !== 'lasso' && this.sel) this.clearSelection();
    if (tool !== 'hand' && this.beginInstrument(e, w, i, tool)) { this.requestRender(false); return; }

    switch (tool) {
      case 'geo': {
        this.action = { kind: 'geo', page: i };
        this.geo.down(i, p);
        break;
      }
      case 'pen': case 'highlighter': case 'dashed': case 'draft': {
        this.beginInk(e, local, i, p, tool);
        break;
      }
      case 'eraser': {
        if (!this.doc) return;
        this.action = { kind: 'erase', before: this.doc.pages, last: null, mode: this.tools.eraserMode };
        this.eraseTo(local);
        break;
      }
      case 'laser': {
        this.action = { kind: 'laser' };
        this.laserPts.push({ x: w.x, y: w.y, t: performance.now() });
        break;
      }
      case 'lasso': {
        // chạm vào tay nắm / trong khung chọn → biến đổi
        if (this.sel && this.sel.page === i) {
          if (this.cropBox) {
            const hd = this.cropHandleAt(p);
            if (hd >= 0) { this.action = { kind: 'crop', page: i, handle: hd, start: p, orig: structuredClone(this.cropBox) }; return; }
            return;
          }
          const b = this.selectionBounds();
          if (b) {
            const tol = 14 / this.zoom;
            const single = this.singleSelected();
            if (single?.type === 'image') {
              const r = this.rotateHandle(b);
              if (Math.hypot(r.x - p.x, r.y - p.y) < tol) { this.startTransform(i, 'rotate', p); return; }
            }
            const corners = this.cornerPts(b);
            for (let k = 0; k < 4; k++) if (Math.hypot(corners[k].x - p.x, corners[k].y - p.y) < tol) { this.startTransform(i, 'scale', p, k); return; }
            if (p.x >= b.x - tol / 2 && p.x <= b.x + b.w + tol / 2 && p.y >= b.y - tol / 2 && p.y <= b.y + b.h + tol / 2) { this.startTransform(i, 'move', p); return; }
          }
        }
        this.clearSelection();
        this.action = { kind: 'lasso', page: i, pts: [p] };
        break;
      }
      case 'text': {
        this.action = { kind: 'textTap', page: i, p, start: local };
        break;
      }
      case 'space': {
        this.action = { kind: 'space', page: i, y0: clamp(p.y, 0, this.pages[i].height), y: clamp(p.y, 0, this.pages[i].height) };
        break;
      }
      default: break;
    }
    this.requestRender(false);
  }

  private moveToolAction(e: PointerEvent, local: Pt) {
    const A = this.action;
    const w = this.toWorld(local.x, local.y);
    switch (A.kind) {
      case 'geo': this.geo.move(A.page, this.toPage(A.page, w)); break;
      case 'inst': this.moveInstrument(A, w); break;
      case 'compass': this.moveCompass(A, w); break;
      case 'ink': {
        const p = this.toPage(A.page, w);
        if (A.snap) { this.snapInk(A, p); return; }
        if (A.mode === 'line' && A.lineStart) {
          const end = snapLine(A.lineStart, p);
          A.stroke = { ...A.stroke, points: [[A.lineStart.x, A.lineStart.y, 0.5], [end.x, end.y, 0.5]] };
          return;
        }
        if (A.mode === 'shape') return;
        this.addInkPoint(A, e, p);
        if (Math.hypot(local.x - A.anchor.x, local.y - A.anchor.y) > 3.5) { A.anchor = local; this.armHold(A); }
        break;
      }
      case 'erase': this.eraseTo(local); break;
      case 'laser': this.laserPts.push({ x: w.x, y: w.y, t: performance.now() }); break;
      case 'lasso': {
        const p = this.toPage(A.page, w);
        const last = A.pts[A.pts.length - 1];
        if (Math.hypot(p.x - last.x, p.y - last.y) > 2 / this.zoom) A.pts.push(p);
        break;
      }
      case 'transform': this.updateTransform(A, this.toPage(A.page, w)); break;
      case 'crop': this.updateCrop(A, this.toPage(A.page, w)); break;
      case 'space': A.y = clamp(this.toPage(A.page, w).y, 0, this.pages[A.page].height); break;
      default: break;
    }
  }

  private endToolAction(e: PointerEvent, local: Pt) {
    const A = this.action;
    switch (A.kind) {
      case 'ink': {
        clearTimeout(A.holdTimer);
        this.instReading = '';
        if (A.mode === 'free' && !A.snap) {
          const w = this.toWorld(local.x, local.y);
          this.addInkPoint(A, e, this.toPage(A.page, w), true);
        }
        this.finishInk(A);
        break;
      }
      case 'erase': this.doc?.commitFrom(A.before); break;
      case 'geo': { const w = this.toWorld(local.x, local.y); void this.geo.up(A.page, this.toPage(A.page, w)); break; }
      case 'inst': this.instReading = ''; break;
      case 'compass': {
        if (Math.abs(A.sweep) > 0.02 && A.stroke.points.length > 1) {
          const page = this.pages[A.page];
          this.applyPage(A.page, { ...page, items: [...page.items, A.stroke] }, itemBounds(A.stroke));
        }
        this.instReading = '';
        break;
      }
      case 'lasso': this.finishLasso(A.page, A.pts); break;
      case 'transform': this.finishTransform(A); break;
      case 'crop': break;
      case 'space': this.finishSpace(A.page, A.y0, A.y); break;
      case 'textTap': {
        if (Math.hypot(local.x - A.start.x, local.y - A.start.y) > 10) break;
        const ti = this.hitText(A.page, A.p);
        if (ti) this.startTextEdit(A.page, ti, false);
        else this.createText(A.page, A.p);
        break;
      }
      default: break;
    }
  }

  // ---------- Mực ----------
  private inkStyle(tool: ToolId): { color: string; size: number; tool: 'pen' | 'highlighter' | 'dashed'; nib?: NibKind } {
    const key = (tool === 'highlighter' || tool === 'dashed' || tool === 'draft' ? tool : 'pen') as 'pen' | 'highlighter' | 'dashed' | 'draft';
    const color = this.tools.colors[key][this.tools.colorIdx[key]] ?? '#000';
    const size = this.tools.width?.[key] ?? (key === 'highlighter' ? HIGHLIGHTER_SIZES : PEN_SIZES)[this.tools.sizeIdx[key]] ?? 2.5;
    const nib = key === 'pen' || key === 'draft' ? this.tools.nib?.[key] : undefined;
    return { color, size, tool: key === 'draft' ? 'pen' : key, nib };
  }

  private beginInk(e: PointerEvent, local: Pt, i: number, p: Pt, tool: ToolId, snap?: Snap) {
    const st = this.inkStyle(tool);
    const stroke: Stroke = { type: 'stroke', id: uid(), tool: st.tool, color: st.color, size: st.size, points: [], ...(st.nib && st.nib !== 'fountain' ? { nib: st.nib } : {}) };
    const sm = new InkSmoother(tool === 'highlighter' ? Math.min(1, (this.settings.smoothing ?? 0.5) + 0.2) : (this.settings.smoothing ?? 0.5));
    const A: Action = { kind: 'ink', page: i, tool, stroke, smoother: sm, holdTimer: 0, anchor: local, mode: 'free', startT: performance.now(), pointerType: e.pointerType, snap };
    this.action = A;
    if (snap) { this.snapInk(A, p); return; }
    this.addInkPoint(A, e, p);
    this.armHold(A);
  }

  /** Kẻ bám theo cạnh thước / đường parabol */
  private snapInk(A: Extract<Action, { kind: 'ink' }>, p: Pt) {
    const S = A.snap!;
    const off = { x: this.lefts[A.page], y: this.tops[A.page] };
    if (S.type === 'edge') {
      const a = projectEdge(S.a, S.b, S.start), b = projectEdge(S.a, S.b, p);
      A.stroke = { ...A.stroke, geom: true, points: [[a.x, a.y, 0.5], [b.x, b.y, 0.5]] };
      this.instReading = `${(Math.hypot(b.x - a.x, b.y - a.y) / CM).toFixed(1).replace('.', ',')} cm`;
    } else {
      const lw = toLocal(S.inst, { x: p.x + off.x, y: p.y + off.y });
      const pts = parabolaPath(S.inst, S.x0, lw.x).map((q) => [q.x - off.x, q.y - off.y, 0.5] as [number, number, number]);
      A.stroke = { ...A.stroke, geom: true, points: pts };
    }
  }

  // ---------- Đồ dùng ----------
  hasInstrument(kind: InstKind) { return this.insts.some((s) => s.kind === kind); }
  toggleInstrument(kind: InstKind) {
    const k = this.insts.findIndex((s) => s.kind === kind);
    if (k >= 0) this.insts.splice(k, 1);
    else this.insts.push(defaultInst(kind, this.toWorld(this.vw / 2, this.vh / 2)));
    this.requestRender(false);
    this.emit();
  }

  private beginInstrument(e: PointerEvent, w: Pt, i: number, tool: ToolId): boolean {
    if (!this.insts.length) return false;
    const tol = 12 / this.zoom;
    const ink = tool === 'pen' || tool === 'highlighter' || tool === 'dashed' || tool === 'draft';
    for (let k = this.insts.length - 1; k >= 0; k--) {
      const s = this.insts[k];
      const h = hitInst(s, w, tol, ink);
      if (!h) continue;
      this.insts.splice(k, 1); this.insts.push(s);
      const off = { x: this.lefts[i], y: this.tops[i] };
      const p = { x: w.x - off.x, y: w.y - off.y };
      const local = { x: (w.x - this.sx) * this.zoom, y: (w.y - this.sy) * this.zoom };
      if (h.part === 'edge') {
        const a = { x: h.a.x - off.x, y: h.a.y - off.y }, b = { x: h.b.x - off.x, y: h.b.y - off.y };
        this.beginInk(e, local, i, p, tool, { type: 'edge', a, b, start: p });
        return true;
      }
      if (h.part === 'curve') {
        this.beginInk(e, local, i, p, tool, { type: 'curve', inst: s, x0: toLocal(s, w).x });
        return true;
      }
      if (h.part === 'tip') {
        const pi = this.pageAtWorld({ x: s.x, y: s.y });
        const st = this.inkStyle(ink ? tool : 'pen');
        const a0 = s.pen ?? 0;
        const tip = compassTip(s);
        const o = { x: this.lefts[pi], y: this.tops[pi] };
        const stroke: Stroke = { type: 'stroke', id: uid(), tool: st.tool === 'highlighter' ? 'pen' : st.tool, color: st.color, size: st.size, geom: true, points: [[tip.x - o.x, tip.y - o.y, 0.5]] };
        this.action = { kind: 'compass', inst: s, page: pi, stroke, last: a0, sweep: 0 };
        return true;
      }
      const mode = h.part === 'rotate' ? 'rotate' : h.part === 'knob' ? 'knob' : h.part === 'width' ? 'width' : 'move';
      this.action = { kind: 'inst', inst: s, mode, start: w, orig: { ...s } };
      return true;
    }
    return false;
  }

  private moveInstrument(A: Extract<Action, { kind: 'inst' }>, w: Pt) {
    const s = A.inst, o = A.orig;
    if (A.mode === 'move') { s.x = o.x + w.x - A.start.x; s.y = o.y + w.y - A.start.y; }
    else if (A.mode === 'rotate') {
      let ang = o.ang + Math.atan2(w.y - o.y, w.x - o.x) - Math.atan2(A.start.y - o.y, A.start.x - o.x);
      const deg = (ang * 180) / Math.PI;
      const snap = Math.round(deg / 15) * 15;
      if (Math.abs(deg - snap) < 1.5) ang = (snap * Math.PI) / 180;
      s.ang = ang;
      let shown = Math.round(((-ang * 180) / Math.PI) * 10) / 10;
      shown = ((shown % 360) + 360) % 360;
      this.instReading = `${String(shown).replace('.', ',')}°`;
    } else if (A.mode === 'knob') {
      s.r = Math.max(0.3 * CM, Math.hypot(w.x - s.x, w.y - s.y));
      s.pen = Math.atan2(w.y - s.y, w.x - s.x);
      this.instReading = `r = ${(s.r / CM).toFixed(1).replace('.', ',')} cm`;
    } else if (A.mode === 'width') {
      const p = toLocal(o, w);
      s.r = Math.max(1 * CM, Math.min(12 * CM, Math.abs(p.x)));
      if (p.y < -2) s.k = Math.max(0.0008, Math.min(0.2, -p.y / (p.x * p.x || 1)));
    }
    this.requestRender(false);
  }

  private moveCompass(A: Extract<Action, { kind: 'compass' }>, w: Pt) {
    const s = A.inst, r = s.r ?? 4 * CM;
    const ang = Math.atan2(w.y - s.y, w.x - s.x);
    let d = ang - A.last;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    if (Math.abs(A.sweep + d) > 2 * Math.PI + 0.05) d = Math.sign(d) * Math.max(0, 2 * Math.PI + 0.05 - Math.abs(A.sweep));
    const o = { x: this.lefts[A.page], y: this.tops[A.page] };
    const steps = Math.max(1, Math.ceil(Math.abs(d) / (Math.PI / 90)));
    const pts = A.stroke.points.slice();
    for (let k = 1; k <= steps; k++) {
      const a = A.last + (d * k) / steps;
      pts.push([s.x + r * Math.cos(a) - o.x, s.y + r * Math.sin(a) - o.y, 0.5]);
    }
    A.last += d; A.sweep += d;
    s.pen = A.last;
    A.stroke = { ...A.stroke, points: pts };
    this.instReading = `${Math.round(Math.abs(A.sweep) * 180 / Math.PI)}°`;
    this.requestRender(false);
  }

  private addInkPoint(A: Extract<Action, { kind: 'ink' }>, e: PointerEvent, p: Pt, force = false) {
    let pr = 0.5;
    if (e.pointerType === 'pen') pr = e.pressure > 0 ? e.pressure : (A.stroke.points.length ? A.stroke.points[A.stroke.points.length - 1][2] : 0.4);
    const q = A.smoother.push(p.x, p.y, pr, e.timeStamp || performance.now());
    // thêm điểm tại chỗ (không chép lại cả mảng mỗi lần) — nét dài vẫn vẽ mượt, không giật
    if (q) { A.stroke.points.push([q[0], q[1], q[2]]); A.stroke = { ...A.stroke }; }
    else if (force && A.stroke.points.length) {
      // điểm cuối thật (để nét kết thúc đúng chỗ nhấc bút)
      const last = A.stroke.points[A.stroke.points.length - 1];
      if (Math.hypot(last[0] - p.x, last[1] - p.y) > 0.2) { A.stroke.points.push([p.x, p.y, last[2]]); A.stroke = { ...A.stroke }; }
    }
  }

  private armHold(A: Extract<Action, { kind: 'ink' }>) {
    clearTimeout(A.holdTimer);
    if (!this.settings.holdShape || A.mode !== 'free') return;
    A.holdTimer = window.setTimeout(() => this.onHold(A), this.settings.holdMs);
  }

  private onHold(A: Extract<Action, { kind: 'ink' }>) {
    if (this.action !== A || A.mode !== 'free') return;
    const pts = A.stroke.points.map((q) => ({ x: q[0], y: q[1] }));
    if (pts.length < 4) return;
    let L = 0;
    for (let k = 1; k < pts.length; k++) L += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y);
    if (L < 14) return;
    if (isClosedStroke(pts)) {
      const sh = recognizeClosed(pts);
      if (!sh) return;
      const { points, closed } = shapeToPoints(sh);
      A.stroke = { ...A.stroke, points, closed, geom: true };
      A.mode = 'shape';
    } else {
      const a = pts[0], b = snapLine(a, pts[pts.length - 1]);
      A.lineStart = a;
      A.stroke = { ...A.stroke, points: [[a.x, a.y, 0.5], [b.x, b.y, 0.5]], geom: true, closed: false };
      A.mode = 'line';
    }
    try { navigator.vibrate?.(12); } catch { /* bỏ qua */ }
    this.requestRender(false);
  }

  private finishInk(A: Extract<Action, { kind: 'ink' }>) {
    let s = A.stroke;
    if (!s.points.length) return;
    // ổn định nét sau khi nhấc bút (chỉ nét tự do; nét thẳng / hình đã nắn giữ nguyên)
    if (A.mode === 'free' && !s.geom && s.points.length >= 5) s = { ...s, points: stabilize(s.points, this.settings.smoothing ?? 0.5) };
    if (s.points.length === 1) {
      // chấm: nhân đôi điểm để vẽ thành chấm tròn
      const q = s.points[0];
      s = { ...s, points: [q, [q[0] + 0.01, q[1] + 0.01, q[2]]] };
    }
    if (A.tool === 'draft') {
      this.drafts.push({ pageId: this.pages[A.page].id, stroke: s, t: performance.now() });
      return;
    }
    const page = this.pages[A.page];
    if (!page) return;
    this.applyPage(A.page, { ...page, items: [...page.items, s] }, itemBounds(s));
  }

  // ---------- Tẩy ----------
  private eraseTo(local: Pt) {
    const A = this.action;
    if (A.kind !== 'erase' || !this.doc) return;
    const w = this.toWorld(local.x, local.y);
    const i = this.pageAtWorld(w);
    const p = this.toPage(i, w);
    const r = (ERASER_PX[this.tools.sizeIdx.eraser] ?? 15) / this.zoom;
    const from = A.last && A.last.page === i ? A.last : { page: i, x: p.x, y: p.y };
    A.last = { page: i, x: p.x, y: p.y };
    const page = this.doc.pages[i];
    let changed = false;
    let dirty: Rect | null = null;
    const items: Item[] = [];
    for (const it of page.items) {
      if (it.type !== 'stroke') { items.push(it); continue; }
      if (A.mode === 'stroke') {
        if (strokeHit(it, from.x, from.y, p.x, p.y, r)) { changed = true; dirty = rectUnion(dirty, itemBounds(it)); continue; }
        items.push(it);
      } else {
        const res = eraseFromStroke(it, from.x, from.y, p.x, p.y, r);
        if (res === null) { items.push(it); continue; }
        changed = true;
        dirty = rectUnion(dirty, itemBounds(it));
        items.push(...res);
      }
    }
    if (!changed) return;
    const np: Page = { ...page, items };
    if (dirty) this.addHint(page, np, dirty);
    const pages = this.doc.pages.slice();
    pages[i] = np;
    this.doc.replaceSilently(pages);
    this.requestRender();
  }

  // ---------- Chọn vùng ----------
  private finishLasso(i: number, pts: Pt[]) {
    const page = this.pages[i];
    if (!page) return;
    let L = 0;
    for (let k = 1; k < pts.length; k++) L += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y);
    const ids = new Set<string>();
    if (L < 8 / this.zoom || pts.length < 3) {
      // chạm: chọn đối tượng trên cùng dưới điểm chạm
      const hit = this.hitItem(i, pts[0]);
      if (hit) ids.add(hit.id);
    } else {
      for (const it of page.items) {
        if (it.type === 'geo') continue;
        if (it.type === 'stroke') {
          let inside = 0;
          const step = Math.max(1, Math.floor(it.points.length / 40));
          let n = 0;
          for (let k = 0; k < it.points.length; k += step) { n++; if (pointInPolygon(it.points[k][0], it.points[k][1], pts)) inside++; }
          if (n && inside / n >= 0.6) ids.add(it.id);
        } else {
          const b = itemBounds(it);
          if (pointInPolygon(b.x + b.w / 2, b.y + b.h / 2, pts)) ids.add(it.id);
        }
      }
    }
    this.sel = ids.size ? { page: i, ids } : null;
    this.updateSelBar();
    this.emit();
  }

  private hitItem(i: number, p: Pt): Item | null {
    const page = this.pages[i];
    const tol = 8 / this.zoom;
    for (let k = page.items.length - 1; k >= 0; k--) {
      const it = page.items[k];
      if (it.type === 'geo') continue;
      if (it.type === 'stroke') {
        if (strokeHit(it, p.x, p.y, p.x, p.y, tol)) return it;
      } else if (it.type === 'image') {
        if (pointInPolygon(p.x, p.y, imageCorners(it))) return it;
      } else {
        const b = itemBounds(it);
        if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) return it;
      }
    }
    return null;
  }
  private hitText(i: number, p: Pt): TextItem | null {
    const page = this.pages[i];
    for (let k = page.items.length - 1; k >= 0; k--) {
      const it = page.items[k];
      if (it.type !== 'text') continue;
      const b = itemBounds(it);
      if (p.x >= b.x - 4 && p.x <= b.x + b.w + 4 && p.y >= b.y - 4 && p.y <= b.y + b.h + 4) return it;
    }
    return null;
  }

  selectedItems(): Item[] {
    if (!this.sel) return [];
    const page = this.pages[this.sel.page];
    return page ? page.items.filter((it) => this.sel!.ids.has(it.id)) : [];
  }
  singleSelected(): Item | null {
    const s = this.selectedItems();
    return s.length === 1 ? s[0] : null;
  }
  private boundsOf(items: Item[]): Rect | null {
    let r: Rect | null = null;
    for (const it of items) r = rectUnion(r, itemBounds(it));
    return r;
  }
  private selectionBounds(): Rect | null { return this.boundsOf(this.selectedItems()); }
  private cornerPts(b: Rect): Pt[] {
    return [{ x: b.x, y: b.y }, { x: b.x + b.w, y: b.y }, { x: b.x + b.w, y: b.y + b.h }, { x: b.x, y: b.y + b.h }];
  }
  private rotateHandle(b: Rect): Pt { return { x: b.x + b.w / 2, y: b.y - 28 / this.zoom }; }

  clearSelection() {
    if (this.cropBox) this.cropBox = null;
    if (!this.sel) return;
    this.sel = null;
    this.updateSelBar();
    this.requestRender(false);
    this.emit();
  }

  selectAll() {
    if (!this.pages.length) return;
    const i = this.currentPage;
    const ids = new Set(this.pages[i].items.map((x) => x.id));
    this.sel = ids.size ? { page: i, ids } : null;
    if (this.tools.tool !== 'lasso') this.events.onRequestTool?.('lasso');
    this.updateSelBar();
    this.requestRender(false);
    this.emit();
  }

  private startTransform(i: number, mode: 'move' | 'scale' | 'rotate', p: Pt, corner?: number) {
    const orig = this.selectedItems();
    const bounds = this.boundsOf(orig);
    if (!bounds) return;
    this.hidden = new Set(orig.map((x) => x.id));
    this.hiddenPage = this.pages[i].id;
    this.action = { kind: 'transform', page: i, mode, start: p, orig, preview: orig, bounds, corner, moved: false };
    this.selBar.style.display = 'none';
    this.requestRender();
  }

  private updateTransform(A: Extract<Action, { kind: 'transform' }>, p: Pt) {
    const dx = p.x - A.start.x, dy = p.y - A.start.y;
    if (Math.hypot(dx, dy) > 1.5 / this.zoom) A.moved = true;
    if (A.mode === 'move') A.preview = A.orig.map((it) => translateItem(it, dx, dy));
    else if (A.mode === 'scale' && A.corner !== undefined) {
      const cs = this.cornerPts(A.bounds);
      const anchor = cs[(A.corner + 2) % 4], c = cs[A.corner];
      const vx = c.x - anchor.x, vy = c.y - anchor.y;
      const l2 = vx * vx + vy * vy || 1;
      const s = clamp(((p.x - anchor.x) * vx + (p.y - anchor.y) * vy) / l2, 0.05, 20);
      A.preview = A.orig.map((it) => scaleItem(it, anchor.x, anchor.y, s, s));
    } else if (A.mode === 'rotate') {
      const im = A.orig[0] as ImageItem;
      const cx = im.x + im.w / 2, cy = im.y + im.h / 2;
      let ang = im.rotation + ((Math.atan2(p.y - cy, p.x - cx) - Math.atan2(A.start.y - cy, A.start.x - cx)) * 180) / Math.PI;
      const snap = Math.round(ang / 15) * 15;
      if (Math.abs(ang - snap) < 4) ang = snap;
      A.preview = [{ ...im, rotation: ((ang % 360) + 360) % 360 }];
    }
  }

  private finishTransform(A: Extract<Action, { kind: 'transform' }>) {
    this.hidden.clear();
    this.hiddenPage = '';
    if (A.moved) {
      const page = this.pages[A.page];
      const map = new Map(A.preview.map((it) => [it.id, it]));
      const items = page.items.map((it) => map.get(it.id) ?? it);
      this.applyPage(A.page, { ...page, items });
    } else {
      // chạm vào khung chọn mà không kéo: nếu chạm trúng chữ thì sửa
      const single = this.singleSelected();
      if (single?.type === 'text' && A.mode === 'move') { /* nhấn đúp mới sửa để tránh nhầm */ }
    }
    this.invalidatePage(A.page);
    this.updateSelBar();
  }

  private invalidatePage(i: number) {
    const p = this.pages[i];
    if (!p) return;
    const c = this.caches.get(p.id);
    if (c) c.page = null;
    this.requestRender();
  }

  /** Thay các đối tượng đang chọn bằng hàm f (hoàn tác được) */
  private mapSelected(f: (it: Item) => Item | null) {
    if (!this.sel) return;
    const page = this.pages[this.sel.page];
    const items: Item[] = [];
    let dirty: Rect | null = null;
    for (const it of page.items) {
      if (!this.sel.ids.has(it.id)) { items.push(it); continue; }
      const n = f(it);
      dirty = rectUnion(dirty, itemBounds(it));
      if (n) { items.push(n); dirty = rectUnion(dirty, itemBounds(n)); }
    }
    this.applyPage(this.sel.page, { ...page, items }, dirty ?? undefined);
  }

  deleteSelection() {
    if (!this.sel) return;
    this.mapSelected(() => null);
    this.sel = null;
    this.cropBox = null;
    this.updateSelBar();
    this.emit();
  }
  /** Chép vùng chọn: vào bộ nhớ của sổ (dán lại giữ nguyên nét/hình) và ra bộ nhớ tạm hệ thống dạng ảnh PNG (dán vào Word) */
  copySelection(system = true): Promise<boolean> {
    const items = this.selectedItems();
    this.clipboard = items.map((it) => structuredClone(it));
    if (!system || !items.length || !this.sel) return Promise.resolve(false);
    const r = this.renderItemsCanvas(items, this.pages[this.sel.page]);
    if (!r) return Promise.resolve(false);
    return copyPngToSystem(canvasToPng(r.canvas, 96 * r.k), { w: r.canvas.width, h: r.canvas.height });
  }

  /** Vẽ các đối tượng ra canvas nền trắng, độ phân giải theo ảnh gốc (tối thiểu ×2) */
  renderItemsCanvas(items: Item[], page?: Page): { canvas: HTMLCanvasElement; k: number } | null {
    const b = this.boundsOf(items);
    if (!b || b.w <= 0 || b.h <= 0) return null;
    const onlyImage = items.length === 1 && items[0].type === 'image';
    const pad = onlyImage ? 0 : 6;
    let k = 2;
    for (const it of items) if (it.type === 'image') {
      const bmp = getImage(it.blobId);
      if (bmp) { const c = it.crop; k = Math.max(k, (bmp.width * (c ? 1 - c.l - c.r : 1)) / Math.max(1, it.w)); }
    }
    const W = b.w + 2 * pad, H = b.h + 2 * pad;
    k = Math.min(k, 4, 5000 / W, 5000 / H);
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(W * k)); c.height = Math.max(1, Math.round(H * k));
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.setTransform(k, 0, 0, k, (pad - b.x) * k, (pad - b.y) * k);
    for (const it of items) drawItem(ctx, it, page);
    return { canvas: c, k };
  }
  cutSelection() { void this.copySelection(); this.deleteSelection(); }
  hasClipboard() { return this.clipboard.length > 0; }
  paste() {
    if (!this.clipboard.length || !this.pages.length) return;
    const i = this.sel?.page ?? this.currentPage;
    const page = this.pages[i];
    const off = this.sel ? 18 : 0;
    let items = this.clipboard.map((it) => ({ ...structuredClone(it), id: uid() }) as Item);
    if (!this.sel) {
      // dán vào giữa màn hình
      const b = this.boundsOf(items)!;
      const c = this.toPage(i, this.toWorld(this.vw / 2, this.vh / 2));
      items = items.map((it) => translateItem(it, c.x - (b.x + b.w / 2), c.y - (b.y + b.h / 2)));
    } else items = items.map((it) => translateItem(it, off, off));
    this.applyPage(i, { ...page, items: [...page.items, ...items] }, this.boundsOf(items) ?? undefined);
    this.clipboard = items.map((it) => structuredClone(it));
    this.sel = { page: i, ids: new Set(items.map((x) => x.id)) };
    if (this.tools.tool !== 'lasso') this.events.onRequestTool?.('lasso');
    this.updateSelBar();
    this.emit();
  }
  duplicateSelection() { void this.copySelection(false); this.paste(); }

  recolorSelection(color: string) {
    this.mapSelected((it) => (it.type === 'stroke' || it.type === 'text') ? { ...it, color } : it);
  }
  orderSelection(front: boolean) {
    if (!this.sel) return;
    const page = this.pages[this.sel.page];
    const sel = page.items.filter((it) => this.sel!.ids.has(it.id));
    const rest = page.items.filter((it) => !this.sel!.ids.has(it.id));
    this.applyPage(this.sel.page, { ...page, items: front ? [...rest, ...sel] : [...sel, ...rest] }, this.boundsOf(sel) ?? undefined);
  }
  rotateSelection90() {
    this.mapSelected((it) => it.type === 'image' ? { ...it, rotation: (it.rotation + 90) % 360 } : it);
  }

  /** Căn dòng chữ viết tay (vùng chọn hoặc cả trang) */
  alignLines() {
    if (!this.pages.length) return;
    const i = this.sel?.page ?? this.currentPage;
    const page = this.pages[i];
    const pool = (this.sel ? page.items.filter((it) => this.sel!.ids.has(it.id)) : page.items).filter((it): it is Stroke => it.type === 'stroke');
    const shifts = computeLineAlign(pool, ruleInfo(page));
    if (!shifts.size) { toast(t('nothingToAlign')); return; }
    let dirty: Rect | null = null;
    const items = page.items.map((it) => {
      const d = shifts.get(it.id);
      if (d === undefined || it.type !== 'stroke') return it;
      const n = translateItem(it, 0, d);
      dirty = rectUnion(rectUnion(dirty, itemBounds(it)), itemBounds(n));
      return n;
    });
    this.applyPage(i, { ...page, items }, dirty ?? undefined);
    toast(t('aligned', shifts.size));
  }

  // ---------- Cắt xén ----------
  canCrop(): boolean {
    const s = this.singleSelected();
    return !!s && (s.type === 'image' || s.type === 'text');
  }
  isCropping() { return !!this.cropBox; }

  startCrop() {
    const it = this.singleSelected();
    if (!it || it.type === 'stroke' || it.type === 'geo' || !this.sel) return;
    if (it.type === 'image') {
      const c = it.crop ?? { l: 0, t: 0, r: 0, b: 0 };
      const fw = it.w / Math.max(0.01, 1 - c.l - c.r), fh = it.h / Math.max(0.01, 1 - c.t - c.b);
      const full = { x: -it.w / 2 - c.l * fw, y: -it.h / 2 - c.t * fh, w: fw, h: fh };
      this.cropBox = { id: it.id, full, crop: { x: -it.w / 2, y: -it.h / 2, w: it.w, h: it.h } };
    } else {
      const L = layoutTextItem(it);
      const c = it.crop ?? { l: 0, t: 0, r: 0, b: 0 };
      this.cropBox = { id: it.id, full: { x: it.x, y: it.y, w: it.w, h: L.h }, crop: { x: it.x + c.l, y: it.y + c.t, w: it.w - c.l - c.r, h: L.h - c.t - c.b } };
    }
    this.hidden = new Set([it.id]);
    this.hiddenPage = this.pages[this.sel.page].id;
    this.updateSelBar();
    this.requestRender();
  }

  /** Đổi điểm trang sang hệ cục bộ của đối tượng đang cắt (ảnh xoay quanh tâm) */
  private cropLocal(p: Pt): Pt {
    const it = this.singleSelected();
    if (it?.type !== 'image') return p;
    const cx = it.x + it.w / 2, cy = it.y + it.h / 2;
    const a = (-it.rotation * Math.PI) / 180;
    const dx = p.x - cx, dy = p.y - cy;
    return { x: dx * Math.cos(a) - dy * Math.sin(a), y: dx * Math.sin(a) + dy * Math.cos(a) };
  }
  private cropHandles(r: Rect): Pt[] {
    return [
      { x: r.x, y: r.y }, { x: r.x + r.w / 2, y: r.y }, { x: r.x + r.w, y: r.y }, { x: r.x + r.w, y: r.y + r.h / 2 },
      { x: r.x + r.w, y: r.y + r.h }, { x: r.x + r.w / 2, y: r.y + r.h }, { x: r.x, y: r.y + r.h }, { x: r.x, y: r.y + r.h / 2 },
    ];
  }
  private cropHandleAt(p: Pt): number {
    if (!this.cropBox) return -1;
    const q = this.cropLocal(p);
    const hs = this.cropHandles(this.cropBox.crop);
    const tol = 16 / this.zoom;
    let best = -1, bd = tol;
    hs.forEach((c, k) => { const d = Math.hypot(c.x - q.x, c.y - q.y); if (d < bd) { bd = d; best = k; } });
    if (best < 0) {
      const r = this.cropBox.crop;
      if (q.x > r.x && q.x < r.x + r.w && q.y > r.y && q.y < r.y + r.h) return 8; // kéo cả khung
    }
    return best;
  }
  private updateCrop(A: Extract<Action, { kind: 'crop' }>, p: Pt) {
    if (!this.cropBox) return;
    const q = this.cropLocal(p), s = this.cropLocal(A.start);
    const dx = q.x - s.x, dy = q.y - s.y;
    const F = A.orig.full;
    let { x: x0, y: y0 } = A.orig.crop;
    let x1 = x0 + A.orig.crop.w, y1 = y0 + A.orig.crop.h;
    const hd = A.handle, min = 12;
    if (hd === 8) {
      const w = x1 - x0, hh = y1 - y0;
      x0 = clamp(x0 + dx, F.x, F.x + F.w - w); y0 = clamp(y0 + dy, F.y, F.y + F.h - hh);
      x1 = x0 + w; y1 = y0 + hh;
    } else {
      if (hd === 0 || hd === 7 || hd === 6) x0 = clamp(x0 + dx, F.x, x1 - min);
      if (hd === 2 || hd === 3 || hd === 4) x1 = clamp(x1 + dx, x0 + min, F.x + F.w);
      if (hd === 0 || hd === 1 || hd === 2) y0 = clamp(y0 + dy, F.y, y1 - min);
      if (hd === 4 || hd === 5 || hd === 6) y1 = clamp(y1 + dy, y0 + min, F.y + F.h);
    }
    this.cropBox = { ...this.cropBox, crop: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } };
  }

  private drawCropUI(ctx: CanvasRenderingContext2D, z: number) {
    const cb = this.cropBox!;
    const it = this.singleSelected();
    if (!it) return;
    ctx.save();
    if (it.type === 'image') {
      ctx.translate(it.x + it.w / 2, it.y + it.h / 2);
      ctx.rotate((it.rotation * Math.PI) / 180);
      // toàn ảnh (mờ) + phần giữ lại (rõ)
      const full = { ...it, x: cb.full.x, y: cb.full.y, w: cb.full.w, h: cb.full.h, rotation: 0, crop: undefined };
      ctx.globalAlpha = 0.35; drawItem(ctx, full); ctx.globalAlpha = 1;
      ctx.save(); ctx.beginPath(); ctx.rect(cb.crop.x, cb.crop.y, cb.crop.w, cb.crop.h); ctx.clip(); drawItem(ctx, full); ctx.restore();
    } else if (it.type === 'text') {
      const full = { ...it, crop: undefined };
      ctx.globalAlpha = 0.35; drawItem(ctx, full); ctx.globalAlpha = 1;
      ctx.save(); ctx.beginPath(); ctx.rect(cb.crop.x, cb.crop.y, cb.crop.w, cb.crop.h); ctx.clip(); drawItem(ctx, full); ctx.restore();
      ctx.strokeStyle = 'rgba(47,124,246,0.4)'; ctx.lineWidth = 1 / z; ctx.setLineDash([4 / z, 3 / z]);
      ctx.strokeRect(cb.full.x, cb.full.y, cb.full.w, cb.full.h); ctx.setLineDash([]);
    }
    ctx.strokeStyle = '#2f7cf6'; ctx.lineWidth = 2 / z;
    ctx.strokeRect(cb.crop.x, cb.crop.y, cb.crop.w, cb.crop.h);
    ctx.fillStyle = '#2f7cf6';
    const hs = this.cropHandles(cb.crop);
    hs.forEach((c, k) => {
      const L = 9 / z, T = 4 / z;
      if (k % 2 === 0) ctx.fillRect(c.x - T / 2 - (k === 2 || k === 4 ? L - T : 0), c.y - T / 2 - (k === 4 || k === 6 ? L - T : 0), L, L);
      else ctx.fillRect(c.x - (k === 1 || k === 5 ? L : T) / 2, c.y - (k === 3 || k === 7 ? L : T) / 2, k === 1 || k === 5 ? L * 2 : T, k === 3 || k === 7 ? L * 2 : T);
    });
    ctx.restore();
  }

  finishCrop() {
    const cb = this.cropBox;
    const it = this.singleSelected();
    this.cropBox = null;
    this.hidden.clear(); this.hiddenPage = '';
    if (!cb || !it || it.id !== cb.id) { this.updateSelBar(); this.requestRender(); return; }
    const F = cb.full, C = cb.crop;
    this.mapSelected((x) => {
      if (x.type === 'image') {
        const crop: Crop = { l: (C.x - F.x) / F.w, t: (C.y - F.y) / F.h, r: (F.x + F.w - C.x - C.w) / F.w, b: (F.y + F.h - C.y - C.h) / F.h };
        const a = (x.rotation * Math.PI) / 180;
        const lcx = C.x + C.w / 2, lcy = C.y + C.h / 2;
        const cx = x.x + x.w / 2 + lcx * Math.cos(a) - lcy * Math.sin(a), cy = x.y + x.h / 2 + lcx * Math.sin(a) + lcy * Math.cos(a);
        return { ...x, crop, w: C.w, h: C.h, x: cx - C.w / 2, y: cy - C.h / 2 };
      }
      if (x.type === 'text') {
        const crop: Crop = { l: C.x - F.x, t: C.y - F.y, r: F.x + F.w - C.x - C.w, b: F.y + F.h - C.y - C.h };
        const none = crop.l < 0.5 && crop.t < 0.5 && crop.r < 0.5 && crop.b < 0.5;
        return { ...x, crop: none ? undefined : crop };
      }
      return x;
    });
    if (this.sel) this.invalidatePage(this.sel.page);
    this.updateSelBar();
  }

  // ---------- Chèn khoảng trống ----------
  private finishSpace(i: number, y0: number, y1: number) {
    if (!this.doc) return;
    const d = y1 - y0;
    if (d > 4) {
      this.doc.commit(insertSpace(this.doc.pages, i, y0, d));
    } else if (d < -4) {
      const page = this.pages[i];
      const top = y1, bot = y0;
      const blocked = page.items.some((it) => { const b = itemBounds(it); return b.y < bot - 0.5 && b.y + b.h > top + 0.5 && b.y < y0 - 0.5; });
      if (blocked) { toast(t('spaceNotEmpty')); return; }
      const items = page.items.map((it) => itemBounds(it).y >= y0 - 0.5 ? translateItem(it, 0, d) : it);
      this.applyPage(i, { ...page, items });
    }
  }

  /** Chèn một đoạn chữ có sẵn (vd kết quả máy tính) vào giữa vùng đang xem */
  insertText(text: string) {
    if (!this.doc || !this.pages.length) return;
    const i = this.currentPage;
    const page = this.pages[i];
    const fs = this.tools.fontSize;
    const lines = text.split('\n');
    const w = Math.min(page.width - 48, Math.max(120, Math.max(...lines.map((l) => l.length)) * fs * 0.58 + 24));
    const c = this.toPage(i, this.toWorld(this.vw / 2, this.vh / 2));
    const x = clamp(c.x - w / 2, 24, Math.max(24, page.width - w - 24)), y = clamp(c.y, 24, Math.max(24, page.height - fs * lines.length * 1.4 - 24));
    const item: TextItem = { type: 'text', id: uid(), x, y, w, text, font: this.tools.font, fontSize: fs, color: this.tools.colors.pen[this.tools.colorIdx.pen] ?? '#000' };
    this.applyPage(i, { ...page, items: [...page.items, item] }, itemBounds(item));
    this.sel = { page: i, ids: new Set([item.id]) };
    this.events.onRequestTool?.('lasso');
    this.updateSelBar();
    this.emit();
  }

  // ---------- Chữ ----------
  private createText(i: number, p: Pt) {
    const page = this.pages[i];
    const w = Math.min(420, Math.max(120, page.width - p.x - 24));
    const item: TextItem = {
      type: 'text', id: uid(), x: p.x, y: p.y - this.tools.fontSize * 0.7, w, text: '',
      font: this.tools.font, fontSize: this.tools.fontSize, color: this.tools.colors.pen[this.tools.colorIdx.pen] ?? '#000',
      bold: this.tools.bold, italic: this.tools.italic,
    };
    this.startTextEdit(i, item, true);
  }

  startTextEdit(i: number, item: TextItem, isNew: boolean) {
    this.clearSelection();
    this.editing = { page: i, item, isNew };
    this.hidden = new Set([item.id]);
    this.hiddenPage = this.pages[i].id;
    const ta = this.textArea;
    ta.value = item.text;
    ta.style.display = 'block';
    this.positionTextArea();
    this.autoSizeTextArea();
    ta.focus({ preventScroll: true });
    if (!isNew) ta.select();
    setTimeout(() => { if (this.editing && document.activeElement !== ta) ta.focus({ preventScroll: true }); }, 0);
    this.requestRender();
    this.emit();
  }
  isEditingText() { return !!this.editing; }
  editingItem() { return this.editing?.item ?? null; }

  /** Đổi kiểu chữ cho khối đang gõ hoặc khối chữ đang chọn */
  applyTextStyle(patch: Partial<Pick<TextItem, 'font' | 'fontSize' | 'bold' | 'italic' | 'color'>>) {
    if (this.editing) {
      this.editing.item = { ...this.editing.item, ...patch };
      this.positionTextArea();
      this.autoSizeTextArea();
      return;
    }
    if (this.sel && this.selectedItems().some((x) => x.type === 'text')) this.mapSelected((it) => it.type === 'text' ? { ...it, ...patch } : it);
  }

  private positionTextArea() {
    if (!this.editing) return;
    const { page, item } = this.editing;
    const s = this.pageToScreen(page, { x: item.x, y: item.y });
    const ta = this.textArea;
    const z = this.zoom;
    ta.style.left = s.x + 'px';
    ta.style.top = s.y + 'px';
    ta.style.width = item.w * z + 'px';
    ta.style.font = fontCss({ ...item, fontSize: item.fontSize * z });
    ta.style.lineHeight = String(LINE_H);
    ta.style.color = item.color;
    ta.style.padding = `${2 * z}px ${2 * z}px`;
  }
  private autoSizeTextArea() {
    const ta = this.textArea;
    ta.style.height = 'auto';
    ta.style.height = Math.max(ta.scrollHeight, (this.editing?.item.fontSize ?? 20) * this.zoom * 1.5) + 'px';
  }

  commitText() {
    const E = this.editing;
    if (!E) return;
    this.editing = null;
    const ta = this.textArea;
    const text = ta.value.replace(/\s+$/, '');
    ta.style.display = 'none';
    ta.blur();
    this.hidden.clear(); this.hiddenPage = '';
    const page = this.pages[E.page];
    if (page) {
      const exists = page.items.some((x) => x.id === E.item.id);
      if (!text) {
        if (exists) this.applyPage(E.page, { ...page, items: page.items.filter((x) => x.id !== E.item.id) });
      } else {
        const item: TextItem = { ...E.item, text };
        if (exists) this.applyPage(E.page, { ...page, items: page.items.map((x) => (x.id === item.id ? item : x)) });
        else this.applyPage(E.page, { ...page, items: [...page.items, item] });
      }
      this.invalidatePage(E.page);
    }
    this.emit();
  }

  // ---------- Ảnh ----------
  async insertImage(file: Blob, meta?: ImageItem['meta']) {
    if (!this.doc || !this.pages.length) return;
    let bmp: ImageBitmap | HTMLImageElement;
    try { bmp = await loadBitmap(file); } catch { toast(t('imageError')); return; }
    // thu nhỏ ảnh quá lớn để tiết kiệm bộ nhớ
    const MAX = 2400;
    let blob: Blob = file;
    let iw = bmp.width, ih = bmp.height;
    if (Math.max(iw, ih) > MAX || file.size > 3_000_000) {
      const k = Math.min(1, MAX / Math.max(iw, ih));
      const c = document.createElement('canvas');
      c.width = Math.round(iw * k); c.height = Math.round(ih * k);
      const cx = c.getContext('2d')!;
      cx.drawImage(bmp, 0, 0, c.width, c.height);
      const png = file.type === 'image/png';
      blob = await new Promise<Blob>((res) => c.toBlob((b) => res(b ?? file), png ? 'image/png' : 'image/jpeg', 0.9));
      if (png && blob.size > 4_000_000) blob = await new Promise<Blob>((res) => c.toBlob((b) => res(b ?? file), 'image/jpeg', 0.9));
      iw = c.width; ih = c.height;
      bmp = await loadBitmap(blob);
    }
    const blobId = await storeBlob(blob);
    putImageCache(blobId, bmp);
    const i = this.currentPage;
    const page = this.pages[i];
    const maxW = page.width * 0.6, maxH = page.height * 0.45;
    const k = Math.min(1, maxW / iw, maxH / ih);
    const w = iw * k, hh = ih * k;
    const c = this.toPage(i, this.toWorld(this.vw / 2, this.vh / 2));
    const x = clamp(c.x - w / 2, 0, Math.max(0, page.width - w)), y = clamp(c.y - hh / 2, 0, Math.max(0, page.height - hh));
    const item: ImageItem = { type: 'image', id: uid(), blobId, x, y, w, h: hh, rotation: 0, ...(meta ? { meta } : {}) };
    this.applyPage(i, { ...page, items: [...page.items, item] }, itemBounds(item));
    this.sel = { page: i, ids: new Set([item.id]) };
    this.events.onRequestTool?.('lasso');
    this.updateSelBar();
    this.emit();
  }

  /** Thay ảnh (vd. hình không gian vừa sửa): giữ tâm, góc xoay và tỉ lệ hiển thị theo điểm ảnh */
  async replaceImage(id: string, file: Blob, meta?: ImageItem['meta']) {
    const i = this.pages.findIndex((p) => p.items.some((x) => x.id === id));
    if (i < 0) { await this.insertImage(file, meta); return; }
    const page = this.pages[i];
    const old = page.items.find((x) => x.id === id) as ImageItem;
    let bmp: ImageBitmap | HTMLImageElement;
    try { bmp = await loadBitmap(file); } catch { toast(t('imageError')); return; }
    const oldBmp = getImage(old.blobId);
    const k = oldBmp && oldBmp.width ? old.w / (oldBmp.width * (old.crop ? Math.max(0.01, 1 - old.crop.l - old.crop.r) : 1)) : old.w / bmp.width;
    const blobId = await storeBlob(file);
    putImageCache(blobId, bmp);
    const w = bmp.width * k, hh = bmp.height * k;
    const cx = old.x + old.w / 2, cy = old.y + old.h / 2;
    const item: ImageItem = { ...old, blobId, x: cx - w / 2, y: cy - hh / 2, w, h: hh, crop: undefined, meta };
    delete item.crop;
    this.applyPage(i, { ...page, items: page.items.map((x) => (x.id === id ? item : x)) }, itemBounds(item));
    this.sel = { page: i, ids: new Set([item.id]) };
    this.updateSelBar();
    this.emit();
  }

  // ---------- Hoàn tác ----------
  undo() { this.commitText(); this.cropBox = null; this.hidden.clear(); this.hiddenPage = ''; this.doc?.undo(); this.sel = null; this.updateSelBar(); }
  redo() { this.commitText(); this.cropBox = null; this.doc?.redo(); this.sel = null; this.updateSelBar(); }

  setTool(tool: ToolId) {
    if (tool !== 'lasso') { if (this.cropBox) this.finishCrop(); this.clearSelection(); }
    if (tool !== 'text') this.commitText();
    if (tool !== 'geo') { this.geo.reset(); this.geo.selected = null; this.geo.hover = null; }
    this.tools.tool = tool;
    this.root.dataset.tool = tool;
    this.refreshCursor();
    this.requestRender(false);
  }

  /** Con trỏ chuột hình cây bút (đầu ngòi đúng vị trí viết), màu theo màu mực đang chọn */
  refreshCursor() {
    const tool = this.tools.tool;
    const key = tool === 'highlighter' || tool === 'dashed' || tool === 'draft' || tool === 'pen' ? tool : null;
    if (!key) { this.root.style.cursor = ''; return; }
    const color = this.tools.colors[key][this.tools.colorIdx[key]] ?? '#000';
    this.root.style.cursor = penCursor(key === 'pen' ? (this.tools.nib?.pen ?? 'fountain') : key === 'draft' ? 'pencil' : key, color);
  }

  // ---------- Thanh công cụ của vùng chọn ----------
  private updateSelBar() {
    const bar = this.selBar;
    bar.textContent = '';
    if (!this.sel || this.editing || !this.selectedItems().length) { bar.style.display = 'none'; return; }
    const items = this.selectedItems();
    const btn = (ic: Parameters<typeof icon>[0], title: string, run: () => void, cls = '') =>
      h('button', { class: 'sb-btn ' + cls, title, 'aria-label': title, type: 'button', onclick: (e: Event) => { e.stopPropagation(); run(); } }, icon(ic));
    if (this.cropBox) {
      bar.append(h('button', { class: 'sb-text primary', type: 'button', onclick: () => this.finishCrop() }, icon('check'), t('cropDone')));
    } else {
      bar.append(btn('trash', t('delete'), () => this.deleteSelection(), 'danger'));
      bar.append(btn('copy', t('copy') + ' (Ctrl+C — dán được vào Word)', () => { void this.copySelection().then((ok) => toast(ok ? 'Đã chép — dán được vào Word (Ctrl+V)' : t('copy') + ' ✓', 1500)); }));
      bar.append(btn('cut', t('cut'), () => this.cutSelection()));
      bar.append(btn('duplicate', t('duplicate'), () => this.duplicateSelection()));
      if (items.some((x) => x.type === 'stroke' || x.type === 'text')) {
        const sw = h('div', { class: 'sb-colors' });
        for (const c of PRESET_COLORS) sw.append(h('button', { class: 'sb-sw', title: t('color'), style: `background:${c}`, type: 'button', onclick: () => this.recolorSelection(c) }));
        bar.append(sw);
      }
      if (items.some((x) => x.type === 'stroke')) bar.append(btn('align', t('alignLines'), () => this.alignLines()));
      if (this.canCrop()) bar.append(btn('crop', t('crop'), () => this.startCrop()));
      const single = this.singleSelected();
      if (single?.type === 'image' && single.meta?.solid) bar.append(btn('cube', 'Sửa hình không gian', () => this.events.onEditImage?.(single), 'sb-edit-solid'));
      if (single?.type === 'image') bar.append(btn('rotate', t('rotate'), () => this.rotateSelection90()));
      if (single?.type === 'text') bar.append(btn('text', t('editText'), () => this.startTextEdit(this.sel!.page, single, false)));
      bar.append(btn('front', t('toFront'), () => this.orderSelection(true)));
      bar.append(btn('back', t('toBack'), () => this.orderSelection(false)));
    }
    bar.style.display = 'flex';
    this.positionSelBar();
  }

  private positionSelBar() {
    if (!this.sel || this.selBar.style.display === 'none') return;
    const b = this.cropBox ? null : this.selectionBounds();
    const i = this.sel.page;
    let top: Pt, bottom: Pt;
    if (b) { top = this.pageToScreen(i, { x: b.x + b.w / 2, y: b.y }); bottom = this.pageToScreen(i, { x: b.x + b.w / 2, y: b.y + b.h }); }
    else {
      const it = this.singleSelected();
      const bb = it ? itemBounds(it) : { x: 0, y: 0, w: 0, h: 0 };
      top = this.pageToScreen(i, { x: bb.x + bb.w / 2, y: bb.y }); bottom = this.pageToScreen(i, { x: bb.x + bb.w / 2, y: bb.y + bb.h });
    }
    const bw = this.selBar.offsetWidth || 300, bh = this.selBar.offsetHeight || 44;
    let y = top.y - bh - 44;
    if (y < 6) y = bottom.y + 18;
    if (y > this.vh - bh - 6) y = Math.max(6, this.vh - bh - 6);
    const x = clamp(top.x - bw / 2, 6, Math.max(6, this.vw - bw - 6));
    this.selBar.style.transform = `translate(${x}px, ${y}px)`;
  }

  /** Trang (để xuất / thumbnail) */
  getPage(i: number) { return this.pages[i]; }
  pageCount() { return this.pages.length; }
}


/** Con trỏ SVG 32×32: thân bút nghiêng, đầu ngòi ở góc dưới trái (điểm nóng 2,30) */
export function penCursor(kind: string, color: string): string {
  const c = color.replace('#', '%23');
  const body = '<path d="M9 23 25 7a3 3 0 0 1 4 4L13 27z" fill="white" stroke="%23222" stroke-width="1.4" stroke-linejoin="round"/>';
  let tip: string;
  switch (kind) {
    case 'highlighter': tip = '<path d="M9 23l4 4-3 3-6-2-1-2z" fill="' + c + '" stroke="%23222" stroke-width="1.2" stroke-linejoin="round"/>'; break;
    case 'felt': tip = '<path d="M9 23l4 4-6 4-4-4z" fill="' + c + '" stroke="%23222" stroke-width="1.1"/>'; break;
    case 'pencil': tip = '<path d="M9 23l4 4-11 3z" fill="%23f1d3a2" stroke="%23222" stroke-width="1.1" stroke-linejoin="round"/><path d="M2 30l3.6-1-2.6-2.6z" fill="' + c + '"/>'; break;
    case 'fine': tip = '<path d="M9 23l4 4-6 2z" fill="%23d8dde6" stroke="%23222" stroke-width="1.1" stroke-linejoin="round"/><path d="M7 29L2 30.2" stroke="' + c + '" stroke-width="1.6" stroke-linecap="round"/>'; break;
    case 'brush': tip = '<path d="M9 23l4 4-8 3.5-3-1z" fill="' + c + '" stroke="%23222" stroke-width="1.1" stroke-linejoin="round"/>'; break;
    case 'dashed': tip = '<path d="M9 23l4 4-11 3z" fill="' + c + '" stroke="%23222" stroke-width="1.1" stroke-linejoin="round"/><path d="M25 7l4 4" stroke="' + c + '" stroke-width="3"/>'; break;
    default: tip = '<path d="M9 23l4 4-11 3z" fill="' + c + '" stroke="%23222" stroke-width="1.1" stroke-linejoin="round"/>';
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">${body}${tip}</svg>`;
  return `url("data:image/svg+xml;utf8,${svg.replace(/"/g, "'").replace(/</g, '%3C').replace(/>/g, '%3E')}") 2 30, crosshair`;
}
