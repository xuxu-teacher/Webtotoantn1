import { chromium } from 'playwright';
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto('http://localhost:5173/');
await page.waitForSelector('.lib-actions');
await page.click('.lib-actions .btn.primary'); await page.waitForSelector('.modal .paper-kind'); await page.click('.modal .btn.primary');
await page.waitForSelector('.viewport canvas');
await page.evaluate(() => window.__nr.editor.setZoom(1));
const cur = await page.evaluate(() => getComputedStyle(document.querySelector('.viewport')).cursor);
console.log('cursor ok:', cur.startsWith('url("data:image/svg'), cur.slice(0, 60));
const nibs = await page.locator('.nib').count();
const draw = async (y) => { await page.mouse.move(150, y); await page.mouse.down(); for (let i = 0; i <= 40; i++) await page.mouse.move(150 + i * 12, y + Math.sin(i / 4) * 30); await page.mouse.up(); };
let y = 220;
for (let n = 0; n < nibs; n++) { await page.click(`.nib >> nth=${n}`); await draw(y); y += 85; }
// độ dày lớn bằng thanh trượt
await page.locator('.w-range:not(.sm)').fill('900');
await page.click('.nib >> nth=0'); await draw(y);
const items = await page.evaluate(() => window.__nr.editor.pages[0].items.map((i) => [i.nib ?? 'fountain', i.size]));
console.log('nibs', nibs, JSON.stringify(items));
await page.screenshot({ path: '/tmp/claude-0/pens.png' });
console.log('errs', errs);
await browser.close();
