// Đọc hệ bất phương trình bậc nhất hai ẩn viết tự do: không cần dấu cách, ≤ ≥, bất phương trình kép (0≤x≤3),
// nhiều bất phương trình trên một dòng (ngăn bằng ; hoặc ,), kí hiệu LaTeX (\le, \geq, \begin{cases}…).
import { parseExpr, evalNode, freeVars } from './expr';

export interface Ineq { a: number; b: number; c: number; op: '<' | '<=' | '>' | '>='; src: string } // a x + b y + c (op) 0

const OPS = ['<=', '>=', '<', '>'] as const;

/** Chuẩn hoá kí hiệu về dạng ASCII */
export function normalizeIneqText(s: string): string {
  return s
    .replace(/\$/g, ' ')
    .replace(/\\(?:begin|end)\{(?:cases|array|aligned|matrix)\}(?:\{[^}]*\})?/g, '\n')
    .replace(/\\left\s*\\?\{|\\right\s*\.?/g, ' ')
    .replace(/\\\\/g, '\n')
    .replace(/\\(?:leqslant|leq|le)\b/g, '<=').replace(/\\(?:geqslant|geq|ge)\b/g, '>=')
    .replace(/\\lt\b/g, '<').replace(/\\gt\b/g, '>')
    .replace(/\\(?:dfrac|tfrac|frac)\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '(($1)/($2))')
    .replace(/\\cdot|\\times|·|×/g, '*').replace(/\\,|\\;|\\quad|\\qquad|&/g, ' ')
    .replace(/[≤⩽≦]/g, '<=').replace(/[≥⩾≧]/g, '>=').replace(/=<|<==/g, '<=').replace(/=>|>==/g, '>=')
    .replace(/[−–—]/g, '-').replace(/[{}]/g, ' ')
    .replace(/(^|\s)(?:và|and)(?=\s|$)/gi, ';');
}

/** Tách thành các bất phương trình đơn (kể cả bất phương trình kép) */
export function splitIneqs(text: string): string[] {
  const out: string[] = [];
  for (let line of normalizeIneqText(text).split(/\n|;/)) {
    line = line.trim().replace(/^[•*]\s*|^-\s+(?=\S)/, '').trim();
    if (!line) continue;
    // dấu phẩy: là dấu ngăn nếu mọi phần đều có dấu so sánh; ngược lại là dấu phẩy thập phân
    const parts = line.split(',');
    const pieces = parts.length > 1 && parts.every((p) => /[<>]/.test(p)) ? parts : [line.replace(/(\d),(\d)/g, '$1.$2')];
    for (const piece of pieces) {
      const t = piece.replace(/\s+/g, '').replace(/(\d),(\d)/g, '$1.$2');
      if (!t) continue;
      // tách theo các dấu so sánh: a <= b <= c → a<=b, b<=c
      const toks: string[] = [];
      let cur = '';
      for (let i = 0; i < t.length;) {
        const op = OPS.find((o) => t.startsWith(o, i));
        if (op) { toks.push(cur, op); cur = ''; i += op.length; } else cur += t[i++];
      }
      toks.push(cur);
      if (toks.length < 3) throw new Error(`Thiếu dấu so sánh: "${piece.trim()}"`);
      for (let k = 0; k + 2 < toks.length; k += 2) {
        if (!toks[k] || !toks[k + 2]) throw new Error(`Bất phương trình chưa đủ hai vế: "${piece.trim()}"`);
        out.push(toks[k] + toks[k + 1] + toks[k + 2]);
      }
    }
  }
  return out;
}

function linear(expr: string, src: string) {
  const n = parseExpr(expr.replace(/X/g, 'x').replace(/Y/g, 'y'));
  for (const v of freeVars(n)) if (v !== 'x' && v !== 'y') throw new Error(`Biến lạ "${v}" trong "${src}" (chỉ dùng x, y)`);
  const f = (x: number, y: number) => evalNode(n, { x, y });
  const c = f(0, 0), a = f(1, 0) - c, b = f(0, 1) - c;
  // kiểm tra bậc nhất
  for (const [x, y] of [[2, 3], [-1.5, 4], [5, -2]]) {
    const v = f(x, y), w = a * x + b * y + c;
    if (!Number.isFinite(v) || Math.abs(v - w) > 1e-9 * Math.max(1, Math.abs(v))) throw new Error(`"${src}" không phải bất phương trình bậc nhất hai ẩn`);
  }
  return { a, b, c };
}

export function parseIneq(s: string): Ineq {
  const t = s.replace(/\s+/g, '');
  const op = OPS.find((o) => t.includes(o));
  if (!op) throw new Error('Thiếu dấu so sánh: ' + s);
  const i = t.indexOf(op);
  const L = linear(t.slice(0, i), s), R = linear(t.slice(i + op.length), s);
  const a = L.a - R.a, b = L.b - R.b;
  if (Math.abs(a) < 1e-12 && Math.abs(b) < 1e-12) throw new Error(`"${s}" không chứa x, y`);
  return { a, b, c: L.c - R.c, op, src: s };
}

/** Đọc cả hệ */
export function parseSystem(text: string): Ineq[] {
  return splitIneqs(text).map(parseIneq);
}

export const satisfies = (q: Ineq, x: number, y: number, eps = 1e-9) => {
  const v = q.a * x + q.b * y + q.c;
  return q.op === '<' ? v < eps : q.op === '<=' ? v <= eps : q.op === '>' ? v > -eps : v >= -eps;
};

/** Đỉnh của miền nghiệm (giao điểm các đường biên thoả mọi bất phương trình) */
export function vertices(qs: Ineq[]): { x: number; y: number }[] {
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i < qs.length; i++) for (let j = i + 1; j < qs.length; j++) {
    const p = qs[i], q = qs[j], d = p.a * q.b - p.b * q.a;
    if (Math.abs(d) < 1e-12) continue;
    const x = (p.b * q.c - q.b * p.c) / d, y = (q.a * p.c - p.a * q.c) / d;
    if (qs.every((r) => satisfies({ ...r, op: r.op === '<' ? '<=' : r.op === '>' ? '>=' : r.op }, x, y, 1e-7))) {
      if (!pts.some((u) => Math.abs(u.x - x) < 1e-9 && Math.abs(u.y - y) < 1e-9)) pts.push({ x, y });
    }
  }
  return pts;
}

/** Khung nhìn tự động: bao các đỉnh, giao điểm với trục và gốc toạ độ, cộng lề */
export function autoWindow(qs: Ineq[]): { xmin: number; xmax: number; ymin: number; ymax: number } {
  const xs: number[] = [0], ys: number[] = [0];
  for (const v of vertices(qs)) { xs.push(v.x); ys.push(v.y); }
  for (const q of qs) {
    if (Math.abs(q.a) > 1e-12) xs.push(-q.c / q.a);
    if (Math.abs(q.b) > 1e-12) ys.push(-q.c / q.b);
  }
  const fin = (a: number[]) => a.filter((v) => Number.isFinite(v) && Math.abs(v) < 1e6);
  const X = fin(xs), Y = fin(ys);
  let xmin = Math.floor(Math.min(...X)) - 1, xmax = Math.ceil(Math.max(...X)) + 1;
  let ymin = Math.floor(Math.min(...Y)) - 1, ymax = Math.ceil(Math.max(...Y)) + 1;
  if (xmax - xmin < 4) { xmin -= 2; xmax += 2; }
  if (ymax - ymin < 4) { ymin -= 2; ymax += 2; }
  return { xmin, xmax, ymin, ymax };
}
