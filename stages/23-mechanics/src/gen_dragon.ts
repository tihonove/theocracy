// Рамки кадров анимаций дракона М6 → port/src/combat/dragon.gen.ts.
//
// Запуск (из корня репозитория): node --import ./stages/23-mechanics/src/register.mjs stages/23-mechanics/src/gen_dragon.ts
// Нужны файлы игры install/data/8/dragon/*.spn (основной каталог ~/workspace/theocracy). Что откуда (📖 out/dragon.md §1):
//   • FUN_08179fb0 (статический инициализатор cDragonBall.c) грузит 20 анимаций cDragon в массив @0x86448a0 шагом 0x5c:
//     индекс = состояние·4 + направление (состояния show, fly, attack, hide, die; направления left, right, up, down),
//     затем splash.spn (@0x8644820, cDragonSplash) и ball.spn (@0x86447c0, cDragonBall);
//   • число кадров анимации = cAnimBitmap +0x38 (SPN: n), рамка кадра k = +0x40 [k] = {x, y, w, h} — как отдаёт parseSprite
//     загрузчика этапа 2 (тот же разбор, что gen_sprites.ts этапа 9).
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseSprite } from '../../2-resources/out/loaders/src/formats/sprite.ts';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const MAIN = '/home/vscode/workspace/theocracy';
const DIR = join(MAIN, 'install/data/8/dragon');
const OUT = join(REPO, 'port/src/combat/dragon.gen.ts');

const STATES = ['show', 'fly', 'attack', 'hide', 'die'];
const DIRS = ['left', 'right', 'up', 'down'];
const rect = (f: string): string => {
  const sp = parseSprite(new Uint8Array(readFileSync(join(DIR, f))));
  return `[${sp.frames.map(x => `[${x.x},${x.y},${x.width},${x.height}]`).join(',')}]`;
};
const rows: string[] = [];
for (const st of STATES) {
  const r = DIRS.map(d => `    ${rect(`${st}_${d}.spn`)}, // ${st}_${d}`);
  rows.push(`  [ // ${st}\n${r.join('\n')}\n  ],`);
}

const out = `// СГЕНЕРИРОВАНО stages/23-mechanics/src/gen_dragon.ts из install/data/8/dragon/*.spn (загрузчик этапа 2). Не править руками.
// Рамки кадров [x, y, w, h] (cAnimBitmap +0x40); число кадров — длина массива (+0x38) 📖 ✅ (файлы). Порядок — FUN_08179fb0.

type Rects = readonly (readonly [number, number, number, number])[];
/** Анимации cDragon [состояние 0 show … 4 die][направление 0 left, 1 right, 2 up, 3 down] (@0x86448a0 + dir·0x5c + st·0x170). */
export const DRAGON_ANIMS: readonly (readonly Rects[])[] = [
${rows.join('\n')}
];
/** Файлы анимаций cDragon в том же порядке. */
export const DRAGON_FILES: readonly (readonly string[])[] = ${JSON.stringify(STATES.map(s => DIRS.map(d => `data/8/dragon/${s}_${d}.spn`)))};
/** cDragonBall — ball.spn (@0x86447c0). */
export const DRAGON_BALL: Rects = ${rect('ball.spn')};
/** cDragonSplash — splash.spn (@0x8644820). */
export const DRAGON_SPLASH: Rects = ${rect('splash.spn')};
export const DRAGON_BALL_FILE = 'data/8/dragon/ball.spn';
export const DRAGON_SPLASH_FILE = 'data/8/dragon/splash.spn';
`;
writeFileSync(OUT, out);
console.log(`${OUT}: ${STATES.length * DIRS.length} анимаций + ball, splash`);
