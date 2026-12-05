// Kiểm thử trên trình duyệt thật (Chromium): node tests/e2e.mjs [thư-mục-ảnh]
import { chromium } from 'playwright';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { writeFileSync, mkdirSync } from 'node:fs';

const URL_ = process.env.URL || 'http://localhost:5173/';
const SHOTS = process.argv[2] || './shots';
mkdirSync(SHOTS, { recursive: true });
let failures = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) failures++; };

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] }).catch(() => chromium.launch());
const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1.25 });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|ERR_|net::|status of 504/.test(m.text())) errors.push('console: ' + m.text()); });

await page.goto(URL_);
await page.waitForSelector('.lib-actions');
ok(true, 'Thư viện hiển thị');
await page.screenshot({ path: `${SHOTS}/01-library.png` });

// ---------- Tạo sổ mới ----------
await page.click('.lib-actions .btn.primary');
await page.waitForSelector('.modal .paper-kind');
await page.screenshot({ path: `${SHOTS}/02-new.png` });
await page.click('.modal .btn.primary');
await page.waitForSelector('.viewport canvas');
await page.waitForTimeout(400);
const nr = () => page.evaluate(() => {
  const a = window.__nr; const d = a.active.doc;
  return { pages: d.pages.length, items: d.pages.map((p) => p.items.map((i) => ({ type: i.type, tool: i.tool, geom: !!i.geom, closed: !!i.closed, n: i.points?.length, text: i.text, id: i.id }))), state: d.saveState };
});
let s = await nr();
ok(s.pages === 1 && s.items[0].length === 0, 'Sổ mới có 1 trang trống');
const zFit = await page.evaluate(() => window.__nr.editor.zoom);
ok(zFit > 1.2 && zFit < 1.8, `Mở sổ vừa bề ngang (zoom ${zFit.toFixed(2)})`);
await page.evaluate(() => { const e = window.__nr.editor; e.setZoom(0.66); e.goToPage(0); });
await page.waitForTimeout(300);

const vp = await page.locator('.viewport').boundingBox();
// toạ độ màn hình của điểm trên trang
const P = async (x, y, pi = 0) => page.evaluate(([x, y, pi]) => {
  const e = window.__nr.editor; const r = e.root.getBoundingClientRect();
  return { x: r.left + (e.lefts[pi] + x - e.sx) * e.zoom, y: r.top + (e.tops[pi] + y - e.sy) * e.zoom };
}, [x, y, pi]);

// ---------- Vẽ bằng chuột ----------
async function mouseStroke(pts, holdEnd = 0) {
  const a = await P(...pts[0]);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  for (const q of pts.slice(1)) { const b = await P(...q); await page.mouse.move(b.x, b.y, { steps: 6 }); }
  if (holdEnd) await page.waitForTimeout(holdEnd);
  await page.mouse.up();
  await page.waitForTimeout(80);
}
await mouseStroke([[100, 150], [140, 120], [180, 160], [220, 130], [260, 170]]);
s = await nr();
ok(s.items[0].length === 1 && s.items[0][0].tool === 'pen' && !s.items[0][0].geom, 'Nét bút tự do bằng chuột');

// ---------- Giữ yên → kẻ thẳng ----------
await mouseStroke([[100, 260], [180, 266], [260, 255], [400, 262]], 750);
s = await nr();
const line = s.items[0][1];
ok(line && line.geom && line.n === 2 && !line.closed, 'Giữ yên cuối nét → đường thẳng');

// ---------- Vòng tròn + giữ → hình tròn ----------
const circ = [];
for (let k = 0; k <= 40; k++) { const tt = (k / 40) * Math.PI * 2.05; circ.push([550 + 70 * Math.cos(tt), 300 + 70 * Math.sin(tt)]); }
await mouseStroke(circ, 750);
s = await nr();
const c = s.items[0][2];
ok(c && c.geom && c.closed && c.n >= 48, 'Nét khép kín + giữ → hình tròn');

