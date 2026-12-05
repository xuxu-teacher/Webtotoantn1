// Miền nghiệm: nhập tự do + dán ảnh (Gemini giả lập). node tests/region-e2e.mjs
import { chromium } from 'playwright';
let fail = 0; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fail++; };
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
let calls = 0;
await ctx.route('https://generativelanguage.googleapis.com/**', (route) => {
  const url = route.request().url();
  if (url.includes('/models?')) return route.fulfill({ json: { models: [{ name: 'models/gemini-2.5-flash', displayName: 'Gemini 2.5 Flash', supportedGenerationMethods: ['generateContent'] }] } });
  calls++;
  const body = JSON.parse(route.request().postData());
  const hasImg = body.contents[0].parts.some((p) => p.inline_data);
  return route.fulfill({ json: { candidates: [{ content: { parts: [{ text: JSON.stringify({ items: hasImg ? ['2x+3y<=12', 'x-y>=-2', 'x>=0', 'y>=0'] : [] }) }] }, finishReason: 'STOP' }] } });
});
const page = await ctx.newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto('http://localhost:5173/');
await page.waitForSelector('.lib-actions');
// khoá Gemini trong Cài đặt
await page.click('.hd-btn');
await page.fill('.modal input[type=password]', 'AIzaTEST');
await page.click('.modal .btn.primary');
await page.click('.lib-actions .btn.primary'); await page.waitForSelector('.modal .paper-kind'); await page.click('.modal .btn.primary');
await page.waitForSelector('.viewport canvas');
await page.click('.plot-btn');
await page.click('.seg-b:has-text("Miền nghiệm")');
await page.fill('.plot-input', 'x + y <= 6\n2x + y <= 8\n0 <=x <=3\ny>=0');
await page.waitForTimeout(500);
ok(!(await page.textContent('.plot-err')).trim() && await page.locator('.plot-prev canvas').count() === 1, 'Nhập "0 <=x <=3" (bất phương trình kép) vẽ được');
await page.fill('.plot-input', 'x+y≤6;2x+y≤8;x≥0;y≥0');
await page.waitForTimeout(400);
ok(!(await page.textContent('.plot-err')).trim(), 'Nhập liền không dấu cách, ≤ ≥, nhiều BPT một dòng');
await page.fill('.plot-input', 'x^2+y<=3');
await page.waitForTimeout(400);
ok(/bậc nhất/.test(await page.textContent('.plot-err')), 'Báo lỗi rõ khi không phải bậc nhất: ' + await page.textContent('.plot-err'));
await page.check('.modal label:has-text("Ghi toạ độ các đỉnh") input');
// dán ảnh
await page.evaluate(async () => {
  const c = document.createElement('canvas'); c.width = 400; c.height = 200; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 400, 200); x.fillStyle = '#000'; x.font = '28px serif'; x.fillText('2x+3y ≤ 12; x − y ≥ −2', 20, 100);
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  const dt = new DataTransfer(); dt.items.add(new File([blob], 'he.png', { type: 'image/png' }));
  document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true }));
});
await page.waitForFunction(() => document.querySelector('.plot-input').value.includes('2x+3y<=12'), null, { timeout: 15000 });
ok(calls === 1, 'Dán ảnh → AI đọc hệ, điền vào ô nhập');
await page.waitForTimeout(500);
ok(!(await page.textContent('.plot-err')).trim(), 'Vẽ được hệ đọc từ ảnh');
await page.screenshot({ path: '/tmp/claude-0/region.png' });
await page.click('.modal .btn.primary:has-text("Chèn vào trang")');
await page.waitForTimeout(500);
const nItems = await page.evaluate(() => window.__nr.editor.pages[window.__nr.editor.currentPage].items.length); ok(nItems === 1, 'Chèn miền nghiệm vào trang (' + nItems + ', modal ' + (await page.locator('.modal').count()) + ')');
console.log(errs.length ? 'LỖI: ' + errs.join('\n') : 'Không có lỗi JavaScript.');
console.log(fail ? fail + ' THẤT BẠI' : 'TẤT CẢ ĐẠT');
await browser.close();
process.exit(fail || errs.length ? 1 : 0);
