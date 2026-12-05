// Hình không gian: dựng cảnh 3D (đa diện, khối tròn xoay, hệ trục Oxyz) từ mô tả ngắn gọn; thuần toán, không vẽ.
// Quy ước trục thế giới: Ox hướng về phía người xem, Oy sang phải, Oz lên trên (như hình vẽ SGK).
import { compile } from '../math/expr';

export type V3 = [number, number, number];
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a: V3): V3 => { const n = norm(a) || 1; return [a[0] / n, a[1] / n, a[2] / n]; };
export const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const centroid = (ps: V3[]): V3 => mul(ps.reduce((s, p) => add(s, p), [0, 0, 0] as V3), 1 / ps.length);

export type BaseKind = 'tri' | 'tri-eq' | 'tri-right-A' | 'tri-right-B' | 'tri-iso' | 'square' | 'rect' | 'rhombus' | 'para' | 'trap-right' | 'trap-iso' | 'hex';
export const BASE_NAMES: Record<BaseKind, string> = {
  'tri': 'Tam giác thường', 'tri-eq': 'Tam giác đều', 'tri-right-A': 'Tam giác vuông tại A', 'tri-right-B': 'Tam giác vuông tại B', 'tri-iso': 'Tam giác cân tại A',
  'square': 'Hình vuông', 'rect': 'Hình chữ nhật', 'rhombus': 'Hình thoi', 'para': 'Hình bình hành', 'trap-right': 'Hình thang vuông tại A, B (AD = 2BC)', 'trap-iso': 'Hình thang cân (AD = 2BC)', 'hex': 'Lục giác đều',
};
export const BASE_SIZE: Record<BaseKind, number> = { 'tri': 3, 'tri-eq': 3, 'tri-right-A': 3, 'tri-right-B': 3, 'tri-iso': 3, 'square': 4, 'rect': 4, 'rhombus': 4, 'para': 4, 'trap-right': 4, 'trap-iso': 4, 'hex': 6 };

export type SolidKind = 'pyramid' | 'prism' | 'box' | 'tetra' | 'pfrustum' | 'cylinder' | 'cone' | 'frustum' | 'sphere' | 'revolve' | 'oxyz' | 'none';
export const SOLID_NAMES: Record<SolidKind, string> = {
  pyramid: 'Hình chóp', prism: 'Hình lăng trụ', box: 'Hình hộp / lập phương', tetra: 'Tứ diện', pfrustum: 'Hình chóp cụt', cylinder: 'Hình trụ', cone: 'Hình nón',
  frustum: 'Hình nón cụt', sphere: 'Mặt cầu', revolve: 'Khối tròn xoay (quay đồ thị quanh Ox)', oxyz: 'Hệ trục Oxyz', none: 'Tự dựng từ toạ độ điểm',
};

export interface SolidSpec {
  kind: SolidKind;
  /** tên đỉnh: "S.ABCD", "ABC.A'B'C'", "ABCD.A'B'C'D'", "ABCD" (tứ diện) */
  names?: string;
  base?: BaseKind;
  a?: number; b?: number; c?: number; h?: number; r?: number; r2?: number;
  /** chân đường cao hình chóp: 'center' (tâm đáy), tên đỉnh ('A'), trung điểm cạnh ('AB') */
  foot?: string;
  /** lăng trụ xiên */
  oblique?: boolean;
  /** tứ diện đều */
  regular?: boolean;
  /** khối tròn xoay: y = f(x), x ∈ [x1; x2] */
  expr?: string; x1?: number; x2?: number;
  /** dòng bổ sung: điểm "M = trung điểm SA", "N = SB(1/3)", "G = trọng tâm ABC", "O = tâm đáy", "A(1;2;3)" (Oxyz); nối "SM, AC, BD" */
  extra?: string;
  /** hiện đường cao */
  showHeight?: boolean;
  /** chóp cụt: tỉ số cạnh đáy nhỏ / đáy lớn */
  k?: number;
}

export interface Line { a: V3; b: V3; style?: 'auto' | 'solid' | 'dashed'; arrow?: boolean; width?: number; color?: string; key?: string }
export interface Curve { pts: V3[]; closed: boolean; color?: string; style?: 'auto' | 'solid' | 'dashed'; width?: number; /** nửa sau mặt cầu tâm c vẽ đứt */ back?: V3 }
export interface MeshEdge { a: V3; b: V3; n1: V3; n2: V3 }
export interface Scene {
  faces: V3[][];
  lines: Line[];
  /** đường cong khép kín/không (đường tròn đáy…) vẽ theo từng đoạn có xét khuất */
  curves: Curve[];
  /** cạnh lưới mặt cong: chỉ vẽ khi là đường viền (một mặt kề quay về phía người xem, mặt kia quay đi) */
  meshEdges: MeshEdge[];
  labels: { name: string; p: V3; dir?: V3 }[];
  /** mặt cầu: viền (ảnh của đường tròn lớn vuông góc phương chiếu) tính chính xác */
  spheres: { c: V3; r: number; color?: string }[];
  /** miền tô (thiết diện, mặt phẳng…) */
  fills: { pts: V3[]; color: string }[];
  /** kí hiệu đoạn bằng nhau (số gạch) */
  ticks: { a: V3; b: V3; n: number; color?: string }[];
  /** chữ tự do */
  texts: { text: string; p: V3; color?: string }[];
  /** điểm đánh dấu (chấm) */
  dots: V3[];
  /** tên các đỉnh của khối (dùng cho mặt cầu ngoại tiếp, thiết diện) */
  vertices?: string[];
  /** đa diện lồi (có thể cắt thiết diện) */
  polyhedral?: boolean;
  /** chỉ vẽ được ở phép chiếu vuông góc (khối tròn xoay) */
  orthoOnly?: boolean;
  /** trục toạ độ (chữ x, y, z ở đầu mũi tên) */
  axisLabels?: { name: string; p: V3 }[];
  warnings: string[];
}

const emptyScene = (): Scene => ({ faces: [], lines: [], curves: [], meshEdges: [], labels: [], spheres: [], fills: [], ticks: [], texts: [], dots: [], warnings: [] });

