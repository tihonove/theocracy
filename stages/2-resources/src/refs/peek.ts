// Посмотреть картинку mhwanh: индексы углов, частые индексы, цвета палитры. node peek.ts data/…raw
import { readGameFile } from '../../out/loaders/src/node/gamedata.ts';
import { parseMhwanh } from '../../out/loaders/src/formats/mhwanh.ts';
const m = parseMhwanh(readGameFile(process.argv[2]));
const cnt = new Map<number, number>(); for (const p of m.pixels) cnt.set(p, (cnt.get(p) ?? 0) + 1);
const col = (i: number) => `${i}=(${m.palette[i * 3]},${m.palette[i * 3 + 1]},${m.palette[i * 3 + 2]})`;
console.log(`${m.width}×${m.height}`, 'углы', [0, m.width - 1, (m.height - 1) * m.width, m.pixels.length - 1].map(i => col(m.pixels[i])).join(' '));
console.log('частые', [...cnt].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([i, n]) => `${col(i)}×${n}`).join(' '));
