// Hình học động: mỗi đối tượng được định nghĩa qua các đối tượng cha (như GeoGebra).
// Kéo một điểm tự do → tính lại toàn bộ hình theo thứ tự phụ thuộc.
import type { Pt } from '../types';

export type GeoDef =
  | { k: 'pt'; x: number; y: number }
  | { k: 'ptOn'; on: string; t: number }
  | { k: 'mid'; a: string; b: string }
  | { k: 'inter'; o1: string; o2: string; idx: number }
  | { k: 'foot'; p: string; l: string }
  | { k: 'refl'; p: string; m: string }
  | { k: 'trans'; p: string; v: string }
  | { k: 'rot'; p: string; c: string; deg: number }
  | { k: 'para4'; a: string; b: string; d: string }
  | { k: 'center'; c: string }
  | { k: 'seg' | 'line' | 'ray' | 'vec'; a: string; b: string }
  | { k: 'perp' | 'par'; p: string; l: string }
  | { k: 'pbis'; a: string; b: string }
  | { k: 'bis'; a: string; o: string; b: string }
  | { k: 'tan'; p: string; c: string; idx: number }
  | { k: 'circ'; c: string; p: string }
  | { k: 'circR'; c: string; r: number }
  | { k: 'circD'; c: string; a: string; b: string }
  | { k: 'circ3'; a: string; b: string; c: string }
  | { k: 'poly'; pts: string[] }
  | { k: 'angle'; a: string; o: string; b: string; right?: boolean };

export interface GeoObj {
  id: string;
  def: GeoDef;
  name?: string;
  color?: string;
  dash?: boolean;
  hidden?: boolean;
  /** đối tượng phụ (đường dựng ẩn), không bao giờ hiện */
  aux?: boolean;
  showName?: boolean;
  ticks?: number;
  showLen?: boolean;
  showVal?: boolean;
  /** độ lệch nhãn tên so với điểm */
  lx?: number; ly?: number;
}

export interface GeoItem { type: 'geo'; id: string; objs: GeoObj[] }

export type Comp =
  | { kind: 'point'; x: number; y: number }
  | { kind: 'line'; type: 'seg' | 'line' | 'ray' | 'vec'; a: Pt; b: Pt }
  | { kind: 'circle'; c: Pt; r: number }
  | { kind: 'poly'; pts: Pt[] }
  | { kind: 'angle'; a: Pt; o: Pt; b: Pt; right: boolean };

export const isPointDef = (d: GeoDef) => ['pt', 'ptOn', 'mid', 'inter', 'foot', 'refl', 'trans', 'rot', 'para4', 'center'].includes(d.k);
export const isLineDef = (d: GeoDef) => ['seg', 'line', 'ray', 'vec', 'perp', 'par', 'pbis', 'bis', 'tan'].includes(d.k);
export const isCircleDef = (d: GeoDef) => ['circ', 'circR', 'circD', 'circ3'].includes(d.k);

/** Các id cha của một định nghĩa */
export function parents(d: GeoDef): string[] {
  switch (d.k) {
    case 'pt': case 'circR': return d.k === 'circR' ? [d.c] : [];
    case 'ptOn': return [d.on];
    case 'mid': case 'seg': case 'line': case 'ray': case 'vec': case 'pbis': return [d.a, d.b];
    case 'inter': return [d.o1, d.o2];
    case 'foot': case 'perp': case 'par': return [d.p, d.l];
    case 'refl': return [d.p, d.m];
    case 'trans': return [d.p, d.v];
    case 'rot': return [d.p, d.c];
    case 'para4': return [d.a, d.b, d.d];
    case 'center': return [d.c];
    case 'bis': return [d.a, d.o, d.b];
    case 'tan': return [d.p, d.c];
    case 'circ': return [d.c, d.p];
    case 'circD': return [d.c, d.a, d.b];
    case 'circ3': return [d.a, d.b, d.c];
    case 'poly': return d.pts;
    case 'angle': return [d.a, d.o, d.b];
  }
}

const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y });
const add = (a: Pt, b: Pt): Pt => ({ x: a.x + b.x, y: a.y + b.y });
const mul = (a: Pt, k: number): Pt => ({ x: a.x * k, y: a.y * k });
const dot = (a: Pt, b: Pt) => a.x * b.x + a.y * b.y;
const cross = (a: Pt, b: Pt) => a.x * b.y - a.y * b.x;
const len = (a: Pt) => Math.hypot(a.x, a.y);
const EPS = 1e-9;

/** Tham số t của hình chiếu P lên đường AB (P = A + t(B−A)) */
export function projT(a: Pt, b: Pt, p: Pt): number {
  const d = sub(b, a);
  const l2 = dot(d, d);
  return l2 < EPS ? 0 : dot(sub(p, a), d) / l2;
}
function inRange(type: string, t: number) {
  const e = 1e-7;
  if (type === 'seg' || type === 'vec') return t >= -e && t <= 1 + e;
  if (type === 'ray') return t >= -e;
  return true;
}

