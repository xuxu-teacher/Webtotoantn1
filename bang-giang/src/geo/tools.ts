// Công cụ dựng hình: chọn đối tượng theo từng bước (như GeoGebra), vẽ nhanh hình mẫu, kéo điểm.
import type { Page, Pt } from '../types';
import { uid } from '../util';
import {
  evaluate, dependents, nextName, parents, paramOn, isPointDef, isLineDef, isCircleDef, vec,
  type GeoDef, type GeoItem, type GeoObj, type Comp,
} from './model';
import { drawGeo } from './render';

export type GeoToolId =
  | 'move' | 'point' | 'seg' | 'line' | 'ray' | 'vec' | 'poly' | 'regpoly' | 'circ' | 'circ3' | 'compass'
  | 'mid' | 'perp' | 'par' | 'alt' | 'pbis' | 'bis' | 'tan' | 'inter'
  | 'refl' | 'trans' | 'rot' | 'right' | 'angle' | 'ticks' | 'len' | 'name' | 'del'
  | 'quick';

export type QuickShape = 'tri' | 'triEq' | 'triRight' | 'triIso' | 'square' | 'rect' | 'rhombus' | 'para' | 'trap' | 'regpoly' | 'circle';

/** Kiểu đầu vào của từng bước: P điểm, L đường (đoạn/đường/tia/vectơ), S đoạn, V vectơ, C đường tròn, X đường hoặc tròn, O mọi đối tượng, M tâm/trục đối xứng (điểm hoặc đường) */
type In = 'P' | 'L' | 'S' | 'V' | 'C' | 'X' | 'O' | 'M' | 'PS';

export const TOOL_INPUTS: Partial<Record<GeoToolId, In[]>> = {
  seg: ['P', 'P'], line: ['P', 'P'], ray: ['P', 'P'], vec: ['P', 'P'],
  regpoly: ['P', 'P'], circ: ['P', 'P'], circ3: ['P', 'P', 'P'], compass: ['P', 'P', 'P'],
  mid: ['PS', 'P'], perp: ['P', 'L'], par: ['P', 'L'], alt: ['P', 'L'], pbis: ['PS', 'P'], bis: ['P', 'P', 'P'],
  tan: ['P', 'C'], inter: ['X', 'X'], refl: ['O', 'M'], trans: ['O', 'V'], rot: ['O', 'P'],
  right: ['P', 'P', 'P'], angle: ['P', 'P', 'P'], ticks: ['S'], len: ['S'], name: ['P'], del: ['O'],
};

export interface GeoHost {
  page(i: number): Page;
  /** thay trang (hoàn tác được) */
  commitPage(i: number, p: Page): void;
  /** thay trang tạm thời trong lúc kéo; gọi endDrag khi xong */
  replacePageSilently(i: number, p: Page): void;
  beginDrag(i: number, geoId: string): void;
  endDrag(i: number, moved: boolean): void;
  zoom(): number;
  toast(msg: string): void;
  prompt(title: string, value: string): Promise<string | null>;
  changed(): void;
}

export function getGeo(page: Page): GeoItem | null {
  return (page.items.find((x) => x.type === 'geo') as GeoItem | undefined) ?? null;
}
function withGeo(page: Page, objs: GeoObj[]): Page {
  const g = getGeo(page);
  if (g) return { ...page, items: page.items.map((x) => (x === g ? { ...g, objs } : x)) };
  return { ...page, items: [...page.items, { type: 'geo', id: uid(), objs }] };
}

const HIT_PT = 11, HIT_LINE = 8;

export class GeoController {
  tool: GeoToolId = 'move';
  quick: QuickShape = 'tri';
  regN = 6;
  /** các đối tượng đã chọn cho bước hiện tại */
  picked: string[] = [];
  pickedPage = -1;
  /** đối tượng được chọn để sửa thuộc tính (công cụ Di chuyển) */
  selected: { page: number; id: string } | null = null;
  hover: { page: number; p: Pt } | null = null;
  private drag: { page: number; before: Page; ids: string[]; start: Pt; orig: Map<string, Pt>; onId?: string; moved: boolean; grabId: string } | null = null;
  private quickDrag: { page: number; a: Pt; b: Pt } | null = null;
  private polyPts: string[] = [];
  /** đối tượng tạm (chưa ghi) để vẽ xem trước */
  private pending: GeoObj[] = [];

  constructor(private host: GeoHost) {}

  setTool(t: GeoToolId) {
    this.tool = t;
    this.reset();
  }
  reset() {
    this.picked = []; this.pickedPage = -1; this.polyPts = []; this.pending = []; this.quickDrag = null;
    if (this.tool !== 'move') this.selected = null;
  }

