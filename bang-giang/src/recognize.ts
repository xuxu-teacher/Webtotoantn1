// Nhận dạng hình khi giữ yên bút cuối nét: đường thẳng, tròn, elip, tam giác, tứ giác/chữ nhật, đa giác.
import type { InkPoint, Pt } from './types';
import { distToSeg } from './util';

export type Shape =
  | { kind: 'line'; a: Pt; b: Pt }
  | { kind: 'circle'; cx: number; cy: number; r: number }
  | { kind: 'ellipse'; cx: number; cy: number; rx: number; ry: number; angle: number }
  | { kind: 'polygon'; pts: Pt[]; name: 'triangle' | 'rectangle' | 'square' | 'quad' | 'polygon' };

function pathLength(p: Pt[]) {
  let L = 0;
  for (let i = 1; i < p.length; i++) L += Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y);
  return L;
}

/** Lấy mẫu lại đều theo độ dài */
export function resample(pts: Pt[], n: number): Pt[] {
  const L = pathLength(pts);
  if (L === 0 || pts.length < 2) return pts.slice();
  const step = L / (n - 1);
  const out: Pt[] = [pts[0]];
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    let a = pts[i - 1];
    const b = pts[i];
    let d = Math.hypot(b.x - a.x, b.y - a.y);
    while (acc + d >= step && d > 0) {
      const t = (step - acc) / d;
      const q = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      out.push(q);
      a = q;
      d = Math.hypot(b.x - a.x, b.y - a.y);
      acc = 0;
    }
    acc += d;
  }
  while (out.length < n) out.push(pts[pts.length - 1]);
  return out.slice(0, n);
}

/** Douglas–Peucker */
export function simplify(pts: Pt[], eps: number): Pt[] {
  if (pts.length < 3) return pts.slice();
  let maxD = 0, idx = 0;
  const a = pts[0], b = pts[pts.length - 1];
  for (let i = 1; i < pts.length - 1; i++) {
    const d = distToSeg(pts[i].x, pts[i].y, a.x, a.y, b.x, b.y);
    if (d > maxD) { maxD = d; idx = i; }
  }
  if (maxD <= eps) return [a, b];
  const l = simplify(pts.slice(0, idx + 1), eps), r = simplify(pts.slice(idx), eps);
  return l.slice(0, -1).concat(r);
}

function polygonFitError(pts: Pt[], poly: Pt[]): number {
  let s = 0;
  for (const p of pts) {
    let m = Infinity;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      m = Math.min(m, distToSeg(p.x, p.y, a.x, a.y, b.x, b.y));
    }
    s += m;
  }
  return s / pts.length;
}

/** Đỉnh của đa giác khép kín bằng cách tìm góc: chọn điểm xa trọng tâm nhất làm gốc rồi DP hai nửa */
function closedCorners(pts: Pt[], eps: number): Pt[] {
  const n = pts.length;
  let cx = 0, cy = 0;
  for (const p of pts) { cx += p.x; cy += p.y; }
  cx /= n; cy /= n;
  let i0 = 0, m = -1;
  for (let i = 0; i < n; i++) { const d = Math.hypot(pts[i].x - cx, pts[i].y - cy); if (d > m) { m = d; i0 = i; } }
  const rot = pts.slice(i0).concat(pts.slice(0, i0)); rot.push(rot[0]);
  // điểm xa gốc nhất
  let i1 = 0; m = -1;
  for (let i = 0; i < rot.length; i++) { const d = Math.hypot(rot[i].x - rot[0].x, rot[i].y - rot[0].y); if (d > m) { m = d; i1 = i; } }
  const a = simplify(rot.slice(0, i1 + 1), eps), b = simplify(rot.slice(i1), eps);
  let poly = a.slice(0, -1).concat(b.slice(0, -1));
  // gộp đỉnh gần thẳng hàng (góc > 155°) và đỉnh quá gần nhau
  let changed = true;
  while (changed && poly.length > 3) {
    changed = false;
    for (let i = 0; i < poly.length; i++) {
      const p = poly[(i - 1 + poly.length) % poly.length], q = poly[i], r = poly[(i + 1) % poly.length];
      const v1x = p.x - q.x, v1y = p.y - q.y, v2x = r.x - q.x, v2y = r.y - q.y;
      const l1 = Math.hypot(v1x, v1y), l2 = Math.hypot(v2x, v2y);
      const ang = Math.acos(Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (l1 * l2 || 1)))) * 180 / Math.PI;
      if (ang > 155 || l1 < eps * 0.8) { poly.splice(i, 1); changed = true; break; }
    }
  }
  return poly;
}

