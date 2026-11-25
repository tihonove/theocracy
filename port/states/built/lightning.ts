// Состояния каталога этапа 23 — молния Spears of Lightning (cLightningUFO, stages/23-mechanics/out/lightning.md): поверх
// «новой партии» (startNewGame ядра) — провинция 25 без своих людей (консоль эталона `killtribe 0`), свой копейщик с надетым
// Spears of Lightning (предмет 27: ATT +SL_ATT — как подобранный `mitem 27` эталона, ✅ maninfo setup L1: bonus [0,0,50,0],
// ATT 80) и враги племени 1 — на клетках и направлениях боёв эталона L1/L2 (lightning_oracle.py, кадр появления врагов).
// Молний в сохранении нет (ufoList — живое состояние): они появляются при ударах — адрес лаборатории
// `view=lightning&state=built/<id>&modules=combat=original&cmd=enterProvince:province=25&t=<тактов>`.
// Модуль `states` — слой sim: знает только ядро; числа — с пометкой «число: …». Человек «как консоль» — копия consoleMan
// states/built/combat.ts (этап 8; там не экспортируется).

import { CASTE_PROPS, CASTES, homeProvince, manExtraOf, menOf, recalcStats, startNewGame, type GameState, type Man, type Params, type Province } from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';

const caste = (n: string): number => CASTES.indexOf(n);
const REASON_PLACED = 3; // число: cMan +0xfc = 3 «стоит на карте» (structs.md)
const ALIVE = 0x10000; // число: tribeMask бит 16 «жив» (Man_RecalcStats)
const SL = 27; // число: тип предмета Spears of Lightning (cMI_Spears_of_Lightning ctor 0x81fe680)
const ATT_I = 2; // число: индекс ATT в bonus/cur/max
const SP = 'Spearman', SW = 'Swordsman';
type Side = readonly (readonly [string, number, number, number])[]; // каста, x, y, dir
// число: клетки и направления из трасс эталона (work/23-mechanics/lightning/L*/rep1/trace.jsonl, кадр появления врагов 124)
const ME: readonly [number, number, number] = [119, 242, 2]; // число: копейщик 280, L1
const FOE1: Side = [[SW, 126, 241, 5]]; // число: L1
const FOE3: Side = [[SW, 126, 241, 5], [SW, 126, 243, 3], [SW, 127, 243, 3]]; // число: L2
const NEAR: Side = [[SW, 121, 242, 6]]; // число: вплотную (своё: соседняя клетка справа)
const ME_NEAR: readonly [number, number, number] = [120, 242, 2]; // число: копейщик вплотную к NEAR (своё)

function maxManIndex(s: GameState): number {
  const g = s.save.game;
  const all = [...g.realm.provinces.items.flatMap(p => p.men.flatMap(menOf)), ...g.realm.realmUnits.items.flatMap(u => menOf(u.men))];
  return all.reduce((a, m) => Math.max(a, m.index), 0);
}
/** «Консольный» человек (`man <каста> <племя> 1`): копия раба провинции, каста и поля класса по cMan::cMan, характеристики —
 *  Man_RecalcStats (новичок, качество племени) ❓ — как states/built/combat.ts. */
function consoleMan(s: GameState, P: Params, p: Province, name: string, tribe: number, x: number, y: number, dir: number, bonus?: number[]): Man {
  const c = caste(name), props = CASTE_PROPS[c]!;
  const proto = p.men[0].singles.find(m => m.caste === caste('Slave'))!;
  const m: Man = { ...structuredClone(proto), caste: c, casteField: c, index: maxManIndex(s) + 1, x, y, dir, doing: 0, building: 0, tribe,
    voidPosReason: REASON_PLACED, unk100: 0, sphere: props.sphere, visionBase: props.vision, magicRes: proto.magicRes.map(() => props.resist),
    cur: [1, 1, 1, 1], max: [1, 1, 1, 1], xp: 0, unkB1: 0, unk1a0: ((1 << tribe) | ALIVE) >>> 0, bonus: bonus ?? [0, 0, 0, 0], items: [] }; // число: 1 — до пересчёта
  delete m.workBuilding; delete m.isHighPriest; delete m.formationLeading; delete m.heroId;
  if (manExtraOf(c) === 'worker') m.workBuilding = 0;
  recalcStats(m, s.save.game.tribes[tribe]?.unkRect ?? [100, 100, 100, 100], P); // число: качество 100 %, если записи нет ❓
  (p.men[tribe] ??= { groups: [], singles: [] }).singles.push(m);
  return m;
}

/** Бой как у эталона: 25 без своих, копейщик с Spears of Lightning и враги. */
function duel(start: GameState, env: BuildEnv | undefined, foe: Side, me: readonly [number, number, number] = ME): GameState {
  if (!env) throw new Error('состояние этапа 23 (молния): нужен BuildEnv (параметры selap; каталог лаборатории даёт его сам)');
  const s = startNewGame(start), P = env.params, p = homeProvince(s.save);
  const made = new Set<Man>();
  const b = [0, 0, 0, 0];
  b[ATT_I] = P.SL_ATT;
  const sp = consoleMan(s, P, p, SP, 0, me[0], me[1], me[2], b);
  sp.items = [{ type: SL, flag: 1, handle: 0 }];
  made.add(sp);
  for (const [n, x, y, d] of foe) made.add(consoleMan(s, P, p, n, 1, x, y, d));
  const l = p.men[0]; // killtribe 0: прочие свои — прочь (образец раба нужен consoleMan — убираем после)
  l.groups = []; l.singles = l.singles.filter(m => made.has(m) || m.caste === caste('MitemObj'));
  return s;
}

export const LIGHTNING_STATES: readonly BuiltState[] = [
  {
    id: 'lightning-duel',
    title: 'молния: копейщик с Spears of Lightning против мечника (бросок и ближний бой)',
    description: 'Как бой L1 эталона ✅ (25 без своих, копейщик ATT 80 с Spears of Lightning на (119,242), мечник племени 1 на (126,241)). ' +
      'Копейщик бросает копьё — при вылете молния в клетке мечника (перед копьём в ufoList), затем бьёт вплотную — молния на каждый ' +
      'удар; 18 кадров анимации light.sp0, урона нет. У эталона — 3 молнии, мечник погиб (кадры 158, 191, 218 от входа: t≈34, 67, 94).',
    build: (s0, env) => duel(s0, env, FOE1),
  },
  {
    id: 'lightning-crowd',
    title: 'молния: копейщик с Spears of Lightning против 3 мечников',
    description: 'Как бой L2 эталона ✅: тот же копейщик против трёх мечников племени 1 — молния при броске и в ближнем бою, ' +
      'копейщик гибнет (у эталона — 2 молнии, t≈33 и 66).',
    build: (s0, env) => duel(s0, env, FOE3),
  },
  {
    id: 'lightning-melee',
    title: 'молния: копейщик с Spears of Lightning вплотную к мечнику',
    description: 'Своё (не с эталона ❓ клетки): копейщик на (120,242), мечник племени 1 рядом на (121,242) — копья не бросаются ' +
      '(цель вплотную), молния — при каждом ударе в ближнем бою 📖 (Man_TakeMeleeHit → vslot4 0x81fe700).',
    build: (s0, env) => duel(s0, env, NEAR, ME_NEAR),
  },
];
