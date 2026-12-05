// Kiểm thử công cụ hình không gian: lệnh dựng, thiết diện, góc nhìn, bấm điểm, kéo tên, chèn & sửa lại. node tests/solid-e2e.mjs
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const SH = process.argv[2] || '/tmp/claude-0/solid'; mkdirSync(SH, { recursive: true });
let fail = 0; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fail++; };
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: 1366, height: 900 } })).newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto('http://localhost:5173/');
await page.waitForSelector('.lib-actions');
await page.click('.lib-actions .btn.primary');
await page.waitForSelector('.modal .paper-kind');
await page.click('.modal .btn.primary');
await page.waitForSelector('.viewport canvas');
const images = () => page.evaluate(() => window.__nr.editor.pages[window.__nr.editor.currentPage].items.filter((i) => i.type === 'image').map((i) => ({ id: i.id, blobId: i.blobId, extra: i.meta?.solid?.spec?.extra ?? null, kind: i.meta?.solid?.spec?.kind })));
const warnText = async () => (await page.textContent('.modal .plot-err')).trim();

await page.click('.solid-btn');
await page.waitForSelector('.sd-prev canvas');
// 1. chóp S.ABCD, SA ⊥ đáy + lệnh dựng
await page.selectOption('.modal select >> nth=0', 'pyramid');
await page.fill('.sd-grid input[placeholder="tâm đáy · A · AB"]', 'A');
await page.fill('.modal textarea', ['M = trung điểm SC', 'O = giao AC BD', 'nối AC, BD, AM', 'K = giao SO AM', 'thiết diện qua M song song (ABCD)', 'vuông SAB, SAD', 'bằng SA, AB', 'góc SCA'].join('\n'));
await page.waitForTimeout(500);
ok(!(await warnText()), 'Lệnh dựng không lỗi: ' + (await warnText()));
await page.locator('.sd-prev').screenshot({ path: SH + '/1-pyramid.png' });
// 2. mẫu lệnh
await page.selectOption('.sd-extra-head select', { index: 26 });
await page.waitForTimeout(400);
ok((await page.inputValue('.modal textarea')).includes('mặt cầu ngoại tiếp'), 'Chèn mẫu "mặt cầu ngoại tiếp"');
ok(!(await warnText()), 'Mặt cầu ngoại tiếp hợp lệ (SA ⊥ đáy hình vuông): ' + (await warnText()));
await page.locator('.sd-prev').screenshot({ path: SH + '/2-sphere.png' });
// 3. góc nhìn
for (const name of ['Từ trên', 'Đẳng cự', 'Chính diện', 'SGK 30°']) {
  await page.click(`.sd-presets button:has-text("${name}")`);
  await page.waitForTimeout(150);
  await page.locator('.sd-prev').screenshot({ path: SH + `/3-${name.replace(/\W+/g, '_')}.png` });
}
ok(await page.locator('.sd-prev canvas').count() === 1, 'Đổi góc nhìn có sẵn');
await page.click('.sd-presets button:has-text("SGK")');
// 4. bấm vào điểm để chèn tên
const pos = await page.evaluate(() => {
  const c = document.querySelector('.sd-prev canvas'); const r = c.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width };
});
await page.fill('.modal textarea', (await page.inputValue('.modal textarea')) + '\nnối ');
await page.locator('.modal textarea').evaluate((t) => { t.setSelectionRange(t.value.length, t.value.length); t.blur(); });
// lấy toạ độ điểm B trên hình từ bố cục: dựng lại qua module trong trang không có — dùng tìm điểm gần trung tâm theo con trỏ
const pickAt = async (fx, fy) => { await page.mouse.click(pos.x + pos.w * fx, pos.y + pos.w * fy); await page.waitForTimeout(150); };
// thử quét tìm một điểm có thể bấm (con trỏ 'pointer')
let picked = false;
for (let fy = 0.1; fy < 0.95 && !picked; fy += 0.025) for (let fx = 0.05; fx < 0.95 && !picked; fx += 0.025) {
  await page.mouse.move(pos.x + pos.w * fx, pos.y + pos.w * fy);
  const cur = await page.$eval('.sd-prev', (e) => e.style.cursor);
  if (cur === 'pointer') { const before = await page.inputValue('.modal textarea'); await pickAt(fx, fy); picked = (await page.inputValue('.modal textarea')).length > before.length; }
}
ok(picked, 'Bấm vào điểm trên hình chèn tên điểm vào ô lệnh');
// 5. kéo tên điểm
let dragged = false;
for (let fy = 0.05; fy < 0.95 && !dragged; fy += 0.03) for (let fx = 0.05; fx < 0.95 && !dragged; fx += 0.03) {
  await page.mouse.move(pos.x + pos.w * fx, pos.y + pos.w * fy);
  if (await page.$eval('.sd-prev', (e) => e.style.cursor) === 'move') {
    await page.mouse.down(); await page.mouse.move(pos.x + pos.w * fx + 30, pos.y + pos.w * fy + 20, { steps: 4 }); await page.mouse.up();
    dragged = true;
  }
}
ok(dragged, 'Kéo được tên điểm');
// sửa lại dòng lệnh cuối cho hợp lệ
await page.fill('.modal textarea', (await page.inputValue('.modal textarea')).replace(/\nnối \S*$/, ''));
await page.waitForTimeout(300);
await page.click('.modal .btn.primary');
await page.waitForTimeout(700);
let im = await images();
ok(im.length === 1 && im[0].kind === 'pyramid' && im[0].extra.includes('thiết diện'), 'Chèn hình kèm mô tả để sửa lại');
// 6. sửa lại bằng nút trên thanh chọn
await page.waitForSelector('.sb-edit-solid', { timeout: 3000 }).catch(() => {});
ok(await page.locator('.sb-edit-solid').count() === 1, 'Thanh chọn có nút "Sửa hình không gian"');
await page.click('.sb-edit-solid');
await page.waitForSelector('.sd-prev canvas');
ok((await page.inputValue('.modal textarea')).includes('thiết diện'), 'Mở lại đúng lệnh dựng');
ok(await page.locator('.modal .btn.primary:has-text("Cập nhật hình")').count() === 1, 'Nút "Cập nhật hình"');
await page.fill('.modal textarea', (await page.inputValue('.modal textarea')) + '\ntô SAC màu cam');
await page.waitForTimeout(300);
await page.click('.modal .btn.primary');
await page.waitForTimeout(700);
const im2 = await images();
ok(im2.length === 1 && im2[0].id === im[0].id && im2[0].blobId !== im[0].blobId && im2[0].extra.includes('tô SAC'), 'Cập nhật thay đúng ảnh cũ, không thêm ảnh mới');
await page.keyboard.press('Control+z');
await page.waitForTimeout(300);
ok((await images())[0]?.blobId === im[0].blobId, 'Hoàn tác trở về hình trước');
await page.keyboard.press('Control+y');
await page.waitForTimeout(300);
// 7. các loại khác
await page.click('.solid-btn');
await page.waitForSelector('.sd-prev canvas');
const kinds = [
  ['box', "M = trung điểm AA'\nthiết diện (MC'D')\nmặt cầu ngoại tiếp"],
  ['prism', "M = trung điểm AB\nthiết diện qua M song song (ACC')\nvuông BAC"],
  ['pfrustum', "nối AC', BD'"],
  ['tetra', 'H = hình chiếu A lên (BCD)\nnối AH\nvuông AHB'],
  ['none', 'A(0;0;0) B(3;0;0) C(0;3;0) S(0;0;3)\nnối SABC, SA, SB, SC\nmặt cầu ngoại tiếp SABC, xích đạo'],
  ['cone', 'đường tròn tâm S bán kính 0,5'],
  ['oxyz', 'A(1;2;3)\nB(2;-1;1)\nnối AB\nchiếu\nI = trung điểm AB'],
];
for (const [k, ex] of kinds) {
  await page.selectOption('.modal select >> nth=0', k);
  await page.fill('.modal textarea', ex);
  await page.waitForTimeout(450);
  const w = await warnText();
  ok(!w || /tròn xoay/.test(w), `${k}: dựng được ${w ? '(' + w + ')' : ''}`);
  await page.locator('.sd-prev').screenshot({ path: SH + `/7-${k}.png` });
}
await page.keyboard.press('Escape');
await page.screenshot({ path: SH + '/8-page.png' });
ok(!errs.length, 'Không lỗi JS: ' + errs.join(' | '));
await browser.close();
console.log(fail ? `\n${fail} lỗi` : '\nTất cả đạt');
process.exit(fail ? 1 : 0);