function angleAt(p: Pt, q: Pt, r: Pt) {
  const v1x = p.x - q.x, v1y = p.y - q.y, v2x = r.x - q.x, v2y = r.y - q.y;
  const c = (v1x * v2x + v1y * v2y) / (Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y) || 1);
  return Math.acos(Math.max(-1, Math.min(1, c))) * 180 / Math.PI;
}

function fitEllipse(pts: Pt[]) {
  const n = pts.length;
  let cx = 0, cy = 0;
  for (const p of pts) { cx += p.x; cy += p.y; }
  cx /= n; cy /= n;
  let sxx = 0, syy = 0, sxy = 0;
  for (const p of pts) { const dx = p.x - cx, dy = p.y - cy; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
  sxx /= n; syy /= n; sxy /= n;
  const tr = sxx + syy, det = sxx * syy - sxy * sxy;
  const disc = Math.sqrt(Math.max(0, (tr * tr) / 4 - det));
  const l1 = tr / 2 + disc, l2 = tr / 2 - disc;
  const angle = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  // với điểm phân bố đều trên elip: phương sai trục = a²/2
  const rx = Math.sqrt(2 * l1), ry = Math.sqrt(2 * Math.max(0, l2));
  // sai số: khoảng cách tới elip theo hướng bán kính, chuẩn hoá
  const c = Math.cos(-angle), s = Math.sin(-angle);
  let err = 0;
  for (const p of pts) {
    const dx = p.x - cx, dy = p.y - cy;
    const u = dx * c - dy * s, v = dx * s + dy * c;
    const k = Math.sqrt((u * u) / (rx * rx || 1) + (v * v) / (ry * ry || 1));
    err += Math.abs(k - 1);
  }
  return { cx, cy, rx, ry, angle, err: err / n };
}

/** Bỏ đoạn vẽ chồng lên điểm đầu (vẽ vòng tròn thường lố một chút) */
export function trimOverlap(pts: Pt[]): Pt[] {
  const n = pts.length;
  let L = 0;
  const acc = [0];
  for (let i = 1; i < n; i++) { L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); acc.push(L); }
  let best = n - 1, bd = Infinity;
  for (let i = 0; i < n; i++) {
    if (acc[i] < L * 0.7) continue;
    const d = Math.hypot(pts[i].x - pts[0].x, pts[i].y - pts[0].y);
    if (d < bd) { bd = d; best = i; }
  }
  return pts.slice(0, best + 1);
}

/** Nhận dạng nét khép kín. Trả về null nếu không giống hình nào. */
export function recognizeClosed(raw: Pt[]): Shape | null {
  if (raw.length < 8) return null;
  const pts = resample(trimOverlap(raw), 96);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  const size = Math.max(x1 - x0, y1 - y0);
  if (size < 12) return null;

  const ell = fitEllipse(pts);
  const corners = closedCorners(pts, size * 0.075);
  const polyErr = corners.length >= 3 ? polygonFitError(pts, corners) / size : Infinity;

  // góc nhọn rõ rệt => đa giác; elip có góc "tròn" nên DP cho nhiều đỉnh với góc tù
  const minAngle = corners.length >= 3
    ? Math.min(...corners.map((q, i) => angleAt(corners[(i - 1 + corners.length) % corners.length], q, corners[(i + 1) % corners.length])))
    : 180;

  if (corners.length === 3 && polyErr < 0.045) return { kind: 'polygon', pts: corners, name: 'triangle' };
  if (corners.length === 4 && polyErr < 0.045 && ell.err > 0.06) return quadShape(corners);
  if (ell.err < 0.13 && (corners.length > 4 || minAngle > 100 || polyErr > 0.03)) {
    const ratio = ell.ry / (ell.rx || 1);
    if (ratio > 0.86) return { kind: 'circle', cx: ell.cx, cy: ell.cy, r: (ell.rx + ell.ry) / 2 };
    return { kind: 'ellipse', ...ell };
  }
  if (corners.length === 4 && polyErr < 0.06) return quadShape(corners);
  if (corners.length >= 5 && corners.length <= 8 && polyErr < 0.04) return { kind: 'polygon', pts: corners, name: 'polygon' };
  if (corners.length === 3 && polyErr < 0.07) return { kind: 'polygon', pts: corners, name: 'triangle' };
  return null;
}

