// Анимации людей (длины, звуки, события кадров) по кастам → port/src/combat/anims.gen.ts.
//
// Запуск (из корня репозитория): node stages/8-combat/src/gen_anims.ts
// Нужны: псевдокод этапа 4 (work/4-balance/readable/theocracy.real/cMan_*.c, cMitemObj.c) и файлы игры
// (install/data/mananim/*.idx). Откуда что (📖, этап 8, кусок Г):
//   • статический инициализатор класса cMan_<имя> регистрирует анимации: `_DAT_A = ключ; … FUN_0814ba70(&DAT_A,
//     "data/mananim/X.spn", "data/mananim/X.idx")`; ключ = doing (0 стоит, 1 идёт, 2 умирает, 4 удар, 5 выстрел, 7 колдует …),
//     набор кончается `_DAT_.. = 0xb`;
//   • наборы по shape (+0xb1): `DAT_S = &DAT_<первая анимация набора>`, S идут с шагом 0xb4 (FUN_0809bef0: endFrame =
//     *(PTR_DAT_084c9ee0[каста]+4 + shape·0xb4 + 8 + doing·0x10)) — shape = (S − S_min)/0xb4;
//   • endFrame = число строк .idx до «-1» (FUN_0814ba70: [0] = count); строка .idx — «кадр звук событие» (столбцы 2, 3 —
//     mechanics.md §4.1: событие 2 у swordsman_hit на кадре 5, 1 у archer_shoot на 18).
//   • касты — по комментариям port/src/core/castes.gen.ts («// <каста> cMan_<имя>»).
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseIdx } from '../../2-resources/out/loaders/src/formats/idx.ts';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const MAIN = '/home/vscode/workspace/theocracy';
const RD = join(MAIN, 'work/4-balance/readable/theocracy.real');
const ANIM = join(MAIN, 'install/data/mananim');
const OUT = join(REPO, 'port/src/combat/anims.gen.ts');
const SET_STRIDE = 0xb4;

const castesSrc = readFileSync(join(REPO, 'port/src/core/castes.gen.ts'), 'utf8');
const casteOfClass = new Map<string, number>();
for (const m of castesSrc.matchAll(/\/\/ (\d+) (cM\w+)/g)) casteOfClass.set(m[2], Number(m[1]));

interface Anim { n: number; sound: number[]; events: [number, number][]; file: string }
type ShapeSet = Record<number, Anim>;

function readAnim(name: string): Anim {
  const x = parseIdx(new Uint8Array(readFileSync(join(ANIM, `${name}.idx`))));
  // загрузчик этапа 2 зовёт столбцы «event, sound»; по смыслу (mechanics.md §4.1) — столбец 2 звук, столбец 3 событие
  return {
    n: x.frames.length, file: name,
    sound: x.frames.flatMap((f, i) => (f.event ? [i] : [])),
    events: x.frames.flatMap((f, i) => (f.sound ? [[i, f.sound] as [number, number]] : [])),
  };
}

const table: (ShapeSet[] | null)[] = [];
for (const f of readdirSync(RD).filter(f => /^(cMan_\w+|cMitemObj)\.c$/.test(f))) {
  const cls = f.replace(/\.c$/, '');
  const caste = casteOfClass.get(cls);
  if (caste === undefined) continue;
  const t = readFileSync(join(RD, f), 'utf8');
  const groups: { first: string; anims: ShapeSet }[] = [];
  let cur: { first: string; anims: ShapeSet } | null = null;
  const re = /_DAT_([0-9a-f]{8}) = (0x[0-9a-f]+|\d+);|FUN_0814ba70\(&DAT_([0-9a-f]{8}),"data\/mananim\/\w+\.spn",\s*"data\/mananim\/(\w+)\.idx"/g;
  const keys = new Map<string, number>();
  for (const m of t.matchAll(re)) {
    if (m[1]) {
      const v = Number(m[2]);
      keys.set(m[1], v);
      if (v === 0xb && cur) { groups.push(cur); cur = null; }
      continue;
    }
    const key = keys.get(m[3]);
    if (key === undefined) throw new Error(`${f}: нет ключа у DAT_${m[3]}`);
    cur ??= { first: m[3], anims: {} };
    cur.anims[key] = readAnim(m[4]);
  }
  if (cur) groups.push(cur);
  const byFirst = new Map(groups.map(g => [g.first, g]));
  const sets: [number, ShapeSet][] = [];
  for (const m of t.matchAll(/DAT_([0-9a-f]{8}) = &DAT_([0-9a-f]{8});/g)) {
    const g = byFirst.get(m[2]);
    if (g) sets.push([parseInt(m[1], 16), g.anims]);
  }
  let shapes: ShapeSet[];
  if (sets.length) {
    sets.sort((a, b) => a[0] - b[0]);
    const base = sets[0][0];
    shapes = [];
    for (const [a, s] of sets) {
      if ((a - base) % SET_STRIDE) throw new Error(`${f}: набор не на шаге 0xb4`);
      shapes[(a - base) / SET_STRIDE] = s;
    }
  } else shapes = groups.map(g => g.anims);
  table[caste] = shapes;
}

const lines: string[] = [];
lines.push('// СГЕНЕРИРОВАНО stages/8-combat/src/gen_anims.ts из статических инициализаторов cMan_* (псевдокод этапа 4) и файлов');
lines.push('// install/data/mananim/*.idx. Не править руками. Что откуда — в шапке скрипта.');
lines.push('');
lines.push('/** Анимация: n — endFrame (строк .idx), sound — кадры со звуком (столбец 2), events — [кадр, событие] (столбец 3: 1 выстрел,');
lines.push(' *  2 удар, 4/8 заклинание). */');
lines.push('export interface ManAnim { n: number; sound: readonly number[]; events: readonly (readonly [number, number])[] }');
lines.push('');
lines.push('/** По касте → по shape (+0xb1) → по doing (ключ анимации). null — у касты нет анимаций (9, 11, 12). */');
lines.push('export const MAN_ANIMS: readonly (readonly Readonly<Record<number, ManAnim>>[] | null)[] = [');
for (let c = 0; c < 42; c++) { // число: касты 0…41
  const s = table[c];
  if (!s) { lines.push(`  null, // ${c}`); continue; }
  const shp = s.map(set => '{ ' + Object.entries(set).map(([k, a]) =>
    `${k}: { n: ${a.n}, sound: ${JSON.stringify(a.sound)}, events: ${JSON.stringify(a.events)} }`).join(', ') + ' }');
  const names = s.map(set => Object.values(set)[0]?.file.replace(/_\w+$/, '')).join(' ');
  lines.push(`  [ // ${c} ${names}`);
  for (const x of shp) lines.push(`    ${x},`);
  lines.push('  ],');
}
lines.push('];');
writeFileSync(OUT, lines.join('\n') + '\n');
console.log(`записано ${OUT}: каст ${table.filter(Boolean).length}`);
