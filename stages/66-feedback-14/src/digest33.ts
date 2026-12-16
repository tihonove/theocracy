// Этап 66, замечание 33: выжимка записи эталона (сценарий oracle33/slaves-tent.txt) → port/tests/data/feedback-66-33.json.
// Запись — work/66-feedback-14/oracle33/slaves-tent/: before.tsg (отряд рабов вошёл в свою 25 палаткой, до входа игрока),
// after.tsg (вход в 25 → Escape), game.log. В выжимке: палатка и рабы до входа (порядок слотов палатки, место работы), рабы после
// (клетка, подклетка, постройка, причина, место работы), отряды игрока, строки журнала; sha256 сохранений (сами — вне git).
//   cd port && node --import ../stages/66-feedback-14/src/register.mjs ../stages/66-feedback-14/src/digest33.ts
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { menOf, readSave, type Man } from '../../../port/src/core/index.ts';

const WORK = join(homedir(), 'workspace/theocracy/work');
const REL = '66-feedback-14/oracle33/slaves-tent';
const DIR = join(WORK, REL);
const OUT = join(import.meta.dirname, '../../../port/tests/data/feedback-66-33.json');
const HOME = 25, TENT = 52, SLAVE = 25, PLAYER = 0; // число: провинция игрока, тип Tent, каста раба, племя игрока
const UNIT_TRIBE = 4; // число: поле 4 записи cRealmUnit — племя
const SUB = 0xf; // число: подклетка — младшие 4 бита +0xf8

const file = (name: string) => {
  const bytes = readFileSync(join(DIR, name));
  return { bytes, ref: { file: `${REL}/${name}`, sha256: createHash('sha256').update(bytes).digest('hex') } };
};
const B = file('before.tsg'), A = file('after.tsg');
const before = readSave(new Uint8Array(B.bytes)), after = readSave(new Uint8Array(A.bytes));
const log = readFileSync(join(DIR, 'game.log'), 'utf8').split('\n');

const pb = before.game.realm.provinces.items[HOME]!, pa = after.game.realm.provinces.items[HOME]!;
const tent = pb.buildings.find(b => b.type === TENT)!;
const byIdx = (l: Man[]) => new Map(l.map(m => [m.index, m]));
const mb = byIdx(menOf(pb.men[PLAYER]!)), ma = byIdx(menOf(pa.men[PLAYER]!));
const ids = tent.workers.filter(i => i !== 0);
const units = (s: typeof before) => s.game.realm.realmUnits.items.filter(u => u.fields[UNIT_TRIBE] === PLAYER).map(u => menOf(u.men).length);
const lines = (re: RegExp) => log.filter(l => re.test(l));

const out = {
  id: 'f66-33-slaves-tent',
  scenario: 'stages/66-feedback-14/src/oracle33/slaves-tent.txt',
  home: HOME,
  before: {
    save: B.ref, day: before.game.realm.day,
    tent: { index: tent.index, x: tent.x, y: tent.y, inside: tent.menInside, assignedSlaves: tent.assignedMen[SLAVE] },
    units: units(before),
    /** [номер, каста, постройка, место работы, x, y, причина] — по слотам палатки (порядок входа). */
    men: ids.map(i => { const m = mb.get(i)!; return [m.index, m.caste, m.building, m.workBuilding ?? -1, m.x, m.y, m.voidPosReason]; }),
  },
  after: {
    save: A.ref, day: after.game.realm.day,
    tents: pa.buildings.filter(b => b.type === TENT).length,
    units: units(after),
    /** [номер, x, y, подклетка, постройка, причина, место работы] — те же люди после входа в 25 и выхода. */
    men: ids.map(i => { const m = ma.get(i)!; return [m.index, m.x, m.y, m.unkF8 & SUB, m.building, m.voidPosReason, m.workBuilding ?? -1]; }),
  },
  log: {
    arrived: lines(/The caravan has arrived/).length,
    arrive: lines(/^Arrive : /),
    tentPlacer: lines(/^Tent-Placer: center/),
    unitDied: lines(/^Unit Died/).length,
  },
};
if (out.before.men.some(r => r[1] !== SLAVE)) throw new Error('в палатке не только рабы');
writeFileSync(OUT, JSON.stringify(out) + '\n');
console.log(`${OUT}: ${ids.length} рабов, палатка ${tent.index} (${tent.x}, ${tent.y}); после — палаток ${out.after.tents}, отрядов ${out.after.units.length}`);
