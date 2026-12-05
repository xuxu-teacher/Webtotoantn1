import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildScene, splitNames, parseOxyzPoints, lerp, type V3 } from '../src/solid/model';
import { projector, occlusion, DEFAULT_VIEW } from '../src/solid/render';

const vis = (spec: Parameters<typeof buildScene>[0], view = DEFAULT_VIEW) => {
  const { scene, pts } = buildScene(spec);
  const hid = occlusion(scene, projector(view, scene.orthoOnly));
  const segHidden = (a: string, b: string) => hid(lerp(pts[a], pts[b], 0.5));
  return { scene, pts, hid, segHidden };
};

test('tên điểm', () => {
  assert.deepEqual(splitNames("ABC.A'B'C'"), ['A', 'B', 'C', '.', "A'", "B'", "C'"].filter((x) => x !== '.'));
  assert.deepEqual(splitNames('S.A1B1'), ['S', 'A1', 'B1']);
  assert.deepEqual(parseOxyzPoints('A(1;2;3) B(-1; 0,5; 2)'), [['A', [1, 2, 3]], ['B', [-1, 0.5, 2]]]);
});

test('chóp S.ABCD, SA ⊥ đáy: nét khuất như SGK', () => {
  const { segHidden, pts, scene } = vis({ kind: 'pyramid', names: 'S.ABCD', base: 'square', foot: 'A', extra: 'M = trung điểm SC\nO = giao AC BD\nnối AC, BD, AM' });
  assert.deepEqual(scene.warnings, []);
  assert.ok(Math.abs(pts.S[0] - pts.A[0]) < 1e-9 && Math.abs(pts.S[1] - pts.A[1]) < 1e-9, 'S nằm trên A');
  assert.ok(segHidden('S', 'A') && segHidden('A', 'B') && segHidden('A', 'D'), 'SA, AB, AD khuất');
  assert.ok(!segHidden('S', 'B') && !segHidden('S', 'C') && !segHidden('S', 'D') && !segHidden('B', 'C') && !segHidden('C', 'D'), 'SB, SC, SD, BC, CD thấy');
  assert.ok(segHidden('A', 'C') && segHidden('B', 'D') && segHidden('A', 'M'), 'AC, BD, AM khuất');
  assert.ok(Math.hypot(...(pts.O.map((v, i) => v - [1, 1, 0][i]) as V3)) < 1e-9, 'O là giao AC, BD');
});

test('lăng trụ đứng, hình hộp, tứ diện đều', () => {
  const p = vis({ kind: 'prism', names: "ABC.A'B'C'", base: 'tri-right-B', a: 2, b: 3, h: 4 });
  assert.ok(p.segHidden('A', "A'") && !p.segHidden('B', "B'") && !p.segHidden('C', "C'"));
  assert.ok(!p.segHidden("A'", "B'") && !p.segHidden("A'", "C'"), 'đáy trên thấy');
  const b = vis({ kind: 'box', names: "ABCD.A'B'C'D'", a: 2, b: 3, c: 2 });
  assert.ok(b.segHidden('A', 'B') && b.segHidden('A', 'D') && b.segHidden('A', "A'"));
  assert.ok(!b.segHidden('B', 'C') && !b.segHidden("C", "C'") && !b.segHidden("A'", "D'"));
  const t = buildScene({ kind: 'tetra', names: 'ABCD', a: 2 });
  const P = t.pts;
  const d = (u: string, v: string) => Math.hypot(...(P[u].map((x, i) => x - P[v][i]) as V3));
  for (const [u, v] of [['A', 'B'], ['A', 'C'], ['A', 'D'], ['B', 'C'], ['B', 'D'], ['C', 'D']]) assert.ok(Math.abs(d(u, v) - 2) < 1e-9, `tứ diện đều ${u}${v}`);
});

test('khối tròn xoay: trục, đáy dưới khuất phía sau', () => {
  const c = vis({ kind: 'cylinder', r: 1.5, h: 3 });
  assert.ok(c.hid([0, 0, 1.5]), 'trục OO′ khuất');
  assert.ok(c.hid([-1.5, 0, 0]) && !c.hid([1.5, 0, 0]), 'nửa sau đáy dưới khuất, nửa trước thấy');
  assert.ok(!c.hid([-1.5, 0, 3]), 'đáy trên thấy hết');
  const s = vis({ kind: 'sphere', r: 2 });
  assert.ok(s.hid([-2, 0, 0]) && !s.hid([2, 0, 0]), 'xích đạo: nửa sau khuất');
  assert.throws(() => buildScene({ kind: 'revolve', expr: 'ln(x)', x1: -1, x2: 2 }));
});

test('điểm bổ sung & cảnh báo', () => {
  const { pts, scene } = buildScene({ kind: 'pyramid', names: 'S.ABC', base: 'tri-eq', foot: 'center', extra: 'G = trọng tâm ABC\nN = SB(1/3)\nH = hình chiếu A lên SBC\nK = trung điểm XY\nnối AN' });
  assert.ok(Math.hypot(pts.G[0] - pts.G[0], 0) === 0 && pts.G[2] === 0);
  const N = lerp(pts.S, pts.B, 1 / 3);
  assert.ok(Math.hypot(...(pts.N.map((v, i) => v - N[i]) as V3)) < 1e-12);
  assert.ok(pts.H, 'hình chiếu lên mặt phẳng');
  assert.equal(scene.warnings.length, 1);
});

const near = (p: V3, q: V3, e = 1e-9) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < e;

