// Các loại giấy: trắng, kẻ ngang, ô ly (vở 4 ô ly), ô vuông, chấm.
import type { PaperKind, PaperSpec, Page } from './types';
import type { RuleInfo } from './align';

export const PAGE_W = 794;   // A4 ở 96 dpi
export const PAGE_H = 1123;
export const PAGE_GAP = 28;

export const PAPER_COLORS: { id: string; color: string; vi: string; en: string }[] = [
  { id: 'white', color: '#ffffff', vi: 'Trắng', en: 'White' },
  { id: 'cream', color: '#fbf6e6', vi: 'Kem', en: 'Cream' },
  { id: 'board', color: '#1f3d2f', vi: 'Bảng xanh', en: 'Chalkboard' },
  { id: 'dark', color: '#1c1f26', vi: 'Nền tối', en: 'Dark' },
];

export const DEFAULT_SPACING: Record<PaperKind, number> = { blank: 32, lined: 34, oly: 32, grid: 22, dot: 22 };

export function defaultPaper(kind: PaperKind = 'oly', bg = '#ffffff'): PaperSpec {
  return { kind, bg, spacing: DEFAULT_SPACING[kind], margin: kind === 'lined' };
}

export function isDarkColor(c: string): boolean {
  const m = /^#?([0-9a-f]{6})$/i.exec(c.trim());
  if (!m) return false;
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b < 110;
}

const TOP = 72; // lề trên của dòng kẻ đầu

/** Thông tin dòng kẻ để căn dòng (null nếu giấy trắng) */
export function ruleInfo(page: Page): RuleInfo | null {
  const p = page.paper;
  if (page.background) return null;
  switch (p.kind) {
    case 'lined': return { spacing: p.spacing, offset: TOP };
    case 'oly': return { spacing: p.spacing, offset: TOP };
    case 'grid': case 'dot': return { spacing: p.spacing, offset: 0 };
    default: return null;
  }
}

/** Vẽ giấy lên ctx (toạ độ trang). Chỉ vẽ vùng clip (y0..y1) để nhanh khi vẽ lại một phần. */
export function drawPaper(ctx: CanvasRenderingContext2D, page: Page, y0 = 0, y1 = page.height) {
  const p = page.paper;
  const W = page.width, H = page.height;
  ctx.fillStyle = p.bg || '#fff';
  ctx.fillRect(0, Math.max(0, y0), W, Math.min(H, y1) - Math.max(0, y0));
  if (page.background) return;
  const dark = isDarkColor(p.bg);
  const s = p.spacing;
  ctx.save();
  if (p.kind === 'lined') {
    ctx.strokeStyle = dark ? 'rgba(170,200,255,0.35)' : '#b9cbe6';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    for (let y = TOP; y < H - 10; y += s) {
      if (y < y0 - 2 || y > y1 + 2) continue;
      ctx.moveTo(0, y); ctx.lineTo(W, y);
    }
    ctx.stroke();
    if (p.margin) {
      ctx.strokeStyle = dark ? 'rgba(255,140,140,0.5)' : '#eaa1a1';
      ctx.beginPath(); ctx.moveTo(84, Math.max(0, y0)); ctx.lineTo(84, Math.min(H, y1)); ctx.stroke();
    }
  } else if (p.kind === 'oly') {
    // vở 4 ô ly: dòng mảnh mỗi s/4, dòng đậm mỗi s, đường dọc mỗi s
    const small = s / 4;
    const thin = dark ? 'rgba(200,180,255,0.22)' : '#d9cdee';
    const bold = dark ? 'rgba(210,190,255,0.5)' : '#a58fd0';
    ctx.lineWidth = 0.7;
    ctx.strokeStyle = thin;
    ctx.beginPath();
    let i = 0;
    for (let y = TOP; y < H - 20; y += small, i++) {
      if (i % 4 === 0 || y < y0 - 2 || y > y1 + 2) continue;
      ctx.moveTo(0, y); ctx.lineTo(W, y);
    }
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.strokeStyle = bold;
    ctx.beginPath();
    for (let y = TOP; y < H - 20; y += s) {
      if (y < y0 - 2 || y > y1 + 2) continue;
      ctx.moveTo(0, y); ctx.lineTo(W, y);
    }
    const yy0 = Math.max(TOP, y0), yy1 = Math.min(TOP + Math.floor((H - 20 - TOP) / small) * small, y1);
    if (yy1 > yy0) for (let x = 60; x < W; x += s) { ctx.moveTo(x, yy0); ctx.lineTo(x, yy1); }
    ctx.stroke();
    ctx.strokeStyle = dark ? 'rgba(255,140,140,0.55)' : '#e59a9a';
    ctx.beginPath(); ctx.moveTo(60, Math.max(0, y0)); ctx.lineTo(60, Math.min(H, y1)); ctx.stroke();
  } else if (p.kind === 'grid') {
    ctx.strokeStyle = dark ? 'rgba(255,255,255,0.14)' : '#dde3ea';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    for (let y = 0; y <= H; y += s) { if (y < y0 - 2 || y > y1 + 2) continue; ctx.moveTo(0, y); ctx.lineTo(W, y); }
    for (let x = 0; x <= W; x += s) { ctx.moveTo(x, Math.max(0, y0)); ctx.lineTo(x, Math.min(H, y1)); }
    ctx.stroke();
  } else if (p.kind === 'dot') {
    ctx.fillStyle = dark ? 'rgba(255,255,255,0.32)' : '#b8c0cc';
    ctx.beginPath();
    for (let y = s; y < H; y += s) {
      if (y < y0 - 2 || y > y1 + 2) continue;
      for (let x = s; x < W; x += s) { ctx.moveTo(x + 1.2, y); ctx.arc(x, y, 1.2, 0, Math.PI * 2); }
    }
    ctx.fill();
  }
  ctx.restore();
}
