// Vẽ đồ thị hàm số, bảng biến thiên, miền nghiệm theo phong cách sách giáo khoa → canvas (để chèn vào sổ hoặc file Word).
import { compile, prettyNumber } from './expr';
import { survey, type Survey } from './analyze';
import { parseSystem, parseIneq, vertices, autoWindow as regionWindow, type Ineq } from './ineq';
import { buildScene, type SolidSpec } from '../solid/model';
import { renderScene, DEFAULT_VIEW, type View } from '../solid/render';

export interface GraphSpec {
  kind: 'graph';
  fns: { expr: string; color?: string; label?: string }[];
  xmin?: number; xmax?: number; ymin?: number; ymax?: number;
  /** điểm đánh dấu (kẻ đường gióng nét đứt tới hai trục) */
  points?: { x: number; y: number; label?: string }[];
  asymptotes?: boolean;
  grid?: boolean;
  /** ẩn số trên trục (chỉ để hình dạng) */
  hideNumbers?: boolean;
}
export interface BBTSpec { kind: 'bbt'; expr: string; fname?: string; lo?: number; hi?: number }
export interface RegionSpec { kind: 'region'; ineqs: string[]; xmin?: number; xmax?: number; ymin?: number; ymax?: number; mode?: 'hatch' | 'shade'; showVertices?: boolean; lineNames?: boolean }
export interface SolidFigure { kind: 'solid'; solid: SolidSpec; view?: Partial<View> }
export type FigureSpec = GraphSpec | BBTSpec | RegionSpec | SolidFigure;

const FONT = '"Times New Roman", "Noto Serif", serif';

function canvas(w: number, h: number, scale: number) {
  const c = document.createElement('canvas');
  c.width = Math.round(w * scale); c.height = Math.round(h * scale);
  const ctx = c.getContext('2d')!;
  ctx.scale(scale, scale);
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
  return { c, ctx };
}

/** Khung nhìn tự động dựa vào khảo sát */
function autoWindow(spec: GraphSpec) {
  let xs: number[] = [], ys: number[] = [];
  for (const fn of spec.fns) {
    try {
      const s = survey(fn.expr, -20, 20);
      xs.push(...s.xs);
      s.vals.forEach(([a, b]) => ys.push(a, b));
      ys.push(...s.hAsym);
      for (const h of s.hAsym) ys.push(h - 4, h + 4);
      for (const v of s.vAsym) xs.push(v - 4, v + 4);
      const f = compile(fn.expr);
      ys.push(f(0));
    } catch { /* bỏ qua */ }
  }
  for (const p of spec.points ?? []) { xs.push(p.x); ys.push(p.y); }
  xs = xs.filter(Number.isFinite); ys = ys.filter((v) => Number.isFinite(v) && Math.abs(v) < 1e4);
  const x0 = Math.min(-1, ...xs) - 2, x1 = Math.max(1, ...xs) + 2;
  const y0 = Math.min(-1, ...ys) - 1.5, y1 = Math.max(1, ...ys) + 1.5;
  return { xmin: spec.xmin ?? Math.floor(x0), xmax: spec.xmax ?? Math.ceil(x1), ymin: spec.ymin ?? Math.floor(y0), ymax: spec.ymax ?? Math.ceil(y1) };
}

function niceStep(range: number, target: number) {
  const raw = range / target, p = Math.pow(10, Math.floor(Math.log10(raw)));
  for (const m of [1, 2, 5, 10]) if (raw <= m * p) return m * p;
  return 10 * p;
}

