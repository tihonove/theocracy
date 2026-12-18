// Этап 75: вырезать прямоугольник из PNG эталона (дата Realm 395,5–490,22) и склеить кадры столбиком, ×3 — чтобы прочесть дату глазами.
//   node stages/75-realm-speed/src/crop-png.ts out.png x y w h a.png b.png …
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync, inflateSync } from 'node:zlib';
function decode(path: string) {
  const b = readFileSync(path); let p = 8, w = 0, h = 0, ct = 0; const idat: Buffer[] = [];
  while (p < b.length) { const len = b.readUInt32BE(p), t = b.toString('ascii', p + 4, p + 8), d = b.subarray(p + 8, p + 8 + len);
    if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; } if (t === 'IDAT') idat.push(d); p += 12 + len; }
  const bpp = ct === 6 ? 4 : 3, raw = inflateSync(Buffer.concat(idat)), stride = w * bpp, out = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) { const f = raw[y * (stride + 1)], s = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) { const a = x >= bpp ? out[y * stride + x - bpp] : 0, u = y ? out[(y - 1) * stride + x] : 0, c = x >= bpp && y ? out[(y - 1) * stride + x - bpp] : 0;
      let v = s[x]; if (f === 1) v += a; else if (f === 2) v += u; else if (f === 3) v += (a + u) >> 1; else if (f === 4) { const q = a + u - c, pa = Math.abs(q - a), pb = Math.abs(q - u), pc = Math.abs(q - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? u : c; }
      out[y * stride + x] = v & 255; } }
  return { w, h, bpp, px: out };
}
const [o, xs, ys, ws, hs, ...files] = process.argv.slice(2); const [X, Y, W, H] = [xs, ys, ws, hs].map(Number), K = 3;
const OW = W * K, OH = H * K * files.length, img = Buffer.alloc(OH * (OW * 3 + 1));
files.forEach((f, i) => { const d = decode(f); for (let y = 0; y < H * K; y++) for (let x = 0; x < OW; x++) {
  const sx = X + Math.floor(x / K), sy = Y + Math.floor(y / K), so = (sy * d.w + sx) * d.bpp, oy = i * H * K + y, oo = oy * (OW * 3 + 1) + 1 + x * 3;
  img[oo] = d.px[so]; img[oo + 1] = d.px[so + 1]; img[oo + 2] = d.px[so + 2]; } });
const chunk = (t: string, d: Buffer) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td) >>> 0); return Buffer.concat([l, td, c]); };
function crc(b: Buffer) { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c; }
const ih = Buffer.alloc(13); ih.writeUInt32BE(OW, 0); ih.writeUInt32BE(OH, 4); ih[8] = 8; ih[9] = 2;
writeFileSync(o, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', deflateSync(img)), chunk('IEND', Buffer.alloc(0))]));