/** Tách tên điểm: "A'B1C" → ["A'", "B1", "C"] */
export function splitNames(s: string): string[] {
  return s.replace(/[’`´]/g, "'").match(/[A-Z](?:_?\d+|'+)?/g) ?? [];
}

function baseVerts(kind: BaseKind, a: number, b: number): V3[] {
  const s3 = Math.sqrt(3);
  switch (kind) {
    case 'tri-eq': return [[0, 0, 0], [a * s3 / 2, a / 2, 0], [0, a, 0]];
    case 'tri-right-B': return [[0, 0, 0], [a, 0, 0], [a, b, 0]];
    case 'tri-right-A': return [[0, 0, 0], [a, 0, 0], [0, b, 0]];
    case 'tri-iso': return [[0, b / 2, 0], [a, 0, 0], [a, b, 0]];
    case 'tri': return [[0, 0, 0], [a * 0.85, a * 0.35, 0], [0, b, 0]];
    case 'square': return [[0, 0, 0], [a, 0, 0], [a, a, 0], [0, a, 0]];
    case 'rect': return [[0, 0, 0], [a, 0, 0], [a, b, 0], [0, b, 0]];
    case 'rhombus': case 'para': {
      const bb = kind === 'rhombus' ? a : b, al = Math.PI / 3;
      const d: V3 = [bb * Math.cos(al) * 0.6, bb * Math.sin(al), 0];
      return [[0, 0, 0], [a, 0, 0], add([a, 0, 0], d), d];
    }
    case 'trap-right': return [[0, 0, 0], [a, 0, 0], [a, a, 0], [0, 2 * a, 0]];
    case 'trap-iso': return [[0, 0, 0], [a, a / 2, 0], [a, 1.5 * a, 0], [0, 2 * a, 0]];
    case 'hex': return Array.from({ length: 6 }, (_, i) => { const t = (i * Math.PI) / 3; return [a * Math.sin(t), a - a * Math.cos(t), 0] as V3; });
  }
}

/** Đa diện lồi: dựng các mặt từ đáy + đỉnh/đáy trên */
function addPolyFaces(sc: Scene, base: V3[], top: V3[] | null, apex: V3 | null) {
  sc.faces.push(base);
  if (apex) base.forEach((p, i) => sc.faces.push([p, base[(i + 1) % base.length], apex]));
  if (top) {
    sc.faces.push(top);
    base.forEach((p, i) => sc.faces.push([p, base[(i + 1) % base.length], top[(i + 1) % top.length], top[i]]));
  }
}
const seg = (sc: Scene, a: V3, b: V3, style: Line['style'] = 'auto', key?: string) => sc.lines.push({ a, b, style, key });

/** Dựng cảnh từ mô tả */
export function buildScene(spec: SolidSpec): { scene: Scene; pts: Record<string, V3> } {
  const sc = emptyScene();
  const pts: Record<string, V3> = {};
  const a = spec.a && spec.a > 0 ? spec.a : 2, b = spec.b && spec.b > 0 ? spec.b : a * 1.4;
  const h = spec.h && spec.h > 0 ? spec.h : 3;
  const label = (name: string, p: V3) => { pts[name] = p; sc.labels.push({ name, p }); };

  switch (spec.kind) {
    case 'pyramid': case 'tetra': {
      let kind: BaseKind = spec.base ?? 'square';
      let names = (spec.names ?? '').trim();
      if (spec.kind === 'tetra') { kind = spec.base && BASE_SIZE[spec.base] === 3 ? spec.base : 'tri-eq'; names = names || 'ABCD'; }
      let apexName: string, baseNames: string[];
      if (names.includes('.')) { const [p, q] = names.split('.'); apexName = splitNames(p)[0] ?? 'S'; baseNames = splitNames(q); }
      else if (spec.kind === 'tetra' && splitNames(names).length === 4) { const n = splitNames(names); apexName = n[0]; baseNames = n.slice(1); }
      else { apexName = 'S'; baseNames = splitNames(names); }
      const n = BASE_SIZE[kind];
      if (baseNames.length !== n) { if (baseNames.length) sc.warnings.push(`Đáy ${BASE_NAMES[kind].toLowerCase()} cần ${n} đỉnh, đã tự đặt tên.`); baseNames = 'ABCDEF'.slice(0, n).split(''); }
      const base = baseVerts(kind, a, b);
      base.forEach((p, i) => label(baseNames[i], p));
      let foot: V3;
      let footName = '';
      const f = (spec.foot ?? (spec.kind === 'tetra' ? 'center' : 'center')).trim();
      const fn = splitNames(f);
      if (fn.length === 1 && pts[fn[0]]) { foot = pts[fn[0]]; }
      else if (fn.length === 2 && pts[fn[0]] && pts[fn[1]]) { foot = lerp(pts[fn[0]], pts[fn[1]], 0.5); footName = 'H'; }
      else { foot = centroid(kind === 'trap-right' || kind === 'trap-iso' ? [base[0], base[1], base[2], base[3]] : base); footName = n === 4 || n === 6 ? 'O' : 'G'; }
      const hh = spec.kind === 'tetra' && (spec.regular ?? true) && kind === 'tri-eq' ? a * Math.sqrt(2 / 3) : h;
      const apex: V3 = add(foot, [0, 0, hh]);
      label(apexName, apex);
      addPolyFaces(sc, base, null, apex);
      sc.vertices = [apexName, ...baseNames]; sc.polyhedral = true;
      base.forEach((p, i) => { seg(sc, p, base[(i + 1) % n], 'auto', baseNames[i] + baseNames[(i + 1) % n]); seg(sc, p, apex, 'auto', baseNames[i] + apexName); });
      if (footName && (spec.showHeight ?? true) && !pts[footName]) {
        label(footName, foot);
        seg(sc, apex, foot, 'auto', apexName + footName);
        if (footName === 'O' && n === 4) { seg(sc, base[0], base[2], 'auto', baseNames[0] + baseNames[2]); seg(sc, base[1], base[3], 'auto', baseNames[1] + baseNames[3]); }
      } else if (fn.length === 1 && (spec.showHeight ?? true)) { /* chân trùng đỉnh: cạnh bên chính là đường cao */ }
      if (fn.length === 2 && footName) { /* đã nối ở trên */ }
      break;
    }
    case 'prism': case 'box': case 'pfrustum': {
      const kind: BaseKind = spec.kind === 'box' ? (spec.a && spec.b && spec.a === spec.b && (spec.c ?? spec.h) === spec.a ? 'square' : 'rect') : (spec.base ?? 'tri-eq');
      const n = BASE_SIZE[kind];
      let bn: string[], tn: string[];
      const names = (spec.names ?? '').trim();
      if (names.includes('.')) { const [p, q] = names.split('.'); bn = splitNames(p); tn = splitNames(q); }
      else { bn = splitNames(names); tn = []; }
      if (bn.length !== n) { if (bn.length) sc.warnings.push(`Đáy cần ${n} đỉnh, đã tự đặt tên.`); bn = 'ABCDEF'.slice(0, n).split(''); }
      if (tn.length !== n) tn = bn.map((x) => x + "'");
      const bb = spec.kind === 'box' ? (spec.b ?? a) : b;
      const hh = spec.kind === 'box' ? (spec.c ?? spec.h ?? a) : h;
      const base = baseVerts(kind, a, bb);
      const shift: V3 = spec.kind !== 'pfrustum' && spec.oblique ? [-0.35 * a, 0.45 * a, 0] : [0, 0, 0];
      let top = base.map((p) => add(add(p, [0, 0, hh]), shift));
      if (spec.kind === 'pfrustum') {
        const kk = spec.k && spec.k > 0 && spec.k < 1 ? spec.k : 0.5;
        const ft = (spec.foot ?? 'center').trim(), fn2 = splitNames(ft);
        const F = fn2.length === 1 && bn.includes(fn2[0]) ? base[bn.indexOf(fn2[0])] : centroid(kind === 'trap-right' || kind === 'trap-iso' ? base.slice(0, 4) : base);
        const apex = add(F, [0, 0, hh / (1 - kk)]);
        top = base.map((p) => lerp(apex, p, kk));
      }
      base.forEach((p, i) => label(bn[i], p));
      top.forEach((p, i) => label(tn[i], p));
      addPolyFaces(sc, base, top, null);
      sc.vertices = [...bn, ...tn]; sc.polyhedral = true;
      base.forEach((p, i) => { seg(sc, p, base[(i + 1) % n], 'auto', bn[i] + bn[(i + 1) % n]); seg(sc, top[i], top[(i + 1) % n], 'auto', tn[i] + tn[(i + 1) % n]); seg(sc, p, top[i], 'auto', bn[i] + tn[i]); });
      if (spec.kind === 'prism' && spec.oblique && (spec.showHeight ?? false)) { const H = add(base[0], shift); label('H', H); seg(sc, top[0], H); }
      break;
    }
    case 'cylinder': case 'cone': case 'frustum': {
      const r = spec.r && spec.r > 0 ? spec.r : 2, r2 = spec.kind === 'frustum' ? (spec.r2 && spec.r2 > 0 ? spec.r2 : r / 2) : spec.kind === 'cylinder' ? r : 0;
      const N = 96;
      const circ = (rad: number, z: number) => Array.from({ length: N }, (_, i) => { const t = (2 * Math.PI * i) / N; return [rad * Math.cos(t), rad * Math.sin(t), z] as V3; });
      const bot = circ(r, 0);
      const O: V3 = [0, 0, 0], O2: V3 = [0, 0, h];
      sc.faces.push(bot);
      sc.curves.push({ pts: bot, closed: true });
      if (r2 > 0) {
        const top = circ(r2, h);
        sc.faces.push(top);
        sc.curves.push({ pts: top, closed: true });
        for (let i = 0; i < N; i++) sc.faces.push([bot[i], bot[(i + 1) % N], top[(i + 1) % N], top[i]]);
        for (let i = 0; i < N; i++) sc.meshEdges.push({ a: bot[i], b: top[i], n1: sideNormal(bot, top, i - 1, N), n2: sideNormal(bot, top, i, N) });
        label('O', O); label("O'", O2);
        if (spec.showHeight ?? true) { seg(sc, O, O2); seg(sc, O, bot[N / 4]); seg(sc, O2, top[N / 4]); }
      } else {
        const S = O2;
        for (let i = 0; i < N; i++) sc.faces.push([bot[i], bot[(i + 1) % N], S]);
        for (let i = 0; i < N; i++) sc.meshEdges.push({ a: bot[i], b: S, n1: coneNormal(bot, S, i - 1, N), n2: coneNormal(bot, S, i, N) });
        label('S', S); label('O', O);
        if (spec.showHeight ?? true) { seg(sc, S, O); seg(sc, O, bot[N / 4]); }
      }
      sc.orthoOnly = true;
      sc.dots.push(O);
      break;
    }
    case 'sphere': {
      const r = spec.r && spec.r > 0 ? spec.r : 2;
      const O: V3 = [0, 0, 0];
      sc.spheres.push({ c: O, r });
      // lưới để xét khuất (đường xích đạo, bán kính…)
      const NU = 64, NV = 32;
      const P = (i: number, j: number): V3 => { const u = (2 * Math.PI * i) / NU, v = -Math.PI / 2 + (Math.PI * j) / NV; return [r * Math.cos(v) * Math.cos(u), r * Math.cos(v) * Math.sin(u), r * Math.sin(v)]; };
      for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) sc.faces.push([P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)]);
      sc.curves.push({ pts: Array.from({ length: 128 }, (_, i) => { const t = (2 * Math.PI * i) / 128; return [r * Math.cos(t), r * Math.sin(t), 0] as V3; }), closed: true });
      label('O', O); sc.dots.push(O);
      if (spec.showHeight ?? true) { seg(sc, O, [0, r, 0]); }
      sc.orthoOnly = true;
      break;
    }
    case 'revolve': {
      const f = compile(spec.expr || 'sqrt(x)');
      const x1 = spec.x1 ?? 0, x2 = spec.x2 ?? 4;
      if (!(x2 > x1)) throw new Error('Cần x₁ < x₂');
      // trục quay Ox nằm ngang trên hình: đổi vai trò — trục thế giới y (sang phải) là trục quay
      const NX = 64, NT = 72;
      const xs = Array.from({ length: NX + 1 }, (_, i) => x1 + ((x2 - x1) * i) / NX);
      const rs = xs.map((x) => Math.abs(f(x)));
      if (rs.some((v) => !Number.isFinite(v))) throw new Error('Hàm số không xác định trên cả đoạn');
      const P = (i: number, k: number): V3 => { const t = (2 * Math.PI * k) / NT; return [rs[i] * Math.sin(t), xs[i], rs[i] * Math.cos(t)]; };
      for (let i = 0; i < NX; i++) for (let k = 0; k < NT; k++) sc.faces.push([P(i, k), P(i + 1, k), P(i + 1, k + 1), P(i, k + 1)]);
      const cap = (i: number) => Array.from({ length: NT }, (_, k) => P(i, k));
      if (rs[0] > 1e-9) { sc.faces.push(cap(0)); sc.curves.push({ pts: cap(0), closed: true }); }
      if (rs[NX] > 1e-9) { sc.faces.push(cap(NX)); sc.curves.push({ pts: cap(NX), closed: true }); }
      const fn = (i: number, k: number) => { const q = [P(i, k), P(i + 1, k), P(i + 1, k + 1)]; return unit(cross(sub(q[1], q[0]), sub(q[2], q[0]))); };
      const outward = (i: number, k: number) => { const n = fn(i, k); const c = P(i, k); return dot(n, [c[0], 0, c[2]]) < 0 ? mul(n, -1) : n; };
      for (let i = 1; i < NX; i++) for (let k = 0; k < NT; k++) sc.meshEdges.push({ a: P(i, k), b: P(i, k + 1), n1: outward(i - 1, k), n2: outward(i, k) });
      for (let i = 0; i < NX; i++) for (let k = 0; k < NT; k++) sc.meshEdges.push({ a: P(i, k), b: P(i + 1, k), n1: outward(i, (k + NT - 1) % NT), n2: outward(i, k) });
      // trục Ox
      const L = (x2 - x1) * 0.25;
      sc.lines.push({ a: [0, Math.min(x1, 0) - L * 0.4, 0], b: [0, x2 + L, 0], style: 'auto', arrow: true, width: 1 });
      sc.axisLabels = [{ name: 'x', p: [0, x2 + L, 0] }];
      label('O', [0, 0, 0]);
      sc.orthoOnly = true;
      break;
    }
    case 'none': break;
    case 'oxyz': {
      sc.dots.push([0, 0, 0]);
      const ptsIn = parseOxyzPoints(spec.extra ?? '');
      let m = 1;
      for (const [, p] of ptsIn) m = Math.max(m, Math.abs(p[0]), Math.abs(p[1]), Math.abs(p[2]));
      const L = m * 1.35 + 0.5;
      sc.lines.push({ a: [0, 0, 0], b: [L, 0, 0], style: 'solid', arrow: true, width: 1.1 }, { a: [0, 0, 0], b: [0, L, 0], style: 'solid', arrow: true, width: 1.1 }, { a: [0, 0, 0], b: [0, 0, L], style: 'solid', arrow: true, width: 1.1 });
      sc.axisLabels = [{ name: 'x', p: [L, 0, 0] }, { name: 'y', p: [0, L, 0] }, { name: 'z', p: [0, 0, L] }];
      label('O', [0, 0, 0]);
      for (const [name, p] of ptsIn) {
        label(name, p); sc.dots.push(p);
        if (/chiếu|proj/i.test(spec.extra ?? '')) {
          const q: V3 = [p[0], p[1], 0];
          if (p[2]) seg(sc, p, q, 'dashed');
          if (p[0] && p[1]) { seg(sc, q, [p[0], 0, 0], 'dashed'); seg(sc, q, [0, p[1], 0], 'dashed'); }
        }
      }
      Object.assign(pts, Object.fromEntries(ptsIn));
      pts.O = [0, 0, 0];
      break;
    }
  }
  applyExtra(spec, sc, pts);
  return { scene: sc, pts };
}

function sideNormal(bot: V3[], top: V3[], i: number, N: number): V3 {
  const k = (i + N) % N;
  const n = unit(cross(sub(bot[(k + 1) % N], bot[k]), sub(top[k], bot[k])));
  const mid = lerp(bot[k], bot[(k + 1) % N], 0.5);
  return dot(n, [mid[0], mid[1], 0]) < 0 ? mul(n, -1) : n;
}
function coneNormal(bot: V3[], S: V3, i: number, N: number): V3 {
  const k = (i + N) % N;
  const n = unit(cross(sub(bot[(k + 1) % N], bot[k]), sub(S, bot[k])));
  const mid = lerp(bot[k], bot[(k + 1) % N], 0.5);
  return dot(n, [mid[0], mid[1], 0]) < 0 ? mul(n, -1) : n;
}

/** "A(1;2;3)", "B(-1; 0,5; 2)", "C(√2; 1/2; 0)" */
export function parseOxyzPoints(s: string): [string, V3][] {
  const out: [string, V3][] = [];
  const re = /([A-Z](?:_?\d+|'+)?)\s*\(\s*(-?[\d.,√/]+)\s*;\s*(-?[\d.,√/]+)\s*;\s*(-?[\d.,√/]+)\s*\)/g;
  let m: RegExpExecArray | null;
  const t = s.replace(/[’`´]/g, "'");
  while ((m = re.exec(t))) {
    const v = [m[2], m[3], m[4]].map(parseNum);
    if (v.every(Number.isFinite)) out.push([m[1], v as V3]);
  }
  return out;
}