/** Tứ giác: nếu bốn góc gần vuông => chữ nhật (nắn thẳng theo trục nếu gần nằm ngang) */
function quadShape(c: Pt[]): Shape {
  const angs = c.map((q, i) => angleAt(c[(i + 3) % 4], q, c[(i + 1) % 4]));
  const rightish = angs.every((a) => Math.abs(a - 90) < 16);
  if (!rightish) return { kind: 'polygon', pts: c, name: 'quad' };
  // hướng cạnh đầu
  let ang = Math.atan2(c[1].y - c[0].y, c[1].x - c[0].x);
  const deg = ((ang * 180) / Math.PI + 360) % 90;
  if (deg < 8 || deg > 82) ang = Math.round(ang / (Math.PI / 2)) * (Math.PI / 2);
  const cs = Math.cos(ang), sn = Math.sin(ang);
  // chiếu lên hệ trục xoay
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  const cx = c.reduce((s, p) => s + p.x, 0) / 4, cy = c.reduce((s, p) => s + p.y, 0) / 4;
  for (const p of c) {
    const dx = p.x - cx, dy = p.y - cy;
    const u = dx * cs + dy * sn, v = -dx * sn + dy * cs;
    u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
  }
  // làm "mềm": dùng trung bình thay vì cực trị để khỏi phình to
  const hw = (u1 - u0) / 2 * 0.97, hh = (v1 - v0) / 2 * 0.97;
  const square = Math.abs(hw - hh) / Math.max(hw, hh) < 0.08;
  const H = square ? (hw + hh) / 2 : hw, V = square ? (hw + hh) / 2 : hh;
  const pts = [[-H, -V], [H, -V], [H, V], [-H, V]].map(([u, v]) => ({ x: cx + u * cs - v * sn, y: cy + u * sn + v * cs }));
  return { kind: 'polygon', pts, name: square ? 'square' : 'rectangle' };
}

/** Nét có khép kín không (đầu cuối gần nhau so với độ dài nét) */
export function isClosedStroke(pts: Pt[]): boolean {
  if (pts.length < 8) return false;
  const L = pathLength(pts);
  const a = pts[0], b = pts[pts.length - 1];
  const gap = Math.hypot(a.x - b.x, a.y - b.y);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  const diag = Math.hypot(x1 - x0, y1 - y0);
  return L > diag * 1.6 && gap < Math.max(14, diag * 0.22);
}

/** Đổi hình thành dãy điểm để lưu như nét hình học */
export function shapeToPoints(s: Shape): { points: InkPoint[]; closed: boolean } {
  if (s.kind === 'line') return { points: [[s.a.x, s.a.y, 0.5], [s.b.x, s.b.y, 0.5]], closed: false };
  if (s.kind === 'polygon') return { points: s.pts.map((p) => [p.x, p.y, 0.5] as InkPoint), closed: true };
  const rx = s.kind === 'circle' ? s.r : s.rx, ry = s.kind === 'circle' ? s.r : s.ry;
  const ang = s.kind === 'circle' ? 0 : s.angle;
  const n = Math.max(48, Math.min(160, Math.round((rx + ry) * 0.6)));
  const c = Math.cos(ang), sn = Math.sin(ang);
  const out: InkPoint[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    const u = rx * Math.cos(t), v = ry * Math.sin(t);
    out.push([s.cx + u * c - v * sn, s.cy + u * sn + v * c, 0.5]);
  }
  return { points: out, closed: true };
}

/** Nắn đường thẳng: bắt về ngang/dọc/45° khi lệch ít */
export function snapLine(a: Pt, b: Pt, tolDeg = 4): Pt {
  const dx = b.x - a.x, dy = b.y - a.y;
  const L = Math.hypot(dx, dy);
  if (L < 1) return b;
  const ang = Math.atan2(dy, dx) * 180 / Math.PI;
  for (const t of [-180, -135, -90, -45, 0, 45, 90, 135, 180]) {
    if (Math.abs(ang - t) < tolDeg) {
      const r = t * Math.PI / 180;
      return { x: a.x + L * Math.cos(r), y: a.y + L * Math.sin(r) };
    }
  }
  return b;
}