// tam giác
await mouseStroke([[120, 500], [240, 360], [360, 520], [122, 502]], 750);
s = await nr();
const tri = s.items[0][3];
ok(tri && tri.geom && tri.closed && tri.n === 3, `Tam giác nhận dạng (${tri?.n} đỉnh)`);
await page.screenshot({ path: `${SHOTS}/03-shapes.png` });

// ---------- Bút có lực nhấn (giả lập sự kiện bút) ----------
const penStroke = async (pts, pressureFn) => {
  await page.evaluate(async ([pts]) => {
    const e = window.__nr.editor; const el = e.root; const r = el.getBoundingClientRect();
    const toC = (x, y) => ({ clientX: r.left + (e.lefts[0] + x - e.sx) * e.zoom, clientY: r.top + (e.tops[0] + y - e.sy) * e.zoom });
    const mk = (type, x, y, p) => new PointerEvent(type, { pointerId: 7, pointerType: 'pen', isPrimary: true, pressure: p, buttons: type === 'pointerup' ? 0 : 1, button: type === 'pointermove' ? -1 : 0, bubbles: true, cancelable: true, ...toC(x, y) });
    el.dispatchEvent(mk('pointerdown', pts[0][0], pts[0][1], pts[0][2]));
    for (const q of pts.slice(1)) { el.dispatchEvent(mk('pointermove', q[0], q[1], q[2])); await new Promise((r) => setTimeout(r, 8)); }
    const l = pts[pts.length - 1];
    el.dispatchEvent(mk('pointerup', l[0], l[1], 0));
  }, [pts]);
};
const pp = [];
for (let k = 0; k <= 50; k++) pp.push([100 + k * 6, 640 + Math.sin(k / 4) * 25, 0.1 + 0.9 * Math.sin((k / 50) * Math.PI)]);
await penStroke(pp);
await page.waitForTimeout(100);
const pressures = await page.evaluate(() => { const d = window.__nr.active.doc; const it = d.pages[0].items.at(-1); return it.points.map((p) => p[2]); });
ok(pressures.length > 20 && Math.max(...pressures) > 0.7 && Math.min(...pressures) < 0.4, 'Bút ghi lực nhấn (mỏng → dày → mỏng)');
const seenPen = await page.evaluate(() => window.__nr.editor.seenPen);
ok(seenPen, 'Nhận ra bút cảm ứng (để ngón tay chuyển sang cuộn)');

// ---------- Dạ quang, nét đứt ----------
await page.keyboard.press('h');
await mouseStroke([[100, 150], [300, 150]]);
await page.keyboard.press('d');
await mouseStroke([[100, 760], [400, 760]]);
s = await nr();
ok(s.items[0].some((i) => i.tool === 'highlighter') && s.items[0].some((i) => i.tool === 'dashed'), 'Bút dạ quang và nét đứt');

// ---------- Bút nháp (không lưu, tự mờ) ----------
await page.keyboard.press('n');
const before = (await nr()).items[0].length;
await mouseStroke([[450, 700], [600, 720]]);
ok((await nr()).items[0].length === before, 'Bút nháp không ghi vào trang');
const drafts = await page.evaluate(() => window.__nr.editor.drafts.length);
ok(drafts === 1, 'Bút nháp đang hiển thị');

// ---------- Tẩy đoạn ----------
await page.keyboard.press('p');
await mouseStroke([[100, 900], [500, 900]]);
const cntBefore = (await nr()).items[0].length;
await page.keyboard.press('e');
await mouseStroke([[300, 860], [300, 940]]);
s = await nr();
ok(s.items[0].length === cntBefore + 1, `Tẩy đoạn cắt nét làm hai (${cntBefore} → ${s.items[0].length})`);
// tẩy cả nét
await page.evaluate(() => { window.__nr.tools.eraserMode = 'stroke'; });
await mouseStroke([[150, 860], [150, 940]]);
s = await nr();
ok(s.items[0].length === cntBefore, 'Tẩy cả nét');