  // ---------- tiện ích ----------
  private objs(i: number): GeoObj[] { return [...(getGeo(this.host.page(i))?.objs ?? []), ...(i === this.pickedPage ? this.pending : [])]; }
  private save(i: number, objs: GeoObj[]) {
    this.host.commitPage(i, withGeo(this.host.page(i), objs));
    this.host.changed();
  }
  private tol(px: number) { return px / this.host.zoom(); }

  /** Tìm đối tượng tại p, ưu tiên điểm */
  hit(i: number, p: Pt, accept: In | null): { id: string; c: Comp } | null {
    const objs = this.objs(i).filter((o) => !o.aux && !o.hidden);
    const C = evaluate(this.objs(i));
    let best: { id: string; c: Comp; d: number; pri: number } | null = null;
    for (const o of objs) {
      const c = C.get(o.id);
      if (!c || !accepts(accept, o, c)) continue;
      let d = Infinity, pri = 3;
      if (c.kind === 'point') { d = Math.hypot(c.x - p.x, c.y - p.y); pri = 0; if (d > this.tol(HIT_PT)) continue; }
      else if (c.kind === 'line') { d = distLine(c, p); pri = 1; if (d > this.tol(HIT_LINE)) continue; }
      else if (c.kind === 'circle') { d = Math.abs(Math.hypot(p.x - c.c.x, p.y - c.c.y) - c.r); pri = 1; if (d > this.tol(HIT_LINE)) continue; }
      else if (c.kind === 'poly') { if (!inPoly(p, c.pts)) continue; d = 0; pri = 2; }
      else if (c.kind === 'angle') { d = Math.hypot(c.o.x - p.x, c.o.y - p.y); pri = 1.5; if (d > this.tol(22)) continue; }
      if (!best || pri < best.pri || (pri === best.pri && d < best.d)) best = { id: o.id, c, d, pri };
    }
    return best && { id: best.id, c: best.c };
  }

  /** Lấy điểm tại p: điểm có sẵn, giao điểm, điểm trên đối tượng hoặc điểm tự do mới. Trả về id (có thể là điểm vừa tạo trong pending). */
  private pointAt(i: number, p: Pt): string {
    const h = this.hit(i, p, 'P');
    if (h) return h.id;
    const objs = this.objs(i);
    const C = evaluate(objs);
    // các đường/tròn gần điểm chạm
    const near: { id: string; c: Comp }[] = [];
    for (const o of objs) {
      if (o.aux || o.hidden) continue;
      const c = C.get(o.id);
      if (!c) continue;
      if (c.kind === 'line' && distLine(c, p) <= this.tol(HIT_LINE)) near.push({ id: o.id, c });
      else if (c.kind === 'circle' && Math.abs(Math.hypot(p.x - c.c.x, p.y - c.c.y) - c.r) <= this.tol(HIT_LINE)) near.push({ id: o.id, c });
    }
    let def: GeoDef = { k: 'pt', x: p.x, y: p.y };
    if (near.length >= 2) {
      // giao điểm gần nhất
      let bestD = Infinity, bestDef: GeoDef | null = null;
      for (let a = 0; a < near.length; a++) for (let b = a + 1; b < near.length; b++) for (const idx of [0, 1]) {
        const d: GeoDef = { k: 'inter', o1: near[a].id, o2: near[b].id, idx };
        const c = evaluate([...objs, { id: '__t', def: d }]).get('__t');
        if (c && c.kind === 'point') { const dd = Math.hypot(c.x - p.x, c.y - p.y); if (dd < bestD) { bestD = dd; bestDef = d; } }
      }
      if (bestDef && bestD <= this.tol(HIT_PT * 1.5)) def = bestDef;
      else def = { k: 'ptOn', on: near[0].id, t: paramOn(near[0].c, p) };
    } else if (near.length === 1) def = { k: 'ptOn', on: near[0].id, t: paramOn(near[0].c, p) };
    const o: GeoObj = { id: uid(), def, name: nextName(objs) };
    this.pending.push(o);
    this.pickedPage = i;
    return o.id;
  }

  // ---------- con trỏ ----------
  down(i: number, p: Pt): boolean {
    if (this.pickedPage >= 0 && this.pickedPage !== i) this.reset();
    if (this.tool === 'move') return this.moveDown(i, p);
    if (this.tool === 'quick') { this.quickDrag = { page: i, a: p, b: p }; return true; }
    return true;
  }

  move(i: number, p: Pt) {
    this.hover = { page: i, p };
    if (this.drag && this.drag.page === i) this.dragTo(p);
    if (this.quickDrag) this.quickDrag.b = p;
  }

  async up(i: number, p: Pt) {
    if (this.drag) { this.finishDrag(); return; }
    if (this.quickDrag) { const q = this.quickDrag; this.quickDrag = null; await this.createQuick(q.page, q.a, p); return; }
    if (this.tool === 'move') return;
    await this.click(i, p);
  }

