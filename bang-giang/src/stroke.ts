// Vẽ nét mực có lực nhấn. Mỗi đoạn được dựng bằng hình thang tiếp tuyến + hình tròn ở mỗi điểm,
// tô một lần với quy tắc nonzero (mọi hình cùng chiều) nên nét liền mạch kể cả khi bẻ góc gắt.
import type { InkPoint, Stroke, NibKind } from './types';

export const PEN_SIZES = [1.5, 2.5, 4.2];
/** Mức độ dày nhanh trên thanh công cụ (đơn vị trang) */
export const WIDTH_PRESETS: Record<'pen' | 'highlighter' | 'dashed' | 'draft', [string, number][]> = {
  pen: [['Rất mảnh', 0.8], ['Mảnh', 1.5], ['Vừa', 2.5], ['Đậm', 4.2], ['Rất đậm', 7]],
  draft: [['Rất mảnh', 0.8], ['Mảnh', 1.5], ['Vừa', 2.5], ['Đậm', 4.2], ['Rất đậm', 7]],
  dashed: [['Mảnh', 1], ['Vừa', 1.8], ['Đậm', 3], ['Rất đậm', 5]],
  highlighter: [['Nhỏ', 8], ['Vừa', 14], ['To', 22], ['Rất to', 32]],
};
export const HIGHLIGHTER_SIZES = [9, 15, 24];
/** Giới hạn độ dày (đơn vị trang) cho thanh trượt */
export const WIDTH_RANGE = { pen: [0.4, 14], highlighter: [4, 40], dashed: [0.6, 8], draft: [0.6, 10] } as const;
export const NIBS: { id: NibKind; name: string }[] = [
  { id: 'ball', name: 'Bút bi' }, { id: 'fine', name: 'Bút kim (nét thanh mảnh)' }, { id: 'pencil', name: 'Bút chì' }, { id: 'fountain', name: 'Bút máy' }, { id: 'brush', name: 'Bút lông (nét thanh nét đậm)' }, { id: 'felt', name: 'Bút dạ' },
];
export const HIGHLIGHT_ALPHA = 0.33;

/** Bán kính nét tại một điểm theo lực nhấn */
export function radiusAt(size: number, pressure: number): number {
  const p = Math.min(1, Math.max(0.02, pressure));
  return (size * (0.38 + 0.92 * Math.pow(p, 0.75))) / 2;
}

/**
 * Nội suy Catmull-Rom HƯỚNG TÂM (centripetal, α = 0,5) để nét mượt (cả lực nhấn).
 * Khác bản đều (uniform): không tạo vòng xoắn / gai nhọn ở chỗ bẻ gắt hay điểm sát nhau — chữ viết tay mượt mà, đúng hình.
 */
export function smoothPoints(pts: InkPoint[], maxSeg = 2.2): InkPoint[] {
  if (pts.length < 3) return pts.slice();
  const out: InkPoint[] = [pts[0]];
  const tj = (a: InkPoint, b: InkPoint) => Math.max(1e-4, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])));
  for (let i = 0; i < pts.length - 1; i++) {
    const p1 = pts[i], p2 = pts[i + 1];
    // điểm ảo ở hai đầu: đối xứng qua đầu mút để đoạn đầu/cuối không bị kéo lệch
    const p0 = i > 0 ? pts[i - 1] : ([2 * p1[0] - p2[0], 2 * p1[1] - p2[1], p1[2]] as InkPoint);
    const p3 = i + 2 < pts.length ? pts[i + 2] : ([2 * p2[0] - p1[0], 2 * p2[1] - p1[1], p2[2]] as InkPoint);
    const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const n = Math.min(16, Math.max(1, Math.ceil(len / maxSeg)));
    const t1 = tj(p0, p1), t2 = t1 + tj(p1, p2), t3 = t2 + tj(p2, p3);
    for (let k = 1; k <= n; k++) {
      const t = t1 + ((t2 - t1) * k) / n;
      const c = (j: 0 | 1) => {
        const a1 = ((t1 - t) * p0[j] + t * p1[j]) / t1;
        const a2 = ((t2 - t) * p1[j] + (t - t1) * p2[j]) / (t2 - t1);
        const a3 = ((t3 - t) * p2[j] + (t - t2) * p3[j]) / (t3 - t2);
        const b1 = ((t2 - t) * a1 + t * a2) / t2;
        const b2 = ((t3 - t) * a2 + (t - t1) * a3) / (t3 - t1);
        return ((t2 - t) * b1 + (t - t1) * b2) / (t2 - t1);
      };
      out.push([c(0), c(1), p1[2] + (p2[2] - p1[2]) * (k / n)]);
    }
  }
  return out;
}