// ---------- Hoàn tác / làm lại ----------
await page.keyboard.press('Control+z');
ok((await nr()).items[0].length === cntBefore + 1, 'Hoàn tác');
await page.keyboard.press('Control+y');
ok((await nr()).items[0].length === cntBefore, 'Làm lại');

// ---------- Gõ chữ tiếng Việt ----------
await page.keyboard.press('t');
const tp = await P(420, 820);
await page.mouse.click(tp.x, tp.y);
await page.waitForSelector('.text-edit', { state: 'visible' });
await page.keyboard.type('Cho hàm số y = x³ − 3x + 2. Tìm cực trị.');
await page.keyboard.press('Escape');
await page.waitForTimeout(150);
s = await nr();
const txt = s.items[0].find((i) => i.type === 'text');
ok(txt && txt.text.includes('cực trị'), 'Gõ chữ có dấu tiếng Việt');

// ---------- Chèn ảnh ----------
await page.evaluate(async () => {
  const c = document.createElement('canvas'); c.width = 400; c.height = 260;
  const x = c.getContext('2d'); x.fillStyle = '#ffd'; x.fillRect(0, 0, 400, 260); x.fillStyle = '#c33'; x.font = '40px sans-serif'; x.fillText('ẢNH THỬ', 60, 140);
  const b = await new Promise((r) => c.toBlob(r, 'image/png'));
  await window.__nr.editor.insertImage(b);
});
await page.waitForTimeout(200);
s = await nr();
const img = s.items[0].find((i) => i.type === 'image');
ok(!!img, 'Chèn ảnh');
const selCount = await page.evaluate(() => window.__nr.editor.sel?.ids.size);
ok(selCount === 1, 'Ảnh vừa chèn được chọn sẵn');
await page.screenshot({ path: `${SHOTS}/04-image-selected.png` });

// xoay 90° và cắt xén
await page.evaluate(() => window.__nr.editor.rotateSelection90());
let rot = await page.evaluate(() => window.__nr.active.doc.pages[0].items.find((i) => i.type === 'image').rotation);
ok(rot === 90, 'Xoay ảnh 90°');
await page.evaluate(() => window.__nr.editor.startCrop());
const cropOk = await page.evaluate(() => {
  const e = window.__nr.editor; const cb = e.cropBox;
  e.cropBox = { ...cb, crop: { x: cb.crop.x + 40, y: cb.crop.y, w: cb.crop.w - 80, h: cb.crop.h } };
  e.finishCrop();
  const im = window.__nr.active.doc.pages[0].items.find((i) => i.type === 'image');
  return im.crop && Math.abs(im.crop.l - 0.1) < 0.01 && Math.abs(im.crop.r - 0.1) < 0.01;
});
ok(cropOk, 'Cắt xén ảnh (đúng tỉ lệ 10% hai bên)');

// ---------- Chọn vùng & kéo ----------
await page.keyboard.press('Escape');
await page.keyboard.press('s');
await mouseStroke([[80, 100], [300, 100], [300, 200], [80, 200], [80, 100]]);
const sel = await page.evaluate(() => window.__nr.editor.sel?.ids.size ?? 0);
ok(sel >= 1, `Lasso chọn được ${sel} đối tượng`);
const bx = await page.evaluate(() => { const e = window.__nr.editor; const b = e.selectionBounds(); return b; });
const yBefore = await page.evaluate(() => { const e = window.__nr.editor; return e.selectedItems()[0].points[0][1]; });
await mouseStroke([[bx.x + bx.w / 2, bx.y + bx.h / 2], [bx.x + bx.w / 2 + 50, bx.y + bx.h / 2 + 40]]);
const yAfter = await page.evaluate(() => { const e = window.__nr.editor; return e.selectedItems()[0].points[0][1]; });
ok(Math.abs(yAfter - yBefore - 40) < 2, 'Kéo vùng chọn di chuyển nội dung');
await page.screenshot({ path: `${SHOTS}/05-lasso.png` });
// căn dòng
await page.evaluate(() => window.__nr.editor.alignLines());
ok(true, 'Căn dòng chạy không lỗi');