function reflectPoint(p: Pt, m: Comp): Pt | undefined {
  if (m.kind === 'point') return { x: 2 * m.x - p.x, y: 2 * m.y - p.y };
  if (m.kind === 'line') {
    const t = projT(m.a, m.b, p);
    const f = add(m.a, mul(sub(m.b, m.a), t));
    return { x: 2 * f.x - p.x, y: 2 * f.y - p.y };
  }
  return undefined;
}

function lineLine(l1: Extract<Comp, { kind: 'line' }>, l2: Extract<Comp, { kind: 'line' }>): Pt[] {
  const d1 = sub(l1.b, l1.a), d2 = sub(l2.b, l2.a);
  const den = cross(d1, d2);
  if (Math.abs(den) < EPS * (len(d1) * len(d2) + 1)) return [];
  const w = sub(l2.a, l1.a);
  const t = cross(w, d2) / den, s = cross(w, d1) / den;
  if (!inRange(l1.type, t) || !inRange(l2.type, s)) return [];
  return [add(l1.a, mul(d1, t))];
}

/** Giao đường thẳng – đường tròn, sắp theo tham số t trên đường */
function lineCircle(l: Extract<Comp, { kind: 'line' }>, c: Extract<Comp, { kind: 'circle' }>): (Pt | undefined)[] {
  const d = sub(l.b, l.a), f = sub(l.a, c.c);
  const A = dot(d, d), B = 2 * dot(f, d), C = dot(f, f) - c.r * c.r;
  const disc = B * B - 4 * A * C;
  if (A < EPS || disc < -1e-9) return [undefined, undefined];
  const sq = Math.sqrt(Math.max(0, disc));
  const ts = [(-B - sq) / (2 * A), (-B + sq) / (2 * A)];
  return ts.map((t) => (inRange(l.type, t) ? add(l.a, mul(d, t)) : undefined));
}

function circleCircle(c1: Extract<Comp, { kind: 'circle' }>, c2: Extract<Comp, { kind: 'circle' }>): (Pt | undefined)[] {
  const d = sub(c2.c, c1.c);
  const D = len(d);
  if (D < EPS || D > c1.r + c2.r + 1e-9 || D < Math.abs(c1.r - c2.r) - 1e-9) return [undefined, undefined];
  const a = (c1.r * c1.r - c2.r * c2.r + D * D) / (2 * D);
  const h = Math.sqrt(Math.max(0, c1.r * c1.r - a * a));
  const m = add(c1.c, mul(d, a / D));
  const n = { x: -d.y / D, y: d.x / D };
  return [add(m, mul(n, h)), sub(m, mul(n, h))];
}

function circumcenter(a: Pt, b: Pt, c: Pt): Pt | undefined {
  const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
  if (Math.abs(d) < EPS) return undefined;
  const a2 = dot(a, a), b2 = dot(b, b), c2 = dot(c, c);
  return { x: (a2 * (b.y - c.y) + b2 * (c.y - a.y) + c2 * (a.y - b.y)) / d, y: (a2 * (c.x - b.x) + b2 * (a.x - c.x) + c2 * (b.x - a.x)) / d };
}

export function pointOnComp(c: Comp, t: number): Pt | undefined {
  if (c.kind === 'line') {
    let tt = t;
    if (c.type === 'seg' || c.type === 'vec') tt = Math.max(0, Math.min(1, t));
    else if (c.type === 'ray') tt = Math.max(0, t);
    return add(c.a, mul(sub(c.b, c.a), tt));
  }
  if (c.kind === 'circle') return { x: c.c.x + c.r * Math.cos(t), y: c.c.y + c.r * Math.sin(t) };
  return undefined;
}
/** Tham số t của điểm gần p nhất trên đối tượng */
export function paramOn(c: Comp, p: Pt): number {
  if (c.kind === 'line') return projT(c.a, c.b, p);
  if (c.kind === 'circle') return Math.atan2(p.y - c.c.y, p.x - c.c.x);
  return 0;
}

const asPt = (c: Comp | undefined): Pt | undefined => (c && c.kind === 'point' ? c : undefined);
const asLine = (c: Comp | undefined) => (c && c.kind === 'line' ? c : undefined);
const asCircle = (c: Comp | undefined) => (c && c.kind === 'circle' ? c : undefined);

