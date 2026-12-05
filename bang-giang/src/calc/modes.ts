// Các chế độ phụ của máy tính: cơ số N, bất phương trình, tỉ lệ, kiểm tra đúng/sai, hộp toán (xúc xắc, đồng xu).
import { polyRoots, polyEval } from './num';
import { run, show, type CalcState, type Shown, showReal } from './engine';

// ---------------- Cơ số N (số nguyên 32 bit có dấu) ----------------
export type Base = 2 | 8 | 10 | 16;
const toI32 = (x: number) => x | 0;
export function baseEval(src: string, base: Base): number {
  const s = src.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').trim();
  let i = 0;
  const ws = () => { while (s[i] === ' ') i++; };
  const kw = (w: string) => { ws(); if (s.slice(i, i + w.length).toLowerCase() === w && !/[a-z0-9]/i.test(s[i + w.length] ?? '')) { i += w.length; return true; } return false; };
  const num = (): number => {
    ws();
    let b: number = base;
    // tiền tố d' h' b' o' đổi cơ số cho riêng số đó (vd h'FF + d'10)
    const m = /^([dhbo])'([0-9a-f]+)/i.exec(s.slice(i));
    if (m) { b = { d: 10, h: 16, b: 2, o: 8 }[m[1].toLowerCase() as 'd'] as number; i += 2; }
    const digits = /^[0-9a-f]+/i.exec(s.slice(i));
    if (!digits) throw new Error('Syntax ERROR');
    const v = parseInt(digits[0], b);
    if (Number.isNaN(v) || digits[0].toLowerCase().split('').some((ch) => parseInt(ch, 16) >= b)) throw new Error('Syntax ERROR');
    i += digits[0].length;
    return v;
  };
  const atom = (): number => {
    ws();
    if (kw('not')) return toI32(~atom());
    if (kw('neg')) return toI32(-atom());
    if (s[i] === '(') { i++; const v = orx(); ws(); if (s[i] === ')') i++; return v; }
    if (s[i] === '-') { i++; return toI32(-atom()); }
    return num();
  };
  const mul = (): number => {
    let a = atom();
    for (;;) {
      ws();
      if (s[i] === '*') { i++; a = toI32(Math.imul(a, atom())); }
      else if (s[i] === '/') { i++; const b = atom(); if (b === 0) throw new Error('Math ERROR'); a = toI32(Math.trunc(a / b)); }
      else return a;
    }
  };
  const add = (): number => {
    let a = mul();
    for (;;) { ws(); if (s[i] === '+') { i++; a = toI32(a + mul()); } else if (s[i] === '-') { i++; a = toI32(a - mul()); } else return a; }
  };
  const and = (): number => { let a = add(); while (kw('and')) a = a & add(); return a; };
  const orx = (): number => {
    let a = and();
    for (;;) {
      if (kw('xnor')) a = ~(a ^ and());
      else if (kw('xor')) a = a ^ and();
      else if (kw('or')) a = a | and();
      else return a;
    }
  };
  const v = orx();
  ws();
  if (i < s.length) throw new Error('Syntax ERROR');
  return v;
}
export function baseFormat(v: number, base: Base): string {
  if (base === 10) return String(v | 0);
  const u = v >>> 0;
  const s = u.toString(base).toUpperCase();
  return s;
}

// ---------------- Bất phương trình đa thức ----------------
export type Rel = '>' | '<' | '>=' | '<=';
export interface IneqResult { text: string; tex: string }
export function solveIneq(coef: number[], rel: Rel, exact = true): IneqResult {
  while (coef.length > 1 && coef[0] === 0) coef = coef.slice(1);
  const f = (x: number) => polyEval(coef, x);
  const roots = [...new Set(polyRoots(coef).filter((z) => z.im === 0).map((z) => z.re))].sort((a, b) => a - b);
  const want = (v: number) => (rel === '>' ? v > 0 : rel === '<' ? v < 0 : rel === '>=' ? v >= 0 : v <= 0);
  const strict = rel === '>' || rel === '<';
  const tol = (x: number) => 1e-9 * Math.max(1, Math.abs(f(x + 1)) + Math.abs(f(x - 1)));
  const signAt = (x: number) => { const v = f(x); return Math.abs(v) < tol(x) ? 0 : v; };
  // các khoảng
  const pts = [-Infinity, ...roots, Infinity];
  type Iv = { lo: number; hi: number; loC: boolean; hiC: boolean };
  const ivs: Iv[] = [];
  for (let k = 0; k < pts.length - 1; k++) {
    const a = pts[k], b = pts[k + 1];
    const mid = !Number.isFinite(a) ? (Number.isFinite(b) ? b - 1 : 0) : !Number.isFinite(b) ? a + 1 : (a + b) / 2;
    if (want(signAt(mid))) ivs.push({ lo: a, hi: b, loC: false, hiC: false });
  }
  // nghiệm (dấu bằng)
  const pointsOnly: number[] = [];
  if (!strict) for (const r of roots) {
    const left = ivs.find((v) => v.hi === r), right = ivs.find((v) => v.lo === r);
    if (left && right) { left.hi = right.hi; left.hiC = right.hiC; ivs.splice(ivs.indexOf(right), 1); }
    else if (left) left.hiC = true;
    else if (right) right.loC = true;
    else pointsOnly.push(r);
  }
  const N = (x: number) => showReal(x, exact);
  if (!ivs.length && !pointsOnly.length) return { text: 'Vô nghiệm', tex: '\\text{Vô nghiệm}' };
  if (ivs.length === 1 && ivs[0].lo === -Infinity && ivs[0].hi === Infinity) return { text: 'Mọi số thực x', tex: 'x\\in\\mathbb{R}' };
  const parts: Shown[] = [];
  const all = [...ivs.map((v) => ({ at: v.lo === -Infinity ? -1e300 : v.lo, iv: v as Iv | null, p: 0 })), ...pointsOnly.map((p) => ({ at: p, iv: null, p }))].sort((a, b) => a.at - b.at);
  const cmpT = (c: boolean) => (c ? '≤' : '<'), cmpX = (c: boolean) => (c ? '\\le' : '<');
  for (const it of all) {
    if (!it.iv) { const n = N(it.p); parts.push({ text: `x = ${n.text}`, tex: `x=${n.tex}` }); continue; }
    const v = it.iv;
    if (v.lo === -Infinity) { const n = N(v.hi); parts.push({ text: `x ${cmpT(v.hiC)} ${n.text}`, tex: `x${cmpX(v.hiC)}${n.tex}` }); }
    else if (v.hi === Infinity) { const n = N(v.lo); parts.push({ text: `x ${v.loC ? '≥' : '>'} ${n.text}`, tex: `x${v.loC ? '\\ge' : '>'}${n.tex}` }); }
    else { const a = N(v.lo), b = N(v.hi); parts.push({ text: `${a.text} ${cmpT(v.loC)} x ${cmpT(v.hiC)} ${b.text}`, tex: `${a.tex}${cmpX(v.loC)}x${cmpX(v.hiC)}${b.tex}` }); }
  }
  return { text: parts.map((p) => p.text).join(';  '), tex: parts.map((p) => p.tex).join(';\\quad ') };
}

