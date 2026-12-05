// Bộ tính biểu thức của máy tính khoa học: số thực/phức, ma trận, vectơ; biến A–F, M, X, Y, Ans; hàm kiểu Casio.
import { integrate, derivative, factorial, nCr, nPr, gcd, Frac } from './num';

export type Value =
  | { t: 'c'; re: number; im: number }
  | { t: 'm'; a: number[][] }
  | { t: 'v'; a: number[] }
  | { t: 'l'; items: { name: string; v: Value }[] };

export type AngleUnit = 'deg' | 'rad' | 'grad';
export interface CalcState {
  vars: Record<string, Value>;
  angle: AngleUnit;
  complex: boolean;
}
export const newState = (): CalcState => ({ vars: {}, angle: 'deg', complex: false });

type Node =
  | { k: 'num'; v: number }
  | { k: 'imag' }
  | { k: 'var'; name: string }
  | { k: 'neg'; a: Node }
  | { k: 'bin'; op: '+' | '-' | '*' | '/' | '^' | 'C' | 'P' | 'ij'; a: Node; b: Node }
  | { k: 'post'; op: '!' | '%' | 'inv'; a: Node }
  | { k: 'call'; fn: string; args: Node[] };

export const C = (re: number, im = 0): Value => ({ t: 'c', re, im });
const ERR = (m = 'Math ERROR') => new Error(m);
const SYN = () => new Error('Syntax ERROR');