// ======================= Ngôn ngữ dựng hình =======================
// Mỗi dòng một lệnh. Tên điểm: chữ in hoa, có thể kèm số hoặc dấu phẩy trên (A1, A').

export const COLORS: Record<string, string> = {
  'đỏ': '#d32f2f', 'xanh': '#1565c0', 'lam': '#1565c0', 'xanh dương': '#1565c0', 'lục': '#2e7d32', 'xanh lá': '#2e7d32',
  'cam': '#ef6c00', 'tím': '#7b1fa2', 'đen': '#000000', 'xám': '#757575', 'hồng': '#d81b60', 'vàng': '#f9a825',
};
const FILL_DEFAULT = '#4a90d9';

const num = (x: string) => parseFloat(x.replace(',', '.'));
/** số: 2, 1.5, 1,5, 1/3, √2 (sqrt2), 2√3 */
function parseNum(x: string): number {
  const t = x.trim().replace(/\s+/g, '').replace(/sqrt\(?(\d+(?:[.,]\d+)?)\)?/gi, '√$1');
  let m: RegExpExecArray | null;
  if ((m = /^(-?\d+(?:[.,]\d+)?)?√(\d+(?:[.,]\d+)?)(?:\/(\d+(?:[.,]\d+)?))?$/.exec(t))) return (m[1] ? num(m[1]) : 1) * Math.sqrt(num(m[2])) / (m[3] ? num(m[3]) : 1);
  if ((m = /^(-?\d+(?:[.,]\d+)?)\/(\d+(?:[.,]\d+)?)$/.exec(t))) return num(m[1]) / num(m[2]);
  if (/^-?\d+(?:[.,]\d+)?$/.test(t)) return num(t);
  return NaN;
}

