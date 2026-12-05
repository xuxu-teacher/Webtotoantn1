import { test } from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { pngSetDpi } from '../src/clip';

const chunk = (type: string, data: Buffer) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(td));
  return Buffer.concat([len, td, crc]);
};
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(1, 0); ihdr.writeUInt32BE(1, 4); ihdr[8] = 8; ihdr[9] = 2;
const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('pHYs', Buffer.alloc(9)), chunk('IDAT', zlib.deflateSync(Buffer.from([0, 255, 0, 0]))), chunk('IEND', Buffer.alloc(0))]);

test('PNG: ghi độ phân giải pHYs, CRC đúng, bỏ pHYs cũ', () => {
  const out = Buffer.from(pngSetDpi(new Uint8Array(png), 192));
  const chunks: { type: string; data: Buffer; ok: boolean }[] = [];
  for (let p = 8; p < out.length;) {
    const len = out.readUInt32BE(p), type = out.toString('ascii', p + 4, p + 8), data = out.subarray(p + 8, p + 8 + len);
    chunks.push({ type, data, ok: out.readUInt32BE(p + 8 + len) === zlib.crc32(out.subarray(p + 4, p + 8 + len)) });
    p += 12 + len;
  }
  assert.deepEqual(chunks.map((c) => c.type), ['IHDR', 'pHYs', 'IDAT', 'IEND']);
  assert.ok(chunks.every((c) => c.ok));
  const ph = chunks[1].data;
  assert.equal(ph.readUInt32BE(0), Math.round(192 / 0.0254));
  assert.equal(ph[8], 1);
});