  cancel() {
    if (this.drag) this.finishDrag();
    this.quickDrag = null;
  }

  // ---------- Di chuyển ----------
  private moveDown(i: number, p: Pt): boolean {
    const h = this.hit(i, p, 'O');
    if (!h) { this.selected = null; this.host.changed(); return false; }
    const objs = this.objs(i);
    const byId = new Map(objs.map((o) => [o.id, o]));
    const o = byId.get(h.id)!;
    let ids: string[] = [];
    if (o.def.k === 'pt' || o.def.k === 'ptOn') ids = [o.id];
    else {
      // kéo cả hình: các điểm tự do tổ tiên
      const seen = new Set<string>();
      const walk = (id: string) => { if (seen.has(id)) return; seen.add(id); const x = byId.get(id); if (!x) return; if (x.def.k === 'pt') ids.push(id); for (const pp of parents(x.def)) walk(pp); };
      walk(o.id);
    }
    const C = evaluate(objs);
    const orig = new Map<string, Pt>();
    for (const id of ids) { const c = C.get(id); if (c && c.kind === 'point') orig.set(id, { x: c.x, y: c.y }); }
    this.selected = { page: i, id: h.id };
    const g = getGeo(this.host.page(i));
    if (g && ids.length) {
      this.drag = { page: i, before: this.host.page(i), ids, start: p, orig, moved: false, grabId: h.id };
      this.host.beginDrag(i, g.id);
    }
    this.host.changed();
    return true;
  }

  private dragTo(p: Pt) {
    const d = this.drag!;
    const dx = p.x - d.start.x, dy = p.y - d.start.y;
    if (!d.moved && Math.hypot(dx, dy) < this.tol(3)) return;
    d.moved = true;
    const page = this.host.page(d.page);
    const g = getGeo(page)!;
    const C = evaluate(g.objs);
    const objs = g.objs.map((o) => {
      if (!d.ids.includes(o.id)) return o;
      const op = d.orig.get(o.id)!;
      const target = { x: op.x + dx, y: op.y + dy };
      if (o.def.k === 'pt') return { ...o, def: { ...o.def, x: target.x, y: target.y } };
      if (o.def.k === 'ptOn') { const on = C.get(o.def.on); return on ? { ...o, def: { ...o.def, t: paramOn(on, target) } } : o; }
      return o;
    });
    this.host.replacePageSilently(d.page, withGeo(page, objs));
  }

  private finishDrag() {
    const d = this.drag!;
    this.drag = null;
    this.host.endDrag(d.page, d.moved);
  }

  isDragging() { return !!this.drag; }

  // ---------- Dựng hình theo bước ----------
  private async click(i: number, p: Pt) {
    if (this.tool === 'point') { this.pointAt(i, p); this.commitPending(i); return; }
    if (this.tool === 'poly') return this.polyClick(i, p);
    const spec = TOOL_INPUTS[this.tool];
    if (!spec) return;
    const step = this.picked.length;
    const need = spec[step];
    let id: string | null = null;
    if (need === 'P') id = this.pointAt(i, p);
    else if (need === 'PS') {
      const h = this.hit(i, p, 'PS');
      id = h ? h.id : this.pointAt(i, p);
    } else {
      const h = this.hit(i, p, need);
      if (!h) { this.host.toast(hintFor(need)); return; }
      id = h.id;
    }
    this.picked.push(id);
    this.pickedPage = i;
    // mid/pbis chọn ngay một đoạn → xong ở bước 1
    const objs = this.objs(i);
    const first = objs.find((o) => o.id === this.picked[0]);
    const done = this.picked.length >= spec.length || ((this.tool === 'mid' || this.tool === 'pbis') && first && first.def.k === 'seg');
    if (done) await this.finish(i);
    else this.host.changed();
  }

  private polyClick(i: number, p: Pt) {
    const h = this.hit(i, p, 'P');
    if (h && this.polyPts.length >= 3 && h.id === this.polyPts[0]) {
      const pts = this.polyPts;
      this.polyPts = [];
      const add: GeoObj[] = [{ id: uid(), def: { k: 'poly', pts } }];
      pts.forEach((a, k) => add.push({ id: uid(), def: { k: 'seg', a, b: pts[(k + 1) % pts.length] } }));
      this.pending.push(...add);
      this.commitPending(i);
      return;
    }
    const id = this.pointAt(i, p);
    if (this.polyPts.includes(id)) return;
    this.polyPts.push(id);
    this.pickedPage = i;
    this.host.changed();
  }