test('dựng điểm nâng cao: biểu thức vectơ, giao đường–mặt, đối xứng, tâm ngoại tiếp', async () => {
  const { evalVec, circumcenter } = await import('../src/solid/model');
  const { pts, scene } = buildScene({ kind: 'pyramid', names: 'S.ABCD', base: 'square', a: 2, h: 3, foot: 'A', extra: [
    'M = trung điểm SC', 'O = giao AC BD', "E = A + C - B", 'K = giao SO và (BDM)', 'J = giao SO (ABM)',
    "A' = đối xứng A qua (SBD)", 'Q = đối xứng S qua O', 'I = tâm ngoại tiếp SBD', 'H = trực tâm SBD', 'N = SB(1/3)', 'P(1;1;√4)', 'T = 2(B - A) + A',
  ].join('\n') });
  assert.deepEqual(scene.warnings, []);
  assert.ok(near(pts.E, pts.D), 'A + C - B = D');
  // K = giao SO và (BDM): O thuộc BD nên K = O
  assert.ok(near(pts.K, pts.O, 1e-9));
  // J thuộc SO và đồng phẳng với A, B, M
  const { cross: cr, sub: sb, dot: dt } = await import('../src/solid/model');
  assert.ok(Math.abs(dt(cr(sb(pts.B, pts.A), sb(pts.M, pts.A)), sb(pts.J, pts.A))) < 1e-9);
  assert.ok(near(pts.Q, [2 - 0, 2 - 0, -3].map((v, i) => 2 * pts.O[i] - pts.S[i]) as V3));
  const I = pts.I; const d = (p: V3) => Math.hypot(p[0] - I[0], p[1] - I[1], p[2] - I[2]);
  assert.ok(Math.abs(d(pts.S) - d(pts.B)) < 1e-9 && Math.abs(d(pts.S) - d(pts.D)) < 1e-9);
  assert.ok(near(pts.P, [1, 1, 2]) && near(pts.T, [2 * pts.B[0] - pts.A[0], 2 * pts.B[1] - pts.A[1], 0]));
  assert.ok(near(evalVec('(A+B+C)/3', pts)!, [(pts.A[0] + pts.B[0] + pts.C[0]) / 3, (pts.A[1] + pts.B[1] + pts.C[1]) / 3, 0]));
  assert.equal(evalVec('A B', pts), null);
  assert.ok(circumcenter([0, 0, 0], [2, 0, 0], [0, 2, 0])!.every((v, i) => Math.abs(v - [1, 1, 0][i]) < 1e-12));
  // H trực tâm: SH ⟂ BD
  assert.ok(Math.abs(dt(sb(pts.H, pts.S), sb(pts.D, pts.B))) < 1e-9 && Math.abs(dt(sb(pts.H, pts.B), sb(pts.D, pts.S))) < 1e-9);
});

test('thiết diện, mặt cầu ngoại tiếp, kí hiệu', () => {
  const { pts, scene } = buildScene({ kind: 'box', names: "ABCD.A'B'C'D'", a: 2, b: 2, c: 2, extra: [
    "M = trung điểm AA'", "thiết diện (MC'D'): X, Y", 'mặt cầu ngoại tiếp, xích đạo', 'vuông ABC', 'góc BAD 2', "bằng AB, BC", "ẩn cạnh AC", 'ẩn D', 'chữ "a" AB', 'tô ABC màu đỏ',
  ].join('\n') });
  assert.deepEqual(scene.warnings, []);
  // mặt phẳng (MC'D') cắt hình lập phương theo hình chữ nhật M X C' D' với X là trung điểm BB'
  assert.ok(near(pts.X, [2, 0, 1]) && !pts.Y, 'đỉnh mới của thiết diện là trung điểm BB′');
  assert.equal(scene.fills.length, 2);
  assert.equal(scene.fills[0].pts.length, 4);
  assert.equal(scene.spheres.length, 1);
  assert.ok(Math.abs(scene.spheres[0].r - Math.sqrt(3)) < 1e-9);
  assert.equal(scene.ticks.length, 2);
  assert.ok(!scene.labels.some((l) => l.name === 'D'));
  assert.equal(scene.texts[0].text, 'a');
  assert.equal(scene.fills[1].color, '#d32f2f');
});

test('chóp cụt, tự dựng, thiết diện song song, cảnh báo', () => {
  const f = buildScene({ kind: 'pfrustum', names: "ABCD.A'B'C'D'", base: 'square', a: 4, h: 2, k: 0.5 });
  const P = f.pts;
  assert.ok(Math.abs(Math.hypot(P["A'"][0] - P["B'"][0], P["A'"][1] - P["B'"][1]) - 2) < 1e-9 && Math.abs(P["A'"][2] - 2) < 1e-9);
  const n = buildScene({ kind: 'none', extra: 'A(0;0;0) B(2;0;0) C(0;2;0)\nD = (0;0;2)\nnối ABC, DA, DB, DC\nX = trung điểm BE' });
  assert.equal(n.scene.warnings.length, 1);
  const s = buildScene({ kind: 'pyramid', names: 'S.ABCD', base: 'square', a: 2, h: 3, extra: 'M = trung điểm SA\nthiết diện qua M song song (ABCD)' });
  assert.deepEqual(s.scene.warnings, []);
  assert.equal(s.scene.fills[0].pts.length, 4);
  assert.ok(s.scene.fills[0].pts.every((p) => Math.abs(p[2] - 1.5) < 1e-9));
  const w = buildScene({ kind: 'pyramid', names: 'S.ABC', base: 'tri-eq', extra: 'I = giao SA BC\nK = giao AB CD' });
  assert.equal(w.scene.warnings.length, 2);
});
