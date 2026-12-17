// Кусок кадра PNG крупно (для глаз): node --import ./register.mjs crop.ts in.png out.png x y w h k
import { readFileSync, writeFileSync } from 'node:fs';
import { decodePng } from '@loaders/node/pngread.ts';
import { createFrame } from '../../../port/src/view/index.ts';
import { framePng } from '../../../port/src/view/node/png.ts';
import { rgb565 } from '../../../port/src/view/frame.ts';
const [i, o, x0, y0, w, h, k] = process.argv.slice(2);
const im = decodePng(new Uint8Array(readFileSync(i!)));
const W = +w!, H = +h!, K = +k!;
const f = createFrame(W * K, H * K);
for (let y = 0; y < H * K; y++) for (let x = 0; x < W * K; x++) {
  const sx = +x0! + Math.floor(x / K), sy = +y0! + Math.floor(y / K), j = (sy * im.width + sx) * 4;
  f.px[y * f.width + x] = rgb565(im.rgba[j]!, im.rgba[j + 1]!, im.rgba[j + 2]!);
}
writeFileSync(o!, framePng(f));
