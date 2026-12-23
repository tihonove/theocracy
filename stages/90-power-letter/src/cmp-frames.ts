// Сравнение кадров набора: node --import ./register.mjs cmp-frames.ts <набор> <эталонный кадр> [кадр…] — число и рамка отличий.
import { readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { decodePng } from '@loaders/node/pngread.ts';
const [set, base, ...rest] = process.argv.slice(2);
const dir = `${homedir()}/workspace/theocracy/work/90-power-letter/frames/`;
const png = (n: string) => decodePng(new Uint8Array(readFileSync(`${dir}${n.includes('/') ? n : `${set}/${n}`}.png`)));
const a = png(base);
for (const n of rest.length ? rest : readdirSync(dir + set).filter(f => f.endsWith('.png')).map(f => f.slice(0, -4))) {
  const b = png(n);
  let k = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  for (let i = 0; i < a.rgba.length; i += 4) if (a.rgba[i] !== b.rgba[i] || a.rgba[i + 1] !== b.rgba[i + 1] || a.rgba[i + 2] !== b.rgba[i + 2]) {
    const p = i / 4, x = p % a.width, y = (p - x) / a.width;
    k++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  console.log(`${base} ↔ ${n}: ${k ? `${k} пикс, x ${x0}…${x1}, y ${y0}…${y1}` : 'совпали'}`);
}
