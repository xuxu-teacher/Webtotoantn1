import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recognizeClosed, isClosedStroke, snapLine, shapeToPoints } from '../src/recognize';
import { eraseFromStroke, strokeHit } from '../src/erase';
import { computeLineAlign } from '../src/align';
import { insertSpace } from '../src/space';
import { parseRange } from '../src/export';
import type { Stroke, Page, InkPoint } from '../src/types';
import { itemBounds } from '../src/util';

// bộ sinh số ngẫu nhiên cố định để kết quả lặp lại được
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const jitter = (a: number) => (rnd() - 0.5) * 2 * a;

function polyPath(pts: [number, number][], n = 120, noise = 2) {
  const out: { x: number; y: number }[] = [];
  const all = [...pts, pts[0]];
  let L = 0;
  const segs = all.slice(1).map((p, i) => { const d = Math.hypot(p[0] - all[i][0], p[1] - all[i][1]); L += d; return d; });
  for (let k = 0; k <= n; k++) {
    let s = (k / n) * L, i = 0;
    while (i < segs.length - 1 && s > segs[i]) { s -= segs[i]; i++; }
    const t = Math.min(1, s / segs[i]);
    out.push({ x: all[i][0] + (all[i + 1][0] - all[i][0]) * t + jitter(noise), y: all[i][1] + (all[i + 1][1] - all[i][1]) * t + jitter(noise) });
  }
  return out;
}
function ellipsePath(cx: number, cy: number, rx: number, ry: number, ang = 0, noise = 2, overshoot = 0.05) {
  const out: { x: number; y: number }[] = [];
  const n = 100;
  for (let k = 0; k <= n * (1 + overshoot); k++) {
    const t = (k / n) * Math.PI * 2;
    const u = rx * Math.cos(t), v = ry * Math.sin(t);
    out.push({ x: cx + u * Math.cos(ang) - v * Math.sin(ang) + jitter(noise), y: cy + u * Math.sin(ang) + v * Math.cos(ang) + jitter(noise) });
  }
  return out;
}

test('nhận dạng hình tròn', () => {
  for (let i = 0; i < 20; i++) {
    const p = ellipsePath(200, 200, 80, 80, 0, 3);
    assert.ok(isClosedStroke(p));
    const s = recognizeClosed(p);
    assert.equal(s?.kind, 'circle', `lần ${i}: ${s?.kind}`);
    if (s?.kind === 'circle') { assert.ok(Math.abs(s.r - 80) < 8); assert.ok(Math.abs(s.cx - 200) < 6); }
  }
});

test('nhận dạng elip xoay', () => {
  for (let i = 0; i < 20; i++) {
    const s = recognizeClosed(ellipsePath(300, 200, 120, 55, 0.5, 2.5));
    assert.equal(s?.kind, 'ellipse', `lần ${i}: ${s?.kind}`);
  }
});

test('nhận dạng tam giác', () => {
  for (let i = 0; i < 20; i++) {
    const s = recognizeClosed(polyPath([[100, 300], [260, 120], [380, 320]], 120, 2.5));
    assert.equal(s?.kind, 'polygon', `lần ${i}: ${s?.kind}`);
    if (s?.kind === 'polygon') assert.equal(s.name, 'triangle');
  }
});

test('nhận dạng tam giác vuông', () => {
  for (let i = 0; i < 15; i++) {
    const s = recognizeClosed(polyPath([[100, 100], [100, 300], [350, 300]], 120, 2));
    assert.ok(s?.kind === 'polygon' && s.name === 'triangle', `lần ${i}: ${JSON.stringify(s && (s as { name?: string }).name)}`);
  }
});

test('nhận dạng chữ nhật (nắn thẳng trục)', () => {
  for (let i = 0; i < 20; i++) {
    const s = recognizeClosed(polyPath([[100, 100], [400, 104], [398, 260], [102, 256]], 140, 2.5));
    assert.ok(s?.kind === 'polygon', `lần ${i}: ${s?.kind}`);
    if (s?.kind === 'polygon') {
      assert.ok(s.name === 'rectangle', s.name);
      // mọi cạnh song song với trục
      for (let k = 0; k < 4; k++) {
        const a = s.pts[k], b = s.pts[(k + 1) % 4];
        assert.ok(Math.abs(a.x - b.x) < 0.01 || Math.abs(a.y - b.y) < 0.01, 'cạnh xiên');
      }
    }
  }
});

test('nhận dạng hình bình hành (tứ giác thường)', () => {
  const s = recognizeClosed(polyPath([[100, 300], [180, 120], [420, 120], [340, 300]], 140, 1.5));
  assert.ok(s?.kind === 'polygon' && s.name === 'quad', JSON.stringify(s && (s as { name?: string }).name));
});

test('nét nguệch ngoạc không bị nhận nhầm', () => {
  // chữ "m" viết tay: không khép kín
  const p: { x: number; y: number }[] = [];
  for (let k = 0; k < 60; k++) p.push({ x: k * 2, y: 50 - Math.abs(Math.sin(k / 6)) * 30 });
  assert.equal(isClosedStroke(p), false);
});

