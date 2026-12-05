// Thuật toán số cho máy tính: tích phân, đạo hàm, nghiệm đa thức, hệ phương trình (phân số chính xác),
// hồi quy, phân phối xác suất.

// ---------------- Phân số chính xác (BigInt) ----------------
export class Frac {
  constructor(public n: bigint, public d: bigint = 1n) {
    if (d === 0n) throw new Error('Math ERROR');
    if (d < 0n) { this.n = -n; this.d = -d; }
    const g = gcdBig(this.n < 0n ? -this.n : this.n, this.d);
    if (g > 1n) { this.n /= g; this.d /= g; }
  }
  /** Số → phân số nếu là số hữu tỉ "đẹp" (mẫu nhỏ hoặc số thập phân hữu hạn ngắn); ngược lại null */
  static of(x: number): Frac | null {
    if (!Number.isFinite(x)) return null;
    for (let q = 1; q <= 1000; q++) {
      const p = Math.round(x * q);
      if (Math.abs(p) < 2 ** 52 && Math.abs(x - p / q) <= 1e-12 * Math.max(1, Math.abs(x))) return new Frac(BigInt(p), BigInt(q));
    }
    const [m, e] = x.toExponential(14).split('e');
    const digits = m.replace('-', '').replace('.', '').replace(/0+$/, '') || '0';
    const exp = parseInt(e) - (digits.length - 1);
    let n = BigInt(digits), d = 1n;
    if (exp >= 0) n *= 10n ** BigInt(exp); else d = 10n ** BigInt(-exp);
    const f = new Frac(x < 0 ? -n : n, d);
    return f.d > 1000000n ? null : f;
  }
  add(o: Frac) { return new Frac(this.n * o.d + o.n * this.d, this.d * o.d); }
  sub(o: Frac) { return new Frac(this.n * o.d - o.n * this.d, this.d * o.d); }
  mul(o: Frac) { return new Frac(this.n * o.n, this.d * o.d); }
  div(o: Frac) { return new Frac(this.n * o.d, this.d * o.n); }
  isZero() { return this.n === 0n; }
  toNumber() { return Number(this.n) / Number(this.d); }
}
function gcdBig(a: bigint, b: bigint): bigint { while (b) { [a, b] = [b, a % b]; } return a || 1n; }
export function gcd(a: number, b: number): number { a = Math.abs(a); b = Math.abs(b); while (b) { [a, b] = [b, a % b]; } return a; }

// ---------------- Hệ phương trình bậc nhất ----------------
export type LinResult = { kind: 'unique'; x: number[]; exact: (Frac | null)[] } | { kind: 'none' } | { kind: 'infinite' };

