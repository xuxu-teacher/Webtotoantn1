import * as esbuild from 'esbuild';
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'node:fs';
const out = '/tmp/claude-0/solid'; mkdirSync(out, { recursive: true });
const b = await esbuild.build({ stdin: { contents: "export * from './src/solid/model'; export * from './src/solid/render';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'iife', globalName: 'SL', write: false });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('ERR', e.message));
page.on('console', (m) => console.log('LOG', m.text()));
await page.setContent('<html><body></body></html>');
await page.addScriptTag({ content: b.outputFiles[0].text });
const specs = JSON.parse(process.argv[2]);
for (const [k, s] of Object.entries(specs)) {
  const url = await page.evaluate(([s, v]) => { const { scene } = SL.buildScene(s); if (scene.warnings.length) console.log(JSON.stringify(scene.warnings)); const t = performance.now(); const c = SL.renderScene(scene, { ...SL.DEFAULT_VIEW, ...(v || {}) }, { scale: 1.5 }); console.log('ms', Math.round(performance.now() - t)); return c.toDataURL('image/png'); }, [s.spec, s.view]);
  writeFileSync(`${out}/${k}.png`, Buffer.from(url.split(',')[1], 'base64'));
}
await browser.close();