/** Biểu thức vectơ trên tên điểm: "A + C - B", "(A+B)/2", "A + 2(B - A)", "S + 1/3(C - S)" */
export function evalVec(src: string, pts: Record<string, V3>): V3 | null {
  type Val = { v: V3 } | { s: number };
  const toks = src.replace(/[’`´]/g, "'").match(/[A-Z](?:_?\d+|'+)?|\d+(?:[.,]\d+)?|[-+*/()]/g);
  if (!toks || toks.join('') !== src.replace(/[’`´]/g, "'").replace(/\s+/g, '')) return null;
  let i = 0;
  const isV = (x: Val): x is { v: V3 } => 'v' in x;
  const addV = (x: Val, y: Val, sg: number): Val => {
    if (isV(x) && isV(y)) return { v: add(x.v, mul(y.v, sg)) };
    if (!isV(x) && !isV(y)) return { s: x.s + sg * y.s };
    throw 0;
  };
  const mulV = (x: Val, y: Val): Val => {
    if (isV(x) && isV(y)) throw 0;
    if (isV(x)) return { v: mul(x.v, (y as { s: number }).s) };
    if (isV(y)) return { v: mul(y.v, x.s) };
    return { s: x.s * (y as { s: number }).s };
  };
  const expr = (): Val => {
    let x = term();
    while (toks[i] === '+' || toks[i] === '-') { const op = toks[i++]; x = addV(x, term(), op === '+' ? 1 : -1); }
    return x;
  };
  const term = (): Val => {
    let x = unary();
    for (;;) {
      if (toks[i] === '*') { i++; x = mulV(x, unary()); }
      else if (toks[i] === '/') { i++; const y = unary(); if (isV(y) || !y.s) throw 0; x = mulV(x, { s: 1 / y.s }); }
      else if (toks[i] && (toks[i] === '(' || /^[A-Z]/.test(toks[i]))) x = mulV(x, unary()); // nhân ngầm: 2(B - A), 2B
      else return x;
    }
  };
  const unary = (): Val => {
    const t = toks[i];
    if (t === '-') { i++; return mulV({ s: -1 }, unary()); }
    if (t === '+') { i++; return unary(); }
    if (t === '(') { i++; const x = expr(); if (toks[i++] !== ')') throw 0; return x; }
    if (t && /^\d/.test(t)) { i++; return { s: num(t) }; }
    if (t && /^[A-Z]/.test(t)) { i++; if (!pts[t]) throw 0; return { v: pts[t] }; }
    throw 0;
  };
  try { const r = expr(); if (i !== toks.length || !isV(r)) return null; return r.v; } catch { return null; }
}

