import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run, newState, show, exactForm, toTex, numOf, type Value } from '../src/calc/engine';
import { solveLinear, polyRoots, integrate, stat1, regression, normCdf, invNorm, binomPd, binomCd, poissonPd, erf, solve, Frac } from '../src/calc/num';

const st = newState();
const R = (s: string, exact = true) => show(run(s, st), exact).text;
const near = (a: number, b: number, e = 1e-9) => assert.ok(Math.abs(a - b) <= e * Math.max(1, Math.abs(b)), `${a} ≈ ${b}`);
const num = (v: Value) => (v.t === 'c' ? v.re : NaN);

test('tính toán cơ bản & hiển thị đúng', () => {
  assert.equal(R('1+2×3'), '7');
  assert.equal(R('1÷2π'), '1/2π'.replace('1/2π', R('1/(2π)')));
  assert.equal(R('2^10'), '1024');
  assert.equal(R('-2^2'), '-4');
  assert.equal(R('1/3+1/6'), '1/2');
  assert.equal(R('√8'), '2√2');
  assert.equal(R('√2/2'), '√2/2');
  assert.equal(R('(1+√5)/2'), '(1+√5)/2');
  assert.equal(R('sin(30)'), '1/2');
  assert.equal(R('cos(60)+sin(90)'), '3/2');
  assert.equal(R('sin(45)'), '√2/2');
  assert.equal(R('tan(60)'), '√3');
  assert.equal(R('asin(1/2)'), '30');
  assert.equal(R('5!'), '120');
  assert.equal(R('5nCr2'), '10');
  assert.equal(R('nPr(5,2)'), '20');
  assert.equal(R('log(2,8)'), '3');
  assert.equal(R('log(1000)'), '3');
  assert.equal(R('ln(e^2)'), '2');
  assert.equal(R('GCD(12,18)+LCM(4,6)'), '18');
  assert.equal(R('2π', true), '2π');
  assert.equal(R('π/6'), 'π/6');
  assert.equal(R('1/7', false), '0,1428571429');
  assert.equal(R('(-8)^(1/3)'), '-2');
  assert.equal(R('∛(-27)'), '-3');
  assert.equal(R('2^(-1)'), '1/2');
  assert.equal(R('3⁻¹'), '1/3');
  assert.equal(R('50%×80'), '40');
  assert.equal(R('Int(-2.5)+Intg(-2.5)'), '-5');
  assert.throws(() => run('√(-1)', st), /Math ERROR/);
  assert.throws(() => run('1/0', st), /Math ERROR/);
  assert.throws(() => run('2+*3', st), /Syntax ERROR/);
  assert.throws(() => run('tan(90)', st), /Math ERROR/);
});

test('biến, Ans, gán', () => {
  run('5→A', st); run('3→B', st);
  assert.equal(R('A^2+B'), '28');
  assert.equal(R('Ans+2'), '30');
  assert.equal(R('PreAns'), '28');
  assert.equal(R('2AB'), '30');
});

test('giải tích', () => {
  assert.equal(R('d/dx(x^3,2)'), '12');
  assert.equal(R('∫(x^2,0,3)'), '9');
  assert.equal(R('∫(1/x,1,e)'), '1');
  near(num(run('∫(√x,0,1)', st)), 2 / 3, 1e-10);
  near(num(run('∫(1/√x,0,1)', st)), 2, 1e-7);
  near(num(run('∫(e^(-x^2),0,1)', st)), 0.746824132812427, 1e-12);
  assert.equal(R('Σ(x,1,100)'), '5050');
  assert.equal(R('Π(x,1,5)'), '120');
  st.angle = 'rad';
  assert.equal(R('∫(sin(x),0,π)'), '2');
  assert.equal(R('d/dx(sin(x),0)'), '1');
  st.angle = 'deg';
  near(solve((x) => x * x - 2, 1), Math.SQRT2, 1e-14);
  near(solve((x) => Math.cos(x) - x, 0), 0.7390851332151607, 1e-13);
});

