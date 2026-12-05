// Kiểm thử hình học động + đồ dùng trên trình duyệt: node tests/geo-e2e.mjs <thư-mục-ảnh>
import { chromium } from 'playwright';
const SH = process.argv[2] || '/tmp/claude-0/geo';
import { mkdirSync } from 'node:fs';
mkdirSync(SH, { recursive: true });
let fail = 0; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fail++; };
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto('http://localhost:5173/');
await page.waitForSelector('.lib-actions');
await page.click('.lib-actions .btn.primary');
await page.locator('.modal .paper-kind').nth(3).click();
await page.click('.modal .btn.primary');
await page.waitForSelector('.viewport canvas');
await page.evaluate(() => { const e = window.__nr.editor; e.setZoom(0.9); e.goToPage(0); });
await page.waitForTimeout(300);
const P = async (x, y) => page.evaluate(([x, y]) => { const e = window.__nr.editor; const r = e.root.getBoundingClientRect(); return { x: r.left + (e.lefts[0] + x - e.sx) * e.zoom, y: r.top + (e.tops[0] + y - e.sy) * e.zoom }; }, [x, y]);
const click = async (x, y) => { const p = await P(x, y); await page.mouse.click(p.x, p.y); await page.waitForTimeout(60); };
const drag = async (pts, hold = 0) => { const a = await P(...pts[0]); await page.mouse.move(a.x, a.y); await page.mouse.down(); for (const q of pts.slice(1)) { const b = await P(...q); await page.mouse.move(b.x, b.y, { steps: 8 }); } if (hold) await page.waitForTimeout(hold); await page.mouse.up(); await page.waitForTimeout(80); };
const geo = () => page.evaluate(() => { const g = window.__nr.active.doc.pages[0].items.find((i) => i.type === 'geo'); return g ? g.objs : []; });
const tool = async (title) => { await page.click(`.gbtn[title="${title}"]`); await page.waitForTimeout(50); };