// ---------------- Từ vựng ----------------
const FUNCS = new Set(['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'sinh', 'cosh', 'tanh', 'asinh', 'acosh', 'atanh', 'log', 'ln', 'sqrt', 'cbrt', 'root', 'abs', 'Int', 'Intg', 'Rnd', 'GCD', 'LCM', 'nCr', 'nPr', 'Pol', 'Rec', 'RanInt', 'conj', 'arg', 'Re', 'Im', 'det', 'Trn', 'Identity', 'DotP', 'CrossP', 'UnitV', 'Angle', 'ddx', 'integ', 'sum', 'prod', 'exp', 'max', 'min', 'Ref', 'Rref']);
const ALIAS: Record<string, string> = { arcsin: 'asin', arccos: 'acos', arctan: 'atan', 'sin⁻¹': 'asin', 'cos⁻¹': 'acos', 'tan⁻¹': 'atan', 'd/dx': 'ddx', '∫': 'integ', 'Σ': 'sum', '∑': 'sum', 'Π': 'prod', '∏': 'prod', '√': 'sqrt', '∛': 'cbrt', 'Abs': 'abs', 'gcd': 'GCD', 'lcm': 'LCM', 'Conjg': 'conj', 'ReP': 'Re', 'ImP': 'Im', 'Det': 'det', 'trn': 'Trn' };
const VARS = ['Ans', 'PreAns', 'MatAns', 'VctAns', 'MatA', 'MatB', 'MatC', 'MatD', 'VctA', 'VctB', 'VctC', 'VctD', 'A', 'B', 'C', 'D', 'E', 'F', 'M', 'X', 'Y'];
const NAMES = [...Object.keys(ALIAS), ...FUNCS, ...VARS, 'pi', 'π', 'Ran#', 'Ran', 'e', 'i', 'x', 'y', 'nCr', 'nPr'].sort((a, b) => b.length - a.length);

interface Tok { k: 'num' | 'id' | 'op' | '(' | ')' | ','; v: string }

export function tokenize(src: string): Tok[] {
  const s = src.replace(/−/g, '-').replace(/[×·]/g, '*').replace(/÷/g, ':').replace(/\*\*/g, '^').replace(/²/g, '^2').replace(/³/g, '^3').replace(/⁻¹/g, '^(-1)').replace(/≤/g, '<=').replace(/≥/g, '>=');
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    if (/[0-9.]/.test(c)) {
      const m = /^(\d+\.?\d*|\.\d+)(?:[eE](?=[+-]?\d)([+-]?\d+))?/.exec(s.slice(i));
      if (!m) throw SYN();
      // "2e" là 2·e (hằng số e) — chỉ nhận dạng mũ khi sau e là chữ số
      out.push({ k: 'num', v: m[0] }); i += m[0].length; continue;
    }
    if ('+-*/:^!%'.includes(c)) { out.push({ k: 'op', v: c === ':' ? '÷' : c }); i++; continue; }
    if (c === '(' || c === '[') { out.push({ k: '(', v: '(' }); i++; continue; }
    if (c === ')' || c === ']') { out.push({ k: ')', v: ')' }); i++; continue; }
    if (c === ',' || c === ';') { out.push({ k: ',', v: ',' }); i++; continue; }
    const name = NAMES.find((n) => s.startsWith(n, i));
    if (name) { out.push({ k: 'id', v: ALIAS[name] ?? (name === 'π' ? 'pi' : name === 'x' ? 'X' : name === 'y' ? 'Y' : name === 'Ran' ? 'Ran#' : name) }); i += name.length; continue; }
    throw SYN();
  }
  return out;
}

// ---------------- Phân tích cú pháp ----------------
export function parse(src: string): Node {
  const t = tokenize(src);
  let p = 0;
  const peek = () => t[p];
  const isOp = (v: string) => peek()?.k === 'op' && peek().v === v;
  const startsAtom = (x?: Tok) => !!x && (x.k === 'num' || x.k === '(' || (x.k === 'id' && x.v !== 'nCr' && x.v !== 'nPr'));
  const sum = (): Node => {
    let a = term();
    while (isOp('+') || isOp('-')) { const op = t[p++].v as '+' | '-'; a = { k: 'bin', op, a, b: term() }; }
    return a;
  };
  // × ÷ có độ ưu tiên thấp hơn nhân ngầm (như máy Casio: 1÷2π = 1/(2π))
  const term = (): Node => {
    let a = implicit();
    for (;;) {
      if (isOp('*')) { p++; a = { k: 'bin', op: '*', a, b: implicit() }; }
      else if (isOp('÷')) { p++; a = { k: 'bin', op: '/', a, b: implicit() }; }
      else return a;
    }
  };
  const implicit = (): Node => {
    let a = frac();
    while (startsAtom(peek())) a = { k: 'bin', op: 'ij', a, b: frac() };
    return a;
  };
  // "/" là dấu phân số (ưu tiên cao như khuôn phân số)
  const frac = (): Node => {
    let a = comb();
    while (isOp('/')) { p++; a = { k: 'bin', op: '/', a, b: comb() }; }
    return a;
  };
  const comb = (): Node => {
    let a = unary();
    while (peek()?.k === 'id' && (peek().v === 'nCr' || peek().v === 'nPr') && t[p + 1]?.k !== '(') { const op = t[p++].v === 'nCr' ? 'C' : 'P'; a = { k: 'bin', op, a, b: unary() }; }
    return a;
  };
  const unary = (): Node => {
    if (isOp('-')) { p++; return { k: 'neg', a: unary() }; }
    if (isOp('+')) { p++; return unary(); }
    return power();
  };
  const power = (): Node => {
    const a = postfix();
    if (isOp('^')) { p++; return { k: 'bin', op: '^', a, b: unary() }; }
    return a;
  };
  const postfix = (): Node => {
    let a = atom();
    for (;;) {
      if (isOp('!')) { p++; a = { k: 'post', op: '!', a }; }
      else if (isOp('%')) { p++; a = { k: 'post', op: '%', a }; }
      else if (isOp('^') && t[p + 1]?.k === '(' && t[p + 2]?.k === 'op' && t[p + 2].v === '-' && t[p + 3]?.v === '1' && t[p + 4]?.k === ')') { p += 5; a = { k: 'post', op: 'inv', a }; }
      else return a;
    }
  };
  const args = (): Node[] => {
    if (peek()?.k !== '(') throw SYN();
    p++;
    const out: Node[] = [];
    if (peek()?.k === ')') { p++; return out; }
    out.push(sum());
    while (peek()?.k === ',') { p++; out.push(sum()); }
    if (peek()?.k === ')') p++; // cho phép thiếu ngoặc đóng ở cuối như máy tính
    else if (p < t.length) throw SYN();
    return out;
  };
  const atom = (): Node => {
    const x = peek();
    if (!x) throw SYN();
    if (x.k === 'num') { p++; return { k: 'num', v: parseFloat(x.v) }; }
    if (x.k === '(') {
      p++; const e = sum();
      if (peek()?.k === ')') p++; else if (p < t.length) throw SYN();
      return e;
    }
    if (x.k === 'id') {
      p++;
      if (x.v === 'pi') return { k: 'num', v: Math.PI };
      if (x.v === 'e') return { k: 'num', v: Math.E };
      if (x.v === 'i') return { k: 'imag' };
      if (x.v === 'Ran#') return { k: 'call', fn: 'Ran#', args: [] };
      if (FUNCS.has(x.v)) {
        // √2, ∛8, sin30 (không ngoặc) → đối số là một nhân tử
        if (peek()?.k !== '(') {
          if (['sqrt', 'cbrt', 'sin', 'cos', 'tan', 'ln', 'log', 'abs', 'asin', 'acos', 'atan'].includes(x.v)) return { k: 'call', fn: x.v, args: [postfix()] };
          throw SYN();
        }
        return { k: 'call', fn: x.v, args: args() };
      }
      return { k: 'var', name: x.v };
    }
    throw SYN();
  };
  const e = sum();
  if (p < t.length) throw SYN();
  return e;
}

// ---------------- Tính toán ----------------
const isC = (v: Value): v is { t: 'c'; re: number; im: number } => v.t === 'c';
const real = (v: Value): number => { if (!isC(v) || Math.abs(v.im) > 1e-12 * Math.max(1, Math.abs(v.re))) throw ERR(); return v.re; };
const near0 = (x: number) => (Math.abs(x) < 1e-15 ? 0 : x);

function cAdd(a: Value, b: Value, sgn = 1): Value {
  if (isC(a) && isC(b)) return C(a.re + sgn * b.re, a.im + sgn * b.im);
  if (a.t === 'm' && b.t === 'm') { if (a.a.length !== b.a.length || a.a[0].length !== b.a[0].length) throw ERR('Dimension ERROR'); return { t: 'm', a: a.a.map((r, i) => r.map((x, j) => x + sgn * b.a[i][j])) }; }
  if (a.t === 'v' && b.t === 'v') { if (a.a.length !== b.a.length) throw ERR('Dimension ERROR'); return { t: 'v', a: a.a.map((x, i) => x + sgn * b.a[i]) }; }
  throw ERR('Dimension ERROR');
}
function cMul(a: Value, b: Value): Value {
  if (isC(a) && isC(b)) return C(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
  if (isC(a) && b.t === 'm') { const k = real(a); return { t: 'm', a: b.a.map((r) => r.map((x) => k * x)) }; }
  if (a.t === 'm' && isC(b)) return cMul(b, a);
  if (isC(a) && b.t === 'v') { const k = real(a); return { t: 'v', a: b.a.map((x) => k * x) }; }
  if (a.t === 'v' && isC(b)) return cMul(b, a);
  if (a.t === 'm' && b.t === 'm') {
    if (a.a[0].length !== b.a.length) throw ERR('Dimension ERROR');
    return { t: 'm', a: a.a.map((r) => b.a[0].map((_, j) => r.reduce((s, x, k) => s + x * b.a[k][j], 0))) };
  }
  if (a.t === 'm' && b.t === 'v') { if (a.a[0].length !== b.a.length) throw ERR('Dimension ERROR'); return { t: 'v', a: a.a.map((r) => r.reduce((s, x, k) => s + x * b.a[k], 0)) }; }
  if (a.t === 'v' && b.t === 'v') return cross(a.a, b.a);
  throw ERR('Dimension ERROR');
}
function cross(u: number[], v: number[]): Value {
  if (u.length === 2 && v.length === 2) return { t: 'v', a: [0, 0, u[0] * v[1] - u[1] * v[0]] };
  if (u.length !== 3 || v.length !== 3) throw ERR('Dimension ERROR');
  return { t: 'v', a: [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]] };
}
function cDiv(a: Value, b: Value): Value {
  if (isC(a) && isC(b)) {
    const d = b.re * b.re + b.im * b.im;
    if (d === 0) throw ERR();
    return C((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d);
  }
  if ((a.t === 'm' || a.t === 'v') && isC(b)) { const k = real(b); if (k === 0) throw ERR(); return cMul(C(1 / k), a); }
  throw ERR('Dimension ERROR');
}
const cLn = (a: { re: number; im: number }) => C(Math.log(Math.hypot(a.re, a.im)), Math.atan2(a.im, a.re));
const cExp = (a: { re: number; im: number }) => C(Math.exp(a.re) * Math.cos(a.im), Math.exp(a.re) * Math.sin(a.im));

export function det(m: number[][]): number {
  const n = m.length;
  if (m.some((r) => r.length !== n)) throw ERR('Dimension ERROR');
  const fr = m.map((r) => r.map(Frac.of));
  if (fr.every((r) => r.every((x) => x))) {
    const A = fr as Frac[][];
    let d = new Frac(1n);
    for (let c = 0; c < n; c++) {
      let piv = -1;
      for (let i = c; i < n; i++) if (!A[i][c].isZero()) { piv = i; break; }
      if (piv < 0) return 0;
      if (piv !== c) { [A[c], A[piv]] = [A[piv], A[c]]; d = d.mul(new Frac(-1n)); }
      d = d.mul(A[c][c]);
      for (let i = c + 1; i < n; i++) { const f = A[i][c].div(A[c][c]); for (let j = c; j < n; j++) A[i][j] = A[i][j].sub(f.mul(A[c][j])); }
    }
    return d.toNumber();
  }
  const A = m.map((r) => r.slice());
  let d = 1;
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let i = c; i < n; i++) if (Math.abs(A[i][c]) > Math.abs(A[piv][c])) piv = i;
    if (A[piv][c] === 0) return 0;
    if (piv !== c) { [A[c], A[piv]] = [A[piv], A[c]]; d = -d; }
    d *= A[c][c];
    for (let i = c + 1; i < n; i++) { const f = A[i][c] / A[c][c]; for (let j = c; j < n; j++) A[i][j] -= f * A[c][j]; }
  }
  return d;
}
export function inverse(m: number[][]): number[][] {
  const n = m.length;
  if (m.some((r) => r.length !== n)) throw ERR('Dimension ERROR');
  if (Math.abs(det(m)) < 1e-14) throw ERR();
  const fr = m.map((r) => r.map(Frac.of));
  if (fr.every((r) => r.every((x) => x))) {
    const A = (fr as Frac[][]).map((r, i) => [...r, ...Array.from({ length: n }, (_, j) => new Frac(i === j ? 1n : 0n))]);
    for (let c = 0; c < n; c++) {
      let piv = c; while (A[piv][c].isZero()) piv++;
      [A[c], A[piv]] = [A[piv], A[c]];
      const pv = A[c][c];
      A[c] = A[c].map((x) => x.div(pv));
      for (let i = 0; i < n; i++) if (i !== c && !A[i][c].isZero()) { const f = A[i][c]; A[i] = A[i].map((x, j) => x.sub(f.mul(A[c][j]))); }
    }
    return A.map((r) => r.slice(n).map((x) => x.toNumber()));
  }
  const A = m.map((r, i) => [...r, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < n; c++) {
    let piv = c; for (let i = c; i < n; i++) if (Math.abs(A[i][c]) > Math.abs(A[piv][c])) piv = i;
    [A[c], A[piv]] = [A[piv], A[c]];
    const pv = A[c][c]; A[c] = A[c].map((x) => x / pv);
    for (let i = 0; i < n; i++) if (i !== c) { const f = A[i][c]; A[i] = A[i].map((x, j) => x - f * A[c][j]); }
  }
  return A.map((r) => r.slice(n));
}

function pow(a: Value, b: Value, st: CalcState): Value {
  if (a.t === 'm') {
    const n = real(b);
    if (!Number.isInteger(n)) throw ERR();
    let base = n < 0 ? { t: 'm' as const, a: inverse(a.a) } : a;
    let r: Value = { t: 'm', a: a.a.map((row, i) => row.map((_, j) => (i === j ? 1 : 0))) };
    for (let k = Math.abs(n); k > 0; k >>= 1) { if (k & 1) r = cMul(r, base); base = cMul(base, base) as typeof base; }
    return r;
  }
  if (!isC(a) || !isC(b)) throw ERR('Dimension ERROR');
  if (a.im === 0 && b.im === 0) {
    const x = a.re, y = b.re;
    if (x === 0 && y < 0) throw ERR();
    if (x >= 0 || Number.isInteger(y)) return C(Math.pow(x, y));
    // căn bậc lẻ của số âm: (-8)^(1/3) = -2
    const inv = 1 / y, k = Math.round(inv);
    if (Math.abs(inv - k) < 1e-9 && k % 2 !== 0) return C(-Math.pow(-x, y));
    if (!st.complex) throw ERR();
  }
  if (a.re === 0 && a.im === 0) return C(0);
  const l = cLn(a) as { re: number; im: number };
  return cExp({ re: b.re * l.re - b.im * l.im, im: b.re * l.im + b.im * l.re } as { re: number; im: number });
}

const toRad = (x: number, u: AngleUnit) => (u === 'deg' ? (x * Math.PI) / 180 : u === 'grad' ? (x * Math.PI) / 200 : x);
const fromRad = (x: number, u: AngleUnit) => (u === 'deg' ? (x * 180) / Math.PI : u === 'grad' ? (x * 200) / Math.PI : x);
function trig(fn: (x: number) => number, x: number, u: AngleUnit, kind: 'sin' | 'cos' | 'tan'): number {
  // giá trị đúng tại các góc đặc biệt (sin 30° = 0,5 chứ không phải 0,49999…)
  if (u === 'deg') {
    const r = ((x % 360) + 360) % 360;
    if (kind === 'sin' && (r === 0 || r === 180)) return 0;
    if (kind === 'cos' && (r === 90 || r === 270)) return 0;
    if (kind === 'tan' && (r === 90 || r === 270)) throw ERR();
    if (kind === 'tan' && (r === 0 || r === 180)) return 0;
  }
  const v = fn(toRad(x, u));
  return Math.abs(v - Math.round(v * 2) / 2) < 1e-14 ? Math.round(v * 2) / 2 : v;
}

export function evaluate(n: Node, st: CalcState, local: Record<string, number> = {}): Value {
  const ev = (m: Node) => evaluate(m, st, local);
  const R = (m: Node) => real(ev(m));
  switch (n.k) {
    case 'num': return C(n.v);
    case 'imag': if (!st.complex) throw ERR('Chỉ dùng i trong chế độ Số phức'); return C(0, 1);
    case 'var': {
      if (n.name === 'X' && 'X' in local) return C(local.X);
      const v = st.vars[n.name];
      if (v) return v;
      if (/^(Mat|Vct)/.test(n.name)) throw ERR(`${n.name} chưa có giá trị`);
      return C(0);
    }
    case 'neg': { const a = ev(n.a); return cMul(C(-1), a); }
    case 'post': {
      const a = ev(n.a);
      if (n.op === '!') return C(factorial(real(a)));
      if (n.op === '%') return cDiv(a, C(100));
      if (a.t === 'm') return { t: 'm', a: inverse(a.a) };
      return cDiv(C(1), a);
    }
    case 'bin': {
      if (n.op === 'C') return C(nCr(R(n.a), R(n.b)));
      if (n.op === 'P') return C(nPr(R(n.a), R(n.b)));
      const a = ev(n.a), b = ev(n.b);
      switch (n.op) {
        case '+': return cAdd(a, b);
        case '-': return cAdd(a, b, -1);
        case '*': case 'ij': return cMul(a, b);
        case '/': return cDiv(a, b);
        case '^': return pow(a, b, st);
      }
    }
    // eslint-disable-next-line no-fallthrough
    case 'call': return callFn(n.fn, n.args, st, local);
  }
}

function withX(body: Node, st: CalcState, local: Record<string, number>) {
  return (x: number) => { try { const v = evaluate(body, st, { ...local, X: x }); return isC(v) && Math.abs(v.im) < 1e-12 ? v.re : NaN; } catch { return NaN; } };
}

function callFn(fn: string, args: Node[], st: CalcState, local: Record<string, number>): Value {
  const ev = (m: Node) => evaluate(m, st, local);
  const R = (i: number) => { if (!args[i]) throw ERR('Argument ERROR'); return real(ev(args[i])); };
  const need = (k: number) => { if (args.length < k) throw ERR('Argument ERROR'); };
  const u = st.angle;
  switch (fn) {
    case 'sin': return C(trig(Math.sin, R(0), u, 'sin'));
    case 'cos': return C(trig(Math.cos, R(0), u, 'cos'));
    case 'tan': return C(trig(Math.tan, R(0), u, 'tan'));
    case 'asin': { const x = R(0); if (Math.abs(x) > 1) throw ERR(); return C(fromRad(Math.asin(x), u)); }
    case 'acos': { const x = R(0); if (Math.abs(x) > 1) throw ERR(); return C(fromRad(Math.acos(x), u)); }
    case 'atan': return C(fromRad(Math.atan(R(0)), u));
    case 'sinh': return C(Math.sinh(R(0)));
    case 'cosh': return C(Math.cosh(R(0)));
    case 'tanh': return C(Math.tanh(R(0)));
    case 'asinh': return C(Math.asinh(R(0)));
    case 'acosh': { const x = R(0); if (x < 1) throw ERR(); return C(Math.acosh(x)); }
    case 'atanh': { const x = R(0); if (Math.abs(x) >= 1) throw ERR(); return C(Math.atanh(x)); }
    case 'ln': case 'log': {
      if (fn === 'log' && args.length === 2) { const b = R(0), x = R(1); if (b <= 0 || b === 1 || x <= 0) throw ERR(); return C(Math.log(x) / Math.log(b)); }
      const a = ev(args[0]);
      if (isC(a) && a.im === 0 && a.re > 0) { const r = fn === 'ln' ? Math.log(a.re) : Math.log10(a.re); return C(Math.abs(r - Math.round(r)) < 1e-14 ? Math.round(r) : r); }
      if (!st.complex || !isC(a) || (a.re === 0 && a.im === 0)) throw ERR();
      const l = cLn(a) as { re: number; im: number };
      return fn === 'ln' ? C(l.re, l.im) : C(l.re / Math.LN10, l.im / Math.LN10);
    }
    case 'exp': return pow(C(Math.E), ev(args[0]), st);
    case 'sqrt': {
      const a = ev(args[0]);
      if (isC(a) && a.im === 0 && a.re >= 0) { const r = Math.sqrt(a.re); return C(Math.abs(r - Math.round(r)) < 1e-14 * Math.max(1, r) ? Math.round(r) : r); }
      return pow(a, C(0.5), st);
    }
    case 'cbrt': return C(Math.cbrt(R(0)));
    case 'root': { need(2); const k = R(0), x = R(1); return pow(C(x), C(1 / k), st); }
    case 'abs': {
      const a = ev(args[0]);
      if (isC(a)) return C(Math.hypot(a.re, a.im));
      if (a.t === 'v') return C(Math.hypot(...a.a));
      if (a.t === 'm') return { t: 'm', a: a.a.map((r) => r.map(Math.abs)) };
      throw ERR();
    }
    case 'Int': return C(Math.trunc(R(0)));
    case 'Intg': return C(Math.floor(R(0)));
    case 'Rnd': { const x = R(0); return C(Number(x.toPrecision(10))); }
    case 'GCD': case 'LCM': {
      need(2);
      const xs = args.map((_, i) => R(i));
      if (!xs.every((x) => Number.isInteger(x))) throw ERR();
      const g = xs.reduce((a, b) => gcd(a, b));
      return C(fn === 'GCD' ? g : xs.reduce((a, b) => Math.abs(a * b) / gcd(a, b)));
    }
    case 'nCr': need(2); return C(nCr(R(0), R(1)));
    case 'nPr': need(2); return C(nPr(R(0), R(1)));
    case 'max': return C(Math.max(...args.map((_, i) => R(i))));
    case 'min': return C(Math.min(...args.map((_, i) => R(i))));
    case 'Pol': { need(2); const x = R(0), y = R(1); return { t: 'l', items: [{ name: 'r', v: C(Math.hypot(x, y)) }, { name: 'θ', v: C(fromRad(Math.atan2(y, x), u)) }] }; }
    case 'Rec': { need(2); const r = R(0), t = toRad(R(1), u); return { t: 'l', items: [{ name: 'x', v: C(near0(r * Math.cos(t))) }, { name: 'y', v: C(near0(r * Math.sin(t))) }] }; }
    case 'RanInt': { need(2); const a = R(0), b = R(1); return C(a + Math.floor(Math.random() * (b - a + 1))); }
    case 'Ran#': return C(Math.round(Math.random() * 1000) / 1000);
    case 'conj': { const a = ev(args[0]); if (!isC(a)) throw ERR(); return C(a.re, -a.im); }
    case 'arg': { const a = ev(args[0]); if (!isC(a)) throw ERR(); return C(fromRad(Math.atan2(a.im, a.re), u)); }
    case 'Re': { const a = ev(args[0]); if (!isC(a)) throw ERR(); return C(a.re); }
    case 'Im': { const a = ev(args[0]); if (!isC(a)) throw ERR(); return C(a.im); }
    case 'det': { const a = ev(args[0]); if (a.t !== 'm') throw ERR('Argument ERROR'); return C(det(a.a)); }
    case 'Trn': { const a = ev(args[0]); if (a.t !== 'm') throw ERR('Argument ERROR'); return { t: 'm', a: a.a[0].map((_, j) => a.a.map((r) => r[j])) }; }
    case 'Identity': { const k = R(0); if (!Number.isInteger(k) || k < 1 || k > 4) throw ERR(); return { t: 'm', a: Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => (i === j ? 1 : 0))) }; }
    case 'Ref': case 'Rref': { const a = ev(args[0]); if (a.t !== 'm') throw ERR('Argument ERROR'); return { t: 'm', a: rowEchelon(a.a, fn === 'Rref') }; }
    case 'DotP': { need(2); const a = ev(args[0]), b = ev(args[1]); if (a.t !== 'v' || b.t !== 'v' || a.a.length !== b.a.length) throw ERR('Dimension ERROR'); return C(a.a.reduce((s, x, i) => s + x * b.a[i], 0)); }
    case 'CrossP': { need(2); const a = ev(args[0]), b = ev(args[1]); if (a.t !== 'v' || b.t !== 'v') throw ERR('Dimension ERROR'); return cross(a.a, b.a); }
    case 'UnitV': { const a = ev(args[0]); if (a.t !== 'v') throw ERR('Argument ERROR'); const l = Math.hypot(...a.a); if (!l) throw ERR(); return { t: 'v', a: a.a.map((x) => x / l) }; }
    case 'Angle': {
      need(2); const a = ev(args[0]), b = ev(args[1]);
      if (a.t !== 'v' || b.t !== 'v' || a.a.length !== b.a.length) throw ERR('Dimension ERROR');
      const c = a.a.reduce((s, x, i) => s + x * b.a[i], 0) / (Math.hypot(...a.a) * Math.hypot(...b.a));
      if (!Number.isFinite(c)) throw ERR();
      return C(fromRad(Math.acos(Math.max(-1, Math.min(1, c))), u));
    }
    case 'ddx': { need(2); const f = withX(args[0], st, local); const x = R(1); const r = derivative(f, x); return C(r); }
    case 'integ': { need(3); const f = withX(args[0], st, local); const r = integrate(f, R(1), R(2)); if (!Number.isFinite(r)) throw ERR(); return C(Math.abs(r - Math.round(r)) < 1e-11 ? Math.round(r) : r); }
    case 'sum': case 'prod': {
      need(3);
      const a = R(1), b = R(2);
      if (!Number.isInteger(a) || !Number.isInteger(b) || b < a || b - a > 1e6) throw ERR();
      let s: Value = C(fn === 'sum' ? 0 : 1);
      for (let k = a; k <= b; k++) { const v = evaluate(args[0], st, { ...local, X: k }); s = fn === 'sum' ? cAdd(s, v) : cMul(s, v); }
      return s;
    }
  }
  throw SYN();
}

