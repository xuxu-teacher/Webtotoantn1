// Vẽ hình học động lên trang (cùng hệ toạ độ trang).
import type { Pt } from '../types';
import { evaluate, geoLen, type GeoItem, type GeoObj, type Comp } from './model';

export const GEO_COLOR = '#1b1b1f';
export const PX_PER_CM = 96 / 2.54;

export interface GeoDrawOpts {
  /** chỉ vẽ các đối tượng này (null = tất cả) */
  only?: Set<string> | null;
  /** đang ở chế độ hình học: hiện mờ đối tượng ẩn */
  showHidden?: boolean;
  highlight?: Set<string>;
  pageW: number; pageH: number;
}

/** Cắt đường thẳng/tia vào khung trang */
function clipLine(a: Pt, b: Pt, type: string, W: number, H: number): [Pt, Pt] | null {
  if (type === 'seg' || type === 'vec') return [a, b];
  const d = { x: b.x - a.x, y: b.y - a.y };
  let t0 = type === 'ray' ? 0 : -Infinity, t1 = Infinity;
  // điều kiện: a + t·d nằm trong [0,W]×[0,H], viết dạng p·t + q + r ≥ 0
  const edges: [number, number, number][] = [[d.x, a.x, 0], [-d.x, -a.x, W], [d.y, a.y, 0], [-d.y, -a.y, H]];
  for (const [p, q, r] of edges) {
    if (Math.abs(p) < 1e-12) { if (q + r < 0) return null; continue; }
    const t = -(q + r) / p;
    if (p > 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
  }
  if (!(t0 < t1) || !isFinite(t0) || !isFinite(t1)) return null;
  return [{ x: a.x + d.x * t0, y: a.y + d.y * t0 }, { x: a.x + d.x * t1, y: a.y + d.y * t1 }];
}

function fmt(n: number, digits = 1): string {
  return n.toFixed(digits).replace(/\.0+$/, '').replace('.', ',');
}

export function drawGeo(ctx: CanvasRenderingContext2D, item: GeoItem, o: GeoDrawOpts, comps?: Map<string, Comp>) {
  const C = comps ?? evaluate(item.objs);
  const objs = item.objs.filter((x) => !x.aux && (!o.only || o.only.has(x.id)) && (!x.hidden || o.showHidden));
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const style = (x: GeoObj, w = 1.6) => {
    ctx.globalAlpha = x.hidden ? 0.25 : 1;
    ctx.strokeStyle = x.color ?? GEO_COLOR;
    ctx.fillStyle = x.color ?? GEO_COLOR;
    ctx.lineWidth = o.highlight?.has(x.id) ? w + 2 : w;
    ctx.setLineDash(x.dash ? [7, 5] : []);
  };
  // 1) đa giác (tô nhạt)
  for (const x of objs) {
    const c = C.get(x.id);
    if (!c || c.kind !== 'poly') continue;
    ctx.globalAlpha = x.hidden ? 0.05 : 0.08;
    ctx.fillStyle = x.color ?? '#2f6fd6';
    ctx.beginPath();
    c.pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    ctx.fill();
    if (o.highlight?.has(x.id)) { ctx.globalAlpha = 0.6; ctx.strokeStyle = '#2f7cf6'; ctx.lineWidth = 2; ctx.stroke(); }
  }
  // 2) đường, đường tròn
  for (const x of objs) {
    const c = C.get(x.id);
    if (!c) continue;
    if (c.kind === 'line') {
      const seg = clipLine(c.a, c.b, c.type, o.pageW, o.pageH);
      if (!seg) continue;
      style(x);
      ctx.beginPath(); ctx.moveTo(seg[0].x, seg[0].y); ctx.lineTo(seg[1].x, seg[1].y); ctx.stroke();
      if (c.type === 'vec') arrowHead(ctx, c.a, c.b, x);
      if (x.ticks) ticks(ctx, c.a, c.b, x.ticks);
      if (x.showLen && (c.type === 'seg' || c.type === 'vec')) lenLabel(ctx, c.a, c.b, x.name);
    } else if (c.kind === 'circle') {
      style(x);
      ctx.beginPath(); ctx.arc(c.c.x, c.c.y, c.r, 0, Math.PI * 2); ctx.stroke();
    } else if (c.kind === 'angle') {
      style(x, 1.2);
      ctx.setLineDash([]);
      angleMark(ctx, c, x);
    }
  }
  // 3) điểm và tên — đặt tên về phía ngoài các đoạn nối với điểm
  const nb = new Map<string, Pt[]>();
  const link = (a: string, b: string) => {
    const pa = C.get(a), pb = C.get(b);
    if (!pa || !pb || pa.kind !== 'point' || pb.kind !== 'point') return;
    (nb.get(a) ?? nb.set(a, []).get(a)!).push(pb);
    (nb.get(b) ?? nb.set(b, []).get(b)!).push(pa);
  };
  for (const x of item.objs) {
    const d = x.def;
    if (x.hidden && !o.showHidden) continue;
    if (d.k === 'seg' || d.k === 'line' || d.k === 'ray' || d.k === 'vec') link(d.a, d.b);
    else if (d.k === 'poly') d.pts.forEach((p, k) => link(p, d.pts[(k + 1) % d.pts.length]));
    else if (d.k === 'circ') link(d.c, d.p);
  }
  for (const x of objs) {
    const c = C.get(x.id);
    if (!c || c.kind !== 'point') continue;
    style(x);
    ctx.setLineDash([]);
    const free = x.def.k === 'pt' || x.def.k === 'ptOn';
    const r = o.highlight?.has(x.id) ? 4.6 : 2.8;
    ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
    if (free || !o.showHidden) ctx.fill();
    else { ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 1.2; ctx.stroke(); }
    if (x.name && x.showName !== false) {
      ctx.fillStyle = x.color ?? GEO_COLOR;
      ctx.font = 'italic 19px "Times New Roman", "Noto Serif", serif';
      ctx.textBaseline = 'middle';
      const nm = x.name.replace(/(\d+)$/, '');
      const sub = x.name.slice(nm.length);
      const wName = ctx.measureText(nm).width;
      let lx: number, ly: number;
      if (x.lx !== undefined && x.ly !== undefined) { lx = c.x + x.lx; ly = c.y + x.ly; }
      else {
        const ns = nb.get(x.id) ?? [];
        let sx = 0, sy = 0;
        for (const q of ns) { const L = Math.hypot(q.x - c.x, q.y - c.y) || 1; sx += (q.x - c.x) / L; sy += (q.y - c.y) / L; }
        let dx = 0.6, dy = -0.8;
        const sl = Math.hypot(sx, sy);
        if (ns.length && sl > 0.15) { dx = -sx / sl; dy = -sy / sl; }
        else if (ns.length) { const q = ns[0]; const L = Math.hypot(q.x - c.x, q.y - c.y) || 1; dx = -(q.y - c.y) / L; dy = (q.x - c.x) / L; if (dy > 0) { dx = -dx; dy = -dy; } }
        lx = c.x + dx * 15 - wName / 2; ly = c.y + dy * 15;
      }
      ctx.fillText(nm, lx, ly);
      if (sub) { const w = wName; ctx.font = 'italic 12px "Times New Roman", serif'; ctx.fillText(sub, lx + w + 1, ly + 6); }
    }
  }
  ctx.restore();
}

function arrowHead(ctx: CanvasRenderingContext2D, a: Pt, b: Pt, x: GeoObj) {
  const ang = Math.atan2(b.y - a.y, b.x - a.x), L = 12;
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(b.x, b.y);
  ctx.lineTo(b.x - L * Math.cos(ang - 0.38), b.y - L * Math.sin(ang - 0.38));
  ctx.lineTo(b.x - L * Math.cos(ang + 0.38), b.y - L * Math.sin(ang + 0.38));
  ctx.closePath();
  ctx.fillStyle = x.color ?? GEO_COLOR;
  ctx.fill();
}

function ticks(ctx: CanvasRenderingContext2D, a: Pt, b: Pt, n: number) {
  const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const L = geoLen(a, b);
  if (L < 1) return;
  const u = { x: (b.x - a.x) / L, y: (b.y - a.y) / L }, nrm = { x: -u.y, y: u.x };
  ctx.save();
  ctx.setLineDash([]);
  ctx.lineWidth = 1.4;
  for (let k = 0; k < n; k++) {
    const off = (k - (n - 1) / 2) * 4.5;
    const c = { x: m.x + u.x * off, y: m.y + u.y * off };
    ctx.beginPath();
    ctx.moveTo(c.x + nrm.x * 6 - u.x * 2, c.y + nrm.y * 6 - u.y * 2);
    ctx.lineTo(c.x - nrm.x * 6 + u.x * 2, c.y - nrm.y * 6 + u.y * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function lenLabel(ctx: CanvasRenderingContext2D, a: Pt, b: Pt, _name?: string) {
  const L = geoLen(a, b) / PX_PER_CM;
  const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const ang = Math.atan2(b.y - a.y, b.x - a.x);
  let rot = ang;
  if (rot > Math.PI / 2) rot -= Math.PI; else if (rot < -Math.PI / 2) rot += Math.PI;
  ctx.save();
  ctx.translate(m.x, m.y);
  ctx.rotate(rot);
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  ctx.font = '14px "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#c0392b';
  ctx.fillText(`${fmt(L)} cm`, 0, 5);
  ctx.restore();
}

function angleMark(ctx: CanvasRenderingContext2D, c: Extract<Comp, { kind: 'angle' }>, x: GeoObj) {
  const a1 = Math.atan2(c.a.y - c.o.y, c.a.x - c.o.x), a2 = Math.atan2(c.b.y - c.o.y, c.b.x - c.o.x);
  let d = a2 - a1;
  while (d <= -Math.PI) d += 2 * Math.PI;
  while (d > Math.PI) d -= 2 * Math.PI;
  const deg = Math.abs((d * 180) / Math.PI);
  const isRight = c.right || Math.abs(deg - 90) < 0.05;
  const r = 15;
  if (isRight) {
    const u = { x: Math.cos(a1) * 11, y: Math.sin(a1) * 11 }, v = { x: Math.cos(a2) * 11, y: Math.sin(a2) * 11 };
    ctx.beginPath();
    ctx.moveTo(c.o.x + u.x, c.o.y + u.y);
    ctx.lineTo(c.o.x + u.x + v.x, c.o.y + u.y + v.y);
    ctx.lineTo(c.o.x + v.x, c.o.y + v.y);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(c.o.x, c.o.y, r, a1, a1 + d, d < 0);
    ctx.stroke();
  }
  if (x.showVal) {
    const mid = a1 + d / 2;
    ctx.font = '14px "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${fmt(deg)}°`, c.o.x + Math.cos(mid) * (r + 15), c.o.y + Math.sin(mid) * (r + 15));
  }
}
