// Vẽ một trang: giấy, nền PDF/ảnh, bút dạ quang (lớp dưới), mực, chữ, ảnh.
import type { Page, TextItem, ImageItem, Item } from './types';
import { drawPaper } from './paper';
import { drawStroke } from './stroke';
import { drawGeo } from './geo/render';
import { db } from './db';
import { renderPdfPage, bestRenderedPdf } from './pdf';
import { setTextLayouter, layoutTextItem, itemBounds, rectsOverlap, type Rect } from './util';

export interface FontDef { family: string; vi: string; en: string; fallback: string }
export const FONTS: FontDef[] = [
  { family: 'Patrick Hand', vi: 'Viết tay', en: 'Handwriting', fallback: '"Segoe Print", "Comic Sans MS", cursive' },
  { family: 'Itim', vi: 'Viết tay tròn', en: 'Round hand', fallback: '"Comic Sans MS", cursive' },
  { family: 'Dancing Script', vi: 'Chữ nghiêng', en: 'Script', fallback: '"Segoe Script", cursive' },
  { family: 'Be Vietnam Pro', vi: 'Không chân', en: 'Sans', fallback: '"Segoe UI", Roboto, Arial, sans-serif' },
  { family: 'Noto Serif', vi: 'Có chân', en: 'Serif', fallback: '"Times New Roman", "Noto Serif", serif' },
  { family: 'Times New Roman', vi: 'Times New Roman', en: 'Times New Roman', fallback: '"Noto Serif", serif' },
];

export function fontCss(t: Pick<TextItem, 'font' | 'fontSize' | 'bold' | 'italic'>): string {
  const f = FONTS.find((x) => x.family === t.font) ?? FONTS[0];
  return `${t.italic ? 'italic ' : ''}${t.bold ? '700 ' : '400 '}${t.fontSize}px "${f.family}", ${f.fallback}`;
}

// ---------- Dàn dòng chữ ----------
let measureCtx: CanvasRenderingContext2D | null = null;
function mctx() {
  if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d')!;
  return measureCtx;
}
export const LINE_H = 1.35;

function layout(t: TextItem) {
  const ctx = mctx();
  ctx.font = fontCss(t);
  const maxW = Math.max(10, t.w - 4);
  const lines: string[] = [];
  for (const para of t.text.split('\n')) {
    if (!para) { lines.push(''); continue; }
    const words = para.split(/(\s+)/);
    let cur = '';
    for (const w of words) {
      const test = cur + w;
      if (ctx.measureText(test).width <= maxW || !cur) {
        if (ctx.measureText(test).width > maxW && !cur) {
          // từ dài hơn khung: cắt theo ký tự
          let piece = '';
          for (const ch of w) {
            if (ctx.measureText(piece + ch).width > maxW && piece) { lines.push(piece); piece = ''; }
            piece += ch;
          }
          cur = piece;
        } else cur = test;
      } else {
        lines.push(cur.trimEnd());
        cur = w.trimStart();
      }
    }
    lines.push(cur);
  }
  const lineH = t.fontSize * LINE_H;
  return { lines, h: Math.max(1, lines.length) * lineH + 4, lineH };
}
setTextLayouter(layout);

export function drawText(ctx: CanvasRenderingContext2D, t: TextItem) {
  const L = layoutTextItem(t);
  ctx.save();
  if (t.crop) {
    const c = t.crop;
    ctx.beginPath();
    ctx.rect(t.x + c.l, t.y + c.t, t.w - c.l - c.r, L.h - c.t - c.b);
    ctx.clip();
  }
  ctx.font = fontCss(t);
  ctx.fillStyle = t.color;
  ctx.textBaseline = 'alphabetic';
  const asc = t.fontSize * 0.95;
  L.lines.forEach((ln, i) => ctx.fillText(ln, t.x + 2, t.y + 2 + i * L.lineH + asc + (L.lineH - t.fontSize) / 2));
  ctx.restore();
}

// ---------- Ảnh ----------
type ImgEntry = { img: ImageBitmap | HTMLImageElement | null; promise: Promise<void>; failed?: boolean };
const images = new Map<string, ImgEntry>();
const imageListeners = new Set<(blobId: string) => void>();
export function onImageLoaded(f: (blobId: string) => void) { imageListeners.add(f); return () => imageListeners.delete(f); }

export function getImage(blobId: string): ImageBitmap | HTMLImageElement | null {
  let e = images.get(blobId);
  if (!e) {
    const entry: ImgEntry = { img: null, promise: Promise.resolve() };
    entry.promise = (async () => {
      try {
        const rec = await db.blob(blobId);
        if (!rec) throw new Error('missing');
        entry.img = await loadBitmap(rec.blob);
      } catch { entry.failed = true; }
      imageListeners.forEach((f) => f(blobId));
    })();
    images.set(blobId, entry);
    e = entry;
  }
  return e.img;
}
export function imageReady(blobId: string): Promise<void> {
  getImage(blobId);
  return images.get(blobId)!.promise;
}
export function putImageCache(blobId: string, img: ImageBitmap | HTMLImageElement) {
  images.set(blobId, { img, promise: Promise.resolve() });
}