  private commitPending(i: number) {
    const base = getGeo(this.host.page(i))?.objs ?? [];
    if (this.pending.length) this.save(i, [...base, ...this.pending]);
    this.pending = [];
    this.picked = [];
    if (!this.polyPts.length) this.pickedPage = -1;
    this.host.changed();
  }

  private async finish(i: number) {
    const ids = this.picked;
    const objs = this.objs(i);
    const byId = new Map(objs.map((o) => [o.id, o]));
    const name = () => nextName([...objs, ...this.pending]);
    const add = (def: GeoDef, extra: Partial<GeoObj> = {}): string => {
      const o: GeoObj = { id: uid(), def, ...extra };
      if (isPointDef(def) && !extra.aux && !('name' in extra)) o.name = name();
      this.pending.push(o);
      return o.id;
    };
    const [a, b, c] = ids;
    switch (this.tool) {
      case 'seg': case 'line': case 'ray': case 'vec': add({ k: this.tool, a, b }); break;
      case 'circ': add({ k: 'circ', c: a, p: b }); break;
      case 'circ3': add({ k: 'circ3', a, b, c }); break;
      case 'compass': add({ k: 'circD', c, a, b }); break;
      case 'mid': {
        const s = byId.get(a);
        if (s && s.def.k === 'seg') add({ k: 'mid', a: s.def.a, b: s.def.b });
        else add({ k: 'mid', a, b });
        break;
      }
      case 'pbis': {
        const s = byId.get(a);
        if (s && s.def.k === 'seg') add({ k: 'pbis', a: s.def.a, b: s.def.b });
        else add({ k: 'pbis', a, b });
        break;
      }
      case 'perp': add({ k: 'perp', p: a, l: b }); break;
      case 'par': add({ k: 'par', p: a, l: b }); break;
      case 'alt': {
        const h = add({ k: 'foot', p: a, l: b });
        add({ k: 'seg', a, b: h });
        const L = byId.get(b);
        const other = L && 'a' in L.def ? (L.def as { a: string }).a : null;
        if (other && other !== h) add({ k: 'angle', a, o: h, b: other, right: true });
        break;
      }
      case 'bis': add({ k: 'bis', a, o: b, b: c }); break;
      case 'tan': {
        add({ k: 'tan', p: a, c: b, idx: 0 });
        const C = evaluate([...objs, ...this.pending, { id: '__t', def: { k: 'tan', p: a, c: b, idx: 1 } }]);
        if (C.get('__t')) add({ k: 'tan', p: a, c: b, idx: 1 });
        break;
      }
      case 'inter': {
        if (a === b) { this.host.toast('Hãy chọn hai đối tượng khác nhau'); break; }
        const o1 = byId.get(a)!, o2 = byId.get(b)!;
        const two = isCircleDef(o1.def) || isCircleDef(o2.def);
        const C = evaluate([...objs, { id: '__0', def: { k: 'inter', o1: a, o2: b, idx: 0 } }, { id: '__1', def: { k: 'inter', o1: a, o2: b, idx: 1 } }]);
        let n = 0;
        for (const idx of two ? [0, 1] : [0]) if (C.get('__' + idx)) { add({ k: 'inter', o1: a, o2: b, idx }); n++; }
        if (!n) this.host.toast('Hai đối tượng không cắt nhau');
        break;
      }
      case 'refl': this.transformObj(i, a, (p) => ({ k: 'refl', p, m: b })); break;
      case 'trans': this.transformObj(i, a, (p) => ({ k: 'trans', p, v: b })); break;
      case 'rot': {
        const v = await this.host.prompt('Góc quay (độ, dương = ngược chiều kim đồng hồ)', '90');
        const deg = Number((v ?? '').replace(',', '.'));
        if (v === null || !Number.isFinite(deg)) break;
        this.transformObj(i, a, (p) => ({ k: 'rot', p, c: b, deg }));
        break;
      }
      case 'right': add({ k: 'angle', a, o: b, b: c, right: true }); break;
      case 'angle': add({ k: 'angle', a, o: b, b: c }, { showVal: true }); break;
      case 'regpoly': {
        const v = await this.host.prompt('Số cạnh của đa giác đều (3 – 36)', String(this.regN));
        const n = Math.round(Number(v));
        if (v === null || !(n >= 3 && n <= 36)) { if (v !== null) this.host.toast('Số cạnh phải từ 3 đến 36'); break; }
        this.regN = n;
        this.regularPolygon(a, b, n, add);
        break;
      }
      case 'ticks': this.updateObj(i, a, (o) => ({ ...o, ticks: ((o.ticks ?? 0) + 1) % 4 })); break;
      case 'len': this.updateObj(i, a, (o) => ({ ...o, showLen: !o.showLen })); break;
      case 'name': {
        const o = byId.get(a);
        const v = await this.host.prompt('Tên điểm', o?.name ?? '');
        if (v !== null) this.updateObj(i, a, (x) => ({ ...x, name: v.trim() || undefined, showName: !!v.trim() }));
        break;
      }
      case 'del': this.deleteObj(i, a); break;
      default: break;
    }
    this.commitPending(i);
  }

