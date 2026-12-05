import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compile, prettyNumber, parseExpr } from '../src/math/expr';
import { survey } from '../src/math/analyze';

test('phân tích biểu thức, nhân ngầm, hàm số', () => {
  assert.equal(compile('2x(x+1)')(2), 12);
  assert.equal(compile('x^3 - 3x + 2')(2), 4);
  assert.ok(Math.abs(compile('sin^2 x + cos^2 x')(0.7) - 1) < 1e-12);
  assert.equal(compile('|x-2| + 1')(-1), 4);
  assert.equal(compile('sqrt(x^2+16)')(3), 5);
  assert.equal(compile('-x^2')(3), -9);
  assert.equal(compile('2^-1')(0), 0.5);
  assert.equal(compile('x^(1/3)')(-8), -2);
  assert.equal(compile('(2x-1)/(x+1)')(1), 0.5);
  assert.throws(() => parseExpr('2x +'));
  assert.throws(() => compile('x + y'));
});

test('số đẹp', () => {
  assert.equal(prettyNumber(0.5), '1/2');
  assert.equal(prettyNumber(-4), '−4');
  assert.equal(prettyNumber(Math.sqrt(3) / 2), '√3/2');
  assert.equal(prettyNumber(2 * Math.sqrt(2)), '2√2');
  assert.equal(prettyNumber(1 / 3, true), '\\frac{1}{3}');
  assert.equal(prettyNumber(3.14159), '3,14');
});

test('bảng biến thiên hàm bậc ba', () => {
  const s = survey('x^3 - 3x + 2');
  assert.deepEqual(s.xs, [-1, 1]);
  assert.deepEqual(s.signs, ['+', '-', '+']);
  assert.deepEqual(s.vals, [[4, 4], [0, 0]]);
  assert.equal(s.limLeft, -Infinity); assert.equal(s.limRight, Infinity);
});

test('bậc bốn trùng phương', () => {
  const s = survey('-x^4 + 2x^2 + 1');
  assert.deepEqual(s.xs, [-1, 0, 1]);
  assert.deepEqual(s.signs, ['+', '-', '+', '-']);
  assert.deepEqual(s.vals.map((v) => v[0]), [2, 1, 2]);
});

test('phân thức bậc nhất / bậc nhất: tiệm cận đứng, ngang', () => {
  const s = survey('(2x-1)/(x+1)');
  assert.deepEqual(s.vAsym, [-1]);
  assert.deepEqual(s.kinds, ['pole']);
  assert.deepEqual(s.signs, ['+', '+']);
  assert.equal(s.vals[0][0], Infinity); assert.equal(s.vals[0][1], -Infinity);
  assert.deepEqual(s.hAsym, [2]);
});

test('phân thức bậc hai / bậc nhất: tiệm cận xiên, cực trị', () => {
  const s = survey('(x^2 + x + 1)/(x - 1)'); // = x + 2 + 3/(x-1)
  assert.deepEqual(s.vAsym, [1]);
  assert.deepEqual(s.oblique, { a: 1, b: 2 });
  const c = s.xs.filter((_, i) => s.kinds[i] === 'crit');
  assert.ok(Math.abs(c[0] - (1 - Math.sqrt(3))) < 1e-6 && Math.abs(c[1] - (1 + Math.sqrt(3))) < 1e-6);
  assert.deepEqual(s.signs, ['+', '-', '-', '+']);
});

test('hàm luôn đồng biến (y\' = 0 tại điểm không đổi dấu)', () => {
  const s = survey('x^3');
  assert.deepEqual(s.xs, []);
  assert.deepEqual(s.signs, ['+']);
});

test('prettyNumber dạng (p ± q√m)/d', () => {
  assert.equal(prettyNumber(1 - Math.sqrt(3)), '1−√3');
  assert.equal(prettyNumber(3 + 2 * Math.sqrt(3)), '3+2√3');
  assert.equal(prettyNumber((1 + Math.sqrt(5)) / 2), '(1+√5)/2');
  assert.equal(prettyNumber(1 - Math.sqrt(3), true), '1-\\sqrt{3}');
});
