// Build NoteRenderer thành thư mục dist/ (tĩnh, chạy offline nhờ service worker).
// Dùng: node scripts/build.mjs          -> build production
//       node scripts/build.mjs --serve  -> build rồi chạy máy chủ thử tại http://localhost:5173
import * as esbuild from 'esbuild';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync, statSync, copyFileSync, existsSync } from 'node:fs';
import { join, dirname, extname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import http from 'node:http';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
// --out <thư mục>: ghi bản build vào chỗ khác (web Trợ lý giáo viên dùng --out ../dist/bang-giang)
const outIdx = process.argv.indexOf('--out');
const dist = outIdx > 0 && process.argv[outIdx + 1] ? join(root, process.argv[outIdx + 1]) : join(root, 'dist');
const require = createRequire(join(root, 'package.json'));
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

const hash = (buf) => createHash('sha256').update(buf).digest('hex').slice(0, 10);

rmSync(dist, { recursive: true, force: true });
mkdirSync(join(dist, 'assets'), { recursive: true });

// 1) pdf.js worker (bản legacy để chạy được trên cả máy/trình duyệt cũ hơn)
const pdfjsDir = dirname(require.resolve('pdfjs-dist/package.json'));
const workerSrc = readFileSync(join(pdfjsDir, 'legacy/build/pdf.worker.min.mjs'));
const workerName = `assets/pdf.worker-${hash(workerSrc)}.mjs`;
writeFileSync(join(dist, workerName), workerSrc);

// tài nguyên phụ của pdf.js (phông chuẩn, CMap, wasm giải mã ảnh) để đọc đúng mọi loại PDF khi offline
for (const sub of ['standard_fonts', 'cmaps', 'wasm', 'iccs']) {
  const src = join(pdfjsDir, sub), dst = join(dist, 'pdfjs', sub);
  mkdirSync(dst, { recursive: true });
  for (const f of readdirSync(src)) {
    if (f.startsWith('LICENSE') || f.startsWith('quickjs')) continue;
    copyFileSync(join(src, f), join(dst, f));
  }
}

// 2) Bundle ứng dụng
const result = await esbuild.build({
  entryPoints: { app: join(root, 'src/main.ts') },
  bundle: true,
  format: 'esm',
  splitting: true,
  minify: true,
  sourcemap: false,
  target: ['chrome100', 'edge100', 'safari15', 'firefox100'],
  outdir: join(dist, 'assets'),
  entryNames: '[name]-[hash]',
  chunkNames: 'chunk-[hash]',
  assetNames: '[name]-[hash]',
  metafile: true,
  loader: { '.svg': 'text' },
  define: {
    __OFFLINE_FILE__: 'false',
    // máy chủ tài khoản (Supabase): đặt trong Vercel › Environment Variables; khoá anon là khoá công khai
    __SB_URL__: JSON.stringify(process.env.SUPABASE_URL || process.env.NR_SUPABASE_URL || ''),
    __SB_ANON__: JSON.stringify(process.env.SUPABASE_ANON_KEY || process.env.NR_SUPABASE_ANON_KEY || ''),
    __PDF_WORKER_URL__: JSON.stringify(workerName),
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  logLevel: 'warning',
});

// đường dẫn trong metafile tính từ thư mục đang chạy lệnh (process.cwd()), không phải từ bang-giang/
const outputs = Object.keys(result.metafile.outputs).map((p) => relative(dist, join(process.cwd(), p)).replace(/\\/g, '/'));
const appJs = outputs.find((p) => /assets\/app-.*\.js$/.test(p));
const appCss = outputs.find((p) => /assets\/app-.*\.css$/.test(p));
if (!appJs) throw new Error('Không tìm thấy app.js sau khi build');

// 3) Tệp tĩnh trong public/
function copyDir(src, dst) {
  if (!existsSync(src)) return;
  mkdirSync(dst, { recursive: true });
  for (const f of readdirSync(src)) {
    const s = join(src, f), d = join(dst, f);
    if (statSync(s).isDirectory()) copyDir(s, d); else copyFileSync(s, d);
  }
}
copyDir(join(root, 'public'), dist);

// 4) index.html
let html = readFileSync(join(root, 'index.html'), 'utf8');
html = html
  .replace('<!--APP_CSS-->', appCss ? `<link rel="stylesheet" href="${appCss}">` : '')
  .replace('<!--APP_JS-->', `<script type="module" src="${appJs}"></script>`);
writeFileSync(join(dist, 'index.html'), html);

// 5) Service worker với danh sách precache
function listFiles(dir) {
  const out = [];
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) out.push(...listFiles(p)); else out.push(relative(dist, p).replace(/\\/g, '/'));
  }
  return out;
}
const files = listFiles(dist).filter((f) => f !== 'sw.js' && !f.endsWith('.map'));
// CMap (chỉ cần cho PDF tiếng Trung/Nhật/Hàn) không tải trước, sẽ được lưu khi dùng tới
const precacheFiles = files.filter((f) => !f.startsWith('pdfjs/cmaps/'));
const precache = ['./', ...precacheFiles.filter((f) => f !== 'index.html').map((f) => './' + f)];
const version = hash(Buffer.from(files.map((f) => f + ':' + hash(readFileSync(join(dist, f)))).join('|')));
const swTpl = readFileSync(join(root, 'src/sw.template.js'), 'utf8');
const fontCss = (/href="(https:\/\/fonts\.googleapis\.com\/css2[^"]+)"/.exec(html) || [])[1] || '';
writeFileSync(join(dist, 'sw.js'), swTpl
  .replace('__PRECACHE__', JSON.stringify(precache))
  .replace('__VERSION__', JSON.stringify(version))
  .replace('__FONT_CSS__', JSON.stringify(fontCss.replace(/&amp;/g, '&'))));

const total = files.reduce((s, f) => s + statSync(join(dist, f)).size, 0);
console.log(`✓ Build xong: ${files.length} tệp, ${(total / 1024).toFixed(0)} KB, phiên bản bộ nhớ đệm ${version}`);

// 6) Máy chủ thử
if (process.argv.includes('--serve')) {
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
  const port = Number(process.env.PORT || 5173);
  http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = join(dist, p);
    if (!file.startsWith(dist) || !existsSync(file) || statSync(file).isDirectory()) file = join(dist, 'index.html');
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(readFileSync(file));
  }).listen(port, () => console.log(`→ http://localhost:${port}`));
}