/** Giải hệ n ẩn: mỗi dòng [a1..an, b]. Dùng phân số chính xác nếu mọi hệ số là số hữu tỉ hữu hạn. */
export function solveLinear(rows: number[][]): LinResult {
  const n = rows.length;
  const fr = rows.map((r) => r.map(Frac.of));
  if (fr.every((r) => r.every((x) => x !== null))) {
    const M = fr as Frac[][];
    let rank = 0;
    const where: number[] = Array(n).fill(-1);
    for (let col = 0; col < n && rank < n; col++) {
      let piv = -1;
      for (let i = rank; i < n; i++) if (!M[i][col].isZero()) { piv = i; break; }
      if (piv < 0) continue;
      [M[rank], M[piv]] = [M[piv], M[rank]];
      for (let i = 0; i < n; i++) {
        if (i === rank || M[i][col].isZero()) continue;
        const f = M[i][col].div(M[rank][col]);
        for (let j = col; j <= n; j++) M[i][j] = M[i][j].sub(f.mul(M[rank][j]));
      }
      where[col] = rank++;
    }
    for (let i = rank; i < n; i++) if (!M[i][n].isZero()) return { kind: 'none' };
    if (rank < n) return { kind: 'infinite' };
    const ex = where.map((r, c) => M[r][n].div(M[r][c]));
    return { kind: 'unique', x: ex.map((f) => f.toNumber()), exact: ex };
  }
  // số thực bất kì: khử Gauss chọn trụ
  const A = rows.map((r) => r.slice());
  const scale = Math.max(1, ...A.flat().map(Math.abs));
  let rank = 0;
  const where: number[] = Array(n).fill(-1);
  for (let col = 0; col < n && rank < n; col++) {
    let piv = rank;
    for (let i = rank; i < n; i++) if (Math.abs(A[i][col]) > Math.abs(A[piv][col])) piv = i;
    if (Math.abs(A[piv][col]) < 1e-12 * scale) continue;
    [A[rank], A[piv]] = [A[piv], A[rank]];
    for (let i = 0; i < n; i++) {
      if (i === rank) continue;
      const f = A[i][col] / A[rank][col];
      for (let j = col; j <= n; j++) A[i][j] -= f * A[rank][j];
    }
    where[col] = rank++;
  }
  for (let i = rank; i < n; i++) if (Math.abs(A[i][n]) > 1e-10 * scale) return { kind: 'none' };
  if (rank < n) return { kind: 'infinite' };
  return { kind: 'unique', x: where.map((r, c) => A[r][n] / A[r][c]), exact: where.map(() => null) };
}