function evalOne(d: GeoDef, get: (id: string) => Comp | undefined): Comp | undefined {
  const P = (id: string) => asPt(get(id));
  switch (d.k) {
    case 'pt': return { kind: 'point', x: d.x, y: d.y };
    case 'ptOn': { const o = get(d.on); const p = o && pointOnComp(o, d.t); return p && { kind: 'point', ...p }; }
    case 'mid': { const a = P(d.a), b = P(d.b); return a && b && { kind: 'point', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
    case 'center': { const c = asCircle(get(d.c)); return c && { kind: 'point', x: c.c.x, y: c.c.y }; }
    case 'inter': {
      const o1 = get(d.o1), o2 = get(d.o2);
      if (!o1 || !o2) return undefined;
      let res: (Pt | undefined)[] = [];
      if (o1.kind === 'line' && o2.kind === 'line') res = lineLine(o1, o2);
      else if (o1.kind === 'line' && o2.kind === 'circle') res = lineCircle(o1, o2);
      else if (o1.kind === 'circle' && o2.kind === 'line') res = lineCircle(o2, o1);
      else if (o1.kind === 'circle' && o2.kind === 'circle') res = circleCircle(o1, o2);
      const p = res[d.idx];
      return p && { kind: 'point', x: p.x, y: p.y };
    }
    case 'foot': {
      const p = P(d.p), l = asLine(get(d.l));
      if (!p || !l) return undefined;
      const t = projT(l.a, l.b, p);
      const f = add(l.a, mul(sub(l.b, l.a), t));
      return { kind: 'point', ...f };
    }
    case 'refl': { const p = P(d.p), m = get(d.m); const r = p && m && reflectPoint(p, m); return r && { kind: 'point', ...r }; }
    case 'trans': { const p = P(d.p), v = asLine(get(d.v)); return p && v && { kind: 'point', ...add(p, sub(v.b, v.a)) }; }
    case 'rot': {
      const p = P(d.p), c = P(d.c);
      if (!p || !c) return undefined;
      // góc dương = ngược chiều kim đồng hồ (trục y của trang hướng xuống)
      const a = (-d.deg * Math.PI) / 180, v = sub(p, c);
      return { kind: 'point', x: c.x + v.x * Math.cos(a) - v.y * Math.sin(a), y: c.y + v.x * Math.sin(a) + v.y * Math.cos(a) };
    }
    case 'para4': { const a = P(d.a), b = P(d.b), dd = P(d.d); return a && b && dd && { kind: 'point', x: b.x + dd.x - a.x, y: b.y + dd.y - a.y }; }
    case 'seg': case 'line': case 'ray': case 'vec': {
      const a = P(d.a), b = P(d.b);
      if (!a || !b || (len(sub(a, b)) < EPS && d.k !== 'seg')) return undefined;
      return { kind: 'line', type: d.k, a, b };
    }
    case 'perp': case 'par': {
      const p = P(d.p), l = asLine(get(d.l));
      if (!p || !l) return undefined;
      const u = sub(l.b, l.a), L = len(u);
      if (L < EPS) return undefined;
      const dir = d.k === 'par' ? mul(u, 100 / L) : { x: (-u.y * 100) / L, y: (u.x * 100) / L };
      return { kind: 'line', type: 'line', a: p, b: add(p, dir) };
    }
    case 'pbis': {
      const a = P(d.a), b = P(d.b);
      if (!a || !b) return undefined;
      const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, u = sub(b, a), L = len(u);
      if (L < EPS) return undefined;
      return { kind: 'line', type: 'line', a: m, b: add(m, { x: (-u.y * 100) / L, y: (u.x * 100) / L }) };
    }
    case 'bis': {
      const a = P(d.a), o = P(d.o), b = P(d.b);
      if (!a || !o || !b) return undefined;
      const u = sub(a, o), v = sub(b, o), lu = len(u), lv = len(v);
      if (lu < EPS || lv < EPS) return undefined;
      let w = add(mul(u, 1 / lu), mul(v, 1 / lv));
      if (len(w) < 1e-6) w = { x: -u.y / lu, y: u.x / lu };
      return { kind: 'line', type: 'ray', a: o, b: add(o, mul(w, 100 / len(w))) };
    }
    case 'tan': {
      const p = P(d.p), c = asCircle(get(d.c));
      if (!p || !c) return undefined;
      const v = sub(p, c.c), D = len(v);
      if (Math.abs(D - c.r) < 1e-6 * Math.max(1, c.r)) {
        if (d.idx) return undefined;
        return { kind: 'line', type: 'line', a: p, b: add(p, { x: -v.y, y: v.x }) };
      }
      if (D < c.r) return undefined;
      // tiếp điểm
      const a = Math.acos(c.r / D), base = Math.atan2(v.y, v.x) + (d.idx ? -a : a);
      const tp = { x: c.c.x + c.r * Math.cos(base), y: c.c.y + c.r * Math.sin(base) };
      return { kind: 'line', type: 'line', a: p, b: tp };
    }
    case 'circ': { const c = P(d.c), p = P(d.p); return c && p && { kind: 'circle', c, r: len(sub(p, c)) }; }
    case 'circR': { const c = P(d.c); return c && { kind: 'circle', c, r: Math.max(0, d.r) }; }
    case 'circD': { const c = P(d.c), a = P(d.a), b = P(d.b); return c && a && b && { kind: 'circle', c, r: len(sub(a, b)) }; }
    case 'circ3': {
      const a = P(d.a), b = P(d.b), cc = P(d.c);
      const o = a && b && cc && circumcenter(a, b, cc);
      return o && a && { kind: 'circle', c: o, r: len(sub(a, o)) };
    }
    case 'poly': {
      const pts = d.pts.map(P);
      if (pts.some((x) => !x)) return undefined;
      return { kind: 'poly', pts: pts as Pt[] };
    }
    case 'angle': {
      const a = P(d.a), o = P(d.o), b = P(d.b);
      return a && o && b && { kind: 'angle', a, o, b, right: !!d.right };
    }
  }
}

/** Tính toàn bộ hình. Đối tượng không xác định (vd hai đường song song không cắt) → không có trong map. */
export function evaluate(objs: GeoObj[]): Map<string, Comp> {
  const out = new Map<string, Comp>();
  const byId = new Map(objs.map((o) => [o.id, o]));
  const state = new Map<string, 0 | 1 | 2>();
  const visit = (id: string): Comp | undefined => {
    const st = state.get(id);
    if (st === 2) return out.get(id);
    if (st === 1) return undefined; // vòng lặp phụ thuộc (không nên xảy ra)
    const o = byId.get(id);
    if (!o) return undefined;
    state.set(id, 1);
    for (const p of parents(o.def)) visit(p);
    const c = evalOne(o.def, (x) => out.get(x));
    state.set(id, 2);
    if (c && Object.values(c).every((v) => typeof v !== 'number' || Number.isFinite(v))) out.set(id, c);
    return c;
  };
  for (const o of objs) visit(o.id);
  return out;
}

/** Các đối tượng phụ thuộc (trực tiếp hoặc gián tiếp) vào id — dùng khi xoá */
export function dependents(objs: GeoObj[], ids: Set<string>): Set<string> {
  const res = new Set(ids);
  let changed = true;
  while (changed) {
    changed = false;
    for (const o of objs) {
      if (res.has(o.id)) continue;
      if (parents(o.def).some((p) => res.has(p))) { res.add(o.id); changed = true; }
    }
  }
  return res;
}

/** Tên điểm kế tiếp: A, B, …, Z, A1, B1… (bỏ qua tên đã dùng) */
export function nextName(objs: GeoObj[]): string {
  const used = new Set(objs.map((o) => o.name).filter(Boolean));
  const L = 'ABCDEFGHIKLMNOPQRSTUVXYZ'.split('').filter((c) => c !== 'O');
  // O dành cho tâm; J, W ít dùng ở Việt Nam
  for (let k = 0; k < 50; k++) {
    for (const c of L) { const n = k ? c + k : c; if (!used.has(n)) return n; }
  }
  return 'P' + objs.length;
}

/** Hình bao của hình (để chèn khoảng trống / chọn) */
export function geoBounds(item: GeoItem): { x: number; y: number; w: number; h: number } {
  const comps = evaluate(item.objs);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const addP = (p: Pt) => { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); };
  for (const o of item.objs) {
    if (o.aux) continue;
    const c = comps.get(o.id);
    if (!c) continue;
    if (c.kind === 'point') addP(c);
    else if (c.kind === 'circle') { addP({ x: c.c.x - c.r, y: c.c.y - c.r }); addP({ x: c.c.x + c.r, y: c.c.y + c.r }); }
    else if (c.kind === 'line') { addP(c.a); addP(c.b); }
    else if (c.kind === 'poly') c.pts.forEach(addP);
  }
  if (!isFinite(x0)) return { x: 0, y: 0, w: 0, h: 0 };
  return { x: x0 - 20, y: y0 - 20, w: x1 - x0 + 40, h: y1 - y0 + 40 };
}

/** Dịch / co giãn: chỉ đổi điểm tự do và bán kính cố định */
export function transformGeo(item: GeoItem, f: (p: Pt) => Pt, scale = 1): GeoItem {
  return {
    ...item,
    objs: item.objs.map((o) => {
      if (o.def.k === 'pt') { const p = f({ x: o.def.x, y: o.def.y }); return { ...o, def: { ...o.def, x: p.x, y: p.y } }; }
      if (o.def.k === 'circR') return { ...o, def: { ...o.def, r: o.def.r * scale } };
      return o;
    }),
  };
}

export const geoLen = (a: Pt, b: Pt) => len(sub(a, b));
export const vec = { sub, add, mul, dot, cross, len };
