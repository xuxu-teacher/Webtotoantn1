import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, dependents, nextName, paramOn, type GeoObj, type Comp } from '../src/geo/model';

const P = (id: string, x: number, y: number, name?: string): GeoObj => ({ id, def: { k: 'pt', x, y }, name });
const pt = (m: Map<string, Comp>, id: string) => { const c = m.get(id); assert.ok(c && c.kind === 'point', `${id} không phải điểm`); return c as { x: number; y: number }; };
const near = (a: number, b: number, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);

test('trung điểm, chân đường cao, đối xứng', () => {
  const objs: GeoObj[] = [P('A', 0, 0), P('B', 10, 0), P('C', 3, 7),
    { id: 'M', def: { k: 'mid', a: 'A', b: 'B' } },
    { id: 'AB', def: { k: 'seg', a: 'A', b: 'B' } },
    { id: 'H', def: { k: 'foot', p: 'C', l: 'AB' } },
    { id: 'C1', def: { k: 'refl', p: 'C', m: 'AB' } },
    { id: 'C2', def: { k: 'refl', p: 'C', m: 'M' } }];
  const m = evaluate(objs);
  near(pt(m, 'M').x, 5); near(pt(m, 'H').x, 3); near(pt(m, 'H').y, 0);
  near(pt(m, 'C1').x, 3); near(pt(m, 'C1').y, -7);
  near(pt(m, 'C2').x, 7); near(pt(m, 'C2').y, -7);
});

test('giao điểm đường – đường, đường – tròn, tròn – tròn', () => {
  const objs: GeoObj[] = [P('A', 0, 0), P('B', 4, 4), P('C', 0, 4), P('D', 4, 0),
    { id: 'l1', def: { k: 'line', a: 'A', b: 'B' } }, { id: 'l2', def: { k: 'line', a: 'C', b: 'D' } },
    { id: 'I', def: { k: 'inter', o1: 'l1', o2: 'l2', idx: 0 } },
    { id: 'c', def: { k: 'circR', c: 'A', r: 5 } }, P('E', 6, 0), { id: 'c2', def: { k: 'circR', c: 'E', r: 5 } },
    { id: 'X0', def: { k: 'inter', o1: 'l1', o2: 'c', idx: 0 } }, { id: 'X1', def: { k: 'inter', o1: 'l1', o2: 'c', idx: 1 } },
    { id: 'Y0', def: { k: 'inter', o1: 'c', o2: 'c2', idx: 0 } }, { id: 'Y1', def: { k: 'inter', o1: 'c', o2: 'c2', idx: 1 } }];
  const m = evaluate(objs);
  near(pt(m, 'I').x, 2); near(pt(m, 'I').y, 2);
  near(Math.hypot(pt(m, 'X0').x, pt(m, 'X0').y), 5); near(pt(m, 'X1').x, 5 / Math.SQRT2);
  near(pt(m, 'Y0').x, 3); near(Math.abs(pt(m, 'Y0').y), 4); near(pt(m, 'Y0').y, -pt(m, 'Y1').y);
});

test('hai đoạn không cắt → giao điểm không xác định; đường song song', () => {
  const objs: GeoObj[] = [P('A', 0, 0), P('B', 1, 0), P('C', 5, -1), P('D', 5, 1), P('E', 0, 1), P('F', 1, 1),
    { id: 's1', def: { k: 'seg', a: 'A', b: 'B' } }, { id: 's2', def: { k: 'seg', a: 'C', b: 'D' } },
    { id: 'I', def: { k: 'inter', o1: 's1', o2: 's2', idx: 0 } },
    { id: 'l3', def: { k: 'line', a: 'E', b: 'F' } }, { id: 'J', def: { k: 'inter', o1: 's1', o2: 'l3', idx: 0 } }];
  const m = evaluate(objs);
  assert.equal(m.get('I'), undefined);
  assert.equal(m.get('J'), undefined);
});

test('đường vuông góc, song song, trung trực, phân giác', () => {
  const objs: GeoObj[] = [P('A', 0, 0), P('B', 10, 0), P('C', 2, 5),
    { id: 'AB', def: { k: 'line', a: 'A', b: 'B' } },
    { id: 'p', def: { k: 'perp', p: 'C', l: 'AB' } }, { id: 'q', def: { k: 'par', p: 'C', l: 'AB' } },
    { id: 't', def: { k: 'pbis', a: 'A', b: 'B' } }, P('D', 0, 10), { id: 'b', def: { k: 'bis', a: 'B', o: 'A', b: 'D' } }];
  const m = evaluate(objs);
  const L = (id: string) => m.get(id) as Extract<Comp, { kind: 'line' }>;
  near(L('p').a.x, L('p').b.x); near(L('q').a.y, L('q').b.y); near(L('t').a.x, 5); near(L('t').b.x, 5);
  const b = L('b');
  near(Math.atan2(b.b.y - b.a.y, b.b.x - b.a.x), Math.PI / 4);
});

