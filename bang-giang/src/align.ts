// Căn dòng: chữ viết tay bị xiêu lên xuống → dời từng chữ về cùng một đường chân chữ
// (bắt vào dòng kẻ của giấy nếu có).
import type { Stroke } from './types';

export interface RuleInfo { spacing: number; offset: number }

interface SB { s: Stroke; x0: number; x1: number; y0: number; y1: number; cy: number; small: boolean }

function quantile(sorted: number[], q: number) {
  if (!sorted.length) return 0;
  const i = (sorted.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
}
const median = (a: number[]) => quantile(a.slice().sort((x, y) => x - y), 0.5);

/** Trả về độ dời dọc cho từng nét (theo id). Nét không cần dời thì không có trong map. */
export function computeLineAlign(strokes: Stroke[], rule: RuleInfo | null): Map<string, number> {
  const out = new Map<string, number>();
  const ink = strokes.filter((s) => s.tool !== 'highlighter' && !s.geom && s.points.length > 0);
  if (!ink.length) return out;
  const boxes: SB[] = ink.map((s) => {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of s.points) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    return { s, x0, x1, y0, y1, cy: (y0 + y1) / 2, small: false };
  });
  const heights = boxes.map((b) => b.y1 - b.y0).filter((h) => h > 2);
  const H = rule ? rule.spacing : Math.max(12, median(heights) * 1.7 || 24);
  for (const b of boxes) b.small = b.y1 - b.y0 < H * 0.3 && b.x1 - b.x0 < H * 0.6;

  // 1) gom nét lớn thành dòng chữ, đi từ trái sang phải để bám theo độ xiêu
  type Line = { items: SB[]; right: number; lastCy: number };
  const lines: Line[] = [];
  const big = boxes.filter((b) => !b.small).sort((a, b) => a.x0 - b.x0);
  for (const b of big) {
    let best: Line | null = null, bestD = Infinity;
    for (const L of lines) {
      const dy = Math.abs(L.lastCy - b.cy);
      const gap = b.x0 - L.right;
      if (dy < H * 0.5 && gap < H * 6 && dy < bestD) { best = L; bestD = dy; }
    }
    if (best) { best.items.push(b); best.right = Math.max(best.right, b.x1); best.lastCy = best.lastCy * 0.4 + b.cy * 0.6; }
    else lines.push({ items: [b], right: b.x1, lastCy: b.cy });
  }
  // 2) dấu thanh, dấu chấm: gắn vào nét lớn gần nhất bên dưới/bên trên có cùng khoảng x
  const smallOwner = new Map<SB, SB>();
  for (const b of boxes.filter((x) => x.small)) {
    let owner: SB | null = null, bestD = Infinity;
    for (const L of lines) for (const c of L.items) {
      const xo = Math.min(b.x1, c.x1 + H * 0.3) - Math.max(b.x0, c.x0 - H * 0.3);
      if (xo < 0) continue;
      const d = b.cy < c.y0 ? c.y0 - b.cy : b.cy > c.y1 ? b.cy - c.y1 : 0;
      if (d < H * 0.9 && d < bestD) { bestD = d; owner = c; }
    }
    if (owner) smallOwner.set(b, owner);
  }

  for (const L of lines) {
    // 3) tách chữ theo khoảng trống ngang
    const items = L.items.sort((a, b) => a.x0 - b.x0);
    const words: SB[][] = [];
    let cur: SB[] = [], right = -Infinity;
    for (const b of items) {
      if (cur.length && b.x0 - right > H * 0.32) { words.push(cur); cur = []; right = -Infinity; }
      cur.push(b); right = Math.max(right, b.x1);
    }
    if (cur.length) words.push(cur);

    const baselines = words.map((w) => {
      const ys: number[] = [];
      for (const b of w) for (const p of b.s.points) ys.push(p[1]);
      ys.sort((a, b) => a - b);
      const p15 = quantile(ys, 0.15), p85 = quantile(ys, 0.85);
      return p85 + 0.1 * (p85 - p15);
    });
    let target = median(baselines);
    if (rule) target = rule.offset + Math.round((target - rule.offset) / rule.spacing) * rule.spacing;

    words.forEach((w, i) => {
      let dy = target - baselines[i];
      const lim = H * 0.75;
      if (dy > lim) dy = lim; else if (dy < -lim) dy = -lim;
      if (Math.abs(dy) < 0.25) return;
      for (const b of w) out.set(b.s.id, dy);
    });
  }
  for (const [b, owner] of smallOwner) {
    const dy = out.get(owner.s.id);
    if (dy !== undefined) out.set(b.s.id, dy);
  }
  return out;
}
