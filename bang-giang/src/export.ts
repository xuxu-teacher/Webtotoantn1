// Xuất PDF / PNG và gửi sang ứng dụng khác (Zalo, Messenger…) qua Web Share.
import type { Page } from './types';
import { renderPage, imageReady } from './render';
import { renderPdfPage } from './pdf';

/** Chờ nền và ảnh của trang sẵn sàng rồi dựng ra canvas với tỉ lệ scale */
export async function renderPageToCanvas(page: Page, scale: number): Promise<HTMLCanvasElement> {
  const pxW = Math.round(page.width * scale);
  const waits: Promise<unknown>[] = [];
  if (page.background?.kind === 'pdf') waits.push(renderPdfPage(page.background.blobId, page.background.pageNum ?? 1, pxW));
  if (page.background?.kind === 'image') waits.push(imageReady(page.background.blobId));
  for (const it of page.items) if (it.type === 'image') waits.push(imageReady(it.blobId));
  await Promise.all(waits.map((w) => w.catch(() => {})));
  try { await document.fonts?.ready; } catch { /* bỏ qua */ }
  const c = document.createElement('canvas');
  c.width = pxW;
  c.height = Math.round(page.height * scale);
  const ctx = c.getContext('2d')!;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  renderPage(ctx, page, { pxWidth: pxW });
  return c;
}

function canvasBlob(c: HTMLCanvasElement, type: string, q?: number): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('toBlob'))), type, q));
}

export async function exportPng(page: Page, scale = 2.5): Promise<Blob> {
  return canvasBlob(await renderPageToCanvas(page, scale), 'image/png');
}

export async function exportPdf(pages: Page[], onProgress?: (i: number, n: number) => void, scale = 2): Promise<Blob> {
  const { PDFDocument } = await import('pdf-lib');
  const pdf = await PDFDocument.create();
  for (let i = 0; i < pages.length; i++) {
    onProgress?.(i, pages.length);
    const p = pages[i];
    const c = await renderPageToCanvas(p, scale);
    const jpg = await canvasBlob(c, 'image/jpeg', 0.86);
    c.width = c.height = 0; // giải phóng bộ nhớ sớm
    const img = await pdf.embedJpg(new Uint8Array(await jpg.arrayBuffer()));
    const wPt = p.width * 0.75, hPt = p.height * 0.75; // 96 dpi → 72 pt
    const pg = pdf.addPage([wPt, hPt]);
    pg.drawImage(img, { x: 0, y: 0, width: wPt, height: hPt });
  }
  onProgress?.(pages.length, pages.length);
  pdf.setProducer('Bảng viết đa năng');
  pdf.setCreator('Bảng viết đa năng – Trợ lý giáo viên THPT Số 1 Tư Nghĩa');
  const bytes = await pdf.save();
  return new Blob([bytes as BlobPart], { type: 'application/pdf' });
}

/** "1-3, 5" → [0,1,2,4] (chỉ số từ 0), bỏ trang ngoài phạm vi */
export function parseRange(s: string, n: number): number[] {
  const out = new Set<number>();
  for (const part of s.split(/[,;\s]+/).filter(Boolean)) {
    const m = /^(\d+)\s*-\s*(\d+)$/.exec(part);
    if (m) {
      let a = +m[1], b = +m[2];
      if (a > b) [a, b] = [b, a];
      for (let i = a; i <= b; i++) if (i >= 1 && i <= n) out.add(i - 1);
    } else if (/^\d+$/.test(part)) {
      const i = +part;
      if (i >= 1 && i <= n) out.add(i - 1);
    }
  }
  return [...out].sort((a, b) => a - b);
}

export function safeFileName(s: string): string {
  return (s.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Bang giang Toan').slice(0, 80);
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export function canShareFile(blob: Blob, name: string): boolean {
  try {
    const f = new File([blob], name, { type: blob.type });
    return !!navigator.canShare?.({ files: [f] });
  } catch { return false; }
}

export async function shareBlob(blob: Blob, name: string): Promise<boolean> {
  const f = new File([blob], name, { type: blob.type });
  try {
    await navigator.share({ files: [f], title: name });
    return true;
  } catch (e) {
    if ((e as DOMException)?.name === 'AbortError') return true;
    return false;
  }
}