/** Làm mượt độ dày dọc nét (trung bình trượt 5 điểm) — tránh nét lúc to lúc nhỏ giật cục khi lực nhấn dao động */
function smoothRadii(r: number[]): number[] {
  const n = r.length;
  if (n < 5) return r;
  const out = r.slice();
  for (let i = 0; i < n; i++) {
    let s = 0, w = 0;
    for (let k = -2; k <= 2; k++) {
      const j = i + k;
      if (j < 0 || j >= n) continue;
      const wt = 3 - Math.abs(k);
      s += r[j] * wt; w += wt;
    }
    out[i] = s / w;
  }
  return out;
}

/**
 * Ổn định nét sau khi nhấc bút: trung bình có trọng số (Gauss) theo cửa sổ ±win điểm, giữ nguyên hai đầu mút.
 * strength 0..1 (Cài đặt › Độ mượt nét). Không áp dụng cho nét thẳng/hình đã nắn.
 */
export function stabilize(pts: InkPoint[], strength: number): InkPoint[] {
  const n = pts.length;
  const win = Math.round(1 + strength * 3);
  if (n < 5 || strength <= 0.01) return pts;
  const sigma = 0.6 + strength * 1.6;
  const wts: number[] = [];
  for (let k = -win; k <= win; k++) wts.push(Math.exp(-(k * k) / (2 * sigma * sigma)));
  const out: InkPoint[] = [pts[0]];
  for (let i = 1; i < n - 1; i++) {
    // gần hai đầu thu hẹp cửa sổ để không làm co ngắn nét
    const wl = Math.min(win, i, n - 1 - i);
    let x = 0, y = 0, w = 0;
    for (let k = -wl; k <= wl; k++) {
      const q = pts[i + k], wt = wts[k + win];
      x += q[0] * wt; y += q[1] * wt; w += wt;
    }
    out.push([x / w, y / w, pts[i][2]]);
  }
  out.push(pts[n - 1]);
  return out;
}

const pathCache = new WeakMap<Stroke, Path2D>();

/** Bán kính theo kiểu ngòi */
function nibRadius(nib: NibKind | undefined, size: number, p: number): number {
  const q = Math.min(1, Math.max(0.02, p));
  switch (nib) {
    case 'ball': return (size * (0.82 + 0.18 * q)) / 2;
    // bút kim: nét chỉ bằng ~45% độ dày đã chọn, gần như đều, sắc gọn
    case 'fine': return (size * (0.4 + 0.08 * q)) / 2;
    case 'pencil': return (size * (0.7 + 0.3 * q)) / 2;
    default: return radiusAt(size, p);
  }
}