  private regularPolygon(a: string, b: string, n: number, add: (d: GeoDef, e?: Partial<GeoObj>) => string) {
    const interior = (180 * (n - 2)) / n;
    const vs = [a, b];
    for (let k = 2; k < n; k++) vs.push(add({ k: 'rot', p: vs[k - 2], c: vs[k - 1], deg: -interior }));
    add({ k: 'poly', pts: vs });
    vs.forEach((v, k) => add({ k: 'seg', a: v, b: vs[(k + 1) % n] }));
  }

  /** Ảnh của một đối tượng qua phép biến hình (đối xứng, tịnh tiến, quay) */
  private transformObj(i: number, id: string, f: (p: string) => GeoDef) {
    const objs = this.objs(i);
    const byId = new Map(objs.map((o) => [o.id, o]));
    const o = byId.get(id);
    if (!o) return;
    const img = new Map<string, string>();
    const imgPt = (pid: string) => {
      let r = img.get(pid);
      if (!r) {
        const src = byId.get(pid);
        const nm = src?.name ? src.name + "'" : undefined;
        const no: GeoObj = { id: uid(), def: f(pid), name: nm };
        this.pending.push(no);
        r = no.id;
        img.set(pid, r);
      }
      return r;
    };
    const d = o.def;
    if (isPointDef(d)) imgPt(id);
    else if (d.k === 'seg' || d.k === 'line' || d.k === 'ray' || d.k === 'vec') this.pending.push({ id: uid(), def: { k: d.k, a: imgPt(d.a), b: imgPt(d.b) }, color: o.color });
    else if (d.k === 'circ') this.pending.push({ id: uid(), def: { k: 'circ', c: imgPt(d.c), p: imgPt(d.p) } });
    else if (d.k === 'circR') this.pending.push({ id: uid(), def: { k: 'circR', c: imgPt(d.c), r: d.r } });
    else if (d.k === 'circD') this.pending.push({ id: uid(), def: { k: 'circD', c: imgPt(d.c), a: d.a, b: d.b } });
    else if (d.k === 'circ3') this.pending.push({ id: uid(), def: { k: 'circ3', a: imgPt(d.a), b: imgPt(d.b), c: imgPt(d.c) } });
    else if (d.k === 'poly') {
      const pts = d.pts.map(imgPt);
      this.pending.push({ id: uid(), def: { k: 'poly', pts } });
      pts.forEach((p, k) => this.pending.push({ id: uid(), def: { k: 'seg', a: p, b: pts[(k + 1) % pts.length] } }));
    } else this.host.toast('Chưa hỗ trợ biến hình đối tượng này — hãy chọn điểm, đoạn, đường tròn hoặc đa giác');
  }

  private updateObj(i: number, id: string, f: (o: GeoObj) => GeoObj) {
    const base = getGeo(this.host.page(i))?.objs ?? [];
    this.save(i, base.map((o) => (o.id === id ? f(o) : o)));
  }

  deleteObj(i: number, id: string) {
    const base = getGeo(this.host.page(i))?.objs ?? [];
    const kill = dependents(base, new Set([id]));
    // đa giác: xoá cả các cạnh dùng chung đỉnh của nó? Chỉ xoá đối tượng phụ thuộc.
    const rest = base.filter((o) => !kill.has(o.id));
    // dọn đối tượng phụ trợ không còn ai dùng
    const used = new Set<string>();
    for (const o of rest) for (const p of parents(o.def)) used.add(p);
    const clean = rest.filter((o) => !o.aux || used.has(o.id));
    this.save(i, clean);
    if (this.selected?.id === id) this.selected = null;
  }

  setProp(patch: Partial<GeoObj>) {
    if (!this.selected) return;
    this.updateObj(this.selected.page, this.selected.id, (o) => ({ ...o, ...patch }));
  }
  selectedObj(): GeoObj | null {
    if (!this.selected) return null;
    return getGeo(this.host.page(this.selected.page))?.objs.find((o) => o.id === this.selected!.id) ?? null;
  }

