// Этап 74: увеличенные вырезки кадров рядом (эталон | порт | порт «до правки») — глазами.
//   node --import ./register.mjs crop.ts каталог x y w h выход.png имя1.png имя2.png …
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import { encodePng } from '@loaders/node/png.ts';
const [dir, xs, ys, ws, hs, outp, ...names] = process.argv.slice(2);
const [x0, y0, w, h] = [xs, ys, ws, hs].map(Number) as [number, number, number, number];
const imgs = names.map(n => decodePng(new Uint8Array(readFileSync(join(dir!, n)))));
const W = (w + 4) * imgs.length, rgba = new Uint8Array(W * h * 4);
imgs.forEach((im, k) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 4; c++) rgba[((y * W) + k * (w + 4) + x) * 4 + c] = im.rgba[(((y0 + y) * im.width) + x0 + x) * 4 + c]!; });
writeFileSync(outp!, encodePng({ width: W, height: h, rgba } as never, 4));