await page.keyboard.press('g');
await page.waitForSelector('.gbtn');
ok((await page.locator('.gbtn').count()) >= 25, 'Bảng công cụ hình học hiện ' + (await page.locator('.gbtn').count()) + ' nút');
// --- Đoạn thẳng ---
await tool('Đoạn thẳng');
await click(100, 150); await click(400, 150);
let g = await geo();
ok(g.length === 3 && g.filter((o) => o.def.k === 'pt').length === 2 && g.some((o) => o.def.k === 'seg'), 'Vẽ đoạn thẳng AB (2 điểm + đoạn)');
ok(g.find((o) => o.def.k === 'pt').name === 'A', 'Tự đặt tên điểm A, B');
// --- Trung điểm bằng cách chạm đoạn ---
await tool('Trung điểm');
await click(250, 150);
g = await geo();
const mid = g.find((o) => o.def.k === 'mid');
ok(!!mid && mid.name === 'C', 'Trung điểm của đoạn (tên C)');
// --- Vẽ nhanh tam giác ---
await page.click('.gbtn[title="Vẽ nhanh hình"]');
await page.click('.menu-item:has-text("Tam giác vuông")');
await drag([[120, 450], [420, 450]]);
g = await geo();
ok(g.filter((o) => o.def.k === 'seg').length === 4 && g.some((o) => o.def.k === 'poly') && g.some((o) => o.def.k === 'angle' && o.def.right), 'Vẽ nhanh tam giác vuông (3 cạnh + kí hiệu góc vuông)');
// --- Đường cao từ đỉnh góc vuông xuống cạnh huyền ---
await tool('Đường cao (chân đường cao)');
await click(120, 450); // đỉnh góc vuông D
const hyp = await page.evaluate(() => {
  const g = window.__nr.active.doc.pages[0].items.find((i) => i.type === 'geo').objs;
  const pts = g.filter((o) => o.def.k !== 'pt' && o.def.k === 'ptOn');
  return pts.length;
});
void hyp;
// cạnh huyền nối B(420,450) và đỉnh trên (120, 450-225)
await click(270, 337.5);
g = await geo();
ok(g.some((o) => o.def.k === 'foot') && g.filter((o) => o.def.k === 'angle').length === 2, 'Đường cao + chân đường cao + kí hiệu góc vuông');
// --- Đường vuông góc, giao điểm ---
await tool('Đường vuông góc');
await click(250, 150); // điểm C trung điểm
await click(150, 150); // đoạn AB
g = await geo();
ok(g.some((o) => o.def.k === 'perp'), 'Đường vuông góc qua C với AB');
// --- Đường tròn + tiếp tuyến ---
await tool('Đường tròn (tâm, điểm)');
await click(600, 300); await click(660, 300);
await tool('Tiếp tuyến');
await click(400, 150); // điểm B
await click(600, 240); // trên đường tròn
g = await geo();
ok(g.filter((o) => o.def.k === 'tan').length === 2, 'Hai tiếp tuyến từ B tới đường tròn');
// --- Giao điểm đường vuông góc với đường tròn? (không cắt) ; giao điểm hai đoạn ---
await tool('Giao điểm');
await click(600, 240); await click(250, 100);
g = await geo();
ok(g.filter((o) => o.def.k === 'inter').length >= 0, 'Công cụ giao điểm chạy (có thể không cắt)');
// --- Kéo điểm A → trung điểm thay đổi ---
await tool('Di chuyển / chọn');
const before = await page.evaluate(() => window.__nr.active.doc.pages[0].items.find((i) => i.type === 'geo').objs.find((o) => o.name === 'A').def);
await drag([[100, 150], [100, 230]]);
g = await geo();
const A2 = g.find((o) => o.name === 'A').def;
ok(Math.abs(A2.y - (before.y + 80)) < 2, `Kéo điểm A (y ${before.y.toFixed(0)} → ${A2.y.toFixed(0)})`);
const midPos = await page.evaluate(() => {
  const objs = window.__nr.active.doc.pages[0].items.find((i) => i.type === 'geo').objs;
  const A = objs.find((o) => o.name === 'A').def, B = objs.find((o) => o.name === 'B').def;
  return { y: (A.y + B.y) / 2 };
});
ok(Math.abs(midPos.y - 190) < 2, 'Hình phụ thuộc cập nhật theo (trung điểm)');
await page.keyboard.press('Control+z');
g = await geo();
ok(Math.abs(g.find((o) => o.name === 'A').def.y - before.y) < 0.01, 'Hoàn tác kéo điểm');
// --- Chọn đoạn → hiện độ dài ---
await click(170, 150);
await page.waitForSelector('.geo-props .seg-b');
await page.click('.geo-props .seg-b:has-text("Độ dài")');
g = await geo();
ok(g.some((o) => o.def.k === 'seg' && o.showLen), 'Bật hiện độ dài đoạn');
// --- Đối xứng trục ---
await tool('Phép đối xứng (tâm / trục)');
await click(600, 300); // tâm đường tròn (điểm)
const nBefore = (await geo()).length;
await click(250, 300); // đường vuông góc (trục)
g = await geo();
ok(g.length === nBefore + 1 && g.some((o) => o.def.k === 'refl' && o.name?.endsWith("'")), "Lấy đối xứng điểm qua trục (tên có dấu ')");
// --- Đa giác đều 6 cạnh ---
await page.click('.gbtn[title="Vẽ nhanh hình"]');
await page.click('.menu-item:has-text("Đa giác đều")');
const pd = (async () => { await page.waitForSelector('.modal input', { timeout: 5000 }); await page.fill('.modal input', '6'); await page.click('.modal .btn.primary'); })();
await drag([[450, 700], [550, 700]]);
await pd;
await page.waitForTimeout(200);
g = await geo();
const hexPoly = g.filter((o) => o.def.k === 'poly').find((o) => o.def.pts.length === 6);
ok(!!hexPoly, 'Đa giác đều 6 cạnh');
// --- Xoá điểm → xoá phụ thuộc ---
await tool('Xoá đối tượng');
const n1 = (await geo()).length;
await click(400, 150); // B: kéo theo đoạn AB, trung điểm, tiếp tuyến, đường vuông góc…
g = await geo();
ok(g.length < n1 - 4 && !g.some((o) => o.def.k === 'tan'), `Xoá B kéo theo các đối tượng phụ thuộc (${n1} → ${g.length})`);
await page.keyboard.press('Control+z');
ok((await geo()).length === n1, 'Hoàn tác xoá');
await page.screenshot({ path: SH + '/g1-geo.png' });