function rowEchelon(m: number[][], reduced: boolean): number[][] {
  const A = m.map((r) => r.slice());
  const R = A.length, Cn = A[0].length;
  let row = 0;
  for (let c = 0; c < Cn && row < R; c++) {
    let piv = row; for (let i = row; i < R; i++) if (Math.abs(A[i][c]) > Math.abs(A[piv][c])) piv = i;
    if (Math.abs(A[piv][c]) < 1e-12) continue;
    [A[row], A[piv]] = [A[piv], A[row]];
    const pv = A[row][c]; A[row] = A[row].map((x) => x / pv);
    for (let i = reduced ? 0 : row + 1; i < R; i++) if (i !== row) { const f = A[i][c]; A[i] = A[i].map((x, j) => near0(x - f * A[row][j])); }
    row++;
  }
  return A;
}

/** Tính một dòng; lưu Ans/PreAns, gán biến "→A" hoặc "A=…" */
export function run(src: string, st: CalcState): Value {
  let s = src.trim();
  let target: string | null = null;
  const m = /^(.*?)(?:→|->|=>)\s*([A-FMXY]|Mat[A-D]|Vct[A-D])\s*$/.exec(s);
  if (m) { s = m[1]; target = m[2]; }
  if (!s) throw SYN();
  const v = evaluate(parse(s), st);
  if (v.t === 'm') st.vars.MatAns = v;
  else if (v.t === 'v') st.vars.VctAns = v;
  else if (v.t === 'c') { if (st.vars.Ans) st.vars.PreAns = st.vars.Ans; st.vars.Ans = v; }
  if (target) {
    if ((target.startsWith('Mat') && v.t !== 'm') || (target.startsWith('Vct') && v.t !== 'v') || (/^[A-Z]$/.test(target) && v.t !== 'c')) throw ERR('Kiểu không khớp');
    st.vars[target] = v;
  }
  if (v.t === 'l') { st.vars.Ans = v.items[0].v; }
  return v;
}

