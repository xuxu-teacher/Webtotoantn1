// Đồ dùng vẽ hình: thước kẻ, ê-ke, thước đo độ, compa, thước parabol.
// Toạ độ "thế giới" (cả cuốn sổ), kéo để di chuyển, nắm tay quay để xoay, bút kẻ sát cạnh sẽ bám thẳng theo cạnh.
import type { Pt } from './types';

export type InstKind = 'ruler' | 'square' | 'square45' | 'protractor' | 'compass' | 'parabola';
export interface Inst {
  kind: InstKind;
  x: number; y: number;  // điểm neo (thế giới)
  ang: number;           // góc xoay (rad)
  r?: number;            // compa: bán kính; parabol: nửa bề rộng
  pen?: number;          // compa: góc của đầu chì (rad)
  k?: number;            // parabol: hệ số
}

export const CM = 96 / 2.54;
const RULER_L = 16 * CM, RULER_H = 1.7 * CM;
const SQ_A = 12 * CM, SQ_B = 12 * CM * Math.tan(Math.PI / 6);
const SQ45 = 10 * CM;
const PRO_R = 7 * CM;

export function defaultInst(kind: InstKind, c: Pt): Inst {
  switch (kind) {
    case 'ruler': return { kind, x: c.x - RULER_L / 2, y: c.y, ang: 0 };
    case 'square': return { kind, x: c.x - SQ_A / 3, y: c.y + SQ_B / 3, ang: 0 };
    case 'square45': return { kind, x: c.x - SQ45 / 3, y: c.y + SQ45 / 3, ang: 0 };
    case 'protractor': return { kind, x: c.x, y: c.y + PRO_R / 3, ang: 0 };
    case 'compass': return { kind, x: c.x - 2 * CM, y: c.y + 2 * CM, ang: 0, r: 4 * CM, pen: 0 };
    case 'parabola': return { kind, x: c.x, y: c.y + 3 * CM, ang: 0, r: 5 * CM, k: 0.012 };
  }
}

/** Đổi toạ độ cục bộ ↔ thế giới */
export function toWorld(s: Inst, p: Pt): Pt {
  const c = Math.cos(s.ang), n = Math.sin(s.ang);
  return { x: s.x + p.x * c - p.y * n, y: s.y + p.x * n + p.y * c };
}
export function toLocal(s: Inst, p: Pt): Pt {
  const c = Math.cos(s.ang), n = Math.sin(s.ang), dx = p.x - s.x, dy = p.y - s.y;
  return { x: dx * c + dy * n, y: -dx * n + dy * c };
}

/** Đa giác viền (cục bộ) */
export function outline(s: Inst): Pt[] {
  switch (s.kind) {
    case 'ruler': return [{ x: 0, y: 0 }, { x: RULER_L, y: 0 }, { x: RULER_L, y: RULER_H }, { x: 0, y: RULER_H }];
    case 'square': return [{ x: 0, y: 0 }, { x: SQ_A, y: 0 }, { x: 0, y: -SQ_B }];
    case 'square45': return [{ x: 0, y: 0 }, { x: SQ45, y: 0 }, { x: 0, y: -SQ45 }];
    case 'protractor': {
      const pts: Pt[] = [];
      for (let k = 0; k <= 60; k++) { const a = Math.PI + (k / 60) * Math.PI; pts.push({ x: PRO_R * Math.cos(a), y: PRO_R * Math.sin(a) }); }
      return pts;
    }
    case 'parabola': {
      const w = s.r ?? 5 * CM, k = s.k ?? 0.012, pts: Pt[] = [];
      for (let i = 0; i <= 40; i++) { const x = -w + (2 * w * i) / 40; pts.push({ x, y: -k * x * x }); }
      const top = -k * w * w - 0.8 * CM;
      pts.push({ x: w, y: top }, { x: -w, y: top });
      return pts;
    }
    case 'compass': return [];
  }
}

/** Các cạnh thẳng dùng để kẻ (cục bộ) */
export function straightEdges(s: Inst): [Pt, Pt][] {
  const o = outline(s);
  switch (s.kind) {
    case 'ruler': return [[o[0], o[1]], [o[3], o[2]]];
    case 'square': case 'square45': return [[o[0], o[1]], [o[1], o[2]], [o[2], o[0]]];
    case 'protractor': return [[{ x: -PRO_R, y: 0 }, { x: PRO_R, y: 0 }]];
    default: return [];
  }
}

