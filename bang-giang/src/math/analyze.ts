// Khảo sát hàm số bằng số học: điểm tới hạn, điểm gián đoạn, giới hạn ở vô cực, tiệm cận → bảng biến thiên.
import { compile, prettyNumber } from './expr';

export interface Survey {
  /** các mốc x trên bảng (không gồm ±∞), tăng dần */
  xs: number[];
  /** loại mốc: cực trị/điểm dừng ('crit'), điểm không xác định ('pole') */
  kinds: ('crit' | 'pole')[];
  /** dấu y' trên từng khoảng (xs.length+1 khoảng) */
  signs: ('+' | '-' | '0')[];
  /** giá trị/giới hạn hai bên mỗi mốc: [trái, phải]; với crit hai giá trị bằng nhau */
  vals: [number, number][];
  limLeft: number;  // x → −∞
  limRight: number; // x → +∞
  hAsym: number[];  // tiệm cận ngang
  vAsym: number[];  // tiệm cận đứng
  oblique: { a: number; b: number } | null;
  domainMin: number; domainMax: number;
}

const BIG = 1e7;

function limitAt(f: (x: number) => number, x0: number, side: -1 | 1): number {
  const vals: number[] = [];
  for (const h of [1e-3, 1e-4, 1e-5, 1e-6]) vals.push(f(x0 + side * h));
  const [, , a, b] = vals;
  if (!Number.isFinite(a) || !Number.isFinite(b)) return NaN;
  if (Math.abs(b) > 1e4 && Math.abs(b) > Math.abs(a) * 3) return b > 0 ? Infinity : -Infinity;
  return Math.abs(a - b) < 1e-3 * Math.max(1, Math.abs(b)) ? roundNice(b) : NaN;
}

function limitInf(f: (x: number) => number, side: -1 | 1): number {
  const a = f(side * 1e5), b = f(side * 1e7);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return NaN;
  if (Math.abs(b) > 1e5 && Math.abs(b) > Math.abs(a) * 2) return b > 0 ? Infinity : -Infinity;
  if (Math.abs(a - b) < 1e-3 * Math.max(1, Math.abs(b))) return roundNice(b);
  return NaN;
}

/** Làm tròn về số "đẹp" gần nhất (khử sai số số học) */
export function roundNice(v: number): number {
  if (!Number.isFinite(v)) return v;
  const r = Math.round(v);
  if (Math.abs(v - r) < 1e-6) return r;
  for (let d = 2; d <= 24; d++) { const n = Math.round(v * d); if (Math.abs(v - n / d) < 1e-6) return n / d; }
  return v;
}

function bisect(g: (x: number) => number, a: number, b: number): number {
  let fa = g(a);
  if (fa === 0) return a;
  for (let i = 0; i < 80; i++) {
    const m = (a + b) / 2, fm = g(m);
    if (!Number.isFinite(fm) || fm === 0) return m;
    if ((fa < 0) === (fm < 0)) { a = m; fa = fm; } else b = m;
  }
  return (a + b) / 2;
}

