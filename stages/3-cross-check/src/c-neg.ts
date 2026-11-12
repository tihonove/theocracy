// Этап 3, C2: отрицательная проверка сверки анимированных записей (src/c-refs.ts). Последняя строка — PASS/FAIL.
//
//   node src/c-neg.ts [КАТАЛОГ_c-full]   (по умолчанию runs/c-full-1112043818 — прогон, где раб и птица не в фазе записи)
//
// Для каждого случая делает копию нужных кадров прогона в work/3-cross-check/c/neg/<случай>/ и портит province.png:
//   slave — по одному пикселю (R ^= 8) в каждом месте, где любая из 168 фаз slave_stand совпадает на 100 % в окрестности
//           ±12 пикс. места записи (повторяя, пока совпадений не останется);
//   bird  — то же для 4 фаз bird2.sp1 по всему кадру.
// Затем гоняет c-refs.ts на копии. Ожидание: испорченная запись — FAIL («НЕ найден ни в одной из … фаз»), остальные 25 — 100 %.
// PASS — если так и вышло (сверка действительно ловит отсутствие объекта и не цепляет его на других кадрах).

import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
const L = '../../2-resources/out/loaders/src/';
const { parseMhwanh } = await import(L + 'formats/mhwanh.ts');
const { parseSprite } = await import(L + 'formats/sprite.ts');
const { readGameFile } = await import(L + 'node/gamedata.ts');
const { readPng } = await import(L + 'node/pngread.ts');
const { encodePng } = await import(L + 'node/png.ts');
const { REFS } = await import(L + 'refs.ts');

const MAIN = join(homedir(), 'workspace/theocracy');
const RUNS = join(MAIN, 'work/0-oracle/runs');
const NEG = join(MAIN, 'work/3-cross-check/c/neg');
const HERE = new URL('.', import.meta.url).pathname;
const run = process.argv[2] || join(RUNS, 'c-full-1112043818');
const FRAMES = ['menu', 'province', 'realm', 'grow-realm', 'saved', 'realm-paused'];

const e5 = (c: number) => Math.floor((c >> 3) * 255 / 31), e6 = (c: number) => Math.floor((c >> 2) * 255 / 63);
function phases(id: string) {
  const s: any = REFS.find((r: any) => r.id === id);
  const sp = parseSprite(readGameFile(s.file));
  const pal = typeof s.palette === 'string' ? parseMhwanh(readGameFile(s.palette)).palette : sp.palettes[s.palette ?? 0];
  return { s, imgs: sp.frames.map((f: any) => {
    const op: [number, number, number, number, number][] = [];
    for (let i = 0; i < f.width * f.height; i++) { const c = f.pixels[i]; if (c) op.push([i % f.width, (i / f.width) | 0, e5(pal[c * 3]), e6(pal[c * 3 + 1]), e5(pal[c * 3 + 2])]); }
    return { w: f.width, h: f.height, op };
  }) };
}
function spoil(img: any, id: string, radius: number | null) {
  const { s, imgs } = phases(id);
  let flips = 0;
  for (let pass = 0; pass < 1000; pass++) {
    let hit = false;
    for (const p of imgs) {
      if (p.op.length < 50) continue;
      const X0 = radius === null ? 0 : Math.max(0, s.x - radius), Y0 = radius === null ? 0 : Math.max(0, s.y - radius);
      const X1 = radius === null ? img.width - p.w : Math.min(img.width - p.w, s.x + radius), Y1 = radius === null ? img.height - p.h : Math.min(img.height - p.h, s.y + radius);
      for (let Y = Y0; Y <= Y1; Y++) for (let X = X0; X <= X1; X++) {
        let ok = true;
        for (const [x, y, r, g, b] of p.op) { const o = ((Y + y) * img.width + X + x) * 4; if (img.rgba[o] !== r || img.rgba[o + 1] !== g || img.rgba[o + 2] !== b) { ok = false; break; } }
        if (ok) { const [x, y] = p.op[(p.op.length / 2) | 0]; img.rgba[((Y + y) * img.width + X + x) * 4] ^= 8; flips++; hit = true; }
      }
    }
    if (!hit) break;
  }
  return flips;
}

let bad = 0;
for (const [id, radius] of [['slave', 12], ['bird', null]] as [string, number | null][]) {
  const dir = join(NEG, id); rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  for (const f of FRAMES) if (existsSync(join(run, f + '.png'))) copyFileSync(join(run, f + '.png'), join(dir, f + '.png'));
  const img = readPng(join(dir, 'province.png'));
  const flips = spoil(img, id, radius);
  writeFileSync(join(dir, 'province.png'), encodePng(img));
  const out = join(dir, 'out');
  let txt = '';
  try { txt = execFileSync('node', [join(HERE, 'c-refs.ts'), '--out', out, dir, dir, join(RUNS, 'c-mana')], { encoding: 'utf8' }); }
  catch (e: any) { txt = e.stdout ?? ''; }
  const rows = readFileSync(join(out, 'c-refs.tsv'), 'utf8').trim().split('\n').slice(1).map(l => l.split('\t')).filter(r => r[0] === 'A');
  const failed = rows.filter(r => r[6] !== r[7]).map(r => r[1]);
  const exp = failed.length === 1 && failed[0] === id;
  const note = rows.find(r => r[1] === id)?.[10] ?? '';
  console.log(`${id}: испорчено пикселей ${flips}; не на 100 %: [${failed.join(', ')}] — ${exp ? 'как ожидалось' : 'НЕ как ожидалось'}; c-refs: ${txt.trim().split('\n').pop()}; «${note}»`);
  if (!exp) bad++;
}
console.log(`копии: ${NEG}/{slave,bird}`);
console.log(bad ? 'FAIL' : 'PASS');
process.exit(bad ? 1 : 0);