function inPoly(p: Pt, poly: Pt[]) {
  let ins = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    if ((poly[i].y > p.y) !== (poly[j].y > p.y) && p.x < ((poly[j].x - poly[i].x) * (p.y - poly[i].y)) / (poly[j].y - poly[i].y) + poly[i].x) ins = !ins;
  }
  return ins;
}
function distSeg(p: Pt, a: Pt, b: Pt) {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

export function rotateHandle(s: Inst): Pt {
  switch (s.kind) {
    case 'ruler': return { x: RULER_L - 0.9 * CM, y: RULER_H / 2 };
    case 'square': return { x: SQ_A * 0.22, y: -SQ_B * 0.2 };
    case 'square45': return { x: SQ45 * 0.22, y: -SQ45 * 0.22 };
    case 'protractor': return { x: 0, y: -PRO_R * 0.35 };
    case 'parabola': { const w = s.r ?? 5 * CM, k = s.k ?? 0.012; return { x: 0, y: -k * w * w - 0.4 * CM }; }
    case 'compass': return { x: 0, y: 0 };
  }
}

// ---------- Compa ----------
export function compassTip(s: Inst): Pt { const r = s.r ?? 4 * CM, a = s.pen ?? 0; return { x: s.x + r * Math.cos(a), y: s.y + r * Math.sin(a) }; }
/** Khớp nối (đỉnh compa) */
export function compassHinge(s: Inst): Pt {
  const t = compassTip(s), m = { x: (s.x + t.x) / 2, y: (s.y + t.y) / 2 };
  const r = s.r ?? 4 * CM, h = Math.max(2.5 * CM, Math.sqrt(Math.max(0, (9 * CM) ** 2 - (r / 2) ** 2)));
  const a = (s.pen ?? 0) - Math.PI / 2;
  return { x: m.x + Math.cos(a) * h * 0.55, y: m.y + Math.sin(a) * h * 0.55 };
}
/** Núm chỉnh bán kính (giữa chân chì) */
export function compassKnob(s: Inst): Pt { const h = compassHinge(s), t = compassTip(s); return { x: h.x + (t.x - h.x) * 0.55, y: h.y + (t.y - h.y) * 0.55 }; }

export type InstHit =
  | { part: 'body' } | { part: 'rotate' } | { part: 'edge'; a: Pt; b: Pt }
  | { part: 'needle' } | { part: 'tip' } | { part: 'knob' } | { part: 'curve' } | { part: 'width' };

/** Kiểm tra điểm (thế giới) chạm vào đồ dùng. tol tính theo đơn vị thế giới. */
export function hitInst(s: Inst, w: Pt, tol: number, forInk: boolean): InstHit | null {
  if (s.kind === 'compass') {
    const tip = compassTip(s), knob = compassKnob(s), hinge = compassHinge(s);
    if (Math.hypot(w.x - tip.x, w.y - tip.y) < tol * 1.8) return { part: 'tip' };
    if (Math.hypot(w.x - knob.x, w.y - knob.y) < tol * 1.5) return { part: 'knob' };
    if (Math.hypot(w.x - s.x, w.y - s.y) < tol * 1.6 || Math.hypot(w.x - hinge.x, w.y - hinge.y) < tol * 1.8) return { part: 'needle' };
    if (distSeg(w, { x: s.x, y: s.y }, hinge) < tol * 0.8) return { part: 'needle' };
    return null;
  }
  const p = toLocal(s, w);
  const rh = rotateHandle(s);
  if (Math.hypot(p.x - rh.x, p.y - rh.y) < tol * 1.5) return { part: 'rotate' };
  if (s.kind === 'parabola') {
    const wd = s.r ?? 5 * CM, k = s.k ?? 0.012;
    if (Math.hypot(p.x - wd, p.y + k * wd * wd) < tol * 1.5) return { part: 'width' };
    if (Math.abs(p.x) <= wd && Math.abs(p.y + k * p.x * p.x) < tol * (forInk ? 1.3 : 0.6)) return forInk ? { part: 'curve' } : { part: 'body' };
  }
  if (forInk) {
    for (const [a, b] of straightEdges(s)) if (distSeg(p, a, b) < tol) return { part: 'edge', a: toWorld(s, a), b: toWorld(s, b) };
  }
  if (inPoly(p, outline(s))) return { part: 'body' };
  return null;
}

/** Chiếu điểm lên cạnh (thế giới), giới hạn trong chiều dài cạnh */
export function projectEdge(a: Pt, b: Pt, p: Pt): Pt {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
  return { x: a.x + dx * t, y: a.y + dy * t };
}

/** Các điểm trên đường parabol của thước giữa hai hoành độ cục bộ (trả về toạ độ thế giới) */
export function parabolaPath(s: Inst, x0: number, x1: number): Pt[] {
  const k = s.k ?? 0.012, w = s.r ?? 5 * CM;
  x0 = Math.max(-w, Math.min(w, x0)); x1 = Math.max(-w, Math.min(w, x1));
  const n = Math.max(2, Math.ceil(Math.abs(x1 - x0) / 3));
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n; out.push(toWorld(s, { x, y: -k * x * x })); }
  return out;
}