/** Khảo sát f trên [lo, hi] (mặc định −50..50 cho điểm đặc biệt) */
export function survey(expr: string, lo = -50, hi = 50): Survey {
  const f = compile(expr);
  const d = (x: number) => { const h = 1e-6 * Math.max(1, Math.abs(x)); return (f(x + h) - f(x - h)) / (2 * h); };
  const N = 20000;
  const step = (hi - lo) / N;
  // 1) điểm không xác định (cực) và miền xác định
  const poles: number[] = [];
  let prevX = lo, prevY = f(lo);
  let domainMin = Infinity, domainMax = -Infinity;
  for (let i = 1; i <= N; i++) {
    const x = lo + i * step, y = f(x);
    if (Number.isFinite(y)) { domainMin = Math.min(domainMin, x); domainMax = Math.max(domainMax, x); }
    if (Number.isFinite(prevY) && Number.isFinite(y) && (prevY > 0) !== (y > 0) && Math.max(Math.abs(prevY), Math.abs(y)) > 1e3) {
      // đổi dấu kèm giá trị rất lớn → có thể là tiệm cận đứng (kiểm tra lại bằng 1/f)
      const p = bisect((t) => 1 / f(t), prevX, x);
      if (Math.abs(f(p)) > 1e6 || !Number.isFinite(f(p))) poles.push(roundNice(p));
    }
    // điểm cô lập không xác định (mẫu bằng 0 tại đúng nút)
    if (!Number.isFinite(y) && Number.isFinite(f(x - step / 3)) && Number.isFinite(f(x + step / 3))) poles.push(roundNice(x));
    prevX = x; prevY = y;
  }
  // gộp cực trùng nhau
  const P = [...new Set(poles.map((p) => Math.round(p * 1e6) / 1e6))].sort((a, b) => a - b);
  // 2) điểm tới hạn: đổi dấu y'
  const crit: number[] = [];
  let px = lo, pd = d(lo);
  for (let i = 1; i <= N; i++) {
    const x = lo + i * step, dv = d(x);
    if (!Number.isFinite(dv) || Math.abs(dv) > 1e6) { px = x; pd = NaN; continue; }
    if (dv === 0) continue; // giữ dấu khác 0 gần nhất
    if (Number.isFinite(pd) && pd !== 0 && (pd > 0) !== (dv > 0)) {
      const c = bisect(d, px, x);
      if (!P.some((p) => Math.abs(p - c) < 1e-4) && Number.isFinite(f(c))) crit.push(roundNice(c));
    }
    px = x; pd = dv;
  }
  // nghiệm kép của y' (không đổi dấu) không đưa vào bảng; điểm y'=0 không đổi dấu bỏ qua
  const marks = [...crit.map((x) => ({ x, k: 'crit' as const })), ...P.map((x) => ({ x, k: 'pole' as const }))].sort((a, b) => a.x - b.x);
  const xs = marks.map((m) => m.x), kinds = marks.map((m) => m.k);
  // dấu y' trên từng khoảng
  const signs: ('+' | '-' | '0')[] = [];
  const bounds = [-Infinity, ...xs, Infinity];
  for (let i = 0; i < bounds.length - 1; i++) {
    let a = bounds[i], b = bounds[i + 1];
    if (!Number.isFinite(a)) a = (Number.isFinite(b) ? b : 0) - 10;
    if (!Number.isFinite(b)) b = a + 20;
    let s = 0, n = 0;
    for (let k = 1; k < 10; k++) { const v = d(a + ((b - a) * k) / 10); if (Number.isFinite(v)) { s += Math.sign(v); n++; } }
    signs.push(!n ? '0' : s > 0 ? '+' : s < 0 ? '-' : '0');
  }
  const vals: [number, number][] = marks.map((m) => m.k === 'crit' ? [roundNice(f(m.x)), roundNice(f(m.x))] : [limitAt(f, m.x, -1), limitAt(f, m.x, 1)]);
  const limLeft = limitInf(f, -1), limRight = limitInf(f, 1);
  const hAsym = [...new Set([limLeft, limRight].filter(Number.isFinite))];
  let oblique: Survey['oblique'] = null;
  if (!hAsym.length) {
    const a1 = f(BIG) / BIG, a2 = f(BIG * 10) / (BIG * 10);
    if (Number.isFinite(a1) && Math.abs(a1 - a2) < 1e-4 && Math.abs(a2) > 1e-6 && Math.abs(a2) < 1e4) {
      const a = roundNice(a2);
      const b1 = f(1e6) - a * 1e6, b2 = f(1e7) - a * 1e7;
      if (Math.abs(b1 - b2) < 1e-3 * Math.max(1, Math.abs(b2))) oblique = { a, b: roundNice(b2) };
    }
  }
  return { xs, kinds, signs, vals, limLeft, limRight, hAsym, vAsym: P, oblique, domainMin, domainMax };
}

export const fmt = (v: number) => prettyNumber(v);