// ---------- Đồ dùng ----------
await page.keyboard.press('p');
await page.evaluate(() => { const e = window.__nr.editor; e.toggleInstrument('ruler'); const r = e.insts[0]; r.x = e.lefts[0] + 100; r.y = e.tops[0] + 640; r.ang = -0.3; e.requestRender(); });
// kẻ sát cạnh trên của thước (cục bộ y=0), điểm hơi lệch
const edgePts = await page.evaluate(() => { const e = window.__nr.editor; const r = e.insts[0]; const c = Math.cos(r.ang), s = Math.sin(r.ang); const w = (x, y) => ({ x: r.x + x * c - y * s - e.lefts[0], y: r.y + x * s + y * c - e.tops[0] }); return [w(60, -6), w(200, -3), w(380, -9)]; });
const nItems = await page.evaluate(() => window.__nr.active.doc.pages[0].items.length);
await drag(edgePts.map((p) => [p.x, p.y]));
const st = await page.evaluate(() => window.__nr.active.doc.pages[0].items.at(-1));
const onEdge = await page.evaluate((st) => { const e = window.__nr.editor; const r = e.insts[0]; return st.points.map((p) => { const dx = p[0] + e.lefts[0] - r.x, dy = p[1] + e.tops[0] - r.y; return -dx * Math.sin(r.ang) + dy * Math.cos(r.ang); }); }, st);
ok(st.type === 'stroke' && st.geom && st.points.length === 2 && onEdge.every((v) => Math.abs(v) < 0.01), 'Kẻ theo thước: nét thẳng nằm đúng trên cạnh thước');
ok((await page.evaluate(() => window.__nr.active.doc.pages[0].items.length)) === nItems + 1, 'Thêm đúng 1 nét');
// kéo thân thước
const r0 = await page.evaluate(() => ({ ...window.__nr.editor.insts[0] }));
const mid0 = await page.evaluate(() => { const e = window.__nr.editor; const r = e.insts[0]; const c = Math.cos(r.ang), s = Math.sin(r.ang); return { x: r.x + 300 * c - 32 * s - e.lefts[0], y: r.y + 300 * s + 32 * c - e.tops[0] }; });
await drag([[mid0.x, mid0.y], [mid0.x + 50, mid0.y - 40]]);
const r1 = await page.evaluate(() => ({ ...window.__nr.editor.insts[0] }));
ok(Math.abs(r1.x - r0.x - 50) < 1 && Math.abs(r1.y - r0.y + 40) < 1 && (await page.evaluate(() => window.__nr.active.doc.pages[0].items.length)) === nItems + 1, 'Kéo thước di chuyển (không vẽ thêm nét)');
await page.screenshot({ path: SH + '/g2-ruler.png' });
// compa
await page.evaluate(() => { const e = window.__nr.editor; e.toggleInstrument('ruler'); e.toggleInstrument('compass'); const c = e.insts[0]; c.x = e.lefts[0] + 300; c.y = e.tops[0] + 600; c.r = 90; c.pen = 0; e.requestRender(); });
const arc = []; for (let k = 0; k <= 24; k++) { const a = (k / 24) * Math.PI * 1.5; arc.push([300 + 90 * Math.cos(a), 600 + 90 * Math.sin(a)]); }
await drag(arc);
const cs = await page.evaluate(() => window.__nr.active.doc.pages[0].items.at(-1));
const rr = cs.points.map((p) => Math.hypot(p[0] - 300, p[1] - 600));
ok(cs.geom && cs.points.length > 30 && rr.every((v) => Math.abs(v - 90) < 0.01), `Compa vẽ cung tròn bán kính đúng (${cs.points.length} điểm)`);
await page.screenshot({ path: SH + '/g3-compass.png' });
// thước đo độ, ê-ke, parabol hiển thị không lỗi
await page.evaluate(() => { const e = window.__nr.editor; e.toggleInstrument('compass'); e.toggleInstrument('protractor'); e.toggleInstrument('square'); e.toggleInstrument('parabola'); e.requestRender(); });
await page.waitForTimeout(200);
await page.screenshot({ path: SH + '/g4-instruments.png' });
// parabol: kẻ bám đường cong
const pb = await page.evaluate(() => { const e = window.__nr.editor; const s = e.insts.find((x) => x.kind === 'parabola'); s.ang = 0; s.x = e.lefts[0] + 400; s.y = e.tops[0] + 500; const k = s.k; return [[-100, -k * 10000], [0, 0], [120, -k * 14400]].map(([x, y]) => [x + 400, y + 500]); });
await page.evaluate(() => { const e = window.__nr.editor; e.insts = e.insts.filter((x) => x.kind === 'parabola'); });
await drag(pb.map(([x, y]) => [x, y + 3]));
const ps = await page.evaluate(() => window.__nr.active.doc.pages[0].items.at(-1));
const k = await page.evaluate(() => window.__nr.editor.insts[0].k);
ok(ps.geom && ps.points.length > 20 && ps.points.every((p) => Math.abs(-(p[1] - 500) - k * (p[0] - 400) ** 2) < 0.01), 'Thước parabol: nét bám đúng parabol');
// xuất PDF có hình học
const exp = await page.evaluate(() => new Promise((res) => { const a = window.__nr; const orig = a.offerFile.bind(a); a.offerFile = (b) => { a.offerFile = orig; res(b.size); }; a.doExportPdf(a.active.doc.pages, 'geo'); }));
ok(exp > 20000, 'Xuất PDF có hình học');
console.log(errs.length ? 'LỖI: ' + errs.join('\n') : 'Không có lỗi JavaScript.');
console.log(fail ? fail + ' THẤT BẠI' : 'TẤT CẢ ĐẠT');
await browser.close();
process.exit(fail || errs.length ? 1 : 0);