  // ---------- Vẽ nhanh ----------
  private async createQuick(i: number, A: Pt, B: Pt) {
    const L = Math.hypot(B.x - A.x, B.y - A.y);
    if (L < this.tol(12)) return;
    const objs = this.objs(i);
    const all = () => [...objs, ...this.pending];
    const add = (def: GeoDef, extra: Partial<GeoObj> = {}): string => {
      const o: GeoObj = { id: uid(), def, ...extra };
      if (isPointDef(def) && !extra.aux && !('name' in extra)) o.name = nextName(all());
      this.pending.push(o);
      return o.id;
    };
    const u = { x: (B.x - A.x) / L, y: (B.y - A.y) / L };
    const up = { x: u.y, y: -u.x }; // pháp tuyến hướng "lên" khi kéo từ trái sang phải
    const at = (base: Pt, k: number, h: number) => ({ x: base.x + u.x * k + up.x * h, y: base.y + u.y * k + up.y * h });
    const tOn = (id: string, target: Pt) => { const c = evaluate(all()).get(id); return c ? paramOn(c, target) : 0; };
    const sides = (vs: string[]) => { add({ k: 'poly', pts: vs }); vs.forEach((v, k) => add({ k: 'seg', a: v, b: vs[(k + 1) % vs.length] })); };
    this.pickedPage = i;
    const q = this.quick;
    if (q === 'circle') {
      const oUsed = all().some((o) => o.name === 'O');
      const c = add({ k: 'pt', x: A.x, y: A.y }, oUsed ? {} : { name: 'O' });
      const p = add({ k: 'pt', x: B.x, y: B.y });
      add({ k: 'circ', c, p });
    } else if (q === 'triEq' || q === 'square' || q === 'regpoly') {
      let n = q === 'triEq' ? 3 : q === 'square' ? 4 : this.regN;
      if (q === 'regpoly') {
        const v = await this.host.prompt('Số cạnh của đa giác đều (3 – 36)', String(this.regN));
        n = Math.round(Number(v));
        if (v === null || !(n >= 3 && n <= 36)) { this.pending = []; if (v !== null) this.host.toast('Số cạnh phải từ 3 đến 36'); return; }
        this.regN = n;
      }
      const a = add({ k: 'pt', x: A.x, y: A.y }), b = add({ k: 'pt', x: B.x, y: B.y });
      this.regularPolygon(a, b, n, add);
    } else {
      const a = add({ k: 'pt', x: A.x, y: A.y }), b = add({ k: 'pt', x: B.x, y: B.y });
      if (q === 'tri') {
        const C = at(A, L * 0.35, L * 0.75);
        sides([a, b, add({ k: 'pt', x: C.x, y: C.y })]);
      } else if (q === 'triRight') {
        const pl = add({ k: 'perp', p: a, l: add({ k: 'line', a, b }, { aux: true }) }, { aux: true });
        const c = add({ k: 'ptOn', on: pl, t: 0 });
        this.pending[this.pending.length - 1].def = { k: 'ptOn', on: pl, t: tOn(pl, at(A, 0, L * 0.75)) };
        sides([a, b, c]);
        add({ k: 'angle', a: b, o: a, b: c, right: true });
      } else if (q === 'triIso') {
        const pb = add({ k: 'pbis', a, b }, { aux: true });
        const c = add({ k: 'ptOn', on: pb, t: 0 });
        this.pending[this.pending.length - 1].def = { k: 'ptOn', on: pb, t: tOn(pb, at(A, L / 2, L * 0.85)) };
        sides([a, b, c]);
        // kí hiệu hai cạnh bên bằng nhau
        const n = this.pending.length;
        this.pending[n - 2].ticks = 1; this.pending[n - 1].ticks = 1;
      } else if (q === 'rect') {
        const pl = add({ k: 'perp', p: a, l: add({ k: 'line', a, b }, { aux: true }) }, { aux: true });
        const d = add({ k: 'ptOn', on: pl, t: 0 });
        const dObj = this.pending[this.pending.length - 1];
        dObj.def = { k: 'ptOn', on: pl, t: tOn(pl, at(A, 0, L * 0.6)) };
        const nameD = dObj.name;
        const c = add({ k: 'para4', a, b, d });
        // đặt tên theo thứ tự A B C D ngược chiều kim đồng hồ
        const cObj = this.pending[this.pending.length - 1];
        [dObj.name, cObj.name] = [cObj.name, nameD];
        sides([a, b, c, d]);
      } else if (q === 'rhombus' || q === 'para' || q === 'trap') {
        let d: string;
        if (q === 'rhombus') {
          const ci = add({ k: 'circ', c: a, p: b }, { aux: true });
          d = add({ k: 'ptOn', on: ci, t: 0 });
          this.pending[this.pending.length - 1].def = { k: 'ptOn', on: ci, t: tOn(ci, at(A, L * 0.45, L * 0.85)) };
        } else {
          const D = at(A, L * 0.3, L * 0.6);
          d = add({ k: 'pt', x: D.x, y: D.y });
        }
        const dObj = this.pending.find((o) => o.id === d)!;
        let c: string;
        if (q === 'trap') {
          const pl = add({ k: 'par', p: d, l: add({ k: 'line', a, b }, { aux: true }) }, { aux: true });
          c = add({ k: 'ptOn', on: pl, t: 0 });
          this.pending[this.pending.length - 1].def = { k: 'ptOn', on: pl, t: tOn(pl, at(A, L * 0.7, L * 0.6)) };
        } else c = add({ k: 'para4', a, b, d });
        const cObj = this.pending.find((o) => o.id === c)!;
        [dObj.name, cObj.name] = [cObj.name, dObj.name];
        sides([a, b, c, d]);
      }
    }
    this.commitPending(i);
  }