// ---------------- Tỉ lệ ----------------
/** a : b = X : d  (which = 'c') hoặc a : b = c : X (which = 'd') */
export function ratio(a: number, b: number, k: number, which: 'c' | 'd'): number {
  if (which === 'c') { if (b === 0) throw new Error('Math ERROR'); return (a * k) / b; }
  if (a === 0) throw new Error('Math ERROR');
  return (b * k) / a;
}

// ---------------- Kiểm tra (Verify) ----------------
export function verify(src: string, st: CalcState): { ok: boolean; left: Shown; right: Shown; rel: string } {
  const s = src.replace(/≤/g, '<=').replace(/≥/g, '>=').replace(/≠/g, '!=');
  // tách tại toán tử so sánh ở cấp ngoài cùng
  let depth = 0, at = -1, op = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '(') depth++; else if (c === ')') depth--;
    else if (depth === 0) {
      const two = s.slice(i, i + 2);
      if (['<=', '>=', '!='].includes(two)) { at = i; op = two; break; }
      if ('=<>'.includes(c)) { at = i; op = c; break; }
    }
  }
  if (at < 0) throw new Error('Cần một dấu so sánh: =, ≠, <, >, ≤, ≥');
  const L = run(s.slice(0, at), { ...st, vars: { ...st.vars } }), R = run(s.slice(at + op.length), { ...st, vars: { ...st.vars } });
  if (L.t !== 'c' || R.t !== 'c') throw new Error('Chỉ so sánh số');
  const eq = Math.hypot(L.re - R.re, L.im - R.im) <= 1e-10 * Math.max(1, Math.hypot(L.re, L.im), Math.hypot(R.re, R.im));
  const real = Math.abs(L.im) < 1e-12 && Math.abs(R.im) < 1e-12;
  if (!real && !['=', '!='].includes(op)) throw new Error('Không so sánh được số phức');
  const ok = op === '=' ? eq : op === '!=' ? !eq : op === '<' ? !eq && L.re < R.re : op === '>' ? !eq && L.re > R.re : op === '<=' ? eq || L.re < R.re : eq || L.re > R.re;
  return { ok, left: show(L), right: show(R), rel: { '=': '=', '!=': '≠', '<': '<', '>': '>', '<=': '≤', '>=': '≥' }[op] ?? op };
}

// ---------------- Hộp toán: gieo xúc xắc, tung đồng xu ----------------
export function simulate(kind: 'dice' | 'coin', count: number, trials: number, rnd: () => number = Math.random): { outcome: string; freq: number; rel: number }[] {
  const tally = new Map<string, number>();
  for (let t = 0; t < trials; t++) {
    let key: string;
    if (kind === 'dice') { let s = 0; for (let k = 0; k < count; k++) s += 1 + Math.floor(rnd() * 6); key = String(s); }
    else { let h = 0; for (let k = 0; k < count; k++) if (rnd() < 0.5) h++; key = count === 1 ? (h ? 'Sấp (S)' : 'Ngửa (N)') : `${h} mặt sấp`; }
    tally.set(key, (tally.get(key) ?? 0) + 1);
  }
  const keys = kind === 'dice'
    ? Array.from({ length: 5 * count + 1 }, (_, i) => String(count + i))
    : count === 1 ? ['Sấp (S)', 'Ngửa (N)'] : Array.from({ length: count + 1 }, (_, i) => `${i} mặt sấp`);
  return keys.map((k) => ({ outcome: k, freq: tally.get(k) ?? 0, rel: (tally.get(k) ?? 0) / trials }));
}