test('số phức, Pol/Rec', () => {
  const c = newState(); c.complex = true;
  const T = (s: string) => show(run(s, c)).text;
  assert.equal(T('(1+2i)(3-i)'), '5+5i');
  assert.equal(T('(1+i)/(1-i)'), 'i');
  assert.equal(T('√(-4)'), '2i');
  assert.equal(T('abs(3+4i)'), '5');
  assert.equal(T('conj(2-3i)'), '2+3i');
  assert.equal(T('i^2'), '-1');
  assert.equal(T('arg(1+i)'), '45');
  assert.equal(R('Pol(1,1)'), 'r = √2; θ = 45');
  assert.equal(R('Rec(2,60)'), 'x = 1; y = √3');
});

test('ma trận, vectơ', () => {
  st.vars.MatA = { t: 'm', a: [[1, 2], [3, 4]] };
  st.vars.MatB = { t: 'm', a: [[2, 0], [1, 2]] };
  assert.equal(R('det(MatA)'), '-2');
  assert.equal(R('MatA×MatB'), '[4, 4] [10, 8]');
  assert.equal(R('MatA⁻¹'), '[-2, 1] [3/2, -1/2]');
  assert.equal(R('MatA^2'), '[7, 10] [15, 22]');
  assert.equal(R('Trn(MatA)'), '[1, 3] [2, 4]');
  assert.equal(R('2MatA-MatB'), '[0, 4] [5, 6]');
  st.vars.VctA = { t: 'v', a: [1, 2, 3] };
  st.vars.VctB = { t: 'v', a: [0, 1, -1] };
  assert.equal(R('VctA×VctB'), '(-5; 1; 1)');
  assert.equal(R('DotP(VctA,VctB)'), '-1');
  assert.equal(R('abs(VctA)'), '√14');
  assert.equal(R('Angle(VctA,VctB)'), '100,8933946');
  assert.throws(() => run('det(MatA)+VctA', st), /Dimension/);
});

test('hệ phương trình, đa thức', () => {
  const s2 = solveLinear([[2, 3, 7], [1, -1, 1]]);
  assert.equal(s2.kind, 'unique');
  if (s2.kind === 'unique') { assert.deepEqual(s2.x, [2, 1]); }
  const s3 = solveLinear([[1, 1, 1, 6], [1, 2, 3, 14], [2, -1, 1, 3]]);
  assert.ok(s3.kind === 'unique' && s3.x.join() === '1,2,3');
  const s4 = solveLinear([[1, 2, 3], [2, 4, 6]]); assert.equal(s4.kind, 'infinite');
  const s5 = solveLinear([[1, 2, 3], [2, 4, 7]]); assert.equal(s5.kind, 'none');
  const fr = solveLinear([[3, 1, 1], [1, 3, 1]]);
  assert.ok(fr.kind === 'unique' && fr.exact[0] && fr.exact[0].n === 1n && fr.exact[0].d === 4n);
  const r2 = polyRoots([1, -3, 2]); assert.deepEqual(r2.map((z) => z.re), [1, 2]);
  const r3 = polyRoots([1, -6, 11, -6]); assert.deepEqual(r3.map((z) => z.re), [1, 2, 3]);
  const r4 = polyRoots([1, 0, -5, 0, 4]); assert.deepEqual(r4.map((z) => z.re), [-2, -1, 1, 2]);
  const rc = polyRoots([1, 0, 1]); assert.ok(rc.every((z) => z.re === 0 && Math.abs(Math.abs(z.im) - 1) < 1e-12));
  const r3c = polyRoots([1, 0, 0, -1]); assert.equal(r3c.filter((z) => z.im === 0).length, 1);
  const dbl = polyRoots([1, -2, 1]); assert.deepEqual(dbl.map((z) => z.re), [1, 1]);
  assert.equal(new Frac(6n, -4n).n, -3n);
});