test('bắt góc đường thẳng', () => {
  const b = snapLine({ x: 0, y: 0 }, { x: 100, y: 3 });
  assert.ok(Math.abs(b.y) < 1e-9);
  const c = snapLine({ x: 0, y: 0 }, { x: 100, y: 102 });
  assert.ok(Math.abs(c.x - c.y) < 1e-9);
  const d = snapLine({ x: 0, y: 0 }, { x: 100, y: 30 });
  assert.equal(d.y, 30);
});

test('hình -> điểm', () => {
  const r = shapeToPoints({ kind: 'circle', cx: 0, cy: 0, r: 50 });
  assert.ok(r.closed && r.points.length >= 48);
  for (const p of r.points) assert.ok(Math.abs(Math.hypot(p[0], p[1]) - 50) < 1e-6);
});

const mk = (pts: InkPoint[], extra: Partial<Stroke> = {}): Stroke => ({ type: 'stroke', id: 's' + Math.random(), tool: 'pen', color: '#000', size: 2, points: pts, ...extra });

test('tẩy đoạn cắt nét làm hai', () => {
  const pts: InkPoint[] = [];
  for (let x = 0; x <= 200; x += 2) pts.push([x, 100, 0.5]);
  const s = mk(pts);
  const res = eraseFromStroke(s, 100, 80, 100, 120, 5);
  assert.ok(res);
  assert.equal(res!.length, 2);
  const [a, b] = res!;
  assert.ok(Math.max(...a.points.map((p) => p[0])) < 95);
  assert.ok(Math.min(...b.points.map((p) => p[0])) > 105);
  assert.notEqual(a.id, b.id);
});

test('tẩy không chạm thì giữ nguyên', () => {
  const s = mk([[0, 0, 0.5], [100, 0, 0.5]]);
  assert.equal(eraseFromStroke(s, 50, 50, 60, 60, 5), null);
  assert.equal(strokeHit(s, 50, 50, 60, 60, 5), false);
  assert.equal(strokeHit(s, 50, -3, 50, 3, 1), true);
});

test('tẩy đoạn trên đường thẳng 2 điểm (nét hình học)', () => {
  const s = mk([[0, 0, 0.5], [200, 0, 0.5]], { geom: true });
  const res = eraseFromStroke(s, 100, -10, 100, 10, 4)!;
  assert.equal(res.length, 2);
});

test('tẩy hình tròn khép kín → một cung liền', () => {
  const { points } = shapeToPoints({ kind: 'circle', cx: 100, cy: 100, r: 50 });
  const s = mk(points, { geom: true, closed: true });
  const res = eraseFromStroke(s, 150, 95, 150, 105, 4)!; // điểm đầu (góc 0) bị tẩy
  assert.equal(res.length, 1);
  const res2 = eraseFromStroke(s, 100, 45, 100, 55, 4)!; // tẩy ở đỉnh trên
  assert.equal(res2.length, 1, 'nối mảnh đầu và cuối');
  assert.equal(res2[0].closed, false);
});

test('tẩy hết nét ngắn', () => {
  const s = mk([[10, 10, 0.5], [12, 10, 0.5]]);
  const res = eraseFromStroke(s, 11, 0, 11, 20, 8);
  assert.deepEqual(res, []);
});

function word(x: number, base: number, id: string, w = 40, hgt = 20): Stroke {
  // chữ giả: nét zigzag trong dải [base-hgt, base]
  const pts: InkPoint[] = [];
  for (let k = 0; k <= 20; k++) pts.push([x + (k / 20) * w, base - (k % 2 ? hgt : 0), 0.5]);
  return { ...mk(pts), id };
}

test('căn dòng: các chữ xiêu về cùng dòng kẻ', () => {
  const rule = { spacing: 34, offset: 72 };
  const line = 72 + 34 * 3; // 174
  const strokes = [word(100, line + 6, 'a'), word(160, line + 2, 'b'), word(220, line - 4, 'c'), word(280, line - 9, 'd')];
  const shifts = computeLineAlign(strokes, rule);
  const finalBase = (s: Stroke) => Math.max(...s.points.map((p) => p[1])) + (shifts.get(s.id) ?? 0);
  const bases = strokes.map(finalBase);
  // chân chữ (đáy zigzag) gần dòng kẻ; cho phép sai số do ước lượng phân vị
  for (const b of bases) assert.ok(Math.abs(b - line) < 4, `chân chữ ${b} vs ${line}`);
  assert.ok(Math.max(...bases) - Math.min(...bases) < 0.5, 'các chữ thẳng hàng');
});

