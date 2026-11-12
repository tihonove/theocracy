// Склейки «ресурс | кадр эталона | разница» для человека: work/2-resources/refs/compare/<id>.png, и таблица для refs.md.
//   node stages/2-resources/src/refs/compare.ts [--md]
// Разница: серый — совпало, красный — не совпало, синеватый — не сравнивалось (прозрачно или закрыто другим).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readGameFile } from '../../out/loaders/src/node/gamedata.ts';
import { encodePng } from '../../out/loaders/src/node/png.ts';
import { readRefFrame, refsDir } from '../../out/loaders/src/node/refsdata.ts';
import { REFS, compareFrame, frameCoverage, refText } from '../../out/loaders/src/refs.ts';
import { crop, diffImage, hstack } from '../../out/loaders/src/screen.ts';

const out = join(refsDir(), 'compare');
mkdirSync(out, { recursive: true });
const rows: string[] = [];
for (const name of [...new Set(REFS.map(r => r.frame))]) {
  const frame = readRefFrame(name);
  const res = compareFrame(frame, REFS.filter(r => r.frame === name), readGameFile);
  for (const r of res) {
    const { spec, img } = r;
    const shown = { ...img, rgba: new Uint8Array(img.rgba) };
    for (let i = 0; i < img.width * img.height; i++) if (!r.mask(i % img.width, (i / img.width) | 0)) shown.rgba[i * 4 + 3] = 0;
    const scale = img.width * img.height < 20000 ? 3 : 1;
    const strip = hstack([img, crop(frame, spec.x, spec.y, img.width, img.height), diffImage(frame, img, spec.x, spec.y, r.mask)], 6);
    writeFileSync(join(out, `${spec.id}.png`), encodePng(strip, scale));
    const c = r.result;
    const what = spec.kind === 'text' ? `${spec.what}: «${refText(spec, readGameFile)}»` : spec.what;
    rows.push(`| \`${spec.id}\` | \`${spec.file}\` | ${spec.format} (${spec.subtype}) | \`${name}\` | ${spec.x},${spec.y} ${img.width}×${img.height} | ${what} | ${c.matched === c.total ? '✅' : '❌'} ${c.matched} из ${c.total}${r.occluded ? ` (закрыто другими: ${r.occluded})` : ''} |`);
    console.error(`${spec.id}: ${c.matched}/${c.total}${c.firstDiff ? ' первое расхождение ' + JSON.stringify(c.firstDiff) : ''}`);
  }
  const cov = frameCoverage(frame, res);
  console.error(`кадр ${name}: опорными записями покрыто ${cov.covered} из ${cov.total} пикселей, совпало ${cov.matched}`);
}
if (process.argv.includes('--md')) {
  console.log('| id | ресурс | формат | кадр | место, размер | что | совпало пикселей |');
  console.log('|---|---|---|---|---|---|---|');
  console.log(rows.join('\n'));
}