function inkPath(s: Stroke): Path2D {
  let path = pathCache.get(s);
  if (path) return path;
  path = new Path2D();
  const pts = smoothPoints(s.points);
  const n = pts.length;
  // vuốt nhọn hai đầu (bút máy rõ, bút bi/chì rất nhẹ)
  const strong = !s.nib || s.nib === 'fountain';
  const taper = (i: number) => {
    const k = Math.min(i, n - 1 - i);
    return k >= 3 ? 1 : strong ? 0.55 + 0.15 * k : s.nib === 'fine' ? 0.7 + 0.1 * k : 0.85 + 0.05 * k;
  };
  const r = smoothRadii(pts.map((p) => nibRadius(s.nib, s.size, p[2]))).map((v, i) => v * (n > 8 ? taper(i) : 1));
  for (let i = 0; i < n; i++) {
    const [x, y] = pts[i];
    path.moveTo(x + r[i], y);
    path.arc(x, y, r[i], 0, Math.PI * 2, false);
    if (i < n - 1) {
      const [x2, y2] = pts[i + 1];
      const dx = x2 - x, dy = y2 - y, d = Math.hypot(dx, dy);
      if (d < 1e-6 || d <= Math.abs(r[i] - r[i + 1])) continue;
      // tiếp tuyến chung ngoài của hai đường tròn
      const ux = dx / d, uy = dy / d;
      const c = (r[i] - r[i + 1]) / d; // cos góc lệch
      const sn = Math.sqrt(Math.max(0, 1 - c * c));
      // pháp tuyến hai phía
      const n1x = ux * c - uy * sn, n1y = uy * c + ux * sn;
      const n2x = ux * c + uy * sn, n2y = uy * c - ux * sn;
      // thứ tự đỉnh cùng chiều với cung tròn (chiều kim đồng hồ trong toạ độ màn hình)
      path.moveTo(x + n2x * r[i], y + n2y * r[i]);
      path.lineTo(x2 + n2x * r[i + 1], y2 + n2y * r[i + 1]);
      path.lineTo(x2 + n1x * r[i + 1], y2 + n1y * r[i + 1]);
      path.lineTo(x + n1x * r[i], y + n1y * r[i]);
      path.closePath();
    }
  }
  pathCache.set(s, path);
  return path;
}

function polyPath(s: Stroke): Path2D {
  let path = pathCache.get(s);
  if (path) return path;
  path = new Path2D();
  const pts = s.geom ? s.points : smoothPoints(s.points);
  if (pts.length) {
    path.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) path.lineTo(pts[i][0], pts[i][1]);
    if (s.closed) path.closePath();
  }
  pathCache.set(s, path);
  return path;
}

/** Bút lông: ngòi dẹt nghiêng 45°, quét thành các tứ giác → nét thanh nét đậm theo hướng viết */
function brushPath(s: Stroke): Path2D {
  let path = pathCache.get(s);
  if (path) return path;
  path = new Path2D();
  const pts = smoothPoints(s.points, 2);
  const a = -Math.PI / 4;
  const half = (p: number) => (s.size * 1.7 * (0.55 + 0.45 * Math.min(1, Math.max(0.05, p)))) / 2;
  const nx = Math.cos(a), ny = Math.sin(a);
  const thin = Math.max(0.35, s.size * 0.12); // độ dày tối thiểu (nét thanh)
  for (let i = 0; i < pts.length; i++) {
    const [x, y, p] = pts[i];
    const h1 = half(p);
    // điểm: hình bình hành nhỏ (đầu ngòi)
    const quad = (ax: number, ay: number, bx: number, by: number, ha: number, hb: number) => {
      const c = [[ax - nx * ha, ay - ny * ha], [bx - nx * hb, by - ny * hb], [bx + nx * hb, by + ny * hb], [ax + nx * ha, ay + ny * ha]];
      // cùng chiều để tô nonzero không thủng
      let area = 0; for (let k = 0; k < 4; k++) { const [x1, y1] = c[k], [x2, y2] = c[(k + 1) % 4]; area += x1 * y2 - x2 * y1; }
      if (area < 0) c.reverse();
      path!.moveTo(c[0][0], c[0][1]); for (let k = 1; k < 4; k++) path!.lineTo(c[k][0], c[k][1]); path!.closePath();
    };
    path.moveTo(x + thin, y); path.arc(x, y, thin, 0, Math.PI * 2);
    if (i < pts.length - 1) { const [x2, y2, p2] = pts[i + 1]; quad(x, y, x2, y2, h1, half(p2)); }
  }
  pathCache.set(s, path);
  return path;
}

/** Hạt chì: mẫu nhiễu theo màu (giữ lại cho mỗi màu) */
const grainCache = new Map<string, HTMLCanvasElement | OffscreenCanvas>();
function grain(color: string) {
  let c = grainCache.get(color);
  if (c) return c;
  const N = 64;
  c = typeof document !== 'undefined' ? Object.assign(document.createElement('canvas'), { width: N, height: N }) : new OffscreenCanvas(N, N);
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.fillStyle = color; g.fillRect(0, 0, N, N);
  const img = g.getImageData(0, 0, N, N);
  let seed = 12345;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let i = 3; i < img.data.length; i += 4) img.data[i] = Math.round(255 * (0.25 + 0.75 * rnd() ** 0.6));
  g.putImageData(img, 0, 0);
  grainCache.set(color, c);
  return c;
}