test('căn dòng: hai dòng chữ không bị trộn', () => {
  const rule = { spacing: 34, offset: 72 };
  const l1 = 72 + 34 * 2, l2 = 72 + 34 * 4;
  const strokes = [word(100, l1 + 4, 'a'), word(160, l1 - 3, 'b'), word(100, l2 + 5, 'c'), word(160, l2 - 2, 'd')];
  const shifts = computeLineAlign(strokes, rule);
  const fb = (s: Stroke) => Math.max(...s.points.map((p) => p[1])) + (shifts.get(s.id) ?? 0);
  assert.ok(Math.abs(fb(strokes[0]) - fb(strokes[1])) < 0.5);
  assert.ok(Math.abs(fb(strokes[2]) - fb(strokes[3])) < 0.5);
  assert.ok(fb(strokes[2]) - fb(strokes[0]) > 60);
});

test('căn dòng: dấu thanh đi theo chữ', () => {
  const rule = { spacing: 34, offset: 72 };
  const line = 72 + 34 * 3;
  const w = word(100, line + 8, 'w');
  const mark: Stroke = { ...mk([[120, line - 28, 0.5], [124, line - 32, 0.5]]), id: 'm' };
  const shifts = computeLineAlign([w, mark], rule);
  assert.equal(shifts.get('m'), shifts.get('w'));
});

test('căn dòng trên giấy trắng (không dòng kẻ)', () => {
  const strokes = [word(100, 200, 'a'), word(160, 206, 'b'), word(220, 196, 'c')];
  const shifts = computeLineAlign(strokes, null);
  const fb = (s: Stroke) => Math.max(...s.points.map((p) => p[1])) + (shifts.get(s.id) ?? 0);
  const b = strokes.map(fb);
  assert.ok(Math.max(...b) - Math.min(...b) < 0.5);
});

const paper = { kind: 'blank' as const, bg: '#fff', spacing: 32, margin: false };
const pg = (items: Stroke[], bg = false): Page => ({ id: 'p' + Math.random(), width: 794, height: 1123, paper, items, background: bg ? { kind: 'pdf', blobId: 'x', pageNum: 1 } : undefined });

test('chèn khoảng trống: đẩy nội dung bên dưới, giữ nội dung bên trên', () => {
  const above = mk([[100, 100, 0.5], [200, 100, 0.5]]);
  const below = mk([[100, 400, 0.5], [200, 400, 0.5]]);
  const pages = insertSpace([pg([above, below])], 0, 300, 150);
  assert.equal(pages.length, 1);
  const items = pages[0].items as Stroke[];
  assert.equal(items.find((x) => x.id === above.id)!.points[0][1], 100);
  assert.equal(items.find((x) => x.id === below.id)!.points[0][1], 550);
});

test('chèn khoảng trống: phần tràn sang trang mới, giữ khoảng cách tương đối', () => {
  const a = mk([[100, 900, 0.5], [200, 900, 0.5]]);
  const b = mk([[100, 1000, 0.5], [200, 1000, 0.5]]);
  const pages = insertSpace([pg([a, b])], 0, 800, 300);
  assert.equal(pages.length, 2);
  assert.equal(pages[0].items.length, 0);
  const moved = pages[1].items as Stroke[];
  assert.equal(moved.length, 2);
  const ya = moved.find((x) => x.id === a.id)!.points[0][1], yb = moved.find((x) => x.id === b.id)!.points[0][1];
  assert.ok(Math.abs(yb - ya - 100) < 1e-9);
  assert.ok(itemBounds(moved[0]).y >= 30);
});

test('chèn khoảng trống: dây chuyền qua trang sau đã có nội dung', () => {
  const a = mk([[100, 1050, 0.5], [200, 1050, 0.5]]);
  const c = mk([[100, 1080, 0.5], [200, 1080, 0.5]]); // trang 2 gần đáy
  const p2top = mk([[100, 60, 0.5], [200, 60, 0.5]]);
  const pages = insertSpace([pg([a]), pg([p2top, c])], 0, 1000, 120);
  // a sang trang 2, p2top bị đẩy xuống, c tràn sang trang 3
  assert.equal(pages.length, 3);
  const ids2 = pages[1].items.map((x) => x.id);
  assert.ok(ids2.includes(a.id) && ids2.includes(p2top.id));
  assert.ok(pages[2].items.some((x) => x.id === c.id));
  // không chồng lên nhau trên trang 2
  const ya = (pages[1].items.find((x) => x.id === a.id) as Stroke).points[0][1];
  const yt = (pages[1].items.find((x) => x.id === p2top.id) as Stroke).points[0][1];
  assert.ok(yt > ya);
});

test('chèn khoảng trống: không đẩy vào trang có nền PDF', () => {
  const a = mk([[100, 1050, 0.5], [200, 1050, 0.5]]);
  const pages = insertSpace([pg([a]), pg([], true)], 0, 1000, 100);
  assert.equal(pages.length, 3);
  assert.ok(!pages[1].background);
  assert.ok(pages[2].background);
});

test('đọc phạm vi trang', () => {
  assert.deepEqual(parseRange('1-3, 5', 10), [0, 1, 2, 4]);
  assert.deepEqual(parseRange('5-3', 10), [2, 3, 4]);
  assert.deepEqual(parseRange('0, 11, 2', 10), [1]);
  assert.deepEqual(parseRange('abc', 10), []);
});