  // ---------- Vẽ phần đang dựng ----------
  drawOverlay(ctx: CanvasRenderingContext2D, i: number, page: Page) {
    const base = getGeo(page)?.objs ?? [];
    // đối tượng ẩn (mờ) + nổi bật lựa chọn
    const hl = new Set<string>(i === this.pickedPage ? [...this.picked, ...this.polyPts] : []);
    if (this.selected?.page === i) hl.add(this.selected.id);
    const hiddenIds = new Set(base.filter((o) => o.hidden && !o.aux).map((o) => o.id));
    const objs = [...base, ...(i === this.pickedPage ? this.pending : [])];
    if (hiddenIds.size || hl.size || (i === this.pickedPage && this.pending.length)) {
      const only = new Set([...hiddenIds, ...hl, ...(i === this.pickedPage ? this.pending.map((o) => o.id) : [])]);
      drawGeo(ctx, { type: 'geo', id: 'ov', objs }, { only, showHidden: true, highlight: hl, pageW: page.width, pageH: page.height });
    }
    // xem trước đối tượng sắp tạo theo vị trí con trỏ
    if (this.hover && this.hover.page === i) {
      const cur: GeoObj = { id: '__cur', def: { k: 'pt', x: this.hover.p.x, y: this.hover.p.y }, aux: true };
      const prev = this.previewObjs(objs, cur);
      if (prev.length) drawGeo(ctx, { type: 'geo', id: 'pv', objs: [...objs, cur, ...prev] }, { only: new Set(prev.map((o) => o.id)), pageW: page.width, pageH: page.height });
    }
    if (this.quickDrag && this.quickDrag.page === i) {
      const { a, b } = this.quickDrag;
      ctx.save();
      ctx.strokeStyle = '#2f7cf6'; ctx.setLineDash([6, 4]); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.restore();
    }
  }

  private previewObjs(objs: GeoObj[], cur: GeoObj): GeoObj[] {
    const P = this.picked, c = cur.id, mk = (def: GeoDef): GeoObj => ({ id: '__p' + Math.random(), def, color: '#2f7cf6', dash: true });
    if (this.tool === 'poly' && this.polyPts.length) {
      const pts = this.polyPts;
      return [...pts.slice(1).map((p, k) => mk({ k: 'seg', a: pts[k], b: p })), mk({ k: 'seg', a: pts[pts.length - 1], b: c })];
    }
    if (P.length === 1) {
      switch (this.tool) {
        case 'seg': case 'line': case 'ray': case 'vec': return [mk({ k: this.tool, a: P[0], b: c })];
        case 'circ': return [mk({ k: 'circ', c: P[0], p: c })];
        case 'regpoly': case 'mid': case 'pbis': return isPointDef(objs.find((o) => o.id === P[0])?.def ?? { k: 'pt', x: 0, y: 0 }) ? [mk({ k: 'seg', a: P[0], b: c })] : [];
        default: return [];
      }
    }
    if (P.length === 2 && this.tool === 'circ3') return [mk({ k: 'circ3', a: P[0], b: P[1], c })];
    if (P.length === 2 && this.tool === 'compass') return [mk({ k: 'circD', c, a: P[0], b: P[1] })];
    return [];
  }