/** Hàm một biến từ biểu thức (cho Bảng giá trị, SOLVE) */
export function fnOfX(src: string, st: CalcState): (x: number) => number {
  const n = parse(src);
  return (x: number) => { try { const v = evaluate(n, st, { X: x }); return isC(v) && Math.abs(v.im) < 1e-12 ? v.re : NaN; } catch { return NaN; } };
}
/** Một số thực từ ô nhập (cho phép biểu thức: 2/3, √2, π/6) */
export function numOf(src: string, st: CalcState): number {
  const s = src.trim().replace(/(\d),(\d)/g, '$1.$2');
  if (!s) return 0;
  return real(evaluate(parse(s), st));
}

// ---------------- Hiển thị ----------------
export interface Shown { tex: string; text: string }

/** Nhận dạng số đẹp: phân số, căn, bội của π (sai số 1e-11) */
export function exactForm(v: number): Shown | null {
  if (!Number.isFinite(v)) return null;
  // sai số cho phép nhỏ dần theo độ lớn mẫu số để không "đoán" nhầm số thập phân thành phân số
  const tol = (x: number, q = 1) => (q <= 100 ? 1e-11 : 2e-14) * Math.max(1, Math.abs(x));
  const sg = v < 0 ? '-' : '', a = Math.abs(v);
  if (Math.abs(a - Math.round(a)) < tol(a) && a < 1e15) return { tex: sg + Math.round(a), text: sg + Math.round(a) };
  const fr = (x: number, maxQ: number): [number, number] | null => {
    for (let q = 2; q <= maxQ; q++) { const p = Math.round(x * q); if (p > 0 && Math.abs(x - p / q) < tol(x, q) && gcd(p, q) === 1) return [p, q]; }
    return null;
  };
  const f = fr(a, 9999);
  if (f) return { tex: `${sg}\\frac{${f[0]}}{${f[1]}}`, text: `${sg}${f[0]}/${f[1]}` };
  // k√m / q
  for (let m = 2; m <= 200; m++) {
    if ([4, 9, 16, 25, 36, 49, 64, 81, 100, 121, 144, 169, 196].some((s) => m % s === 0)) continue;
    const r = a / Math.sqrt(m);
    const g = Math.abs(r - Math.round(r)) < tol(r) ? [Math.round(r), 1] : fr(r, 60);
    if (g && g[0] <= 999 && Math.abs(a - (g[0] * Math.sqrt(m)) / g[1]) < 1e-12 * Math.max(1, a)) {
      const core = `${g[0] === 1 ? '' : g[0]}\\sqrt{${m}}`, coreT = `${g[0] === 1 ? '' : g[0]}√${m}`;
      return g[1] === 1 ? { tex: sg + core, text: sg + coreT } : { tex: `${sg}\\frac{${core}}{${g[1]}}`, text: `${sg}${coreT}/${g[1]}` };
    }
  }
  // (p ± q√m)/d
  for (let m = 2; m <= 50; m++) {
    if ([4, 9, 16, 25, 36, 49].some((s) => m % s === 0)) continue;
    const r = Math.sqrt(m);
    for (let d = 1; d <= 12; d++) for (let q = 1; q <= 12; q++) for (const sgn of [1, -1]) {
      const p = Math.round(v * d - sgn * q * r);
      if (p !== 0 && Math.abs(p) <= 99 && Math.abs(v * d - (p + sgn * q * r)) < 3e-14 * Math.max(1, Math.abs(v * d), q * r) && gcd(gcd(Math.abs(p), q), d) === 1) {
        const rt = `${q === 1 ? '' : q}\\sqrt{${m}}`, rtT = `${q === 1 ? '' : q}√${m}`;
        const num = `${p}${sgn > 0 ? '+' : '-'}${rt}`, numT = `${p}${sgn > 0 ? '+' : '−'}${rtT}`;
        return d === 1 ? { tex: num, text: numT } : { tex: `\\frac{${num}}{${d}}`, text: `(${numT})/${d}` };
      }
    }
  }
  // bội của π
  const pk = a / Math.PI;
  const g = Math.abs(pk - Math.round(pk)) < tol(pk) ? [Math.round(pk), 1] : fr(pk, 36);
  if (g && g[0] <= 999) {
    const core = `${g[0] === 1 ? '' : g[0]}\\pi`, coreT = `${g[0] === 1 ? '' : g[0]}π`;
    return g[1] === 1 ? { tex: sg + core, text: sg + coreT } : { tex: `${sg}\\frac{${core}}{${g[1]}}`, text: `${sg}${coreT}/${g[1]}` };
  }
  return null;
}