export function drawGraph(spec: GraphSpec, scale = 2, W = 520, H = 420): HTMLCanvasElement {
  const win = autoWindow(spec);
  const { c, ctx } = canvas(W, H, scale);
  const pad = 26;
  const sx = (W - 2 * pad) / (win.xmax - win.xmin), sy = (H - 2 * pad) / (win.ymax - win.ymin);
  // giữ tỉ lệ 1:1 nếu chênh lệch không quá lớn
  const k = Math.min(sx, sy), ux = Math.abs(sx / sy - 1) < 1.5 ? k : sx, uy = Math.abs(sx / sy - 1) < 1.5 ? k : sy;
  const cx = (W - ux * (win.xmax - win.xmin)) / 2, cy = (H - uy * (win.ymax - win.ymin)) / 2;
  const X = (x: number) => cx + (x - win.xmin) * ux, Y = (y: number) => H - cy - (y - win.ymin) * uy;
  const ox = X(Math.min(Math.max(0, win.xmin), win.xmax)), oy = Y(Math.min(Math.max(0, win.ymin), win.ymax));
  const step = Math.max(win.xmax - win.xmin > 4 ? 1 : 0.5, niceStep(win.xmax - win.xmin, 12)), stepY = Math.max(win.ymax - win.ymin > 4 ? 1 : 0.5, niceStep(win.ymax - win.ymin, 10));
  // lưới
  if (spec.grid) {
    ctx.strokeStyle = '#e3e7ee'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = Math.ceil(win.xmin / step) * step; x <= win.xmax; x += step) { ctx.moveTo(X(x), Y(win.ymin)); ctx.lineTo(X(x), Y(win.ymax)); }
    for (let y = Math.ceil(win.ymin / stepY) * stepY; y <= win.ymax; y += stepY) { ctx.moveTo(X(win.xmin), Y(y)); ctx.lineTo(X(win.xmax), Y(y)); }
    ctx.stroke();
  }
  // trục
  ctx.strokeStyle = '#000'; ctx.fillStyle = '#000'; ctx.lineWidth = 1.2;
  const arrow = (x1: number, y1: number, x2: number, y2: number) => {
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    const a = Math.atan2(y2 - y1, x2 - x1);
    ctx.beginPath(); ctx.moveTo(x2, y2); ctx.lineTo(x2 - 9 * Math.cos(a - 0.35), y2 - 9 * Math.sin(a - 0.35)); ctx.lineTo(x2 - 9 * Math.cos(a + 0.35), y2 - 9 * Math.sin(a + 0.35)); ctx.closePath(); ctx.fill();
  };
  arrow(X(win.xmin) - 6, oy, X(win.xmax) + 14, oy);
  arrow(ox, Y(win.ymin) + 6, ox, Y(win.ymax) - 14);
  ctx.font = `italic 17px ${FONT}`;
  ctx.fillText('x', X(win.xmax) + 6, oy + 18);
  ctx.fillText('y', ox - 16, Y(win.ymax) - 6);
  ctx.font = `italic 16px ${FONT}`;
  ctx.fillText('O', ox - 15, oy + 17);
  // vạch chia
  ctx.font = `14px ${FONT}`;
  ctx.textAlign = 'center';
  if (!spec.hideNumbers) {
    for (let x = Math.ceil(win.xmin / step) * step; x <= win.xmax + 1e-9; x += step) {
      if (Math.abs(x) < 1e-9) continue;
      ctx.beginPath(); ctx.moveTo(X(x), oy - 3); ctx.lineTo(X(x), oy + 3); ctx.stroke();
      ctx.fillText(prettyNumber(x).replace('−', '-'), X(x), oy + 17);
    }
    ctx.textAlign = 'right';
    for (let y = Math.ceil(win.ymin / stepY) * stepY; y <= win.ymax + 1e-9; y += stepY) {
      if (Math.abs(y) < 1e-9) continue;
      ctx.beginPath(); ctx.moveTo(ox - 3, Y(y)); ctx.lineTo(ox + 3, Y(y)); ctx.stroke();
      ctx.fillText(prettyNumber(y).replace('−', '-'), ox - 6, Y(y) + 5);
    }
  }
  // tiệm cận
  const sv: Survey[] = [];
  for (const fn of spec.fns) { try { sv.push(survey(fn.expr, win.xmin - 5, win.xmax + 5)); } catch { /* */ } }
  if (spec.asymptotes !== false) {
    ctx.save(); ctx.beginPath(); ctx.rect(X(win.xmin), Y(win.ymax), X(win.xmax) - X(win.xmin), Y(win.ymin) - Y(win.ymax)); ctx.clip();
    ctx.setLineDash([6, 5]); ctx.strokeStyle = '#555'; ctx.lineWidth = 1;
    for (const s of sv) {
      for (const a of s.vAsym) if (a > win.xmin && a < win.xmax) { ctx.beginPath(); ctx.moveTo(X(a), Y(win.ymin)); ctx.lineTo(X(a), Y(win.ymax)); ctx.stroke(); }
      for (const b of s.hAsym) if (b > win.ymin && b < win.ymax) { ctx.beginPath(); ctx.moveTo(X(win.xmin), Y(b)); ctx.lineTo(X(win.xmax), Y(b)); ctx.stroke(); }
      if (s.oblique) { const { a, b } = s.oblique; ctx.beginPath(); ctx.moveTo(X(win.xmin), Y(a * win.xmin + b)); ctx.lineTo(X(win.xmax), Y(a * win.xmax + b)); ctx.stroke(); }
    }
    ctx.restore();
  }
  // điểm đánh dấu + đường gióng
  ctx.save();
  for (const p of spec.points ?? []) {
    ctx.setLineDash([4, 4]); ctx.strokeStyle = '#444'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(X(p.x), oy); ctx.lineTo(X(p.x), Y(p.y)); ctx.lineTo(ox, Y(p.y)); ctx.stroke();
    ctx.setLineDash([]); ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), 2.6, 0, Math.PI * 2); ctx.fill();
    if (p.label) { ctx.font = `italic 15px ${FONT}`; ctx.textAlign = 'left'; ctx.fillText(p.label, X(p.x) + 5, Y(p.y) - 6); }
  }
  ctx.restore();
  // đường cong (cắt khi gián đoạn)
  ctx.save();
  ctx.beginPath(); ctx.rect(X(win.xmin) - 1, Y(win.ymax) - 1, X(win.xmax) - X(win.xmin) + 2, Y(win.ymin) - Y(win.ymax) + 2); ctx.clip();
  spec.fns.forEach((fn) => {
    let f: (x: number) => number;
    try { f = compile(fn.expr); } catch { return; }
    ctx.strokeStyle = fn.color ?? '#000'; ctx.lineWidth = 2;
    ctx.beginPath();
    let pen = false, prev = NaN;
    const n = 1600, ySpan = win.ymax - win.ymin;
    for (let i = 0; i <= n; i++) {
      const x = win.xmin + ((win.xmax - win.xmin) * i) / n, y = f(x);
      if (!Number.isFinite(y) || Math.abs(y - win.ymin) > ySpan * 20) { pen = false; prev = NaN; continue; }
      if (pen && Number.isFinite(prev) && Math.abs(y - prev) > ySpan * 2) pen = false; // nhảy qua tiệm cận đứng
      if (!pen) { ctx.moveTo(X(x), Y(y)); pen = true; } else ctx.lineTo(X(x), Y(y));
      prev = y;
    }
    ctx.stroke();
    if (fn.label) { ctx.font = `italic 16px ${FONT}`; ctx.fillStyle = fn.color ?? '#000'; ctx.textAlign = 'left'; const x = win.xmax - (win.xmax - win.xmin) * 0.12, y = f(x); if (Number.isFinite(y) && y < win.ymax && y > win.ymin) ctx.fillText(fn.label, X(x) + 4, Y(y) - 8); }
  });
  ctx.restore();
  return c;
}

