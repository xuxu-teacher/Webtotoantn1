// Kiểm thử thao tác giao diện: node tests/ui.mjs
import { chromium } from 'playwright';
const SH = process.argv[2] || './shots';
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1180, height: 820 }, permissions: ['clipboard-read', 'clipboard-write'] });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
let fail = 0; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fail++; };
await page.goto('http://localhost:5173/');
await page.waitForSelector('.lib-actions');
// dự án mới
await page.click('.lib-side .btn');
await page.fill('.modal input', 'Lớp 12A1');
await page.click('.modal .btn.primary');
await page.waitForTimeout(300);
ok(await page.locator('.proj-name', { hasText: 'Lớp 12A1' }).count() === 1, 'Tạo dự án');
// sổ mới trong dự án, giấy kẻ ngang màu kem
await page.click('.lib-actions .btn.primary');
await page.locator('.paper-kind').nth(1).click();
await page.locator('.pc').nth(1).click();
await page.screenshot({ path: SH + '/u1-newdlg.png' });
await page.click('.modal .btn.primary');
await page.waitForSelector('.viewport canvas');
const meta = await page.evaluate(() => { const d = window.__nr.active.doc; return { proj: d.meta.projectId, paper: d.pages[0].paper }; });
ok(meta.proj && meta.paper.kind === 'lined' && meta.paper.bg === '#fbf6e6', 'Sổ mới: dự án + giấy kẻ ngang màu kem');
// bảng trang
await page.click('.pages-btn');
await page.waitForSelector('.pp-item');
await page.click('.pp-actions .btn:first-child');
await page.click('.pp-actions .btn:first-child');
await page.waitForTimeout(300);
ok(await page.locator('.pp-item').count() === 3, 'Thêm trang từ bảng trang');
await page.locator('.pp-item').nth(2).locator('.mini.danger').click();
await page.waitForTimeout(200);
ok(await page.locator('.pp-item').count() === 2, 'Xoá trang trống');
await page.screenshot({ path: SH + '/u2-pages.png' });
// đổi giấy cả sổ sang ô vuông
await page.click('.pp-actions .btn:nth-child(2)');
await page.locator('.modal .paper-kind').nth(3).click();
await page.selectOption('.modal select', 'all');
await page.click('.modal .btn.primary');
await page.waitForTimeout(200);
ok(await page.evaluate(() => window.__nr.active.doc.pages.every((p) => p.paper.kind === 'grid')), 'Đổi giấy tất cả trang');
await page.click('.pages-btn');
// dán ảnh từ clipboard (sự kiện paste)
await page.evaluate(async () => {
  const c = document.createElement('canvas'); c.width = 200; c.height = 120; c.getContext('2d').fillRect(10, 10, 80, 50);
  const b = await new Promise((r) => c.toBlob(r, 'image/png'));
  const dt = new DataTransfer(); dt.items.add(new File([b], 'a.png', { type: 'image/png' }));
  document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true }));
});
await page.waitForTimeout(500);
ok(await page.evaluate(() => window.__nr.active.doc.pages.some((p) => p.items.some((i) => i.type === 'image'))), 'Dán ảnh từ clipboard');
// sao chép / dán nội bộ
await page.keyboard.press('Control+c');
await page.keyboard.press('Control+v');
await page.waitForTimeout(200);
const imgs = await page.evaluate(() => window.__nr.active.doc.pages.flatMap((p) => p.items).filter((i) => i.type === 'image').length);
ok(imgs === 2, 'Sao chép – dán đối tượng (Ctrl+C / Ctrl+V)');
await page.keyboard.press('Delete');
ok(await page.evaluate(() => window.__nr.active.doc.pages.flatMap((p) => p.items).filter((i) => i.type === 'image').length) === 1, 'Phím Delete xoá vùng chọn');
// gõ chữ rồi cắt xén khối chữ bằng tay nắm
await page.keyboard.press('t');
const box = await page.locator('.viewport').boundingBox();
await page.mouse.click(box.x + 300, box.y + 300);
await page.keyboard.type('Dòng một khá dài để thử cắt xén\nDòng hai\nDòng ba');
await page.mouse.click(box.x + 900, box.y + 600);
await page.waitForTimeout(200);
await page.keyboard.press('s');
await page.mouse.dblclick(box.x + 320, box.y + 305).catch(() => {});
await page.keyboard.press('Escape');
await page.keyboard.press('Escape');
// chọn bằng chạm
await page.mouse.click(box.x + 320, box.y + 310);
await page.waitForTimeout(150);
const selTxt = await page.evaluate(() => window.__nr.editor.singleSelected()?.type);
ok(selTxt === 'text', 'Chạm chọn khối chữ');
await page.click('.selbar .sb-btn[title="Cắt xén"]');
await page.waitForTimeout(100);
// kéo tay nắm cạnh dưới lên
const hb = await page.evaluate(() => { const e = window.__nr.editor; const r = e.cropBox.crop; const s = e.pageToScreen(e.sel.page, { x: r.x + r.w / 2, y: r.y + r.h }); const rc = e.root.getBoundingClientRect(); return { x: rc.left + s.x, y: rc.top + s.y }; });
await page.mouse.move(hb.x, hb.y); await page.mouse.down(); await page.mouse.move(hb.x, hb.y - 40, { steps: 5 }); await page.mouse.up();
await page.screenshot({ path: SH + '/u3-crop.png' });
await page.click('.selbar .sb-text');
const crop = await page.evaluate(() => window.__nr.active.doc.pages.flatMap((p) => p.items).find((i) => i.type === 'text')?.crop);
ok(crop && crop.b > 20, 'Cắt xén khối chữ bằng tay nắm (b=' + (crop?.b?.toFixed(1)) + ')');
// cài đặt: đổi ngôn ngữ
await page.click('.hd-btn');
await page.selectOption('.modal select >> nth=0', 'en');
await page.click('.modal .btn.primary');
await page.waitForTimeout(150);
ok(await page.locator('.tool[aria-label="Pen"]').count() === 1, 'Giao diện tiếng Anh');
await page.click('.hd-btn');
await page.selectOption('.modal select >> nth=0', 'vi');
await page.click('.modal .btn.primary');
// menu xuất
await page.click('.tool[aria-label="Xuất / Gửi"]');
await page.waitForSelector('.menu');
await page.screenshot({ path: SH + '/u4-export.png' });
await page.keyboard.press('Escape');
// về thư viện, xem ảnh thu nhỏ
await page.click('.logo-btn');
await page.waitForTimeout(1500);
await page.screenshot({ path: SH + '/u5-library.png' });
ok(await page.locator('.card img').count() >= 1, 'Thư viện có ảnh thu nhỏ của sổ');
// đóng tab và mở lại
console.log(errs.length ? 'LỖI: ' + errs.join('\n') : 'Không có lỗi JavaScript.');
console.log(fail ? fail + ' THẤT BẠI' : 'TẤT CẢ ĐẠT');
await browser.close();
