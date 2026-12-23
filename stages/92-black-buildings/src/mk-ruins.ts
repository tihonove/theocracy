// Этап 92, кусок Б: старт съёмки «как оригинал рисует Barrackb3/3 и Scroll/3» (oracle92.py ruins). Из старта этапа 88
// (work/88-enemy-tactics/oracle/p41/start.tsg) — у двух развалин провинции 41 тип сменён (класс сохранения тот же: Barrack1 и
// Barrackb3 — «школа», Hosp1 и Scroll — база), размер — по типу, стадия 3, стройка. Подмостки съёмки, не игра.
//   cd port && node --import ../stages/92-black-buildings/src/register.mjs ../stages/92-black-buildings/src/mk-ruins.ts
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { BUILDING_TYPES, loadGame, saveGame } from '../../../port/src/core/index.ts';
import { BUILDING_GFX } from '../../../port/src/view/province/tables.gen.ts';

const WORK = `${homedir()}/workspace/theocracy/work`;
const s = loadGame(new Uint8Array(readFileSync(`${WORK}/88-enemy-tactics/oracle/p41/start.tsg`)));
const p = s.save.game.realm.provinces.items[41];
function retype(from: string, x: number, y: number, to: string): void {
  const b = p.buildings.find(q => BUILDING_TYPES[q.type] === from && q.x === x && q.y === y);
  if (!b) throw new Error(`нет ${from} (${x},${y})`);
  const t = BUILDING_TYPES.indexOf(to), g = BUILDING_GFX[t]!;
  Object.assign(b, { type: t, w: g.w, h: g.h, stage: 3, underConstruction: 1 }); // число: стадия развалин, стройка
}
// без аргумента — обе (сцена ruins: Scroll/3 роняет оригинал при рисовании — GetPalette пустой картинки, кадр 0x81b0ea9 ✅
// work/92-black-buildings/oracle-b/scroll3-crash-game.log); `bbar3` — только Barrackb3 (сцена bbar3: ближний и дальний вид)
const only = process.argv[2];
retype('Barrack1', 51, 49, 'Barrackb3');
if (only !== 'bbar3') retype('Hosp1', 41, 36, 'Scroll');
mkdirSync(`${WORK}/92-black-buildings/oracle-b`, { recursive: true });
writeFileSync(`${WORK}/92-black-buildings/oracle-b/${only === 'bbar3' ? 'start-bbar3' : 'start'}.tsg`, saveGame(s));
console.log(p.buildings.map(b => `${BUILDING_TYPES[b.type]}:${b.x},${b.y}:st${b.stage}`).join(' '));
