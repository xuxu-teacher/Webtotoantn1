// Chèn khoảng trống giữa trang: nội dung phía dưới bị đẩy xuống, phần tràn chuyển sang trang sau
// (tự tạo trang mới nếu cần; không đẩy nội dung lên trang có nền PDF/ảnh).
import type { Page, Item } from './types';
import { itemBounds, translateItem, uid } from './util';

const TOP_PAD = 40;
const BOTTOM_PAD = 6;

export function insertSpace(pages: Page[], idx: number, y: number, d: number): Page[] {
  if (d <= 0 || idx < 0 || idx >= pages.length) return pages;
  const out = pages.slice();
  pushDown(out, idx, y, d, 0);
  return out;
}

function pushDown(pages: Page[], idx: number, y: number, d: number, depth: number) {
  const page = pages[idx];
  const stay: Item[] = [];
  const overflow: Item[] = [];
  for (const it of page.items) {
    const b = itemBounds(it);
    if (b.y + 0.01 < y) { stay.push(it); continue; }
    const moved = translateItem(it, 0, d);
    if (b.y + d + b.h > page.height - BOTTOM_PAD && depth < 200) overflow.push(moved);
    else stay.push(moved);
  }
  if (!overflow.length) { pages[idx] = { ...page, items: stay }; return; }

  // trang nhận phần tràn
  let next = idx + 1;
  if (next >= pages.length || pages[next].background) {
    const blank: Page = { id: uid(), width: page.width, height: page.height, paper: page.paper, items: [] };
    pages.splice(next, 0, blank);
  }
  let cutoff = Infinity;
  for (const it of overflow) cutoff = Math.min(cutoff, itemBounds(it).y);
  const shift = -cutoff + TOP_PAD;
  const placed = overflow.map((it) => translateItem(it, 0, shift));
  let extent = 0;
  for (const it of placed) { const b = itemBounds(it); extent = Math.max(extent, b.y + b.h); }
  // dọn chỗ trên trang sau (dây chuyền nếu trang sau cũng đầy)
  if (pages[next].items.length) pushDown(pages, next, 0, extent + 8, depth + 1);
  pages[idx] = { ...page, items: stay };
  pages[next] = { ...pages[next], items: [...placed, ...pages[next].items] };
}