// ---------- Chèn khoảng trống ----------
await page.keyboard.press('Escape');
await page.keyboard.press('k');
const before2 = await page.evaluate(() => window.__nr.active.doc.pages[0].items.find((i) => i.type === 'text').y);
await mouseStroke([[50, 800], [50, 1000]]);
s = await nr();
const after2 = await page.evaluate(() => { const d = window.__nr.active.doc; for (const p of d.pages) { const t = p.items.find((i) => i.type === 'text'); if (t) return { y: t.y, page: d.pages.indexOf(p) }; } });
ok(s.pages >= 1 && (after2.page > 0 || Math.abs(after2.y - before2 - 200) < 1), `Chèn khoảng trống đẩy chữ xuống (trang ${after2.page + 1}, y=${after2.y.toFixed(0)})`);
await page.screenshot({ path: `${SHOTS}/06-space.png` });

// ---------- Thêm trang, đổi giấy ----------
await page.evaluate(() => window.__nr.addPageAfter(0));
s = await nr();
ok(s.pages >= 2, 'Thêm trang');

// ---------- Lưu tự động ----------
await page.waitForTimeout(1500);
s = await nr();
ok(s.state === 'saved', 'Tự động lưu (' + s.state + ')');
const savedCount = s.items.flat().length;

// ---------- Xuất PDF & PNG ----------
const exp = await page.evaluate(async () => {
  const a = window.__nr; const d = a.active.doc;
  // gọi qua menu nội bộ
  return new Promise((res) => {
    const orig = a.offerFile.bind(a);
    a.offerFile = (blob, name) => { a.offerFile = orig; res({ size: blob.size, name, type: blob.type }); };
    a.doExportPdf(d.pages, d.meta.title);
  });
});
ok(exp.type === 'application/pdf' && exp.size > 20000, `Xuất PDF (${(exp.size / 1024).toFixed(0)} KB, ${exp.name})`);

// ---------- Tải lại: dữ liệu còn ----------
await page.reload();
await page.waitForSelector('.viewport canvas');
await page.waitForTimeout(600);
await page.evaluate(() => { const e = window.__nr.editor; e.setZoom(0.66); e.goToPage(0); });
s = await nr();
ok(s.items.flat().length === savedCount, `Tải lại trang: dữ liệu còn nguyên (${s.items.flat().length} đối tượng)`);
await page.screenshot({ path: `${SHOTS}/07-reloaded.png` });

// ---------- Ngoại tuyến ----------
await page.waitForFunction(() => navigator.serviceWorker?.controller != null, null, { timeout: 15000 }).catch(() => {});
const ctrl = await page.evaluate(() => !!navigator.serviceWorker.controller);
ok(ctrl, 'Service worker đang điều khiển trang');
await context.setOffline(true);
await page.reload();
await page.waitForSelector('.viewport canvas', { timeout: 10000 }).catch(() => {});
const offlineOk = await page.evaluate(() => !!window.__nr?.active);
ok(offlineOk, 'Mở được khi KHÔNG có mạng, sổ vẫn mở');
await context.setOffline(false);

