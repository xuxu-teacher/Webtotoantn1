import * as esbuild from 'esbuild';
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'node:fs';
const out = process.argv[2] || '/tmp/claude-0/plot'; mkdirSync(out, { recursive: true });
const b = await esbuild.build({ entryPoints: ['src/math/plot.ts'], bundle: true, format: 'iife', globalName: 'PL', write: false });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('ERR', e.message));
await page.setContent('<html><body></body></html>');
await page.addScriptTag({ content: b.outputFiles[0].text });
const specs = {
  g1: { kind: 'graph', fns: [{ expr: 'x^3-3x+2' }], points: [{ x: -1, y: 4 }, { x: 1, y: 0 }] },
  g2: { kind: 'graph', fns: [{ expr: '(2x-1)/(x+1)' }] },
  g3: { kind: 'graph', fns: [{ expr: '(x^2+x+1)/(x-1)' }] },
  b1: { kind: 'bbt', expr: 'x^3-3x+2' },
  b2: { kind: 'bbt', expr: '(2x-1)/(x+1)' },
  b3: { kind: 'bbt', expr: '(x^2+x+1)/(x-1)' },
  b4: { kind: 'bbt', expr: '-x^4+2x^2+1' },
  r1: { kind: 'region', ineqs: ['x+y<=6', '2x+y<=8', 'x>=0', 'y>=0'] },
};
for (const [k, s] of Object.entries(specs)) {
  const url = await page.evaluate((s) => PL.drawFigure(s, 1.5).toDataURL('image/png'), s);
  writeFileSync(`${out}/${k}.png`, Buffer.from(url.split(',')[1], 'base64'));
}
await browser.close();
