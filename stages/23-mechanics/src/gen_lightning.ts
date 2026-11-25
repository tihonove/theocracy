// Рамки кадров молнии cLightningUFO → port/src/combat/lightning.gen.ts.
//
// Запуск (из корня репозитория): node --import ./stages/23-mechanics/src/register.mjs stages/23-mechanics/src/gen_lightning.ts
// Нужен файл игры install/data/spell/light.sp0 (основной каталог ~/workspace/theocracy). Что откуда (📖 out/lightning.md §1):
//   • FUN_0820e3a0 (статический инициализатор cLightningUFO.c): cData_AnimBitmap(@0x865f2c0, "data/spell/light.sp0", 1);
//   • число кадров = cAnimBitmap +0x38 (@0x865f2f8 — граница шага cLightningUFO::vslot2 0x820e260), рамка кадра k =
//     +0x40 [k] = {x, y, w, h} (@0x865f300 — cLightningUFO::vslot3 0x820de60) — как отдаёт parseSprite загрузчика этапа 2.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseSprite } from '../../2-resources/out/loaders/src/formats/sprite.ts';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const MAIN = '/home/vscode/workspace/theocracy';
const FILE = 'data/spell/light.sp0';
const OUT = join(REPO, 'port/src/combat/lightning.gen.ts');

const sp = parseSprite(new Uint8Array(readFileSync(join(MAIN, 'install', FILE))));
const rects = `[${sp.frames.map(x => `[${x.x},${x.y},${x.width},${x.height}]`).join(',')}]`;
const out = `// СГЕНЕРИРОВАНО stages/23-mechanics/src/gen_lightning.ts из install/${FILE} (загрузчик этапа 2). Не править руками.
// Рамки кадров [x, y, w, h] (cAnimBitmap +0x40 @0x865f300); число кадров — длина массива (+0x38 @0x865f2f8) 📖 ✅ (файл).

/** Анимация cLightningUFO (FUN_0820e3a0: cData_AnimBitmap @0x865f2c0). */
export const LIGHTNING_RECTS: readonly (readonly [number, number, number, number])[] = ${rects};
export const LIGHTNING_FILE = '${FILE}';
`;
writeFileSync(OUT, out);
console.log(`${OUT}: ${sp.frames.length} кадров`);
