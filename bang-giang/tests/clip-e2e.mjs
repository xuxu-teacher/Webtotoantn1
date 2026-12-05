// Kiểm thử Ctrl+C ảnh ra bộ nhớ tạm hệ thống (dán vào Word) và nút máy Casio giả lập. node tests/clip-e2e.mjs
import { chromium } from 'playwright';
let fail = 0; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fail++; };
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://localhost:5173' });
const page = await ctx.newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto('http://localhost:5173/');
await page.waitForSelector('.lib-actions');
await page.click('.lib-actions .btn.primary');
await page.waitForSelector('.modal .paper-kind');
await page.click('.modal .btn.primary');
await page.waitForSelector('.viewport canvas');
const items = () => page.evaluate(() => window.__nr.editor.pages[window.__nr.editor.currentPage].items.map((i) => i.type));
const readClip = () => page.evaluate(async () => {
  const its = await navigator.clipboard.read();
  for (const it of its) if (it.types.includes('image/png')) { const b = await it.getType('image/png'); const bm = await createImageBitmap(b); return { w: bm.width, h: bm.height, size: b.size }; }
  return null;
});
// 1. bảng biến thiên → chèn → Ctrl+C
await page.click('.plot-btn').catch(async () => { await page.click('button[title*="Đồ thị"]'); });
await page.waitForSelector('.modal textarea');
await page.waitForTimeout(500);
await page.click('.modal .btn.primary');
await page.waitForTimeout(700);
ok((await items()).includes('image'), 'Chèn đồ thị');
await page.keyboard.press('Control+c');
await page.waitForTimeout(800);
const c1 = await readClip();
ok(c1 && c1.w > 300 && c1.h > 200, 'Ctrl+C: bộ nhớ tạm có ảnh PNG ' + JSON.stringify(c1));
// dán lại trong sổ → dán bản gốc (không tạo ảnh mới từ PNG)
const blobBefore = await page.evaluate(() => window.__nr.editor.pages[window.__nr.editor.currentPage].items.filter((i) => i.type === 'image').map((i) => i.blobId));
await page.keyboard.press('Control+v');
await page.waitForTimeout(800);
const blobAfter = await page.evaluate(() => window.__nr.editor.pages[window.__nr.editor.currentPage].items.filter((i) => i.type === 'image').map((i) => i.blobId));
ok(blobAfter.length === 2 && blobAfter[1] === blobBefore[0], 'Ctrl+V trong sổ dán lại bản gốc');
// 2. nét viết tay → Ctrl+C ra ảnh
await page.keyboard.press('Escape');
await page.keyboard.press('p');
const vp = await page.locator('.viewport').boundingBox();
await page.mouse.move(vp.x + 200, vp.y + 600); await page.mouse.down();
for (let i = 0; i < 20; i++) await page.mouse.move(vp.x + 200 + i * 10, vp.y + 600 + Math.sin(i / 3) * 30);
await page.mouse.up();
await page.keyboard.press('Control+a');
await page.keyboard.press('Control+c');
await page.waitForTimeout(800);
const c2 = await readClip();
ok(c2 && c2.w > 100, 'Chép cả vùng chọn (nét + ảnh) thành ảnh ' + JSON.stringify(c2));
// 3. nút sao chép trong hộp thoại đồ thị
await page.keyboard.press('Escape');
await page.click('.plot-btn').catch(async () => { await page.click('button[title*="Đồ thị"]'); });
await page.waitForSelector('.modal textarea');
await page.waitForTimeout(400);
await page.click('.modal .btn:has-text("Sao chép ảnh")');
await page.waitForTimeout(800);
const c3 = await readClip();
ok(c3 && c3.w > 300 && (await page.locator('.modal-back').count()) === 1, 'Nút "Sao chép ảnh" trong hộp thoại (không đóng hộp thoại) ' + JSON.stringify(c3));
await page.keyboard.press('Escape');
// 4. hình không gian: nút sao chép
await page.click('.solid-btn');
await page.waitForSelector('.sd-prev canvas');
await page.click('.modal .btn:has-text("Sao chép ảnh")');
await page.waitForTimeout(800);
ok(!!(await readClip()), 'Sao chép hình không gian');
await page.keyboard.press('Escape');
// 5. máy Casio giả lập chính hãng
await page.click('.calc-btn');
await page.waitForSelector('.cl-emu');
const [pop] = await Promise.all([page.waitForEvent('popup', { timeout: 5000 }).catch(() => null), page.click('.cl-emu .btn')]);
ok(!!pop, 'Mở cửa sổ máy giả lập Casio: ' + (pop ? pop.url() : 'không mở'));
ok(!errs.length, 'Không lỗi JS: ' + errs.join(' | '));
await browser.close();
console.log(fail ? `\n${fail} lỗi` : '\nTất cả đạt');
process.exit(fail ? 1 : 0);