test('tiếp tuyến từ điểm ngoài đường tròn vuông góc với bán kính', () => {
  const objs: GeoObj[] = [P('O', 0, 0), P('M', 10, 0), { id: 'c', def: { k: 'circR', c: 'O', r: 6 } },
    { id: 't0', def: { k: 'tan', p: 'M', c: 'c', idx: 0 } }, { id: 't1', def: { k: 'tan', p: 'M', c: 'c', idx: 1 } }];
  const m = evaluate(objs);
  for (const id of ['t0', 't1']) {
    const l = m.get(id) as Extract<Comp, { kind: 'line' }>;
    const T = l.b;
    near(Math.hypot(T.x, T.y), 6);
    near((T.x - 0) * (l.a.x - T.x) + (T.y - 0) * (l.a.y - T.y), 0, 1e-6);
  }
  // điểm trong đường tròn → không có tiếp tuyến
  const m2 = evaluate([P('O', 0, 0), P('M', 1, 0), { id: 'c', def: { k: 'circR', c: 'O', r: 6 } }, { id: 't', def: { k: 'tan', p: 'M', c: 'c', idx: 0 } }]);
  assert.equal(m2.get('t'), undefined);
});

test('đa giác đều n cạnh khép kín (dựng bằng phép quay liên tiếp)', () => {
  for (const n of [3, 4, 5, 6, 12, 36]) {
    const objs: GeoObj[] = [P('v0', 100, 300), P('v1', 160, 300)];
    const interior = (180 * (n - 2)) / n;
    for (let k = 2; k <= n; k++) objs.push({ id: 'v' + k, def: { k: 'rot', p: 'v' + (k - 2), c: 'v' + (k - 1), deg: -interior } });
    const m = evaluate(objs);
    // đỉnh thứ n trùng đỉnh đầu
    near(pt(m, 'v' + n).x, 100, 1e-6); near(pt(m, 'v' + n).y, 300, 1e-6);
    // đa giác nằm phía trên cạnh v0v1 (y nhỏ hơn)
    assert.ok(pt(m, 'v2').y < 300);
    for (let k = 1; k < n; k++) near(Math.hypot(pt(m, 'v' + (k + 1)).x - pt(m, 'v' + k).x, pt(m, 'v' + (k + 1)).y - pt(m, 'v' + k).y), 60, 1e-6);
  }
});

test('quay 90° ngược chiều kim đồng hồ, tịnh tiến, đỉnh thứ tư hình bình hành, tròn qua 3 điểm', () => {
  const objs: GeoObj[] = [P('O', 0, 0), P('A', 10, 0), P('B', 3, 4),
    { id: 'R', def: { k: 'rot', p: 'A', c: 'O', deg: 90 } },
    { id: 'v', def: { k: 'vec', a: 'O', b: 'B' } }, { id: 'T', def: { k: 'trans', p: 'A', v: 'v' } },
    { id: 'D', def: { k: 'para4', a: 'O', b: 'A', d: 'B' } },
    { id: 'c', def: { k: 'circ3', a: 'O', b: 'A', c: 'B' } }];
  const m = evaluate(objs);
  near(pt(m, 'R').x, 0); near(pt(m, 'R').y, -10); // lên trên màn hình
  near(pt(m, 'T').x, 13); near(pt(m, 'T').y, 4);
  near(pt(m, 'D').x, 13); near(pt(m, 'D').y, 4);
  const c = m.get('c') as Extract<Comp, { kind: 'circle' }>;
  for (const id of ['O', 'A', 'B']) near(Math.hypot(pt(m, id).x - c.c.x, pt(m, id).y - c.c.y), c.r, 1e-6);
});

test('điểm thuộc đoạn/đường tròn và tham số khi kéo', () => {
  const objs: GeoObj[] = [P('A', 0, 0), P('B', 10, 0), { id: 's', def: { k: 'seg', a: 'A', b: 'B' } },
    { id: 'M', def: { k: 'ptOn', on: 's', t: 1.7 } }, { id: 'c', def: { k: 'circR', c: 'A', r: 4 } }, { id: 'N', def: { k: 'ptOn', on: 'c', t: Math.PI / 2 } }];
  const m = evaluate(objs);
  near(pt(m, 'M').x, 10); // bị giữ trong đoạn
  near(pt(m, 'N').y, 4);
  near(paramOn(m.get('s')!, { x: 3, y: 5 }), 0.3);
});

test('kéo điểm tự do → hình phụ thuộc thay đổi theo; xoá kéo theo phụ thuộc', () => {
  const objs: GeoObj[] = [P('A', 0, 0), P('B', 10, 0), { id: 'M', def: { k: 'mid', a: 'A', b: 'B' } }, { id: 's', def: { k: 'seg', a: 'M', b: 'B' } }, P('Z', 1, 1)];
  const moved = objs.map((o) => (o.id === 'B' ? { ...o, def: { k: 'pt' as const, x: 20, y: 0 } } : o));
  near(pt(evaluate(moved), 'M').x, 10);
  const del = dependents(objs, new Set(['A']));
  assert.deepEqual([...del].sort(), ['A', 'M', 's']);
});

test('đặt tên điểm tự động', () => {
  assert.equal(nextName([]), 'A');
  assert.equal(nextName([P('a', 0, 0, 'A'), P('b', 0, 0, 'B')]), 'C');
  const many = 'ABCDEFGHIKLMNPQRSTUVXYZ'.split('').map((n, i) => P('p' + i, 0, 0, n));
  assert.equal(nextName(many), 'A1');
});
