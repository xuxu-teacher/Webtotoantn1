// Đọc và hiển thị PDF (pdf.js, nạp khi cần).
import { db } from './db';
import { asset } from './base';

declare const __OFFLINE_FILE__: boolean;
const OFFLINE_FILE = typeof __OFFLINE_FILE__ !== 'undefined' && __OFFLINE_FILE__;

declare const __PDF_WORKER_URL__: string;

type PdfJs = typeof import('pdfjs-dist');
type PDFDoc = import('pdfjs-dist').PDFDocumentProxy;

let lib: Promise<PdfJs> | null = null;
function pdfjs(): Promise<PdfJs> {
  if (!lib) {
    lib = (async () => {
      if (__OFFLINE_FILE__) {
        // file:// không chạy được Web Worker → chạy pdf.js ngay trên luồng chính
        const w = await import('pdfjs-dist/legacy/build/pdf.worker.mjs');
        (globalThis as unknown as { pdfjsWorker: unknown }).pdfjsWorker = w;
      }
      const m = await import('pdfjs-dist/legacy/build/pdf.mjs');
      if (!OFFLINE_FILE) m.GlobalWorkerOptions.workerSrc = asset(__PDF_WORKER_URL__);
      return m;
    })();
    lib.catch(() => { lib = null; });
  }
  return lib;
}

const docs = new Map<string, Promise<PDFDoc>>();

const tasks = new WeakMap<PDFDoc, { destroy: () => Promise<void> }>();

export async function openPdfData(data: ArrayBuffer): Promise<PDFDoc> {
  const m = await pdfjs();
  const task = m.getDocument(OFFLINE_FILE ? { data: new Uint8Array(data), useSystemFonts: true } : {
    data: new Uint8Array(data),
    cMapUrl: asset('pdfjs/cmaps/'),
    cMapPacked: true,
    standardFontDataUrl: asset('pdfjs/standard_fonts/'),
    wasmUrl: asset('pdfjs/wasm/'),
    iccUrl: asset('pdfjs/iccs/'),
  });
  const doc = await task.promise;
  tasks.set(doc, task);
  return doc;
}

/** Giải phóng tài liệu PDF đã mở (chỉ dùng cho tài liệu mở tạm) */
export function closePdf(doc: PDFDoc) { void tasks.get(doc)?.destroy().catch(() => {}); }

export function getPdf(blobId: string): Promise<PDFDoc> {
  let p = docs.get(blobId);
  if (!p) {
    p = (async () => {
      const rec = await db.blob(blobId);
      if (!rec) throw new Error('Không tìm thấy tệp PDF');
      return openPdfData(await rec.blob.arrayBuffer());
    })();
    docs.set(blobId, p);
    p.catch(() => docs.delete(blobId));
  }
  return p;
}

/** Kích thước các trang (đơn vị pt) */
export async function pdfPageSizes(doc: PDFDoc): Promise<{ w: number; h: number }[]> {
  const out: { w: number; h: number }[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const pg = await doc.getPage(i);
    const vp = pg.getViewport({ scale: 1 });
    out.push({ w: vp.width, h: vp.height });
  }
  return out;
}

// Bộ nhớ đệm ảnh trang PDF đã dựng: khoá = blob|trang|độ rộng điểm ảnh
const rendered = new Map<string, HTMLCanvasElement>();
const pending = new Map<string, Promise<HTMLCanvasElement>>();
const MAX_RENDERED = 24;

/** Dựng trang PDF thành canvas rộng pxWidth điểm ảnh (làm tròn bậc để dùng lại) */
export function renderPdfPage(blobId: string, pageNum: number, pxWidth: number): Promise<HTMLCanvasElement> {
  const bucket = Math.min(3600, Math.max(400, Math.ceil(pxWidth / 200) * 200));
  const key = `${blobId}|${pageNum}|${bucket}`;
  const hit = rendered.get(key);
  if (hit) { rendered.delete(key); rendered.set(key, hit); return Promise.resolve(hit); }
  let p = pending.get(key);
  if (p) return p;
  p = (async () => {
    const doc = await getPdf(blobId);
    const pg = await doc.getPage(pageNum);
    const vp0 = pg.getViewport({ scale: 1 });
    const vp = pg.getViewport({ scale: bucket / vp0.width });
    const c = document.createElement('canvas');
    c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    await pg.render({ canvasContext: ctx, viewport: vp, canvas: c } as Parameters<typeof pg.render>[0]).promise;
    rendered.set(key, c);
    while (rendered.size > MAX_RENDERED) rendered.delete(rendered.keys().next().value!);
    return c;
  })();
  pending.set(key, p);
  p.finally(() => pending.delete(key)).catch(() => {});
  return p;
}

/** Lấy ảnh đã dựng gần nhất (bất kỳ độ phân giải) để vẽ tạm trong lúc chờ */
export function bestRenderedPdf(blobId: string, pageNum: number): HTMLCanvasElement | null {
  let best: HTMLCanvasElement | null = null;
  for (const [k, c] of rendered) {
    if (k.startsWith(`${blobId}|${pageNum}|`) && (!best || c.width > best.width)) best = c;
  }
  return best;
}