// ---------- Nhập PDF ----------
const pdf = await PDFDocument.create();
const font = await pdf.embedFont(StandardFonts.Helvetica);
for (let i = 1; i <= 3; i++) {
  const pg = pdf.addPage([595, 842]);
  pg.drawText(`De thi thu - Trang ${i}`, { x: 60, y: 760, size: 26, font });
  pg.drawText('Cau 1. Cho ham so y = x^3 - 3x + 2.', { x: 60, y: 700, size: 16, font });
}
const pdfBytes = await pdf.save();
writeFileSync(`${SHOTS}/test.pdf`, pdfBytes);
await page.click('.logo-btn');
await page.waitForSelector('.lib-actions');
const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('.lib-actions .btn:nth-child(2)')]);
await chooser.setFiles(`${SHOTS}/test.pdf`);
await page.waitForFunction(() => window.__nr?.active?.doc?.pages?.[0]?.background?.kind === 'pdf', null, { timeout: 15000 }).catch(() => {});
s = await nr();
ok(s.pages === 3, `Nhập PDF thành sổ 3 trang (${s.pages})`);
await page.waitForTimeout(1500);
await page.screenshot({ path: `${SHOTS}/08-pdf.png` });
await page.evaluate(() => { const e = window.__nr.editor; e.setZoom(0.66); e.goToPage(0); });
await page.waitForTimeout(300);
// viết lên PDF
await page.keyboard.press('p');
await mouseStroke([[100, 300], [300, 320], [400, 280]]);
s = await nr();
ok(s.items[0].length === 1, 'Viết được lên trang PDF');
// xuất PDF có nền PDF
const exp2 = await page.evaluate(async () => {
  const a = window.__nr; const d = a.active.doc;
  return new Promise((res) => { const orig = a.offerFile.bind(a); a.offerFile = (blob) => { a.offerFile = orig; res(blob.size); }; a.doExportPdf(d.pages, 'x'); });
});
ok(exp2 > 30000, `Xuất PDF từ đề PDF (${(exp2 / 1024).toFixed(0)} KB)`);

// ---------- Cảm ứng: hai ngón thu phóng ----------
const z0 = await page.evaluate(() => window.__nr.editor.zoom);
await page.evaluate(() => {
  const e = window.__nr.editor; const el = e.root; const r = el.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const ev = (type, id, x, y) => el.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: id === 21, clientX: x, clientY: y, buttons: type === 'pointerup' ? 0 : 1, bubbles: true }));
  ev('pointerdown', 21, cx - 50, cy); ev('pointerdown', 22, cx + 50, cy);
  for (let k = 1; k <= 10; k++) { ev('pointermove', 21, cx - 50 - k * 10, cy); ev('pointermove', 22, cx + 50 + k * 10, cy); }
  ev('pointerup', 21, cx - 150, cy); ev('pointerup', 22, cx + 150, cy);
});
const z1 = await page.evaluate(() => window.__nr.editor.zoom);
ok(z1 > z0 * 2.5, `Hai ngón phóng to (${z0.toFixed(2)} → ${z1.toFixed(2)})`);
// ngón tay một ngón khi đã dùng bút: cuộn, không vẽ
const n0 = (await nr()).items[0].length;
const sy0 = await page.evaluate(() => window.__nr.editor.sy);
await page.evaluate(() => {
  const e = window.__nr.editor; e.seenPen = true; const el = e.root; const r = el.getBoundingClientRect();
  const ev = (type, x, y) => el.dispatchEvent(new PointerEvent(type, { pointerId: 31, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, buttons: type === 'pointerup' ? 0 : 1, bubbles: true }));
  ev('pointerdown', r.left + 300, r.top + 500);
  for (let k = 1; k <= 10; k++) ev('pointermove', r.left + 300, r.top + 500 - k * 20);
  ev('pointerup', r.left + 300, r.top + 300);
});
const sy1 = await page.evaluate(() => window.__nr.editor.sy);
ok((await nr()).items[0].length === n0 && sy1 > sy0, 'Ngón tay cuộn trang (không vẽ) sau khi đã dùng bút');

await page.screenshot({ path: `${SHOTS}/09-zoomed.png` });
console.log(errors.length ? '\nLỖI TRÌNH DUYỆT:\n' + errors.join('\n') : '\nKhông có lỗi JavaScript.');
console.log(failures ? `\n${failures} KIỂM THỬ THẤT BẠI` : '\nTẤT CẢ KIỂM THỬ ĐẠT');
await browser.close();
process.exit(failures || errors.length ? 1 : 0);
