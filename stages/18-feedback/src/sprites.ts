// Кадры спрайтов людей для сверки положения на записи (этап 18): .spn → JSON {кадр: {x, y, w, h, px: 565 | -1}}.
// Разбор .spn — загрузчик этапа 2 (stages/2-resources/out/loaders); палитра — палитра племени (0 — игрок), 565 как в frame.ts.
//   node stages/18-feedback/src/sprites.ts <выход.json> data/mananim/spy_walk.spn …
import { readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { parseSprite } from '../../2-resources/out/loaders/src/formats/sprite.ts';

const game = process.env.THEO_GAME_DIR ?? join(homedir(), 'workspace/theocracy/work/0-oracle/chroot/usr/games/theocracy_base');
const tribe = Number(process.env.TRIBE ?? 0);
const [out, ...files] = process.argv.slice(2);
const res: Record<string, unknown> = {};
for (const f of files) {
  const s = parseSprite(new Uint8Array(readFileSync(join(game, f))));
  const pal = s.palettes[Math.min(tribe, 7)] ?? s.palettes[0];
  const c = (k: number) => ((pal[k * 3] >> 3) << 11) | ((pal[k * 3 + 1] >> 2) << 5) | (pal[k * 3 + 2] >> 3);
  res[f] = s.frames.map(fr => ({ x: fr.x, y: fr.y, w: fr.width, h: fr.height, px: Array.from(fr.pixels, k => (k ? c(k) : -1)) }));
}
writeFileSync(out, JSON.stringify(res));
console.log(out, files.length);
