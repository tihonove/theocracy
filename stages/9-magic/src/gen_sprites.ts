// Рамки кадров анимаций заклинаний → port/src/magic/sprites.gen.ts.
//
// Запуск (из корня репозитория): node --import ./stages/8-combat/src/register.mjs stages/9-magic/src/gen_sprites.ts
// (или просто node …, если загрузчик этапа 2 импортируется без алиасов). Нужны файлы игры install/data/spell/*.sp0 и
// *.spn (основной каталог ~/workspace/theocracy). Что откуда (📖 mechanics.md §1.9, §7.1 «Рамка кадра»):
//   • animFrames (cSpell +0x3d4) = cAnimBitmap +0x38 = число кадров файла (SPR\0: a·b; SPN: n);
//   • рамка кадра k (cAnimBitmap +0x40) = {x, y, w, h}: SPR\0 без флага 2 — {−hotX, −hotY, w, h} (LastChance_SPR0::MakeAnimBitmap),
//     так и отдаёт parseSprite загрузчика этапа 2 (frames[k].x/.y/.width/.height).
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseSprite } from '../../2-resources/out/loaders/src/formats/sprite.ts';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const MAIN = '/home/vscode/workspace/theocracy';
const DIR = join(MAIN, 'install/data/spell');
const OUT = join(REPO, 'port/src/magic/sprites.gen.ts');

const rows: string[] = [];
for (const f of readdirSync(DIR).filter(f => /\.(sp0|spn)$/.test(f)).sort()) {
  const sp = parseSprite(new Uint8Array(readFileSync(join(DIR, f))));
  const name = f.replace(/\.(sp0|spn)$/, '');
  const fr = sp.frames.map(x => `[${x.x},${x.y},${x.width},${x.height}]`).join(',');
  rows.push(`  ${name}: [${fr}], // ${sp.frames.length} кадров`);
}

const out = `// СГЕНЕРИРОВАНО stages/9-magic/src/gen_sprites.ts из install/data/spell/*.sp0, *.spn (загрузчик этапа 2). Не править руками.
// Рамка кадра k анимации заклинания (cAnimBitmap +0x40) — [x, y, w, h]; число кадров — animFrames (cSpell +0x3d4) 📖 ✅ (файлы).

/** Рамки кадров по имени файла (без расширения). */
export const SPELL_SPRITES: Readonly<Record<string, readonly (readonly [number, number, number, number])[]>> = {
${rows.join('\n')}
};
`;
writeFileSync(OUT, out);
console.log(`${OUT}: ${rows.length} спрайтов`);