  /** Gợi ý bước tiếp theo cho thanh trạng thái */
  hint(): string {
    if (this.tool === 'move') return 'Kéo điểm để thay đổi hình. Chạm vào đối tượng để đổi màu, nét, ẩn/hiện…';
    if (this.tool === 'point') return 'Chạm để đặt điểm (chạm lên đường để đặt điểm thuộc đường, chạm chỗ giao để lấy giao điểm)';
    if (this.tool === 'quick') return 'Kéo trên trang từ đỉnh A sang đỉnh B để vẽ hình';
    if (this.tool === 'poly') return this.polyPts.length ? `Đã chọn ${this.polyPts.length} đỉnh — chạm lại đỉnh đầu để khép đa giác` : 'Chạm lần lượt các đỉnh, chạm lại đỉnh đầu để kết thúc';
    const spec = TOOL_INPUTS[this.tool] ?? [];
    const H: Partial<Record<GeoToolId, string[]>> = {
      seg: ['Chọn điểm đầu', 'Chọn điểm cuối'], line: ['Chọn điểm thứ nhất', 'Chọn điểm thứ hai'], ray: ['Chọn gốc tia', 'Chọn điểm trên tia'], vec: ['Chọn điểm đầu', 'Chọn điểm cuối'],
      regpoly: ['Chọn đỉnh thứ nhất', 'Chọn đỉnh thứ hai'], circ: ['Chọn tâm', 'Chọn điểm thuộc đường tròn'], circ3: ['Chọn điểm thứ nhất', 'Chọn điểm thứ hai', 'Chọn điểm thứ ba'],
      compass: ['Chọn điểm đầu của bán kính', 'Chọn điểm cuối của bán kính', 'Chọn tâm'],
      mid: ['Chọn đoạn thẳng hoặc điểm thứ nhất', 'Chọn điểm thứ hai'], pbis: ['Chọn đoạn thẳng hoặc điểm thứ nhất', 'Chọn điểm thứ hai'],
      perp: ['Chọn điểm', 'Chọn đường thẳng'], par: ['Chọn điểm', 'Chọn đường thẳng'], alt: ['Chọn đỉnh', 'Chọn cạnh đối diện'],
      bis: ['Chọn điểm trên cạnh thứ nhất', 'Chọn đỉnh góc', 'Chọn điểm trên cạnh thứ hai'], tan: ['Chọn điểm', 'Chọn đường tròn'],
      inter: ['Chọn đối tượng thứ nhất', 'Chọn đối tượng thứ hai'], refl: ['Chọn hình cần lấy đối xứng', 'Chọn tâm (điểm) hoặc trục (đường)'],
      trans: ['Chọn hình cần tịnh tiến', 'Chọn vectơ'], rot: ['Chọn hình cần quay', 'Chọn tâm quay'],
      right: ['Chọn điểm trên cạnh thứ nhất', 'Chọn đỉnh góc vuông', 'Chọn điểm trên cạnh thứ hai'], angle: ['Chọn điểm trên cạnh thứ nhất', 'Chọn đỉnh góc', 'Chọn điểm trên cạnh thứ hai'],
      ticks: ['Chạm đoạn thẳng để thêm kí hiệu bằng nhau (1 → 2 → 3 → bỏ)'], len: ['Chạm đoạn thẳng để hiện/ẩn độ dài'], name: ['Chạm điểm để đặt tên'], del: ['Chạm đối tượng cần xoá (xoá cả các đối tượng phụ thuộc)'],
    };
    return (H[this.tool] ?? [])[Math.min(this.picked.length, spec.length - 1)] ?? '';
  }
}

function accepts(a: In | null, o: GeoObj, c: Comp): boolean {
  if (!a) return true;
  const d = o.def;
  switch (a) {
    case 'P': return c.kind === 'point';
    case 'L': return c.kind === 'line';
    case 'S': return d.k === 'seg';
    case 'V': return d.k === 'vec';
    case 'C': return c.kind === 'circle';
    case 'X': return c.kind === 'line' || c.kind === 'circle';
    case 'M': return c.kind === 'point' || c.kind === 'line';
    case 'PS': return c.kind === 'point' || d.k === 'seg';
    case 'O': return true;
  }
}

function hintFor(a: In): string {
  return ({ L: 'Hãy chạm vào một đường thẳng / đoạn thẳng', S: 'Hãy chạm vào một đoạn thẳng', V: 'Hãy chạm vào một vectơ', C: 'Hãy chạm vào một đường tròn', X: 'Hãy chạm vào đường thẳng hoặc đường tròn', O: 'Hãy chạm vào một đối tượng', M: 'Hãy chạm vào tâm (điểm) hoặc trục (đường thẳng)', P: '', PS: '' } as Record<In, string>)[a];
}

function distLine(c: Extract<Comp, { kind: 'line' }>, p: Pt): number {
  const d = vec.sub(c.b, c.a);
  const l2 = vec.dot(d, d);
  let t = l2 ? vec.dot(vec.sub(p, c.a), d) / l2 : 0;
  if (c.type === 'seg' || c.type === 'vec') t = Math.max(0, Math.min(1, t));
  else if (c.type === 'ray') t = Math.max(0, t);
  return Math.hypot(p.x - (c.a.x + d.x * t), p.y - (c.a.y + d.y * t));
}
function inPoly(p: Pt, pts: Pt[]): boolean {
  let ins = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    if ((pts[i].y > p.y) !== (pts[j].y > p.y) && p.x < ((pts[j].x - pts[i].x) * (p.y - pts[i].y)) / (pts[j].y - pts[i].y) + pts[i].x) ins = !ins;
  }
  return ins;
}

export { isLineDef };