/** Góc (độ) của điểm so với tâm thước đo độ, 0..180 */
export function protractorReading(s: Inst, w: Pt): number | null {
  const p = toLocal(s, w);
  const r = Math.hypot(p.x, p.y);
  if (r > PRO_R * 1.6 || r < 4) return null;
  let a = Math.atan2(-p.y, p.x) * 180 / Math.PI;
  if (a < 0) return null;
  a = Math.round(a * 2) / 2;
  return a;
}

// ---------- Vẽ ----------
const FILL = 'rgba(232,240,255,0.62)', EDGE = 'rgba(40,70,130,0.85)', TICK = 'rgba(30,45,80,0.9)';

export function drawInst(ctx: CanvasRenderingContext2D, s: Inst, zoom: number, live?: { reading?: string }) {
  ctx.save();
  if (s.kind === 'compass') { drawCompass(ctx, s, zoom); ctx.restore(); return; }
  ctx.translate(s.x, s.y);
  ctx.rotate(s.ang);
  const o = outline(s);
  ctx.beginPath();
  o.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.fillStyle = FILL; ctx.fill();
  ctx.lineWidth = 1.2 / zoom; ctx.strokeStyle = EDGE; ctx.stroke();
  ctx.strokeStyle = TICK; ctx.fillStyle = TICK;
  const lw = 0.9 / zoom;
  ctx.lineWidth = lw;
  const font = (px: number) => `${px / Math.max(0.6, Math.min(zoom, 1.6))}px "Be Vietnam Pro", Arial, sans-serif`;
  if (s.kind === 'ruler') {
    for (let mm = 0; mm <= 160; mm++) {
      const x = (mm / 10) * CM, L = mm % 10 === 0 ? 0.55 * CM : mm % 5 === 0 ? 0.38 * CM : 0.22 * CM;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, L); ctx.stroke();
      if (mm % 10 === 0) { ctx.font = font(11); ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText(String(mm / 10), x, 0.62 * CM); }
    }
  } else if (s.kind === 'square' || s.kind === 'square45') {
    const a = s.kind === 'square' ? SQ_A : SQ45, b = s.kind === 'square' ? SQ_B : SQ45;
    for (let mm = 0; mm <= (a / CM) * 10; mm++) {
      const x = (mm / 10) * CM, L = mm % 10 === 0 ? 0.45 * CM : mm % 5 === 0 ? 0.3 * CM : 0.18 * CM;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, -L); ctx.stroke();
      if (mm % 10 === 0 && mm) { ctx.font = font(10); ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.fillText(String(mm / 10), x, -0.5 * CM); }
    }
    for (let mm = 0; mm <= (b / CM) * 10; mm++) {
      const y = -(mm / 10) * CM, L = mm % 10 === 0 ? 0.45 * CM : mm % 5 === 0 ? 0.3 * CM : 0.18 * CM;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(L, y); ctx.stroke();
    }
    ctx.font = font(12); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(s.kind === 'square' ? '30°' : '45°', a - 2.2 * CM, -0.9 * CM);
    ctx.fillText(s.kind === 'square' ? '60°' : '45°', 0.6 * CM, -b + 2.2 * CM);
    // kí hiệu góc vuông
    ctx.beginPath(); ctx.moveTo(0.9 * CM, 0); ctx.lineTo(0.9 * CM, -0.9 * CM); ctx.lineTo(0, -0.9 * CM); ctx.stroke();
  } else if (s.kind === 'protractor') {
    for (let d = 0; d <= 180; d++) {
      const a = Math.PI + (d / 180) * Math.PI;
      const L = d % 10 === 0 ? 0.6 * CM : d % 5 === 0 ? 0.4 * CM : 0.22 * CM;
      const c = Math.cos(a), n = Math.sin(a);
      ctx.beginPath(); ctx.moveTo(PRO_R * c, PRO_R * n); ctx.lineTo((PRO_R - L) * c, (PRO_R - L) * n); ctx.stroke();
      if (d % 10 === 0) {
        ctx.font = font(10); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(String(180 - d), (PRO_R - 0.95 * CM) * c, (PRO_R - 0.95 * CM) * n);
        ctx.fillText(String(d), (PRO_R - 1.55 * CM) * c, (PRO_R - 1.55 * CM) * n);
      }
    }
    ctx.beginPath(); ctx.moveTo(-0.4 * CM, 0); ctx.lineTo(0.4 * CM, 0); ctx.moveTo(0, 0); ctx.lineTo(0, -0.4 * CM); ctx.stroke();
  } else if (s.kind === 'parabola') {
    const w = s.r ?? 5 * CM, k = s.k ?? 0.012;
    ctx.lineWidth = 1.6 / zoom; ctx.strokeStyle = 'rgba(200,60,40,0.9)';
    ctx.beginPath();
    for (let i = 0; i <= 60; i++) { const x = -w + (2 * w * i) / 60; i ? ctx.lineTo(x, -k * x * x) : ctx.moveTo(x, -k * x * x); }
    ctx.stroke();
    // núm chỉnh bề rộng / độ mở
    ctx.fillStyle = 'rgba(200,60,40,0.85)';
    ctx.beginPath(); ctx.arc(w, -k * w * w, 6 / zoom, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = TICK; ctx.font = font(11); ctx.textAlign = 'center';
    ctx.fillText('y = ax²', 0, -k * w * w * 0.55);
  }
  // nắm xoay
  const rh = rotateHandle(s);
  ctx.beginPath(); ctx.arc(rh.x, rh.y, 9 / zoom, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(47,124,246,0.85)'; ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5 / zoom;
  ctx.beginPath(); ctx.arc(rh.x, rh.y, 5 / zoom, -0.3, Math.PI * 1.4); ctx.stroke();
  ctx.restore();
  if (live?.reading) label(ctx, s.x, s.y, live.reading, zoom);
}

function drawCompass(ctx: CanvasRenderingContext2D, s: Inst, zoom: number) {
  const tip = compassTip(s), hinge = compassHinge(s), knob = compassKnob(s);
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(70,80,100,0.9)';
  ctx.lineWidth = 5 / zoom;
  ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(hinge.x, hinge.y); ctx.lineTo(tip.x, tip.y); ctx.stroke();
  // đầu kim, đầu chì
  ctx.fillStyle = '#d62828';
  ctx.beginPath(); ctx.arc(s.x, s.y, 4 / zoom, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2f7cf6';
  ctx.beginPath(); ctx.arc(tip.x, tip.y, 8 / zoom, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(tip.x, tip.y, 3 / zoom, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(240,160,40,0.95)';
  ctx.beginPath(); ctx.arc(knob.x, knob.y, 7 / zoom, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(70,80,100,1)';
  ctx.beginPath(); ctx.arc(hinge.x, hinge.y, 7 / zoom, 0, Math.PI * 2); ctx.fill();
  // bán kính
  ctx.setLineDash([4 / zoom, 4 / zoom]); ctx.lineWidth = 1 / zoom; ctx.strokeStyle = 'rgba(47,124,246,0.6)';
  ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(tip.x, tip.y); ctx.stroke();
  ctx.setLineDash([]);
  label(ctx, (s.x + tip.x) / 2, (s.y + tip.y) / 2 + 14 / zoom, `r = ${((s.r ?? 0) / CM).toFixed(1).replace('.', ',')} cm`, zoom);
}

export function label(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, zoom: number) {
  ctx.save();
  ctx.font = `${13 / zoom}px "Be Vietnam Pro", Arial, sans-serif`;
  const w = ctx.measureText(text).width + 10 / zoom, h = 20 / zoom;
  ctx.fillStyle = 'rgba(29,36,51,0.88)';
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, 6 / zoom); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 0.5 / zoom);
  ctx.restore();
}