/** Bảng biến thiên tính từ biểu thức (chính xác theo khảo sát) */
export function drawBBT(spec: BBTSpec, scale = 2): HTMLCanvasElement {
  const s = survey(spec.expr, spec.lo ?? -50, spec.hi ?? 50);
  const fname = spec.fname ?? 'y';
  const cols = s.xs.length + 2;
  const colW = 86, firstW = 64, rowH = [38, 34, 92];
  const W = firstW + colW * (cols - 1) + 60, H = rowH[0] + rowH[1] + rowH[2] + 2;
  const { c, ctx } = canvas(W, H, scale);
  ctx.strokeStyle = '#000'; ctx.fillStyle = '#000'; ctx.lineWidth = 1.2;
  const y1 = rowH[0], y2 = y1 + rowH[1], y3 = y2 + rowH[2];
  ctx.strokeRect(1, 1, W - 2, y3 - 1);
  ctx.beginPath(); ctx.moveTo(1, y1); ctx.lineTo(W - 1, y1); ctx.moveTo(1, y2); ctx.lineTo(W - 1, y2); ctx.moveTo(firstW, 1); ctx.lineTo(firstW, y3); ctx.stroke();
  const colX = (i: number) => firstW + 24 + i * colW; // i = 0..cols-1
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const text = (s2: string, x: number, y: number, italic = false) => { ctx.font = `${italic ? 'italic ' : ''}17px ${FONT}`; ctx.fillText(s2, x, y); };
  text('x', firstW / 2, y1 / 2, true);
  text(fname === 'y' ? "y'" : `${fname.replace(/\(x\)/, '')}'(x)`, firstW / 2, y1 + rowH[1] / 2, true);
  text(fname, firstW / 2, y2 + rowH[2] / 2, true);
  const labels = ['−∞', ...s.xs.map((x) => prettyNumber(x)), '+∞'];
  labels.forEach((l, i) => text(l, colX(i), y1 / 2));
  // hàng y'
  s.signs.forEach((sg, i) => text(sg === '-' ? '−' : sg, (colX(i) + colX(i + 1)) / 2, y1 + rowH[1] / 2));
  s.kinds.forEach((k, i) => {
    const x = colX(i + 1);
    if (k === 'crit') text('0', x, y1 + rowH[1] / 2);
    else { ctx.beginPath(); ctx.moveTo(x - 2, y1); ctx.lineTo(x - 2, y3); ctx.moveTo(x + 2, y1); ctx.lineTo(x + 2, y3); ctx.stroke(); }
  });
  // hàng y: mỗi mốc có giá trị trái/phải và vị trí (trên/dưới)
  const top = y2 + 18, bot = y3 - 16, mid = (y2 + y3) / 2;
  const n = cols - 1; // số khoảng
  const sg = (i: number) => s.signs[i];
  type End = { x: number; y: number; v: number };
  const startOf = (i: number): End => {
    // đầu khoảng i
    const up = sg(i) === '+';
    if (i === 0) return { x: colX(0), y: up ? bot : sg(i) === '-' ? top : mid, v: s.limLeft };
    const k = s.kinds[i - 1], v = s.vals[i - 1][1];
    const y = v === Infinity ? top : v === -Infinity ? bot : up ? bot : sg(i) === '-' ? top : mid;
    return { x: colX(i) + (k === 'pole' ? 16 : 0), y, v };
  };
  const endOf = (i: number): End => {
    const up = sg(i) === '+';
    if (i === n - 1) return { x: colX(n), y: up ? top : sg(i) === '-' ? bot : mid, v: s.limRight };
    const k = s.kinds[i], v = s.vals[i][0];
    const y = v === Infinity ? top : v === -Infinity ? bot : up ? top : sg(i) === '-' ? bot : mid;
    return { x: colX(i + 1) - (k === 'pole' ? 16 : 0), y, v };
  };
  const shown = new Set<string>();
  const show = (e: End) => {
    const key = `${Math.round(e.x)}|${Math.round(e.y)}`;
    if (shown.has(key) || Number.isNaN(e.v)) return;
    shown.add(key);
    text(prettyNumber(e.v), e.x, e.y);
  };
  for (let i = 0; i < n; i++) {
    const a = startOf(i), b = endOf(i);
    show(a); show(b);
    if (sg(i) === '0') continue;
    const ax1 = a.x + 18, ax2 = b.x - 18;
    const ay1 = a.y + (b.y > a.y ? 10 : -10), ay2 = b.y + (b.y > a.y ? -10 : 10);
    ctx.beginPath(); ctx.moveTo(ax1, ay1); ctx.lineTo(ax2, ay2); ctx.stroke();
    const ang = Math.atan2(ay2 - ay1, ax2 - ax1);
    ctx.beginPath(); ctx.moveTo(ax2, ay2); ctx.lineTo(ax2 - 8 * Math.cos(ang - 0.4), ay2 - 8 * Math.sin(ang - 0.4)); ctx.lineTo(ax2 - 8 * Math.cos(ang + 0.4), ay2 - 8 * Math.sin(ang + 0.4)); ctx.closePath(); ctx.fill();
  }
  return c;
}

