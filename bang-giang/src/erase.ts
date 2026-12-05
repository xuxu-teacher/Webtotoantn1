// Tẩy: tẩy cả nét hoặc tẩy từng đoạn (cắt nét thành nhiều mảnh).
import type { InkPoint, Stroke } from './types';
import { distToSeg, segSegDist, strokeBounds, rectsOverlap, uid, type Rect } from './util';

/** Đoạn tẩy (từ vị trí trước đến vị trí hiện tại) có chạm nét không */
export function strokeHit(s: Stroke, ax: number, ay: number, bx: number, by: number, r: number): boolean {
  const pad = r + s.size / 2;
  const box: Rect = { x: Math.min(ax, bx) - pad, y: Math.min(ay, by) - pad, w: Math.abs(bx - ax) + 2 * pad, h: Math.abs(by - ay) + 2 * pad };
  if (!rectsOverlap(box, strokeBounds(s))) return false;
  const p = s.points;
  if (p.length === 1) return distToSeg(p[0][0], p[0][1], ax, ay, bx, by) <= pad;
  const n = s.closed ? p.length : p.length - 1;
  for (let i = 0; i < n; i++) {
    const q = p[i], w = p[(i + 1) % p.length];
    if (segSegDist(q[0], q[1], w[0], w[1], ax, ay, bx, by) <= pad) return true;
  }
  return false;
}

/** Chèn thêm điểm để không đoạn nào dài hơn step (để cắt chính xác) */
export function densify(pts: InkPoint[], step: number, closed = false): InkPoint[] {
  const src = closed && pts.length > 1 ? [...pts, pts[0]] : pts;
  const out: InkPoint[] = [];
  for (let i = 0; i < src.length; i++) {
    const a = src[i];
    out.push(a);
    if (i === src.length - 1) break;
    const b = src[i + 1];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const k = Math.floor(d / step);
    for (let j = 1; j <= k; j++) {
      const t = j / (k + 1);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
    }
  }
  return out;
}

/**
 * Tẩy đoạn: trả về null nếu nét không bị ảnh hưởng, ngược lại trả về các mảnh còn lại (có thể rỗng).
 */
export function eraseFromStroke(s: Stroke, ax: number, ay: number, bx: number, by: number, r: number): Stroke[] | null {
  if (!strokeHit(s, ax, ay, bx, by, r)) return null;
  const pad = r + s.size / 2;
  const pts = densify(s.points, Math.max(0.6, Math.min(pad * 0.5, 3)), !!s.closed);
  const keep = pts.map((p) => distToSeg(p[0], p[1], ax, ay, bx, by) > pad);
  if (keep.every(Boolean)) return null;
  let pieces: InkPoint[][] = [];
  let cur: InkPoint[] = [];
  for (let i = 0; i < pts.length; i++) {
    if (keep[i]) cur.push(pts[i]);
    else if (cur.length) { pieces.push(cur); cur = []; }
  }
  if (cur.length) pieces.push(cur);
  // nét khép kín: nối mảnh cuối với mảnh đầu nếu cả hai đều còn
  if (s.closed && pieces.length > 1 && keep[0] && keep[pts.length - 1]) {
    const last = pieces.pop()!;
    pieces[0] = last.concat(pieces[0].slice(1));
  }
  // bỏ mảnh quá ngắn
  pieces = pieces.filter((pc) => {
    if (pc.length < 2) return false;
    let L = 0;
    for (let i = 1; i < pc.length; i++) L += Math.hypot(pc[i][0] - pc[i - 1][0], pc[i][1] - pc[i - 1][1]);
    return L > Math.max(0.8, s.size * 0.35);
  });
  return pieces.map((pc, i) => ({ ...s, id: i === 0 ? s.id + '.' + uid().slice(0, 4) : uid(), points: pc, closed: false }));
}