/** Số thập phân tối đa 10 chữ số có nghĩa; dấu phẩy thập phân (tuỳ chọn) */
export function decForm(v: number, comma = true): Shown {
  if (!Number.isFinite(v)) return { tex: '\\text{Math ERROR}', text: 'Math ERROR' };
  if (v === 0) return { tex: '0', text: '0' };
  const a = Math.abs(v);
  const sep = comma ? '{,}' : '.', sepT = comma ? ',' : '.';
  if (a >= 1e10 || a < 1e-9) {
    const [m, e] = v.toExponential(9).split('e');
    const mm = m.replace(/\.?0+$/, '');
    return { tex: `${mm.replace('.', sep)}\\times 10^{${parseInt(e)}}`, text: `${mm.replace('.', sepT)}×10^${parseInt(e)}` };
  }
  const s = Number(v.toPrecision(10)).toString();
  return { tex: s.replace('.', sep), text: s.replace('.', sepT) };
}

export function showReal(v: number, exact: boolean, comma = true): Shown {
  if (exact) { const e = exactForm(v); if (e) return e; }
  return decForm(v, comma);
}

export function show(v: Value, exact = true, comma = true): Shown {
  if (v.t === 'c') {
    if (Math.abs(v.im) < 1e-13 * Math.max(1, Math.abs(v.re))) return showReal(near0(v.re), exact, comma);
    const re = Math.abs(v.re) < 1e-13 * Math.abs(v.im) ? null : showReal(v.re, exact, comma);
    const imAbs = Math.abs(v.im), ims = imAbs === 1 ? { tex: '', text: '' } : showReal(imAbs, exact, comma);
    const sgn = v.im < 0 ? '-' : re ? '+' : '';
    const wrap = (s: string) => (/[+\-−]/.test(s.slice(1)) || s.includes('/') ? `(${s})` : s);
    return { tex: `${re ? re.tex : ''}${sgn}${ims.tex}i`, text: `${re ? re.text : ''}${sgn === '-' ? '−' : sgn}${wrap(ims.text)}i` };
  }
  if (v.t === 'v') { const xs = v.a.map((x) => showReal(near0(x), exact, comma)); return { tex: `\\left(${xs.map((x) => x.tex).join(';\\ ')}\\right)`, text: `(${xs.map((x) => x.text).join('; ')})` }; }
  if (v.t === 'm') {
    const rows = v.a.map((r) => r.map((x) => showReal(near0(x), exact, comma)));
    return { tex: `\\begin{bmatrix}${rows.map((r) => r.map((x) => x.tex).join('&')).join('\\\\')}\\end{bmatrix}`, text: rows.map((r) => '[' + r.map((x) => x.text).join(', ') + ']').join(' ') };
  }
  const parts = v.items.map((it) => ({ n: it.name, s: show(it.v, exact, comma) }));
  return { tex: parts.map((p) => `${p.n}=${p.s.tex}`).join(',\\quad '), text: parts.map((p) => `${p.n} = ${p.s.text}`).join('; ') };
}

