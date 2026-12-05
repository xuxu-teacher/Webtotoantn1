// Đo hiệu năng với trang kín chữ: node tests/perf.mjs
import { chromium } from 'playwright';
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] }).catch(() => chromium.launch());
const page = await (await browser.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1.5 })).newPage();
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto(process.env.URL || 'http://localhost:5173/');
await page.waitForSelector('.lib-actions');
await page.click('.lib-actions .btn.primary');
await page.waitForSelector('.modal .btn.primary');
await page.click('.modal .btn.primary');
await page.waitForSelector('.viewport canvas');
await page.waitForTimeout(300);

const r = await page.evaluate(async () => {
  const a = window.__nr, e = a.editor, d = a.active.doc;
  // 2600 nét như chữ viết tay kín trang
  const items = [];
  let id = 0;
  for (let row = 0; row < 32; row++) {
    for (let w = 0; w < 80; w++) {
      const x0 = 70 + w * 9, y0 = 90 + row * 32;
      const pts = [];
      for (let k = 0; k < 24; k++) pts.push([x0 + k * 0.35 + Math.sin(k) * 2, y0 - Math.abs(Math.sin(k / 3)) * 14, 0.4 + 0.3 * Math.sin(k / 5)]);
      items.push({ type: 'stroke', id: 'x' + id++, tool: 'pen', color: '#1b1b1f', size: 2.5, points: pts });
    }
  }
  const t0 = performance.now();
  d.commitPage(0, { ...d.pages[0], items });
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const tFull = performance.now() - t0;
  // đo vẽ lại toàn trang trực tiếp
  e.invalidateAll();
  const t1 = performance.now();
  e.drawMain();
  const tRender = performance.now() - t1;
  // tẩy từng đoạn: 40 bước di chuyển
  e.tools.eraserMode = 'partial';
  e.tools.tool = 'eraser';
  const el = e.root, rc = el.getBoundingClientRect();
  const C = (x, y) => ({ clientX: rc.left + (e.lefts[0] + x - e.sx) * e.zoom, clientY: rc.top + (e.tops[0] + y - e.sy) * e.zoom });
  const ev = (type, x, y) => el.dispatchEvent(new PointerEvent(type, { pointerId: 3, pointerType: 'mouse', isPrimary: true, button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1, bubbles: true, ...C(x, y) }));
  const times = [];
  ev('pointerdown', 100, 150);
  for (let k = 1; k <= 40; k++) {
    const t = performance.now();
    ev('pointermove', 100 + k * 12, 150 + k * 3);
    e.drawMain();
    times.push(performance.now() - t);
  }
  ev('pointerup', 580, 270);
  times.sort((a, b) => a - b);
  // thêm một nét mới trên trang kín
  e.tools.tool = 'pen';
  const t2 = performance.now();
  const ev2 = (type, x, y) => el.dispatchEvent(new PointerEvent(type, { pointerId: 4, pointerType: 'mouse', isPrimary: true, button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1, bubbles: true, ...C(x, y) }));
  ev2('pointerdown', 100, 1060); for (let k = 1; k < 20; k++) ev2('pointermove', 100 + k * 10, 1060 + (k % 3)); ev2('pointerup', 300, 1060);
  e.drawMain();
  const tStroke = performance.now() - t2;
  return { strokes: items.length, after: d.pages[0].items.length, tFull, tRender, eraseMedian: times[20], eraseP90: times[36], eraseMax: times[39], tStroke };
});
console.log(JSON.stringify(r, null, 1));
await browser.close();
