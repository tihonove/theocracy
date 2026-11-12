// node scripts/dump-png.ts <путь от каталога игры>... [--pal data/…raw] [--scale N] [--cols N] [--out каталог]
// Выгрузить картинки (mhwanh) и спрайты (лист всех кадров) в PNG для проверки глазами.
// По умолчанию — в ~/workspace/theocracy/work/2-resources/tmp/png (жирное, не в git).
// Палитра спрайта: своя (SPN, SPR3), иначе --pal (палитра картинки mhwanh), иначе серая шкала.

import { mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { parseMhwanh } from '../src/formats/mhwanh.ts';
import { parseSprite } from '../src/formats/sprite.ts';
import { mhwanhToRgba, spritePalette, spriteSheet } from '../src/render.ts';
import { readGameFile } from '../src/node/gamedata.ts';
import { encodePng } from '../src/node/png.ts';

const args = process.argv.slice(2);
const opt = (k: string) => { const i = args.indexOf(k); if (i < 0) return undefined; const v = args[i + 1]; args.splice(i, 2); return v; };
const out = opt('--out') ?? join(homedir(), 'workspace/theocracy/work/2-resources/tmp/png');
const scale = Number(opt('--scale') ?? 1), cols = Number(opt('--cols') ?? 8), palPath = opt('--pal');
const ext = palPath ? parseMhwanh(readGameFile(palPath)).palette : undefined;
mkdirSync(out, { recursive: true });

for (const p of args) {
  const bytes = readGameFile(p);
  const name = p.replace(/^data\//, '').replace(/\//g, '_');
  if (/\.(raw|pic|pal)$/i.test(p)) {
    const img = mhwanhToRgba(parseMhwanh(bytes), ext);
    writeFileSync(join(out, name + '.png'), encodePng(img, scale));
    console.log(`${p}: ${img.width}×${img.height}`);
  } else {
    const s = parseSprite(bytes);
    const sheet = spriteSheet(s, spritePalette(s, 0, ext), cols);
    writeFileSync(join(out, name + '.png'), encodePng(sheet, scale));
    const fits = s.frames.map(f => f.c1 ?? 'raw').reduce<Record<string, number>>((a, k) => (a[k] = (a[k] ?? 0) + 1, a), {});
    console.log(`${p}: ${s.kind} тип ${s.bmType}, кадров ${s.frames.length}, палитр ${s.palettes.length}, лист ${sheet.width}×${sheet.height}, ${JSON.stringify(fits)}`);
  }
}
console.log(`→ ${out}`);