/** Vẽ một nét lên ctx (toạ độ trang). alpha dùng cho bút nháp đang mờ dần. */
export function drawStroke(ctx: CanvasRenderingContext2D, s: Stroke, alpha = 1) {
  if (!s.points.length) return;
  ctx.save();
  if (s.tool === 'highlighter') {
    ctx.globalAlpha = HIGHLIGHT_ALPHA * alpha;
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.size;
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'round';
    ctx.stroke(polyPath(s));
  } else if (s.tool === 'dashed' || s.geom) {
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.size * 0.9;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (s.tool === 'dashed') ctx.setLineDash([s.size * 3.2, s.size * 2.6]);
    if (s.points.length === 1) {
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.points[0][0], s.points[0][1], s.size * 0.45, 0, Math.PI * 2);
      ctx.fill();
    } else ctx.stroke(polyPath(s));
  } else if (s.nib === 'felt') {
    ctx.globalAlpha = alpha * 0.92;
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.size;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (s.points.length === 1) { ctx.fillStyle = s.color; ctx.beginPath(); ctx.arc(s.points[0][0], s.points[0][1], s.size / 2, 0, Math.PI * 2); ctx.fill(); }
    else ctx.stroke(polyPath(s));
  } else if (s.nib === 'brush') {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = s.color;
    ctx.fill(brushPath(s), 'nonzero');
  } else if (s.nib === 'pencil') {
    ctx.globalAlpha = alpha * 0.9;
    const pat = ctx.createPattern(grain(s.color) as CanvasImageSource, 'repeat');
    ctx.fillStyle = pat ?? s.color;
    ctx.fill(inkPath(s), 'nonzero');
  } else {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = s.color;
    ctx.fill(inkPath(s), 'nonzero');
  }
  ctx.restore();
}

/**
 * Bộ lọc làm mượt khi thu điểm — bộ lọc "One Euro" (thích nghi theo tốc độ):
 *  - bút đi chậm (viết chữ nhỏ, chấm dấu) → lọc mạnh, khử rung tay;
 *  - bút đi nhanh (gạch dài) → lọc nhẹ, nét bám sát đầu bút, không trễ.
 * strength 0..1: độ mượt do giáo viên chọn (Cài đặt / thanh "Độ mượt").
 */
export class InkSmoother {
  private last: InkPoint | null = null;
  private dx = 0;
  private dy = 0;
  private t = 0;
  private readonly minCut: number;
  private readonly beta: number;
  constructor(strength = 0.5) {
    const s = Math.min(1, Math.max(0, strength));
    // tần số cắt khi đứng yên: càng thấp càng mượt (Hz)
    this.minCut = 6 - 4.6 * s;
    this.beta = 0.012 + 0.03 * (1 - s);
  }
  reset() { this.last = null; }
  private static alpha(cut: number, dt: number) {
    const tau = 1 / (2 * Math.PI * cut);
    return 1 / (1 + tau / dt);
  }
  push(x: number, y: number, p: number, timeMs = performance.now()): InkPoint | null {
    if (!this.last) { this.last = [x, y, p]; this.t = timeMs; this.dx = this.dy = 0; return this.last; }
    const dt = Math.max(1 / 240, (timeMs - this.t) / 1000);
    this.t = timeMs;
    // đạo hàm (tốc độ) đã lọc
    const ad = InkSmoother.alpha(1, dt);
    this.dx += ad * ((x - this.last[0]) / dt - this.dx);
    this.dy += ad * ((y - this.last[1]) / dt - this.dy);
    const speed = Math.hypot(this.dx, this.dy);
    const a = InkSmoother.alpha(this.minCut + this.beta * speed, dt);
    const nx = this.last[0] + a * (x - this.last[0]);
    const ny = this.last[1] + a * (y - this.last[1]);
    const np = this.last[2] + (p - this.last[2]) * 0.45;
    if (Math.hypot(nx - this.last[0], ny - this.last[1]) < 0.3) return null;
    this.last = [nx, ny, np];
    return this.last;
  }
}
