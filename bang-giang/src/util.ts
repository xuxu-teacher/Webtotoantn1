import type { Pt, Item, Stroke, TextItem, ImageItem } from './types';
import { geoBounds, transformGeo } from './geo/model';

export function uid(): string {
  const a = new Uint8Array(9);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => (b % 36).toString(36)).join('') + Date.now().toString(36).slice(-4);
}

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by);

export interface Rect { x: number; y: number; w: number; h: number }

export const rectUnion = (a: Rect | null, b: Rect): Rect => {
  if (!a) return { ...b };
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
};
export const rectsOverlap = (a: Rect, b: Rect) =>
  a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h;
export const inflate = (r: Rect, d: number): Rect => ({ x: r.x - d, y: r.y - d, w: r.w + 2 * d, h: r.h + 2 * d });
export const ptInRect = (p: Pt, r: Rect) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

/** Khoảng cách từ điểm P tới đoạn AB */
export function distToSeg(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
  t = clamp(t, 0, 1);
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Khoảng cách nhỏ nhất giữa hai đoạn thẳng */
export function segSegDist(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number): number {
  if (segsIntersect(ax, ay, bx, by, cx, cy, dx, dy)) return 0;
  return Math.min(
    distToSeg(ax, ay, cx, cy, dx, dy), distToSeg(bx, by, cx, cy, dx, dy),
    distToSeg(cx, cy, ax, ay, bx, by), distToSeg(dx, dy, ax, ay, bx, by),
  );
}

function orient(ax: number, ay: number, bx: number, by: number, cx: number, cy: number) {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}
export function segsIntersect(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number): boolean {
  const d1 = orient(cx, cy, dx, dy, ax, ay), d2 = orient(cx, cy, dx, dy, bx, by);
  const d3 = orient(ax, ay, bx, by, cx, cy), d4 = orient(ax, ay, bx, by, dx, dy);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/** Điểm trong đa giác (tia ngang) */
export function pointInPolygon(x: number, y: number, poly: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x, yi = poly[i].y, xj = poly[j].x, yj = poly[j].y;
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Hình chữ nhật bao của nét (đã tính độ dày) */
export function strokeBounds(s: Stroke): Rect {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of s.points) {
    if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0];
    if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1];
  }
  const pad = s.size;
  if (!isFinite(x0)) return { x: 0, y: 0, w: 0, h: 0 };
  return { x: x0 - pad, y: y0 - pad, w: x1 - x0 + 2 * pad, h: y1 - y0 + 2 * pad };
}

/** Kích thước chữ sau khi dàn dòng được tính khi vẽ; lưu tạm ở đây (không lưu vào CSDL) */
let textLayoutCache = new WeakMap<TextItem, { lines: string[]; h: number; lineH: number }>();
/** Gọi khi font tải xong để dàn dòng lại */
export function resetTextLayout() { textLayoutCache = new WeakMap(); }

let textLayouter: ((t: TextItem) => { lines: string[]; h: number; lineH: number }) | null = null;
export function setTextLayouter(f: typeof textLayouter) { textLayouter = f; }

export function layoutTextItem(t: TextItem) {
  let c = textLayoutCache.get(t);
  if (!c && textLayouter) { c = textLayouter(t); textLayoutCache.set(t, c); }
  return c ?? { lines: t.text.split('\n'), h: Math.max(1, t.text.split('\n').length) * t.fontSize * 1.35, lineH: t.fontSize * 1.35 };
}

export function textFullHeight(t: TextItem): number {
  return layoutTextItem(t).h;
}

/** Khung hiển thị (sau cắt xén) của khối chữ */
export function textBounds(t: TextItem): Rect {
  const h = textFullHeight(t);
  const c = t.crop ?? { l: 0, t: 0, r: 0, b: 0 };
  return { x: t.x + c.l, y: t.y + c.t, w: Math.max(4, t.w - c.l - c.r), h: Math.max(4, h - c.t - c.b) };
}

/** Bốn đỉnh khung ảnh sau khi xoay */
export function imageCorners(im: ImageItem): Pt[] {
  const cx = im.x + im.w / 2, cy = im.y + im.h / 2;
  const a = (im.rotation * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => {
    const dx = (u * im.w) / 2, dy = (v * im.h) / 2;
    return { x: cx + dx * c - dy * s, y: cy + dx * s + dy * c };
  });
}

export function imageBounds(im: ImageItem): Rect {
  const cs = imageCorners(im);
  const xs = cs.map((p) => p.x), ys = cs.map((p) => p.y);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

export function itemBounds(it: Item): Rect {
  if (it.type === 'stroke') return strokeBounds(it);
  if (it.type === 'text') return textBounds(it);
  if (it.type === 'geo') return geoBounds(it);
  return imageBounds(it);
}

/** Dịch chuyển một đối tượng */
export function translateItem<T extends Item>(it: T, dx: number, dy: number): T {
  if (it.type === 'stroke') {
    return { ...it, points: it.points.map((p) => [p[0] + dx, p[1] + dy, p[2]] as [number, number, number]) };
  }
  if (it.type === 'geo') return transformGeo(it, (p) => ({ x: p.x + dx, y: p.y + dy })) as T;
  return { ...it, x: (it as TextItem | ImageItem).x + dx, y: (it as TextItem | ImageItem).y + dy };
}

/** Co giãn đối tượng quanh gốc (ox, oy) */
export function scaleItem<T extends Item>(it: T, ox: number, oy: number, sx: number, sy: number): T {
  if (it.type === 'stroke') {
    const k = Math.sqrt(Math.abs(sx * sy));
    return {
      ...it,
      size: Math.max(0.3, it.size * k),
      points: it.points.map((p) => [ox + (p[0] - ox) * sx, oy + (p[1] - oy) * sy, p[2]] as [number, number, number]),
    };
  }
  if (it.type === 'geo') return transformGeo(it, (p) => ({ x: ox + (p.x - ox) * sx, y: oy + (p.y - oy) * sy }), Math.sqrt(Math.abs(sx * sy))) as T;
  if (it.type === 'text') {
    const k = Math.sqrt(Math.abs(sx * sy));
    const t = it as TextItem;
    const crop = t.crop ? { l: t.crop.l * sx, r: t.crop.r * sx, t: t.crop.t * sy, b: t.crop.b * sy } : undefined;
    return { ...t, x: ox + (t.x - ox) * sx, y: oy + (t.y - oy) * sy, w: Math.max(20, t.w * sx), fontSize: Math.max(4, t.fontSize * k), crop } as T;
  }
  const im = it as ImageItem;
  const cx = im.x + im.w / 2, cy = im.y + im.h / 2;
  const ncx = ox + (cx - ox) * sx, ncy = oy + (cy - oy) * sy;
  const nw = Math.max(8, im.w * Math.abs(sx)), nh = Math.max(8, im.h * Math.abs(sy));
  return { ...im, x: ncx - nw / 2, y: ncy - nh / 2, w: nw, h: nh } as T;
}

export function debounce<A extends unknown[]>(fn: (...a: A) => void, ms: number) {
  let t: ReturnType<typeof setTimeout> | undefined;
  const f = (...a: A) => { if (t) clearTimeout(t); t = setTimeout(() => { t = undefined; fn(...a); }, ms); };
  f.flush = (...a: A) => { if (t) { clearTimeout(t); t = undefined; fn(...a); } };
  f.pending = () => t !== undefined;
  return f;
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

export function formatDate(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
