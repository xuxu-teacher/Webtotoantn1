// Bộ phân tích biểu thức toán an toàn (không dùng eval): "x^3 - 3x + 2", "(2x-1)/(x+1)", "sqrt(x^2+1)", "2sin(x)".
export type Node =
  | { t: 'num'; v: number }
  | { t: 'var'; name: string }
  | { t: 'neg'; a: Node }
  | { t: 'bin'; op: '+' | '-' | '*' | '/' | '^'; a: Node; b: Node }
  | { t: 'call'; fn: string; args: Node[] };

const FUNCS: Record<string, (...a: number[]) => number> = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, cot: (x) => 1 / Math.tan(x),
  asin: Math.asin, acos: Math.acos, atan: Math.atan, arcsin: Math.asin, arccos: Math.acos, arctan: Math.atan,
  sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, exp: Math.exp,
  ln: Math.log, log: (x, b?: number) => (b === undefined ? Math.log10(x) : Math.log(x) / Math.log(b)), lg: Math.log10, log2: Math.log2,
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, floor: Math.floor, ceil: Math.ceil, sign: Math.sign,
};
const CONSTS: Record<string, number> = { pi: Math.PI, e: Math.E };

interface Tok { k: 'num' | 'id' | 'op' | '(' | ')' | ','; v: string }

function tokenize(src: string): Tok[] {
  const s = src.replace(/−/g, '-').replace(/[×·]/g, '*').replace(/÷/g, '/').replace(/π/g, 'pi').replace(/√/g, 'sqrt').replace(/\*\*/g, '^');
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    if (/[0-9.]/.test(c)) {
      const m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(s.slice(i))!;
      out.push({ k: 'num', v: m[0] }); i += m[0].length; continue;
    }
    if (/[a-zA-Z_]/.test(c)) {
      const m = /^[a-zA-Z_][a-zA-Z_0-9]*/.exec(s.slice(i))!;
      // tách "xsin" → x, sin ; "2x" đã xử lý bởi số
      let id = m[0];
      const fn = Object.keys(FUNCS).sort((a, b) => b.length - a.length).find((f) => id.endsWith(f) && id.length > f.length && /^[a-z]$/i.test(id.slice(0, id.length - f.length)));
      if (fn && !FUNCS[id] && !CONSTS[id]) { out.push({ k: 'id', v: id.slice(0, id.length - fn.length) }); id = fn; }
      // "xy" → x*y khi không phải tên hàm/hằng
      if (!FUNCS[id] && !CONSTS[id] && id.length > 1 && /^[a-z]+$/i.test(id)) { for (const ch of id) out.push({ k: 'id', v: ch }); }
      else out.push({ k: 'id', v: id });
      i += m[0].length; continue;
    }
    if ('+-*/^'.includes(c)) { out.push({ k: 'op', v: c }); i++; continue; }
    if (c === '(' || c === '[' || c === '{') { out.push({ k: '(', v: '(' }); i++; continue; }
    if (c === ')' || c === ']' || c === '}') { out.push({ k: ')', v: ')' }); i++; continue; }
    if (c === ',' || c === ';') { out.push({ k: ',', v: ',' }); i++; continue; }
    if (c === '|') { out.push({ k: 'id', v: '|' }); i++; continue; }
    throw new Error(`Kí tự không hợp lệ "${c}"`);
  }
  return out;
}

export function parseExpr(src: string): Node {
  const toks = tokenize(src);
  let p = 0;
  const peek = () => toks[p];
  const eat = (k?: string, v?: string) => {
    const t = toks[p];
    if (!t || (k && t.k !== k) || (v && t.v !== v)) throw new Error('Biểu thức không hợp lệ: ' + src);
    p++; return t;
  };
  let absDepth = 0;
  // expr := term (('+'|'-') term)*
  const expr = (): Node => {
    let a = term();
    while (peek()?.k === 'op' && (peek().v === '+' || peek().v === '-')) { const op = eat().v as '+' | '-'; a = { t: 'bin', op, a, b: term() }; }
    return a;
  };
  // term := unary (('*'|'/'|implicit) unary)*
  const startsFactor = (t?: Tok) => !!t && (t.k === 'num' || t.k === '(' || (t.k === 'id' && !(t.v === '|' && absDepth > 0)));
  const term = (): Node => {
    let a = unary();
    for (;;) {
      const t = peek();
      if (t?.k === 'op' && (t.v === '*' || t.v === '/')) { eat(); a = { t: 'bin', op: t.v as '*' | '/', a, b: unary() }; }
      else if (startsFactor(t)) a = { t: 'bin', op: '*', a, b: power() };
      else return a;
    }
  };
  const unary = (): Node => {
    if (peek()?.k === 'op' && peek().v === '-') { eat(); return { t: 'neg', a: unary() }; }
    if (peek()?.k === 'op' && peek().v === '+') { eat(); return unary(); }
    return power();
  };
  // power := atom ('^' unary)?   (phải kết hợp phải)
  const power = (): Node => {
    const a = atom();
    if (peek()?.k === 'op' && peek().v === '^') { eat(); return { t: 'bin', op: '^', a, b: unary() }; }
    return a;
  };
  const atom = (): Node => {
    const t = peek();
    if (!t) throw new Error('Biểu thức thiếu: ' + src);
    if (t.k === 'num') { eat(); return { t: 'num', v: parseFloat(t.v) }; }
    if (t.k === '(') { eat(); const e = expr(); eat(')'); return e; }
    if (t.k === 'id') {
      eat();
      if (t.v === '|') { absDepth++; const e = expr(); absDepth--; eat('id', '|'); return { t: 'call', fn: 'abs', args: [e] }; }
      if (FUNCS[t.v]) {
        // sin x, sin(x), sin^2 x
        let pow: Node | null = null;
        if (peek()?.k === 'op' && peek().v === '^') { eat(); pow = atom(); }
        let args: Node[];
        if (peek()?.k === '(') {
          eat(); args = [expr()];
          while (peek()?.k === ',') { eat(); args.push(expr()); }
          eat(')');
        } else args = [power()];
        const call: Node = { t: 'call', fn: t.v, args };
        return pow ? { t: 'bin', op: '^', a: call, b: pow } : call;
      }
      if (CONSTS[t.v] !== undefined) return { t: 'num', v: CONSTS[t.v] };
      return { t: 'var', name: t.v };
    }
    throw new Error('Biểu thức không hợp lệ: ' + src);
  };
  const e = expr();
  if (p < toks.length) throw new Error('Biểu thức không hợp lệ (thừa ký tự): ' + src);
  return e;
}