/** Một bất phương trình (giữ tên cũ cho mã khác dùng) */
export function parseLinearIneq(s: string): Ineq { return parseIneq(s); }

type P2 = [number, number];
/** Cắt đa giác bởi nửa mặt phẳng a x + b y + c ≤ 0 (Sutherland–Hodgman) */
function clipHalf(poly: P2[], a: number, b: number, c: number): P2[] {
  const out: P2[] = [];
  const f = (p: P2) => a * p[0] + b * p[1] + c;
  for (let i = 0; i < poly.length; i++) {
    const P = poly[i], Q = poly[(i + 1) % poly.length];
    const fp = f(P), fq = f(Q);
    if (fp <= 0) out.push(P);
    if ((fp < 0 && fq > 0) || (fp > 0 && fq < 0)) { const t = fp / (fp - fq); out.push([P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t]); }
  }
  return out;
}
const lessSide = (q: Ineq): [number, number, number] => (q.op === '<' || q.op === '<=' ? [q.a, q.b, q.c] : [-q.a, -q.b, -q.c]);

/** Miền nghiệm hệ bất phương trình bậc nhất hai ẩn.
 *  mode 'hatch' (mặc định, như SGK): gạch bỏ phần không thoả; 'shade': tô màu miền nghiệm. */
export function drawRegion(spec: RegionSpec, scale = 2): HTMLCanvasElement {
  const ineqs = parseSystem(spec.ineqs.join('\n'));
  if (!ineqs.length) throw new Error('Chưa có bất phương trình');
  const auto = regionWindow(ineqs);
  const win = { xmin: spec.xmin ?? auto.xmin, xmax: spec.xmax ?? auto.xmax, ymin: spec.ymin ?? auto.ymin, ymax: spec.ymax ?? auto.ymax };
  if (!(win.xmax > win.xmin && win.ymax > win.ymin)) throw new Error('Khung nhìn không hợp lệ');
  const pad = 30, maxSide = 460;
  const u = Math.min(maxSide / (win.xmax - win.xmin), maxSide / (win.ymax - win.ymin), 60);
  const W = Math.round((win.xmax - win.xmin) * u + 2 * pad), H = Math.round((win.ymax - win.ymin) * u + 2 * pad);
  const { c, ctx } = canvas(W, H, scale);
  const X = (x: number) => pad + (x - win.xmin) * u, Y = (y: number) => H - pad - (y - win.ymin) * u;
  const rect: P2[] = [[win.xmin, win.ymin], [win.xmax, win.ymin], [win.xmax, win.ymax], [win.xmin, win.ymax]];
  const path = (poly: P2[]) => { ctx.beginPath(); poly.forEach(([x, y], i) => (i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y)))); ctx.closePath(); };
  // miền nghiệm (đa giác trong khung)
  let sol = rect;
  for (const q of ineqs) { const [a, b, cc] = lessSide(q); sol = clipHalf(sol, a, b, cc); if (!sol.length) break; }
  if ((spec.mode ?? 'hatch') === 'shade') {
    if (sol.length) { path(sol); ctx.fillStyle = 'rgba(31,111,214,0.18)'; ctx.fill(); }
  } else {
    for (const q of ineqs) {
      const [a, b, cc] = lessSide(q);
      const rej = clipHalf(rect, -a, -b, -cc); // phần bị loại
      if (rej.length < 3) continue;
      ctx.save(); path(rej); ctx.clip();
      ctx.strokeStyle = 'rgba(70,80,100,0.5)'; ctx.lineWidth = 0.9;
      ctx.beginPath();
      for (let k = -H; k < W + H; k += 8) { ctx.moveTo(k, 0); ctx.lineTo(k + H, H); }
      ctx.stroke(); ctx.restore();
    }
  }
  // trục toạ độ
  ctx.strokeStyle = '#000'; ctx.fillStyle = '#000'; ctx.lineWidth = 1.2;
  const ox = X(Math.min(Math.max(0, win.xmin), win.xmax)), oy = Y(Math.min(Math.max(0, win.ymin), win.ymax));
  const arrow = (x1: number, y1: number, x2: number, y2: number) => {
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    const t = Math.atan2(y2 - y1, x2 - x1);
    ctx.beginPath(); ctx.moveTo(x2, y2); ctx.lineTo(x2 - 9 * Math.cos(t - 0.35), y2 - 9 * Math.sin(t - 0.35)); ctx.lineTo(x2 - 9 * Math.cos(t + 0.35), y2 - 9 * Math.sin(t + 0.35)); ctx.closePath(); ctx.fill();
  };
  arrow(X(win.xmin) - 4, oy, X(win.xmax) + 14, oy);
  arrow(ox, Y(win.ymin) + 4, ox, Y(win.ymax) - 14);
  ctx.font = `italic 16px ${FONT}`; ctx.textAlign = 'left';
  ctx.fillText('x', X(win.xmax) + 4, oy + 18); ctx.fillText('y', ox - 15, Y(win.ymax) - 6); ctx.fillText('O', ox - 15, oy + 16);
  const step = Math.max(1, niceStep(Math.max(win.xmax - win.xmin, win.ymax - win.ymin), 12));
  ctx.font = `13px ${FONT}`; ctx.textAlign = 'center';
  for (let x = Math.ceil(win.xmin / step) * step; x <= win.xmax; x += step) if (Math.abs(x) > 1e-9) { ctx.fillText(prettyNumber(x).replace('−', '-'), X(x), oy + 15); ctx.beginPath(); ctx.moveTo(X(x), oy - 3); ctx.lineTo(X(x), oy + 3); ctx.stroke(); }
  ctx.textAlign = 'right';
  for (let y = Math.ceil(win.ymin / step) * step; y <= win.ymax; y += step) if (Math.abs(y) > 1e-9) { ctx.fillText(prettyNumber(y).replace('−', '-'), ox - 5, Y(y) + 4); ctx.beginPath(); ctx.moveTo(ox - 3, Y(y)); ctx.lineTo(ox + 3, Y(y)); ctx.stroke(); }
  // đường biên (nét đứt nếu bất đẳng thức chặt), tên d₁, d₂…
  ctx.save();
  ctx.beginPath(); ctx.rect(X(win.xmin), Y(win.ymax), X(win.xmax) - X(win.xmin), Y(win.ymin) - Y(win.ymax)); ctx.clip();
  const labels: { x: number; y: number; t: string }[] = [];
  ineqs.forEach((q, i) => {
    // đoạn biên nằm trong khung
    let seg = rect;
    seg = clipHalf(seg, q.a, q.b, q.c + 1e-9); seg = clipHalf(seg, -q.a, -q.b, -q.c + 1e-9);
    ctx.setLineDash(q.op === '<' || q.op === '>' ? [6, 4] : []);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    if (Math.abs(q.b) > 1e-12) { const yy = (x: number) => -(q.a * x + q.c) / q.b; ctx.moveTo(X(win.xmin), Y(yy(win.xmin))); ctx.lineTo(X(win.xmax), Y(yy(win.xmax))); }
    else { const x = -q.c / q.a; ctx.moveTo(X(x), Y(win.ymin)); ctx.lineTo(X(x), Y(win.ymax)); }
    ctx.stroke();
    if (spec.lineNames ?? ineqs.length > 1) {
      // đặt tên gần đầu đường nằm trong khung, lệch khỏi trục
      const pts = seg.filter(() => true);
      if (pts.length) {
        const far = pts.reduce((m, p) => (X(p[0]) - Y(p[1]) > X(m[0]) - Y(m[1]) ? p : m), pts[0]);
        labels.push({ x: Math.min(X(far[0]), W - pad - 14), y: Math.max(Y(far[1]), pad + 10), t: `d${'₁₂₃₄₅₆₇₈₉'[i] ?? i + 1}` });
      }
    }
  });
  ctx.restore();
  ctx.setLineDash([]); ctx.font = `italic 15px ${FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = '#000';
  for (const l of labels) { ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fillRect(l.x - 11, l.y - 13, 22, 17); ctx.fillStyle = '#000'; ctx.fillText(l.t, l.x, l.y); }
  // đỉnh của miền nghiệm
  if (spec.showVertices ?? true) {
    ctx.font = `13px ${FONT}`;
    for (const v of vertices(ineqs)) {
      if (v.x < win.xmin || v.x > win.xmax || v.y < win.ymin || v.y > win.ymax) continue;
      ctx.beginPath(); ctx.arc(X(v.x), Y(v.y), 3, 0, Math.PI * 2); ctx.fill();
      if (spec.showVertices) { ctx.textAlign = 'left'; ctx.fillText(`(${prettyNumber(v.x)}; ${prettyNumber(v.y)})`, X(v.x) + 5, Y(v.y) - 6); }
    }
  }
  return c;
}

export function drawFigure(spec: FigureSpec, scale = 2): HTMLCanvasElement {
  if (spec.kind === 'graph') return drawGraph(spec, scale);
  if (spec.kind === 'bbt') return drawBBT(spec, scale);
  if (spec.kind === 'solid') return renderScene(buildScene(spec.solid).scene, { ...DEFAULT_VIEW, ...spec.view }, { scale, width: 360, height: 340 });
  return drawRegion(spec, scale);
}