export async function loadBitmap(blob: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if ('createImageBitmap' in window) {
    try { return await createImageBitmap(blob); } catch { /* thử cách khác */ }
  }
  const url = URL.createObjectURL(blob);
  try {
    const im = new Image();
    im.src = url;
    await im.decode();
    return im;
  } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}

export function drawImageItem(ctx: CanvasRenderingContext2D, im: ImageItem) {
  const img = getImage(im.blobId);
  ctx.save();
  ctx.translate(im.x + im.w / 2, im.y + im.h / 2);
  ctx.rotate((im.rotation * Math.PI) / 180);
  const c = im.crop ?? { l: 0, t: 0, r: 0, b: 0 };
  if (img) {
    const iw = img.width, ih = img.height;
    const sx = c.l * iw, sy = c.t * ih, sw = Math.max(1, iw * (1 - c.l - c.r)), sh = Math.max(1, ih * (1 - c.t - c.b));
    ctx.drawImage(img, sx, sy, sw, sh, -im.w / 2, -im.h / 2, im.w, im.h);
  } else {
    ctx.fillStyle = 'rgba(120,130,150,0.15)';
    ctx.fillRect(-im.w / 2, -im.h / 2, im.w, im.h);
  }
  ctx.restore();
}

// ---------- Nền trang ----------
const bgListeners = new Set<() => void>();
export function onBackgroundLoaded(f: () => void) { bgListeners.add(f); return () => bgListeners.delete(f); }

/**
 * Vẽ nền PDF/ảnh. pxWidth: độ rộng điểm ảnh thực tế cần (để chọn độ nét).
 * Trả về false nếu đang tải (sẽ báo qua onBackgroundLoaded).
 */
export function drawBackground(ctx: CanvasRenderingContext2D, page: Page, pxWidth: number): boolean {
  const bg = page.background;
  if (!bg) return true;
  if (bg.kind === 'image') {
    const img = getImage(bg.blobId);
    if (img) { ctx.drawImage(img, 0, 0, page.width, page.height); return true; }
    imageReady(bg.blobId).then(() => bgListeners.forEach((f) => f()));
    return false;
  }
  const pn = bg.pageNum ?? 1;
  const best = bestRenderedPdf(bg.blobId, pn);
  if (best) ctx.drawImage(best, 0, 0, page.width, page.height);
  const need = Math.ceil(pxWidth);
  if (!best || best.width < Math.min(3600, need * 0.95)) {
    renderPdfPage(bg.blobId, pn, need).then(() => bgListeners.forEach((f) => f())).catch((e) => console.warn('PDF', e));
    return !!best;
  }
  return true;
}

export interface RenderOpts {
  /** vùng cần vẽ (toạ độ trang); mặc định cả trang */
  clip?: Rect;
  /** độ rộng điểm ảnh của trang khi vẽ (để chọn độ nét nền PDF) */
  pxWidth: number;
  /** id các đối tượng ẩn (đang kéo/sửa) */
  hidden?: Set<string>;
}

export function drawItem(ctx: CanvasRenderingContext2D, it: Item, page?: { width: number; height: number }) {
  if (it.type === 'stroke') drawStroke(ctx, it);
  else if (it.type === 'text') drawText(ctx, it);
  else if (it.type === 'geo') drawGeo(ctx, it, { pageW: page?.width ?? 794, pageH: page?.height ?? 1123 });
  else drawImageItem(ctx, it);
}

/** Vẽ toàn bộ trang lên ctx đã được biến đổi về toạ độ trang */
export function renderPage(ctx: CanvasRenderingContext2D, page: Page, o: RenderOpts) {
  const clip = o.clip ?? { x: 0, y: 0, w: page.width, h: page.height };
  ctx.save();
  ctx.beginPath();
  ctx.rect(clip.x, clip.y, clip.w, clip.h);
  ctx.clip();
  drawPaper(ctx, page, clip.y, clip.y + clip.h);
  drawBackground(ctx, page, o.pxWidth);
  const vis = (it: Item) => !o.hidden?.has(it.id) && (!o.clip || rectsOverlap(itemBounds(it), clip));
  for (const it of page.items) if (it.type === 'stroke' && it.tool === 'highlighter' && vis(it)) drawStroke(ctx, it);
  for (const it of page.items) {
    if (it.type === 'stroke' && it.tool === 'highlighter') continue;
    if (vis(it)) drawItem(ctx, it, page);
  }
  ctx.restore();
}