export function evalNode(n: Node, vars: Record<string, number>): number {
  switch (n.t) {
    case 'num': return n.v;
    case 'var': { const v = vars[n.name]; if (v === undefined) throw new Error('Thiếu biến ' + n.name); return v; }
    case 'neg': return -evalNode(n.a, vars);
    case 'bin': {
      const a = evalNode(n.a, vars), b = evalNode(n.b, vars);
      switch (n.op) {
        case '+': return a + b;
        case '-': return a - b;
        case '*': return a * b;
        case '/': return a / b;
        case '^': {
          // lũy thừa phân số với cơ số âm: x^(1/3)
          if (a < 0 && !Number.isInteger(b)) {
            const inv = 1 / b, k = Math.round(inv);
            if (Math.abs(inv - k) < 1e-9 && k % 2 === 1) return -Math.pow(-a, b);
          }
          return Math.pow(a, b);
        }
      }
    }
    // eslint-disable-next-line no-fallthrough
    case 'call': return FUNCS[n.fn](...n.args.map((x) => evalNode(x, vars)));
  }
}

/** Biên dịch thành hàm một biến */
export function compile(src: string, v = 'x'): (x: number) => number {
  const n = parseExpr(src);
  const vars = freeVars(n);
  for (const name of vars) if (name !== v) throw new Error(`Biểu thức có biến lạ "${name}"`);
  return (x: number) => { const r = evalNode(n, { [v]: x }); return Number.isFinite(r) ? r : NaN; };
}

export function freeVars(n: Node, out = new Set<string>()): Set<string> {
  if (n.t === 'var') out.add(n.name);
  else if (n.t === 'neg') freeVars(n.a, out);
  else if (n.t === 'bin') { freeVars(n.a, out); freeVars(n.b, out); }
  else if (n.t === 'call') n.args.forEach((a) => freeVars(a, out));
  return out;
}

/** Hiển thị số đẹp: số nguyên, phân số tối giản mẫu nhỏ, căn bậc hai đơn giản, hoặc thập phân */
export function prettyNumber(v: number, latex = false): string {
  if (!Number.isFinite(v)) return v > 0 ? (latex ? '+\\infty' : '+∞') : (latex ? '-\\infty' : '−∞');
  const sgn = v < 0 ? (latex ? '-' : '−') : '';
  const a = Math.abs(v);
  if (Math.abs(a - Math.round(a)) < 1e-7) return sgn + String(Math.round(a));
  for (let d = 2; d <= 24; d++) {
    const n = Math.round(a * d);
    if (Math.abs(a - n / d) < 1e-7) {
      let g = gcd(n, d); const nn = n / g, dd = d / g; g = 1;
      return latex ? `${sgn}\\frac{${nn}}{${dd}}` : `${sgn}${nn}/${dd}`;
    }
  }
  // k·√m / d
  for (let m = 2; m <= 50; m++) {
    if (Math.sqrt(m) % 1 === 0 || [4, 9, 16, 25, 36, 49].some((q) => m % q === 0)) continue;
    const r = a / Math.sqrt(m);
    for (let d = 1; d <= 12; d++) {
      const n = Math.round(r * d);
      if (n > 0 && n <= 30 && Math.abs(r - n / d) < 1e-7) {
        const g = gcd(n, d); const nn = n / g, dd = d / g;
        const core = latex ? `${nn === 1 ? '' : nn}\\sqrt{${m}}` : `${nn === 1 ? '' : nn}√${m}`;
        return sgn + (dd === 1 ? core : latex ? `\\frac{${core}}{${dd}}` : `${core}/${dd}`);
      }
    }
  }
  // (p ± q√m)/d với v có dấu (vd 1 − √3)
  for (let m = 2; m <= 30; m++) {
    if ([4, 9, 16, 25].some((q) => m % q === 0)) continue;
    const r = Math.sqrt(m);
    for (let d = 1; d <= 6; d++) for (let q = 1; q <= 6; q++) for (const sg of [1, -1]) {
      const pn = Math.round(v * d - sg * q * r);
      if (Math.abs(v * d - (pn + sg * q * r)) < 1e-7 && pn !== 0 && Math.abs(pn) <= 40) {
        const g = gcd(gcd(Math.abs(pn), q), d);
        const P = pn / g, Q = q / g, D = d / g;
        const rt = latex ? `${Q === 1 ? '' : Q}\\sqrt{${m}}` : `${Q === 1 ? '' : Q}√${m}`;
        const num = `${P < 0 ? (latex ? '-' : '−') : ''}${Math.abs(P)}${sg > 0 ? '+' : latex ? '-' : '−'}${rt}`;
        return D === 1 ? num : latex ? `\\frac{${num}}{${D}}` : `(${num})/${D}`;
      }
    }
  }
  return sgn + (Math.round(a * 100) / 100).toString().replace('.', ',');
}
function gcd(a: number, b: number): number { return b ? gcd(b, a % b) : Math.abs(a); }
