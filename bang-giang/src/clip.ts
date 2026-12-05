// Sao chép ảnh ra bộ nhớ tạm của hệ điều hành (dán thẳng vào Word, Zalo, PowerPoint…).
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crc32(b: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Ghi độ phân giải (pHYs) vào PNG để Word đặt đúng kích thước in. dpi = số điểm ảnh mỗi inch. */
export function pngSetDpi(png: Uint8Array, dpi: number): Uint8Array {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  if (png.length < 33 || sig.some((v, i) => png[i] !== v)) return png;
  const ppm = Math.round(dpi / 0.0254);
  const chunk = new Uint8Array(21);
  const dv = new DataView(chunk.buffer);
  dv.setUint32(0, 9);
  chunk.set([0x70, 0x48, 0x59, 0x73], 4); // "pHYs"
  dv.setUint32(8, ppm); dv.setUint32(12, ppm); chunk[16] = 1;
  dv.setUint32(17, crc32(chunk.subarray(4, 17)));
  // bỏ pHYs cũ (nếu có), chèn ngay sau IHDR (8 + 25 byte)
  const parts: Uint8Array[] = [png.subarray(0, 33), chunk];
  let p = 33;
  while (p + 8 <= png.length) {
    const len = new DataView(png.buffer, png.byteOffset + p, 4).getUint32(0);
    const type = String.fromCharCode(png[p + 4], png[p + 5], png[p + 6], png[p + 7]);
    const end = p + 12 + len;
    if (type !== 'pHYs') parts.push(png.subarray(p, end));
    p = end;
  }
  const out = new Uint8Array(parts.reduce((s, x) => s + x.length, 0));
  let o = 0; for (const x of parts) { out.set(x, o); o += x.length; }
  return out;
}

export function canvasToPng(c: HTMLCanvasElement, dpi = 192): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob(async (b) => {
    if (!b) { rej(new Error('Không tạo được ảnh')); return; }
    try { res(new Blob([pngSetDpi(new Uint8Array(await b.arrayBuffer()), dpi) as BlobPart], { type: 'image/png' })); } catch { res(b); }
  }, 'image/png'));
}

/** Kích thước ảnh vừa chép (để nhận ra khi dán ngược lại vào sổ) */
export let lastSysCopy: { w: number; h: number; at: number } | null = null;

/** Ghi ảnh PNG ra bộ nhớ tạm hệ thống. Phải gọi trong thao tác của người dùng (phím, nút). */
export async function copyPngToSystem(png: Promise<Blob>, size: { w: number; h: number }): Promise<boolean> {
  const CI = (window as unknown as { ClipboardItem?: typeof ClipboardItem }).ClipboardItem;
  if (!CI || !navigator.clipboard?.write) return false;
  try {
    // truyền Promise để Safari không mất quyền "thao tác người dùng" trong lúc vẽ ảnh
    await navigator.clipboard.write([new CI({ 'image/png': png })]);
    lastSysCopy = { ...size, at: Date.now() };
    return true;
  } catch {
    try { const b = await png; await navigator.clipboard.write([new CI({ 'image/png': b })]); lastSysCopy = { ...size, at: Date.now() }; return true; } catch { return false; }
  }
}
