import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitIneqs, parseSystem, vertices, autoWindow } from '../src/math/ineq';

test('tách bất phương trình viết tự do', () => {
  assert.deepEqual(splitIneqs('x + y <= 6\n2x + y <= 8\n0 <=x <=3'), ['x+y<=6', '2x+y<=8', '0<=x', 'x<=3']);
  assert.deepEqual(splitIneqs('x+y≤6;2x+y≤8;x≥0;y≥0'), ['x+y<=6', '2x+y<=8', 'x>=0', 'y>=0']);
  assert.deepEqual(splitIneqs('x>=0, y>=0'), ['x>=0', 'y>=0']);
  assert.deepEqual(splitIneqs('y<=0,5x+1'), ['y<=0.5x+1']);
  assert.deepEqual(splitIneqs('3 ≥ x ≥ -1'), ['3>=x', 'x>=-1']);
  assert.deepEqual(splitIneqs('$\\begin{cases} x+y\\le 6 \\\\ 2x+y\\leq 8 \\\\ x \\geq 0\\end{cases}$'), ['x+y<=6', '2x+y<=8', 'x>=0']);
  assert.deepEqual(splitIneqs('\\left\\{ \\begin{array}{l} x - 2y < 4 \\\\ y > -1 \\end{array} \\right.'), ['x-2y<4', 'y>-1']);
  assert.deepEqual(splitIneqs('-x+y<=2'), ['-x+y<=2']);
  assert.deepEqual(splitIneqs('x+y=<6 và x=>0'), ['x+y<=6', 'x>=0']);
  assert.deepEqual(splitIneqs('\\dfrac{x}{2}+\\dfrac{y}{3}\\le 1'), ['((x)/(2))+((y)/(3))<=1']);
});

test('hệ số & lỗi', () => {
  const [q] = parseSystem('2x−3y+1>0');
  assert.deepEqual([q.a, q.b, q.c, q.op], [2, -3, 1, '>']);
  const [r] = parseSystem('y ≤ x/2 + 1');
  assert.deepEqual([r.a, r.b, r.c, r.op], [-0.5, 1, -1, '<=']);
  assert.throws(() => parseSystem('x^2+y<=1'), /bậc nhất/);
  assert.throws(() => parseSystem('x+z<=1'), /Biến lạ/);
  assert.throws(() => parseSystem('x+y'), /dấu so sánh/);
  assert.throws(() => parseSystem('<=3'), /hai vế/);
});

test('đỉnh & khung nhìn', () => {
  const qs = parseSystem('x+y<=6\n2x+y<=8\nx>=0\ny>=0');
  const v = vertices(qs).map((p) => `${p.x},${p.y}`).sort();
  assert.deepEqual(v, ['0,0', '0,6', '2,4', '4,0']);
  const w = autoWindow(qs);
  assert.ok(w.xmin <= -1 && w.xmax >= 7 && w.ymin <= -1 && w.ymax >= 9);
});