/** Biểu thức nhập → LaTeX (xem trước dạng sách) */
export function toTex(src: string): string {
  const n = parse(src);
  const T = (m: Node, ctx = 0): string => {
    switch (m.k) {
      case 'num': return m.v === Math.PI ? '\\pi' : m.v === Math.E ? 'e' : String(m.v).replace('.', '{,}');
      case 'imag': return 'i';
      case 'var': return m.name === 'X' ? 'x' : m.name.replace(/^(Mat|Vct)(\w+)$/, '\\text{$1$2}').replace(/^(Ans|PreAns)$/, '\\text{$1}');
      case 'neg': return '-' + T(m.a, 3);
      case 'post': return m.op === 'inv' ? `${T(m.a, 4)}^{-1}` : T(m.a, 4) + (m.op === '!' ? '!' : '\\%');
      case 'bin': {
        const p = { '+': 1, '-': 1, '*': 2, ij: 2, '/': 2, C: 3, P: 3, '^': 4 }[m.op];
        let s: string;
        if (m.op === '/') s = `\\dfrac{${T(m.a)}}{${T(m.b)}}`;
        else if (m.op === '^') s = `{${T(m.a, 5)}}^{${T(m.b)}}`;
        else if (m.op === 'C' || m.op === 'P') s = `\\mathrm{${m.op}}_{${T(m.a)}}^{${T(m.b)}}`.replace(/\\mathrm\{C\}_\{(.+?)\}\^\{(.+?)\}/, 'C_{$1}^{$2}').replace(/\\mathrm\{P\}_\{(.+?)\}\^\{(.+?)\}/, 'A_{$1}^{$2}');
        else s = `${T(m.a, p)}${m.op === '*' ? '\\times ' : m.op === 'ij' ? (/^\d/.test(T(m.b, p)) ? '\\cdot ' : '') : m.op}${T(m.b, p + (m.op === '-' ? 1 : 0))}`;
        return p < ctx ? `\\left(${s}\\right)` : s;
      }
      case 'call': {
        const a = m.args.map((x) => T(x));
        switch (m.fn) {
          case 'sqrt': return `\\sqrt{${a[0]}}`;
          case 'cbrt': return `\\sqrt[3]{${a[0]}}`;
          case 'root': return `\\sqrt[${a[0]}]{${a[1]}}`;
          case 'abs': return `\\left|${a[0]}\\right|`;
          case 'log': return a.length === 2 ? `\\log_{${a[0]}}{${T(m.args[1], 5)}}` : `\\log{${T(m.args[0], 5)}}`;
          case 'ln': return `\\ln{${T(m.args[0], 5)}}`;
          case 'ddx': return `\\left.\\dfrac{d}{dx}\\left(${a[0]}\\right)\\right|_{x=${a[1] ?? ''}}`;
          case 'integ': return `\\displaystyle\\int_{${a[1] ?? ''}}^{${a[2] ?? ''}}${a[0]}\\,dx`;
          case 'sum': return `\\displaystyle\\sum_{x=${a[1] ?? ''}}^{${a[2] ?? ''}}\\left(${a[0]}\\right)`;
          case 'prod': return `\\displaystyle\\prod_{x=${a[1] ?? ''}}^{${a[2] ?? ''}}\\left(${a[0]}\\right)`;
          case 'nCr': return `C_{${a[0]}}^{${a[1]}}`;
          case 'nPr': return `A_{${a[0]}}^{${a[1]}}`;
          case 'exp': return `e^{${a[0]}}`;
          case 'asin': case 'acos': case 'atan': return `\\${m.fn.slice(1)}^{-1}\\left(${a[0]}\\right)`;
          case 'sin': case 'cos': case 'tan': case 'sinh': case 'cosh': case 'tanh': return `\\${m.fn}{${T(m.args[0], 5)}}`;
          default: return `\\operatorname{${m.fn.replace('#', '\\#')}}\\left(${a.join(';\\,')}\\right)`;
        }
      }
    }
  };
  return T(n);
}