/** Giao điểm hai đường thẳng AB, CD (điểm gần nhất trên AB nếu chéo nhau) */
export function intersect(A: V3, B: V3, C: V3, D: V3): V3 | null {
  const u = sub(B, A), v = sub(D, C), w = sub(A, C);
  const a = dot(u, u), b = dot(u, v), c = dot(v, v), d = dot(u, w), e = dot(v, w);
  const den = a * c - b * b;
  if (Math.abs(den) < 1e-12 * a * c) return null;
  const s = (b * e - c * d) / den;
  return add(A, mul(u, s));
}
const dist = (a: V3, b: V3) => norm(sub(a, b));
const planeOf = (A: V3, B: V3, C: V3): { n: V3; d: number } | null => {
  const n = cross(sub(B, A), sub(C, A));
  if (norm(n) < 1e-12) return null;
  const u = unit(n);
  return { n: u, d: dot(u, A) };
};
export function circumcenter(A: V3, B: V3, C: V3): V3 | null {
  const a = sub(A, C), b = sub(B, C), axb = cross(a, b), den = 2 * dot(axb, axb);
  if (den < 1e-14) return null;
  return add(C, mul(cross(sub(mul(b, dot(a, a)), mul(a, dot(b, b))), axb), 1 / den));
}
/** Tâm mặt cầu qua 4 điểm không đồng phẳng */
export function sphereCenter(P: V3[]): V3 | null {
  const [p0, p1, p2, p3] = P;
  const r = [sub(p1, p0), sub(p2, p0), sub(p3, p0)];
  const rhs = [p1, p2, p3].map((p) => (dot(p, p) - dot(p0, p0)) / 2);
  const det = dot(r[0], cross(r[1], r[2]));
  if (Math.abs(det) < 1e-10) return null;
  // Cramer: X = (rhs0 (r1×r2) + rhs1 (r2×r0) + rhs2 (r0×r1)) / det
  return mul(add(add(mul(cross(r[1], r[2]), rhs[0]), mul(cross(r[2], r[0]), rhs[1])), mul(cross(r[0], r[1]), rhs[2])), 1 / det);
}
export function circlePts(c: V3, r: number, n: V3, N = 120): V3[] {
  const nn = unit(n);
  const e1 = unit(Math.abs(nn[2]) < 0.9 ? cross(nn, [0, 0, 1]) : cross(nn, [1, 0, 0]));
  const e2 = cross(nn, e1);
  return Array.from({ length: N }, (_, i) => { const t = (2 * Math.PI * i) / N; return add(c, add(mul(e1, r * Math.cos(t)), mul(e2, r * Math.sin(t)))); });
}
/** Các cạnh (không trùng) của đa diện từ danh sách mặt */
function polyEdges(faces: V3[][]): [V3, V3][] {
  const out: [V3, V3][] = [];
  const same = (p: V3, q: V3) => dist(p, q) < 1e-9;
  for (const f of faces) for (let i = 0; i < f.length; i++) {
    const a = f[i], b = f[(i + 1) % f.length];
    if (!out.some(([u, v]) => (same(u, a) && same(v, b)) || (same(u, b) && same(v, a)))) out.push([a, b]);
  }
  return out;
}
/** Thiết diện của đa diện lồi với mặt phẳng n·X = d: đa giác lồi (đã sắp thứ tự) */
export function sectionPolygon(faces: V3[][], n: V3, d: number): V3[] {
  const pts: V3[] = [];
  const size = Math.max(1, ...faces.flat().map((p) => norm(p)));
  const eps = 1e-9 * size;
  const addP = (p: V3) => { if (!pts.some((q) => dist(p, q) < 1e-7 * size)) pts.push(p); };
  for (const [a, b] of polyEdges(faces)) {
    const fa = dot(n, a) - d, fb = dot(n, b) - d;
    if (Math.abs(fa) < eps) addP(a);
    if (Math.abs(fb) < eps) addP(b);
    if ((fa < -eps && fb > eps) || (fa > eps && fb < -eps)) addP(lerp(a, b, fa / (fa - fb)));
  }
  if (pts.length < 3) return pts;
  const c = centroid(pts);
  const e1 = unit(sub(pts[0], c)), e2 = cross(unit(n), e1);
  return pts.map((p) => ({ p, t: Math.atan2(dot(sub(p, c), e2), dot(sub(p, c), e1)) })).sort((x, y) => x.t - y.t).map((x) => x.p);
}

const AUTO_NAMES = ['M', 'N', 'P', 'Q', 'R', 'E', 'F', 'K', 'L', 'I', 'J', 'T', 'U', 'V', 'X', 'Y', 'Z'];