test('thống kê & phân phối', () => {
  const s = stat1([1, 2, 3, 4, 5, 6, 7]);
  assert.equal(s.mean, 4); assert.equal(s.med, 4); assert.equal(s.q1, 2); assert.equal(s.q3, 6);
  near(s.popSd, 2); near(s.sampSd, Math.sqrt(28 / 6));
  const s2 = stat1([5, 6, 7, 8], [1, 2, 3, 4]);
  assert.equal(s2.n, 10); near(s2.mean, 7);
  const reg = regression([1, 2, 3, 4], [3, 5, 7, 9], 'lin');
  near(reg.a, 1); near(reg.b, 2); near(reg.r!, 1);
  const q = regression([0, 1, 2, 3], [1, 2, 5, 10], 'quad'); near(q.a, 1); near(q.b, 0); near(q.c!, 1);
  near(erf(1), 0.8427007929497149, 1e-14);
  near(normCdf(-1, 1), 0.6826894921370859, 1e-12);
  near(normCdf(-Infinity, 1.96), 0.9750021048517795, 1e-12);
  near(invNorm(0.975), 1.959963984540054, 1e-10);
  near(binomPd(3, 10, 0.5), 120 / 1024, 1e-12);
  near(binomCd(3, 10, 0.5), 176 / 1024, 1e-12);
  near(poissonPd(2, 3), 9 / 2 * Math.exp(-3), 1e-12);
  near(integrate((x) => Math.exp(x), 0, 1), Math.E - 1, 1e-14);
});

test('hiển thị & xem trước', () => {
  assert.equal(exactForm(0.1)?.text, '1/10');
  assert.equal(exactForm(Math.sqrt(3) / 3)?.text, '√3/3');
  assert.equal(exactForm(Math.PI / 4)?.text, 'π/4');
  assert.equal(exactForm(Math.E), null);
  assert.match(toTex('√2/2+5nCr2'), /\\dfrac\{\\sqrt\{2\}\}\{2\}\+C_\{5\}\^\{2\}/);
  assert.match(toTex('∫(x^2,0,1)'), /\\int_\{0\}\^\{1\}/);
  assert.equal(numOf('2/3', st), 2 / 3);
  assert.equal(numOf('1,5', st), 1.5);
});

import { baseEval, baseFormat, solveIneq, ratio, verify, simulate } from '../src/calc/modes';
test('cơ số N, bất phương trình, tỉ lệ, kiểm tra, mô phỏng', () => {
  assert.equal(baseEval('FF + 1', 16), 256);
  assert.equal(baseFormat(baseEval('1010 and 0110', 2), 2), '10');
  assert.equal(baseFormat(baseEval('Not(0)', 10), 16), 'FFFFFFFF');
  assert.equal(baseEval("h'A + d'5", 10), 15);
  assert.equal(baseEval('7/2', 10), 3);
  assert.equal(baseFormat(-1, 2), '1'.repeat(32));
  assert.throws(() => baseEval('12', 2));
  assert.equal(solveIneq([1, -3, 2], '>').text, 'x < 1;  x > 2');
  assert.equal(solveIneq([1, -3, 2], '<=').text, '1 ≤ x ≤ 2');
  assert.equal(solveIneq([1, -2, 1], '>').text, 'x < 1;  x > 1');
  assert.equal(solveIneq([1, -2, 1], '<=').text, 'x = 1');
  assert.equal(solveIneq([1, -2, 1], '>=').text, 'Mọi số thực x');
  assert.equal(solveIneq([1, 0, 1], '<').text, 'Vô nghiệm');
  assert.equal(solveIneq([1, 0, -1, 0], '>=').text, '-1 ≤ x ≤ 0;  x ≥ 1');
  assert.equal(solveIneq([1, 0, -2], '<').text, '-√2 < x < √2');
  assert.equal(ratio(2, 3, 9, 'c'), 6);
  assert.equal(ratio(2, 3, 8, 'd'), 12);
  const st2 = newState();
  assert.equal(verify('√8=2√2', st2).ok, true);
  assert.equal(verify('2^10>1000', st2).ok, true);
  assert.equal(verify('1/3+1/3=0.67', st2).ok, false);
  assert.equal(verify('sin(30)≥0.5', st2).ok, true);
  let seed = 1; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const d = simulate('dice', 2, 3600, rnd);
  assert.equal(d.length, 11); assert.equal(d.reduce((s, x) => s + x.freq, 0), 3600);
  assert.ok(Math.abs(d[5].rel - 1 / 6) < 0.03, 'tổng 7 ~ 1/6');
  const c = simulate('coin', 1, 1000, rnd); assert.equal(c.length, 2);
});
