// Kiểm thử máy tính cầm tay: hai bố cục 580/880, SHIFT/ALPHA, CALC, REPLAY, Ans, OPTN/TOOLS, SETUP, M+, phím ở chế độ biểu mẫu. node tests/calc-e2e.mjs
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const SH = process.argv[2] || '/tmp/claude-0/calc'; mkdirSync(SH, { recursive: true });
let fail = 0; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fail++; };
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: 1366, height: 1000 } })).newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto('http://localhost:5173/');
await page.waitForSelector('.lib-actions');
await page.click('.lib-actions .btn.primary');
await page.waitForSelector('.modal .paper-kind');
await page.click('.modal .btn.primary');
await page.waitForSelector('.viewport canvas');
await page.click('.calc-btn');
await page.waitForSelector('.cl-case');
const key = async (...ks) => { for (const k of ks) await page.click(`.cl-k[data-k="${k}"]`); };
const out = async () => (await page.locator('.cl-outl').textContent()).replace(/\s+/g, ' ');
const inp = () => page.inputValue('.cl-in');

// ---- bố cục 580 ----
await page.selectOption('.cl-model', '580');
await page.waitForTimeout(150);
ok(await page.locator('.cl-k[data-k="ALPHA"]').count() === 1 && await page.locator('.cl-k[data-k="OPTN"]').count() === 1 && await page.locator('.cl-k[data-k="="]').count() === 1, '580: có ALPHA, OPTN, =');
await key('2', '×', '3', '=');
ok((await out()).includes('6'), '2×3 = 6');
await key('+', '4', '=');
ok((await inp()) === 'Ans+4' && (await out()).includes('10'), 'Bấm + ngay sau = thì nối tiếp Ans: Ans+4 = 10');
await key('5', '=');
ok((await inp()) === '5', 'Bấm số sau = thì bắt đầu phép tính mới');
// SHIFT
await key('SHIFT');
ok(await page.locator('.cl-ind span.on:text-is("S")').count() === 1, 'SHIFT bật chỉ báo S');
await key('x²');
ok((await inp()).endsWith('^3'), 'SHIFT x² → x³');
await key('AC');
// ALPHA biến + CALC
await key('ALPHA', '(−)', '×', '2', '+', 'ALPHA', 'Pol');
ok((await inp()) === 'A×2+B', 'ALPHA (−) → A, ALPHA Pol → B: ' + (await inp()));
await key('CALC');
await page.waitForTimeout(100);
ok((await inp()).startsWith('A?'), 'CALC hỏi A?');
await page.fill('.cl-in', 'A? 3'); await key('=');
ok((await inp()).startsWith('B?'), 'CALC hỏi tiếp B?');
await page.fill('.cl-in', 'B? 1'); await key('=');
await page.waitForTimeout(100);
ok((await out()).includes('7'), 'CALC A=3, B=1: A×2+B = 7 → ' + (await out()));
// REPLAY ▲
await key('AC');
await page.click('.cl-dpad .up');
ok((await inp()) === 'A×2+B', 'REPLAY ▲ gọi lại phép tính trước: ' + (await inp()));
// S⇔D
await key('AC', '1', '□/□', '3', '=');
const fr = await out();
await key('S⇔D');
const dec = await out();
ok(fr !== dec && /0,333/.test(dec), 'S⇔D đổi 1/3 ⇔ 0,333…');
// OPTN
await key('AC', 'OPTN');
ok(await page.locator('.cl-pop').count() === 1, 'OPTN mở danh sách trên màn hình');
await page.click('.cl-pop button:has-text("GCD")');
await key('1', '2', ')', '1', '8');
await page.fill('.cl-in', 'GCD(12,18)'); await key('=');
ok((await out()).includes('6'), 'GCD(12, 18) = 6');
// SETUP → radian
await key('SHIFT', 'MENU');
await page.click('.cl-pop button:has-text("Radian")');
ok(await page.locator('.cl-ind span.on:text-is("R")').count() === 1, 'SETUP: chuyển sang Radian (chỉ báo R)');
await key('SHIFT', 'MENU'); await page.click('.cl-pop button:has-text("Độ (D)")');
// M+
await key('AC', '5', 'M+');
ok(await page.locator('.cl-ind span.on:text-is("M")').count() === 1, 'M+ bật chỉ báo M');
await page.locator('.cl-win').screenshot({ path: SH + '/580.png' });
// ---- bố cục 880 ----
await page.selectOption('.cl-model', '880');
await page.waitForTimeout(150);
ok(await page.locator('.cl-k[data-k="VARIABLE"]').count() === 1 && await page.locator('.cl-k[data-k="CATALOG"]').count() === 1 && await page.locator('.cl-k[data-k="EXE"]').count() === 1 && await page.locator('.cl-dpad .ok').count() === 1, '880: có VARIABLE, CATALOG, TOOLS, EXE, OK');
await key('sin', '3', '0', ')', 'EXE');
ok((await out()).includes('1'), 'sin30 = 1/2');
await key('CATALOG');
await page.click('.cl-pop button:has-text("nCr")');
ok((await inp()).includes('nCr'), 'CATALOG chèn nCr');
await key('AC', 'VARIABLE');
ok(await page.locator('.cl-pop button:has-text("M =")').count() === 1, 'VARIABLE liệt kê biến');
await key('AC');
// phím ở chế độ biểu mẫu (phương trình)
await key('HOME');
await page.click('.cl-tile:has-text("Phương trình")');
await page.waitForSelector('.cl-grid input');
await page.locator('.cl-grid input').nth(0).click();
await key('AC', '1');
await page.locator('.cl-grid input').nth(1).click();
await key('AC', '(−)', '3');
await page.locator('.cl-grid input').nth(2).click();
await key('AC', '2', 'EXE');
await page.waitForTimeout(150);
const sol = (await page.textContent('.cl-out')).replace(/\s+/g, '');
ok(/x_\{1\}=1/.test(sol) && /x_\{2\}=2/.test(sol), 'Phím máy tính nhập hệ số, EXE giải x² − 3x + 2 = 0: ' + sol.slice(0, 40));
// phóng to
const w0 = (await page.locator('.cl-win').boundingBox()).width;
await page.click('.cl-z:has-text("A+")');
const w1 = (await page.locator('.cl-win').boundingBox()).width;
ok(w1 > w0 * 1.1, 'A+ phóng to máy tính để trình chiếu');
await page.click('.cl-z:has-text("A−")');
await page.locator('.cl-win').screenshot({ path: SH + '/880-eqn.png' });
ok(!errs.length, 'Không lỗi JS: ' + errs.join(' | '));
await browser.close();
console.log(fail ? `\n${fail} lỗi` : '\nTất cả đạt');
process.exit(fail ? 1 : 0);