/** Thực hiện các dòng lệnh dựng hình */
function applyExtra(spec: SolidSpec, sc: Scene, pts: Record<string, V3>) {
  const lines = (spec.extra ?? '').split(/\n|;(?![^(]*\))/).map((l) => l.trim()).filter(Boolean);
  const hideNames = new Set<string>();
  const hideEdges: string[][] = [];
  const size = () => { const ps = Object.values(pts); if (ps.length < 2) return 3; let m = 0; for (const p of ps) for (const q of ps) m = Math.max(m, dist(p, q)); return m || 3; };
  const newPoint = (name: string, p: V3, dot = true) => {
    if (!pts[name]) sc.labels.push({ name, p }); else { const l = sc.labels.find((x) => x.name === name); if (l) l.p = p; }
    pts[name] = p; if (dot) sc.dots.push(p);
  };
  const need = (names: string[], k?: number) => names.length >= (k ?? 1) && (k === undefined || names.length === k) && names.every((x) => pts[x]);
  const planeOfNames = (t: string): { n: V3; d: number; names: string[] } | null => {
    const n = splitNames(t);
    if (n.length < 3 || !n.every((x) => pts[x])) return null;
    const pl = planeOf(pts[n[0]], pts[n[1]], pts[n[2]]);
    return pl ? { ...pl, names: n } : null;
  };
  const W = (msg: string) => sc.warnings.push(msg);

  for (const raw of lines) {
    let line = raw.replace(/[’`´]/g, "'");
    if (spec.kind === 'oxyz' && /^(hiện\s*)?(hình\s*)?chiếu$/i.test(line)) continue;
    // màu: "... màu đỏ" hoặc "... (đỏ)"
    let color: string | undefined;
    const cm = /\s*(?:màu\s+|\()(xanh dương|xanh lá|đỏ|xanh|lam|lục|cam|tím|đen|xám|hồng|vàng|#[0-9a-f]{3,6})\)?\s*$/i.exec(line);
    if (cm) { const k = cm[1].toLowerCase(); color = COLORS[k] ?? k; line = line.slice(0, cm.index).trim(); }
    let m: RegExpExecArray | null;

    // toạ độ: A(1;2;3) B(0;1;2)
    if (/^([A-Z](?:_?\d+|'+)?\s*\(\s*-?[\d.,√/]+\s*;\s*-?[\d.,√/]+\s*;\s*-?[\d.,√/]+\s*\)\s*)+$/.test(line)) {
      for (const [name, p] of parseOxyzPoints(line)) if (!(pts[name] && dist(pts[name], p) < 1e-12)) newPoint(name, p);
      continue;
    }
    // định nghĩa điểm
    const def = /^([A-Z](?:_?\d+|'+)?)\s*(?:=|:|là)\s*(.+)$/.exec(line);
    if (def) {
      const name = def[1], rhs = def[2].trim();
      const p = definePoint(rhs, pts, sc, W);
      if (p) newPoint(name, p);
      else if (p === null) W(`Không dựng được "${raw}"`);
      continue;
    }
    // lệnh
    if ((m = /^ẩn\s+(?:cạnh|đoạn)\s+(.+)$/i.exec(line))) { for (const tok of m[1].split(/[,\s]+/).filter(Boolean)) { const n = splitNames(tok); if (n.length === 2) hideEdges.push(n); } continue; }
    if ((m = /^ẩn\s+(?:điểm\s+|tên\s+)?(.+)$/i.exec(line))) { for (const n of splitNames(m[1])) hideNames.add(n); continue; }
    if ((m = /^(?:kéo\s*dài|đường\s*thẳng)\s+(.+)$/i.exec(line))) {
      for (const tok of m[1].split(/[,\s]+/).filter(Boolean)) {
        const n = splitNames(tok);
        if (need(n, 2)) { const A = pts[n[0]], B = pts[n[1]], L = dist(A, B), e = Math.max(0.35, (0.25 * size()) / (L || 1)); sc.lines.push({ a: lerp(A, B, -e), b: lerp(A, B, 1 + e), style: 'auto', color }); }
        else W(`Không kéo dài được "${tok}"`);
      }
      continue;
    }
    if ((m = /^tô\s+(.+)$/i.exec(line))) {
      for (const tok of m[1].split(/[,\s]+/).filter(Boolean)) {
        const n = splitNames(tok.replace(/[()]/g, ''));
        if (n.length >= 3 && n.every((x) => pts[x])) sc.fills.push({ pts: n.map((x) => pts[x]), color: color ?? FILL_DEFAULT });
        else W(`Không tô được "${tok}"`);
      }
      continue;
    }
    if ((m = /^thiết\s*diện\s*(.*)$/i.exec(line))) { section(m[1], color); continue; }
    if ((m = /^(?:kí|ký)?\s*hiệu?\s*vuông\s*(?:góc)?\s+(.+)$/i.exec(line)) || (m = /^vuông\s+(.+)$/i.exec(line))) {
      for (const tok of m[1].split(/[,\s]+/).filter(Boolean)) {
        const n = splitNames(tok);
        if (!need(n, 3)) { W(`Kí hiệu vuông "${tok}": cần 3 điểm, đỉnh góc ở giữa`); continue; }
        const H = pts[n[1]], u = sub(pts[n[0]], H), w = sub(pts[n[2]], H);
        const s = Math.min(0.07 * size(), 0.3 * norm(u), 0.3 * norm(w));
        const a = add(H, mul(unit(u), s)), c = add(H, mul(unit(w), s)), b = add(a, mul(unit(w), s));
        sc.lines.push({ a, b, style: 'auto', width: 1, color }, { a: b, b: c, style: 'auto', width: 1, color });
      }
      continue;
    }
    if ((m = /^góc\s+(.+)$/i.exec(line))) {
      for (const part of m[1].split(',').map((x) => x.trim()).filter(Boolean)) {
        const pm = /^(\S+)(?:\s+(\d))?$/.exec(part);
        const n = splitNames(pm?.[1] ?? '');
        if (!pm || !need(n, 3)) { W(`Góc "${part}": cần 3 điểm, đỉnh góc ở giữa`); continue; }
        const k = Math.max(1, Math.min(3, +(pm[2] ?? 1)));
        const O = pts[n[1]], u = unit(sub(pts[n[0]], O)), w0 = sub(pts[n[2]], O);
        const ang = Math.acos(Math.max(-1, Math.min(1, dot(u, unit(w0)))));
        if (ang < 1e-6) continue;
        const e2 = unit(sub(unit(w0), mul(u, Math.cos(ang))));
        const r0 = Math.min(0.1 * size(), 0.35 * norm(sub(pts[n[0]], O)), 0.35 * norm(w0));
        for (let j = 0; j < k; j++) {
          const r = r0 * (1 + 0.18 * j);
          sc.curves.push({ pts: Array.from({ length: 25 }, (_, i) => { const t = (ang * i) / 24; return add(O, add(mul(u, r * Math.cos(t)), mul(e2, r * Math.sin(t)))); }), closed: false, width: 1, color });
        }
      }
      continue;
    }
    if ((m = /^bằng\s*(?:nhau)?\s*(?:(\d)\s*:)?\s*(.+)$/i.exec(line))) {
      const k = Math.max(1, Math.min(3, +(m[1] ?? 1)));
      for (const tok of m[2].split(/[,\s]+/).filter(Boolean)) { const n = splitNames(tok); if (need(n, 2)) sc.ticks.push({ a: pts[n[0]], b: pts[n[1]], n: k, color }); else W(`Không đánh dấu được "${tok}"`); }
      continue;
    }
    if ((m = /^đường\s*tròn\s+(.+)$/i.exec(line))) { circle(m[1], color); continue; }
    if ((m = /^mặt\s*cầu\s+(.+)$/i.exec(line))) { sphere(m[1], color); continue; }
    if ((m = /^(?:chữ|ghi)\s+["“](.+?)["”]\s*(?:tại|ở|cạnh)?\s*(.+)$/i.exec(line))) {
      const n = splitNames(m[2]);
      if (n.length >= 1 && n.every((x) => pts[x])) sc.texts.push({ text: m[1], p: centroid(n.map((x) => pts[x])), color });
      else W(`Không đặt được chữ "${m[1]}"`);
      continue;
    }
    // nối đoạn: "nối SM, AC" · "SM, AC" · "~AB" (nét đứt) · "=AB" (luôn liền) · "AB>" (mũi tên) · "SABC" (đường gấp khúc kín)
    const body = line.replace(/^(nối|vẽ|kẻ|đoạn|nét\s*đứt|nét\s*liền)\s*/i, '');
    const forceDash = /^nét\s*đứt/i.test(line), forceSolid = /^nét\s*liền/i.test(line);
    for (const tok of body.split(/[,\s]+/).filter(Boolean)) {
      const dashed = forceDash || tok.startsWith('~');
      const solid = forceSolid || tok.startsWith('=');
      const arrow = tok.endsWith('>');
      const n = splitNames(tok.replace(/[~=>]/g, ''));
      const style: Line['style'] = dashed ? 'dashed' : solid ? 'solid' : 'auto';
      if (n.length === 2 && pts[n[0]] && pts[n[1]]) sc.lines.push({ a: pts[n[0]], b: pts[n[1]], style, arrow, color });
      else if (n.length >= 3 && n.every((x) => pts[x])) n.forEach((x, i) => sc.lines.push({ a: pts[x], b: pts[n[(i + 1) % n.length]], style, color }));
      else W(`Không hiểu "${tok}" (điểm chưa có hoặc sai cú pháp)`);
    }
  }

  // ẩn
  if (hideEdges.length) sc.lines = sc.lines.filter((l) => !hideEdges.some(([u, v]) => pts[u] && pts[v] && ((dist(l.a, pts[u]) < 1e-9 && dist(l.b, pts[v]) < 1e-9) || (dist(l.a, pts[v]) < 1e-9 && dist(l.b, pts[u]) < 1e-9))));
  if (hideNames.size) {
    const hp = [...hideNames].map((n) => pts[n]).filter(Boolean);
    sc.labels = sc.labels.filter((l) => !hideNames.has(l.name));
    sc.dots = sc.dots.filter((d) => !hp.some((p) => dist(p, d) < 1e-12));
  }

  function section(rest: string, color?: string) {
    if (!sc.polyhedral) { W('Thiết diện chỉ dựng được cho hình chóp, lăng trụ, hộp, tứ diện, chóp cụt'); return; }
    // tên đặt cho các đỉnh mới: "thiết diện (MNP): E, F"
    let given: string[] = [];
    const ci = rest.indexOf(':');
    if (ci >= 0) { given = splitNames(rest.slice(ci + 1)); rest = rest.slice(0, ci); }
    let pl: { n: V3; d: number } | null = null;
    let m: RegExpExecArray | null;
    if ((m = /qua\s+(.+?)\s+(?:và\s+)?song\s*song\s*(?:với\s*)?(.+)$/i.exec(rest))) {
      const L = splitNames(m[1]), R = splitNames(m[2]);
      if (L.every((x) => pts[x]) && R.every((x) => pts[x])) {
        if (L.length === 1 && R.length >= 3) { const q = planeOf(pts[R[0]], pts[R[1]], pts[R[2]]); if (q) pl = { n: q.n, d: dot(q.n, pts[L[0]]) }; }
        else if (L.length === 2 && R.length === 2) { const nn = cross(sub(pts[L[1]], pts[L[0]]), sub(pts[R[1]], pts[R[0]])); if (norm(nn) > 1e-12) { const u = unit(nn); pl = { n: u, d: dot(u, pts[L[0]]) }; } }
        else if (L.length === 1 && R.length === 2) { W('Mặt phẳng qua 1 điểm song song 1 đường thẳng chưa xác định — cần thêm một điểm (vd: qua MN song song SC)'); return; }
      }
    } else if ((m = /qua\s+(.+?)\s+(?:và\s+)?vuông\s*góc\s*(?:với\s*)?(.+)$/i.exec(rest))) {
      const L = splitNames(m[1]), R = splitNames(m[2]);
      if (L.length === 1 && R.length === 2 && [...L, ...R].every((x) => pts[x])) { const u = unit(sub(pts[R[1]], pts[R[0]])); pl = { n: u, d: dot(u, pts[L[0]]) }; }
    } else {
      const q = planeOfNames(rest.replace(/^(?:của\s+)?(?:hình\s+chóp|khối)?\s*(?:với|bởi)?\s*(?:mặt\s*phẳng|mp)?\s*/i, ''));
      if (q) pl = q;
    }
    if (!pl) { W(`Không xác định được mặt phẳng cắt: "${rest.trim()}"`); return; }
    const poly = sectionPolygon(sc.faces, pl.n, pl.d);
    if (poly.length < 3) { W(poly.length ? 'Mặt phẳng chỉ chạm khối tại một điểm hoặc một cạnh (không có thiết diện)' : 'Mặt phẳng không cắt khối (thiết diện rỗng)'); return; }
    const used = new Set(Object.keys(pts));
    let gi = 0;
    for (const p of poly) {
      const ex = Object.entries(pts).find(([, q]) => dist(p, q) < 1e-7 * size());
      if (ex) continue;
      let name = given[gi++];
      if (!name) name = AUTO_NAMES.find((x) => !used.has(x)) ?? '';
      if (name) { used.add(name); newPoint(name, p); }
    }
    sc.fills.push({ pts: poly, color: color ?? FILL_DEFAULT });
    poly.forEach((p, i) => {
      const q = poly[(i + 1) % poly.length];
      // bỏ qua nếu trùng một cạnh đã có
      if (!sc.lines.some((l) => (dist(l.a, p) < 1e-9 && dist(l.b, q) < 1e-9) || (dist(l.a, q) < 1e-9 && dist(l.b, p) < 1e-9))) sc.lines.push({ a: p, b: q, style: 'auto', color });
    });
  }

  function circle(rest: string, color?: string) {
    let c: V3 | null = null, r = NaN, n: V3 = [0, 0, 1];
    let m: RegExpExecArray | null;
    // mặt phẳng chứa: "(ABC)" hoặc "trong (ABC)" ở cuối
    const pm = /\(([^()]+)\)\s*$/.exec(rest);
    let body = rest;
    if (pm) { const q = planeOfNames(pm[1]); if (q) { n = q.n; body = rest.slice(0, pm.index).replace(/\s*(trong|thuộc|nằm trong)\s*(mặt phẳng|mp)?\s*$/i, ''); } }
    if ((m = /^ngoại\s*tiếp\s*(?:tam\s*giác\s*)?(.+)$/i.exec(body))) {
      const N = splitNames(m[1]);
      if (need(N, 3)) { c = circumcenter(pts[N[0]], pts[N[1]], pts[N[2]]); const q = planeOf(pts[N[0]], pts[N[1]], pts[N[2]]); if (c && q) { r = dist(c, pts[N[0]]); n = q.n; } }
      else if (N.length === 4 && N.every((x) => pts[x])) { c = circumcenter(pts[N[0]], pts[N[1]], pts[N[2]]); const q = planeOf(pts[N[0]], pts[N[1]], pts[N[2]]); if (c && q) { r = dist(c, pts[N[0]]); n = q.n; if (Math.abs(dist(c, pts[N[3]]) - r) > 1e-6 * r) W(`${N.join('')} không nội tiếp được đường tròn`); } }
    } else if ((m = /^đường\s*kính\s+(\S+)/i.exec(body))) {
      const N = splitNames(m[1]);
      if (need(N, 2)) { c = lerp(pts[N[0]], pts[N[1]], 0.5); r = dist(pts[N[0]], pts[N[1]]) / 2; if (!pm) { const d = sub(pts[N[1]], pts[N[0]]); if (Math.abs(unit(d)[2]) > 0.2) n = unit(cross(d, Math.abs(d[0]) > Math.abs(d[1]) ? [0, 1, 0] : [1, 0, 0])); } }
    } else if ((m = /^tâm\s+([A-Z](?:_?\d+|'+)?)\s*,?\s*(?:(?:bán\s*kính|bk|r)\s*=?\s*([\d.,√/sqrt()]+)|qua\s+([A-Z](?:_?\d+|'+)?))/i.exec(body))) {
      if (pts[m[1]]) { c = pts[m[1]]; r = m[2] ? parseNum(m[2]) : m[3] && pts[m[3]] ? dist(c, pts[m[3]]) : NaN; }
    }
    if (!c || !(r > 0)) { W(`Không vẽ được đường tròn "${rest}"`); return; }
    sc.curves.push({ pts: circlePts(c, r, n), closed: true, color });
  }

  function sphere(rest: string, color?: string) {
    let c: V3 | null = null, r = NaN;
    let m: RegExpExecArray | null;
    const eq = /xích\s*đạo/i.test(rest);
    const body = rest.replace(/,?\s*(?:có\s*)?(?:vẽ\s*)?xích\s*đạo/i, '').trim();
    if ((m = /^ngoại\s*tiếp\s*(?:hình\s*chóp|khối|tứ\s*diện|lăng\s*trụ|hình\s*hộp)?\s*(.*)$/i.exec(body))) {
      let N = splitNames(m[1]).filter((x) => pts[x]);
      if (N.length < 4) N = (sc.vertices ?? []).filter((x) => pts[x]);
      // chọn 4 điểm không đồng phẳng
      const P = N.map((x) => pts[x]);
      outer: for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) for (let k = j + 1; k < P.length; k++) for (let l = k + 1; l < P.length; l++) {
        const cc = sphereCenter([P[i], P[j], P[k], P[l]]);
        if (cc) { c = cc; r = dist(cc, P[i]); break outer; }
      }
      if (c && P.some((p) => Math.abs(dist(c!, p) - r) > 1e-6 * r)) W('Các đỉnh không cùng nằm trên một mặt cầu (hình không có mặt cầu ngoại tiếp)');
    } else if ((m = /^đường\s*kính\s+(\S+)/i.exec(body))) {
      const N = splitNames(m[1]); if (need(N, 2)) { c = lerp(pts[N[0]], pts[N[1]], 0.5); r = dist(pts[N[0]], pts[N[1]]) / 2; }
    } else if ((m = /^tâm\s+([A-Z](?:_?\d+|'+)?)\s*,?\s*(?:(?:bán\s*kính|bk|r)\s*=?\s*([\d.,√/sqrt()]+)|qua\s+([A-Z](?:_?\d+|'+)?))/i.exec(body))) {
      if (pts[m[1]]) { c = pts[m[1]]; r = m[2] ? parseNum(m[2]) : m[3] && pts[m[3]] ? dist(c, pts[m[3]]) : NaN; }
    }
    if (!c || !(r > 0)) { W(`Không vẽ được mặt cầu "${rest}"`); return; }
    sc.spheres.push({ c, r, color });
    if (eq) sc.curves.push({ pts: circlePts(c, r, [0, 0, 1], 160), closed: true, color, style: 'solid', back: c });
  }
}

/** Dựng điểm từ vế phải; trả về undefined nếu đã tự báo lỗi */
function definePoint(rhs: string, pts: Record<string, V3>, sc: Scene, W: (m: string) => void): V3 | null | undefined {
  let m: RegExpExecArray | null;
  const P = (s: string) => splitNames(s);
  const all = (n: string[]) => n.length > 0 && n.every((x) => pts[x]);
  const pl = (s: string) => { const n = P(s); return n.length >= 3 && all(n) ? planeOf(pts[n[0]], pts[n[1]], pts[n[2]]) : null; };
  rhs = rhs.replace(/\s+/g, ' ').trim();
  if ((m = /^\(\s*(-?[\d.,√/]+)\s*;\s*(-?[\d.,√/]+)\s*;\s*(-?[\d.,√/]+)\s*\)$/.exec(rhs))) {
    const v = [m[1], m[2], m[3]].map(parseNum);
    return v.every(Number.isFinite) ? (v as V3) : null;
  }
  if ((m = /^trung\s*điểm\s*(?:của\s*)?(?:đoạn\s*|cạnh\s*)?(.+)$/i.exec(rhs))) { const n = P(m[1]); return n.length === 2 && all(n) ? lerp(pts[n[0]], pts[n[1]], 0.5) : null; }
  if ((m = /^trọng\s*tâm\s*(?:của\s*)?(?:tam\s*giác\s*|tứ\s*diện\s*|mặt\s*)?(.+)$/i.exec(rhs))) { const n = P(m[1]); return n.length >= 3 && all(n) ? centroid(n.map((x) => pts[x])) : null; }
  if ((m = /^trực\s*tâm\s*(?:của\s*)?(?:tam\s*giác\s*)?(.+)$/i.exec(rhs))) {
    const n = P(m[1]); if (n.length !== 3 || !all(n)) return null;
    const [A, B, C] = n.map((x) => pts[x]); const O = circumcenter(A, B, C);
    return O ? sub(add(add(A, B), C), mul(O, 2)) : null;
  }
  if ((m = /^tâm\s*(?:đường\s*tròn\s*)?nội\s*tiếp\s*(?:của\s*)?(?:tam\s*giác\s*)?(.+)$/i.exec(rhs))) {
    const n = P(m[1]); if (n.length !== 3 || !all(n)) return null;
    const [A, B, C] = n.map((x) => pts[x]); const a = dist(B, C), b = dist(A, C), c = dist(A, B);
    return mul(add(add(mul(A, a), mul(B, b)), mul(C, c)), 1 / (a + b + c));
  }
  if ((m = /^tâm\s*(?:đường\s*tròn\s*|mặt\s*cầu\s*)?ngoại\s*tiếp\s*(?:của\s*)?(?:tam\s*giác\s*|hình\s*chóp\s*|tứ\s*diện\s*)?(.+)$/i.exec(rhs))) {
    const n = P(m[1]); if (!all(n)) return null;
    if (n.length === 3) return circumcenter(pts[n[0]], pts[n[1]], pts[n[2]]);
    const ps = n.map((x) => pts[x]);
    for (let i = 3; i < ps.length; i++) { const c = sphereCenter([ps[0], ps[1], ps[2], ps[i]]); if (c) return c; }
    // đa giác phẳng nội tiếp
    return circumcenter(ps[0], ps[1], ps[2]);
  }
  if ((m = /^tâm\s*(?:của\s*)?(?:đáy\s*|hình\s*vuông\s*|hình\s*chữ\s*nhật\s*|hình\s*bình\s*hành\s*|hình\s*thoi\s*|tam\s*giác\s*)?(.+)$/i.exec(rhs))) {
    const n = P(m[1]); if (n.length < 3 || !all(n)) return null;
    if (n.length === 4) { const c = intersect(pts[n[0]], pts[n[2]], pts[n[1]], pts[n[3]]); if (c) return c; }
    return centroid(n.map((x) => pts[x]));
  }
  if ((m = /^giao\s*(?:điểm\s*)?(?:của\s*)?(?:đường\s*thẳng\s*)?([A-Z'\d_]+)\s*(?:và|với|,|\s)\s*(?:mặt\s*phẳng\s*|mp\s*|đường\s*thẳng\s*)?(\(?[A-Z'\d_]+\)?)$/i.exec(rhs))) {
    const u = P(m[1]); const vs = m[2];
    if (u.length !== 2 || !all(u)) return null;
    const v = P(vs);
    if (v.length === 2 && all(v) && !/\(/.test(vs)) {
      const X = intersect(pts[u[0]], pts[u[1]], pts[v[0]], pts[v[1]]);
      if (!X) { W(`${u.join('')} và ${v.join('')} song song`); return undefined; }
      const Y = intersect(pts[v[0]], pts[v[1]], pts[u[0]], pts[u[1]]);
      if (Y && dist(X, Y) > 1e-6 * Math.max(1, norm(X))) { W(`${u.join('')} và ${v.join('')} chéo nhau (không cắt nhau)`); return undefined; }
      return X;
    }
    const q = pl(vs);
    if (!q) return null;
    const A = pts[u[0]], d = sub(pts[u[1]], A), den = dot(q.n, d);
    if (Math.abs(den) < 1e-12) { W(`${u.join('')} song song với mặt phẳng (${v.join('')})`); return undefined; }
    return add(A, mul(d, (q.d - dot(q.n, A)) / den));
  }
  if ((m = /^hình\s*chiếu\s*(?:vuông\s*góc\s*)?(?:của\s*)?([A-Z](?:_?\d+|'+)?)\s*(?:lên|trên|xuống)\s*(?:đường\s*thẳng\s*|cạnh\s*|mặt\s*phẳng\s*|mp\s*)?(.+)$/i.exec(rhs))) {
    const X = pts[m[1]], n = P(m[2]);
    if (!X || !all(n)) return null;
    if (n.length === 2) { const A = pts[n[0]], d = sub(pts[n[1]], A); return add(A, mul(d, dot(sub(X, A), d) / dot(d, d))); }
    const q = pl(m[2]); if (!q) return null;
    return sub(X, mul(q.n, dot(q.n, X) - q.d));
  }
  if ((m = /^đối\s*xứng\s*(?:của\s*)?([A-Z](?:_?\d+|'+)?)\s*qua\s*(?:điểm\s*|đường\s*thẳng\s*|mặt\s*phẳng\s*|mp\s*)?(.+)$/i.exec(rhs))) {
    const X = pts[m[1]], n = P(m[2]);
    if (!X || !all(n)) return null;
    if (n.length === 1) return sub(mul(pts[n[0]], 2), X);
    if (n.length === 2) { const A = pts[n[0]], d = sub(pts[n[1]], A), H = add(A, mul(d, dot(sub(X, A), d) / dot(d, d))); return sub(mul(H, 2), X); }
    const q = pl(m[2]); if (!q) return null;
    return sub(X, mul(q.n, 2 * (dot(q.n, X) - q.d)));
  }
  // thuộc đoạn theo tỉ số: SB(1/3) — điểm N với SN = 1/3 SB
  if ((m = /^([A-Z'\d_]+)\s*\(\s*([-\d.,√/]+)\s*\)$/.exec(rhs))) {
    const n = P(m[1]), t = parseNum(m[2]);
    if (n.length === 2 && all(n) && Number.isFinite(t)) return lerp(pts[n[0]], pts[n[1]], t);
  }
  // tỉ số dạng "trên SB, SN = 2NB" / "SN = 1/3 SB" không hỗ trợ — dùng SB(1/3)
  const v = evalVec(rhs, pts);
  if (v) return v;
  void sc;
  return null;
}