// ---------------- Nghiệm đa thức (phức) ----------------
export interface Cx { re: number; im: number }
const cx = (re: number, im = 0): Cx => ({ re, im });
const cadd = (a: Cx, b: Cx) => cx(a.re + b.re, a.im + b.im);
const csub = (a: Cx, b: Cx) => cx(a.re - b.re, a.im - b.im);
const cmul = (a: Cx, b: Cx) => cx(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
const cdiv = (a: Cx, b: Cx) => { const d = b.re * b.re + b.im * b.im; return cx((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d); };

/** Nghiệm của a0 x^n + a1 x^(n-1) + … + an (hệ số từ bậc cao). Aberth–Ehrlich + làm tròn. */
export function polyRoots(coef: number[]): Cx[] {
  let c = coef.slice();
  while (c.length > 1 && c[0] === 0) c.shift();
  const n = c.length - 1;
  if (n < 1) return [];
  if (n === 1) return [cx(-c[1] / c[0])];
  if (n === 2) {
    const [a, b, cc] = c, D = b * b - 4 * a * cc;
    if (Math.abs(D) < 1e-14 * (b * b + Math.abs(4 * a * cc))) return [cx(-b / (2 * a)), cx(-b / (2 * a))];
    if (D > 0) { const q = -0.5 * (b + Math.sign(b || 1) * Math.sqrt(D)); const r = [q / a, cc / q].sort((u, v) => u - v); return r.map((x) => cx(x)); }
    return [cx(-b / (2 * a), -Math.sqrt(-D) / (2 * a)), cx(-b / (2 * a), Math.sqrt(-D) / (2 * a))].sort((u, v) => u.im - v.im);
  }
  c = c.map((x) => x / c[0]);
  const ev = (z: Cx) => { let p = cx(0), d = cx(0); for (const k of c) { d = cadd(cmul(d, z), p); p = cadd(cmul(p, z), cx(k)); } return { p, d }; };
  const R = 1 + Math.max(...c.slice(1).map(Math.abs));
  let z: Cx[] = Array.from({ length: n }, (_, k) => cx(R * 0.6 * Math.cos((2 * Math.PI * k) / n + 0.4), R * 0.6 * Math.sin((2 * Math.PI * k) / n + 0.4)));
  for (let it = 0; it < 500; it++) {
    let maxStep = 0;
    z = z.map((zi, i) => {
      const { p, d } = ev(zi);
      if (p.re === 0 && p.im === 0) return zi;
      const ratio = cdiv(p, d);
      let s = cx(0);
      z.forEach((zj, j) => { if (j !== i) s = cadd(s, cdiv(cx(1), csub(zi, zj))); });
      const w = cdiv(ratio, csub(cx(1), cmul(ratio, s)));
      maxStep = Math.max(maxStep, Math.hypot(w.re, w.im));
      return csub(zi, w);
    });
    if (maxStep < 1e-15 * R) break;
  }
  // làm sạch: phần ảo rất nhỏ → 0; số gần nguyên/phân số đẹp
  const clean = (v: number) => { if (Math.abs(v) < 1e-10) return 0; const r = Math.round(v); return Math.abs(v - r) < 1e-9 ? r : v; };
  const out = z.map((w) => cx(clean(w.re), Math.abs(w.im) < 1e-9 * Math.max(1, Math.abs(w.re)) ? 0 : clean(w.im)));
  // nghiệm thực: làm mịn bằng Newton trên số thực
  for (const w of out) if (w.im === 0) {
    for (let k = 0; k < 5; k++) { let p = 0, d = 0; for (const a of c) { d = d * w.re + p; p = p * w.re + a; } if (d === 0) break; const nx = w.re - p / d; if (!Number.isFinite(nx)) break; w.re = nx; }
    w.re = clean(w.re);
  }
  return out.sort((a, b) => (a.im === 0 ? 0 : 1) - (b.im === 0 ? 0 : 1) || a.re - b.re || a.im - b.im);
}

export const polyEval = (c: number[], x: number) => c.reduce((p, a) => p * x + a, 0);
export const polyDeriv = (c: number[]) => c.slice(0, -1).map((a, i) => a * (c.length - 1 - i));

// ---------------- Tích phân, đạo hàm, SOLVE ----------------
/** Tích phân tanh-sinh (chính xác cao, chịu được kì dị ở đầu mút) */
export function integrate(f: (x: number) => number, a: number, b: number): number {
  if (a === b) return 0;
  if (a > b) return -integrate(f, b, a);
  const c = (a + b) / 2, hl = (b - a) / 2;
  let prev = NaN;
  let h = 1;
  let sum = Math.PI / 2 * f(c);
  if (!Number.isFinite(sum)) sum = 0;
  for (let level = 0; level < 12; level++) {
    let s = 0;
    const step = level === 0 ? 1 : 2;
    const start = level === 0 ? 1 : 1;
    for (let k = start; ; k += step) {
      const t = k * h;
      const u = (Math.PI / 2) * Math.sinh(t);
      const ch = Math.cosh(u);
      const w = ((Math.PI / 2) * Math.cosh(t)) / (ch * ch);
      const x = Math.tanh(u);
      if (w < 1e-300 || 1 - x === 0) break;
      const fa = f(c - hl * x), fb = f(c + hl * x);
      const term = w * ((Number.isFinite(fa) ? fa : 0) + (Number.isFinite(fb) ? fb : 0));
      s += term;
      if (Math.abs(term) < 1e-18 * Math.abs(sum) && t > 3) break;
      if (t > 6.5) break;
    }
    sum += s;
    const est = sum * h * hl;
    if (level > 2 && Math.abs(est - prev) <= 1e-13 * Math.max(1, Math.abs(est))) return est;
    prev = est;
    h /= 2;
    if (level === 0) { /* ở mức sau chỉ cộng các nút lẻ */ }
  }
  return prev;
}

/** Đạo hàm tại điểm: sai phân trung tâm bậc cao + ngoại suy Richardson */
export function derivative(f: (x: number) => number, x: number): number {
  let h = 1e-2 * Math.max(1, Math.abs(x));
  const D = (hh: number) => (f(x - 2 * hh) - 8 * f(x - hh) + 8 * f(x + hh) - f(x + 2 * hh)) / (12 * hh);
  let best = D(h), err = Infinity;
  for (let k = 0; k < 8; k++) {
    const d1 = D(h), d2 = D(h / 2);
    const r = d2 + (d2 - d1) / 15;
    const e = Math.abs(d2 - d1);
    if (e < err) { err = e; best = r; }
    h /= 2;
  }
  if (!Number.isFinite(best)) throw new Error('Math ERROR');
  return Math.abs(best - Math.round(best)) < 1e-9 ? Math.round(best) : best;
}

/** SOLVE: Newton có kiểm soát, rơi về chia đôi nếu tìm được khoảng đổi dấu */
export function solve(f: (x: number) => number, guess: number): number {
  let x = guess;
  for (let it = 0; it < 200; it++) {
    const y = f(x);
    if (!Number.isFinite(y)) throw new Error('Can\'t Solve');
    if (Math.abs(y) < 1e-15) return x;
    const d = derivative(f, x);
    if (!Number.isFinite(d) || d === 0) break;
    let step = y / d, nx = x - step;
    // giảm bước nếu |f| không giảm
    for (let k = 0; k < 30 && !(Math.abs(f(nx)) < Math.abs(y)); k++) { step /= 2; nx = x - step; }
    if (Math.abs(nx - x) < 1e-15 * Math.max(1, Math.abs(x))) { x = nx; break; }
    x = nx;
  }
  if (Math.abs(f(x)) < 1e-9 * Math.max(1, Math.abs(x))) return x;
  // tìm khoảng đổi dấu quanh điểm đoán
  for (let r = 0.5; r < 1e6; r *= 2) for (const [a, b] of [[guess - r, guess], [guess, guess + r]]) {
    const fa = f(a), fb = f(b);
    if (Number.isFinite(fa) && Number.isFinite(fb) && fa * fb <= 0) {
      let lo = a, hi = b, flo = fa;
      for (let i = 0; i < 200; i++) { const m = (lo + hi) / 2, fm = f(m); if (fm === 0) return m; if ((fm < 0) === (flo < 0)) { lo = m; flo = fm; } else hi = m; }
      return (lo + hi) / 2;
    }
  }
  throw new Error("Can't Solve");
}

// ---------------- Phân phối ----------------
export function erf(x: number): number {
  const s = Math.sign(x); x = Math.abs(x);
  if (x < 2.5) { // chuỗi Taylor
    let sum = x, term = x, n = 0;
    while (Math.abs(term) > 1e-17 * Math.abs(sum)) { n++; term *= -x * x / n; sum += term / (2 * n + 1); if (n > 200) break; }
    return s * (2 / Math.sqrt(Math.PI)) * sum;
  }
  return s * (1 - erfcCF(x));
}
function erfcCF(x: number): number { // phân số liên tục (Lentz)
  let f = x, C = x, D = 0;
  for (let n = 1; n < 300; n++) {
    const a = n / 2;
    D = x + a * D; D = 1 / D; C = x + a / C; const del = C * D; f *= del;
    if (Math.abs(del - 1) < 1e-16) break;
  }
  return Math.exp(-x * x) / (f * Math.sqrt(Math.PI));
}
export const normPdf = (x: number, mu = 0, s = 1) => Math.exp(-((x - mu) ** 2) / (2 * s * s)) / (s * Math.sqrt(2 * Math.PI));
export function normCdf(lo: number, hi: number, mu = 0, s = 1): number {
  const F = (x: number) => (x === Infinity ? 1 : x === -Infinity ? 0 : 0.5 * (1 + erf((x - mu) / (s * Math.SQRT2))));
  return F(hi) - F(lo);
}
/** Nghịch đảo phân phối chuẩn (diện tích bên trái = p) */
export function invNorm(p: number, mu = 0, s = 1): number {
  if (!(p > 0 && p < 1)) throw new Error('Math ERROR');
  // Acklam + Newton
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  let x: number;
  if (p < 0.02425) { const q = Math.sqrt(-2 * Math.log(p)); x = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  else if (p > 1 - 0.02425) { const q = Math.sqrt(-2 * Math.log(1 - p)); x = -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  else { const q = p - 0.5, r = q * q; x = (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1); }
  for (let k = 0; k < 3; k++) { const e = normCdf(-Infinity, x) - p; x -= e / normPdf(x); }
  return mu + s * x;
}
export function lnGamma(z: number): number {
  const g = 7, C = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (z < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * z))) - lnGamma(1 - z);
  z -= 1; let x = C[0];
  for (let i = 1; i < g + 2; i++) x += C[i] / (z + i);
  const t = z + g + 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
}
export function factorial(n: number): number {
  if (!Number.isInteger(n) || n < 0 || n > 170) throw new Error('Math ERROR');
  let r = 1; for (let i = 2; i <= n; i++) r *= i; return r;
}
export function nCr(n: number, k: number): number {
  if (!Number.isInteger(n) || !Number.isInteger(k) || n < 0 || k < 0 || k > n) throw new Error('Math ERROR');
  k = Math.min(k, n - k); let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return Math.round(r);
}
export function nPr(n: number, k: number): number {
  if (!Number.isInteger(n) || !Number.isInteger(k) || n < 0 || k < 0 || k > n) throw new Error('Math ERROR');
  let r = 1; for (let i = 0; i < k; i++) r *= n - i; return r;
}
export function binomPd(x: number, N: number, p: number): number {
  if (!Number.isInteger(x) || x < 0 || x > N) return 0;
  return Math.exp(lnGamma(N + 1) - lnGamma(x + 1) - lnGamma(N - x + 1) + x * Math.log(p) + (N - x) * Math.log1p(-p)) || (p === 0 ? (x === 0 ? 1 : 0) : p === 1 ? (x === N ? 1 : 0) : 0);
}
export const binomCd = (x: number, N: number, p: number) => { let s = 0; for (let k = 0; k <= Math.min(N, Math.floor(x)); k++) s += binomPd(k, N, p); return Math.min(1, s); };
export const poissonPd = (x: number, l: number) => (Number.isInteger(x) && x >= 0 ? Math.exp(-l + x * Math.log(l) - lnGamma(x + 1)) : 0);
export const poissonCd = (x: number, l: number) => { let s = 0; for (let k = 0; k <= Math.floor(x); k++) s += poissonPd(k, l); return Math.min(1, s); };

// ---------------- Thống kê ----------------
export interface Stat1 { n: number; mean: number; sum: number; sum2: number; popSd: number; sampSd: number; min: number; q1: number; med: number; q3: number; max: number; mode: number[] }
export function stat1(xs: number[], fr?: number[]): Stat1 {
  const data: number[] = [];
  xs.forEach((x, i) => { const f = fr?.[i] ?? 1; if (!Number.isInteger(f) || f < 0) throw new Error('Tần số phải là số nguyên không âm'); for (let k = 0; k < f; k++) data.push(x); });
  const n = data.length;
  if (!n) throw new Error('Chưa có dữ liệu');
  data.sort((a, b) => a - b);
  const sum = data.reduce((s, x) => s + x, 0), sum2 = data.reduce((s, x) => s + x * x, 0);
  const mean = sum / n;
  const ss = data.reduce((s, x) => s + (x - mean) ** 2, 0);
  const median = (a: number[]) => { const m = a.length; return m % 2 ? a[(m - 1) / 2] : (a[m / 2 - 1] + a[m / 2]) / 2; };
  // tứ phân vị theo cách của máy tính Casio / SGK Việt Nam: trung vị nửa dưới, nửa trên (không tính trung vị khi n lẻ)
  const half = Math.floor(n / 2);
  const lower = data.slice(0, half), upper = data.slice(n % 2 ? half + 1 : half);
  const cnt = new Map<number, number>(); for (const x of data) cnt.set(x, (cnt.get(x) ?? 0) + 1);
  const top = Math.max(...cnt.values());
  return {
    n, mean, sum, sum2, popSd: Math.sqrt(ss / n), sampSd: n > 1 ? Math.sqrt(ss / (n - 1)) : NaN, min: data[0], max: data[n - 1],
    med: median(data), q1: lower.length ? median(lower) : data[0], q3: upper.length ? median(upper) : data[n - 1],
    mode: top > 1 ? [...cnt.entries()].filter(([, c]) => c === top).map(([x]) => x) : [],
  };
}

export type RegKind = 'lin' | 'quad' | 'log' | 'exp' | 'abx' | 'pow' | 'inv';
export const REG_NAMES: Record<RegKind, string> = { lin: 'y = a + bx', quad: 'y = a + bx + cx²', log: 'y = a + b·ln x', exp: 'y = a·e^(bx)', abx: 'y = a·b^x', pow: 'y = a·x^b', inv: 'y = a + b/x' };
export interface RegResult { a: number; b: number; c?: number; r?: number; f: (x: number) => number }
export function regression(xs: number[], ys: number[], kind: RegKind): RegResult {
  const n = xs.length;
  if (n < 2 || ys.length !== n) throw new Error('Cần ít nhất 2 cặp số liệu');
  const lin = (X: number[], Y: number[]) => {
    const mx = X.reduce((s, x) => s + x, 0) / n, my = Y.reduce((s, y) => s + y, 0) / n;
    let sxy = 0, sxx = 0, syy = 0;
    for (let i = 0; i < n; i++) { sxy += (X[i] - mx) * (Y[i] - my); sxx += (X[i] - mx) ** 2; syy += (Y[i] - my) ** 2; }
    if (sxx === 0) throw new Error('Math ERROR');
    const b = sxy / sxx;
    return { a: my - b * mx, b, r: syy === 0 ? 1 : sxy / Math.sqrt(sxx * syy) };
  };
  const chk = (arr: number[], cond: (v: number) => boolean) => { if (!arr.every(cond)) throw new Error('Dữ liệu không phù hợp mô hình'); };
  switch (kind) {
    case 'lin': { const r = lin(xs, ys); return { ...r, f: (x) => r.a + r.b * x }; }
    case 'log': { chk(xs, (x) => x > 0); const r = lin(xs.map(Math.log), ys); return { ...r, f: (x) => r.a + r.b * Math.log(x) }; }
    case 'inv': { chk(xs, (x) => x !== 0); const r = lin(xs.map((x) => 1 / x), ys); return { ...r, f: (x) => r.a + r.b / x }; }
    case 'exp': { chk(ys, (y) => y > 0); const r = lin(xs, ys.map(Math.log)); const a = Math.exp(r.a); return { a, b: r.b, r: r.r, f: (x) => a * Math.exp(r.b * x) }; }
    case 'abx': { chk(ys, (y) => y > 0); const r = lin(xs, ys.map(Math.log)); const a = Math.exp(r.a), b = Math.exp(r.b); return { a, b, r: r.r, f: (x) => a * b ** x }; }
    case 'pow': { chk(xs, (x) => x > 0); chk(ys, (y) => y > 0); const r = lin(xs.map(Math.log), ys.map(Math.log)); const a = Math.exp(r.a); return { a, b: r.b, r: r.r, f: (x) => a * x ** r.b }; }
    case 'quad': {
      if (n < 3) throw new Error('Cần ít nhất 3 cặp số liệu');
      const S = (p: number, q = 0) => xs.reduce((s, x, i) => s + x ** p * ys[i] ** q, 0);
      const sol = solveLinear([[n, S(1), S(2), S(0, 1)], [S(1), S(2), S(3), S(1, 1)], [S(2), S(3), S(4), S(2, 1)]]);
      if (sol.kind !== 'unique') throw new Error('Math ERROR');
      const [a, b, c] = sol.x;
      return { a, b, c, f: (x) => a + b * x + c * x * x };
    }
  }
}
