// Состояния каталога этапа 72 (замечание 42: «тысячи юнитов в провинции — игра тормозит, когда приходит враг»), собранные
// кодом поверх «новой партии» (startNewGame ядра), без файлов человека: провинция 25 (Halls of Freedom) с толпой рабов,
// рабы назначены во все постройки (носильщики), и вражеский отряд племени 1 в той же провинции. Размеры — 500 / 1000 / 2000
// людей игрока (у человека в White Peaks — 1 000–1 191, stages/72-perf/out/research.md §1). Смотреть: вид play со входом в 25
// (`cmd=enterProvince:province=25`) — люди без места встают при входе (FUN_081ca040), работники идут в постройки и носить,
// враги дерутся. Это регрессия скорости (tests/perf72-*.test.ts: стражи сложности и хэши поведения), не сцена эталона.
// Модуль `states` — слой sim: знает только ядро; модуль экономики приходит через env (BuildEnv, каталог лаборатории).
import {
  CASTE_PROPS, CASTES, createRunner, homeProvince, manExtraOf, menOf, recalcStats, startNewGame,
  type Command, type GameState, type Man, type Province,
} from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';

const caste = (n: string): number => CASTES.indexOf(n);
const SLAVE = caste('Slave');
const FOE_TRIBE = 1; // число: племя врага (как бои этапа 8, states/built/combat.ts)
const NO_POS = 0xffff; // число: x = y = 0xffff — места нет (cMan +0xeb/+0xed), расставит вход в провинцию (placemen.ts)
const REASON_BORN = 0; // число: cMan +0xfc = 0 «родился» (structs.md)
const ALIVE = 0x10000; // число: tribeMask бит 16 «жив» (Man_RecalcStats)
const QUALITY_100 = [100, 100, 100, 100]; // число: качество 100 %, если у племени нет записи ❓ (как combat.ts)
const PER_BUILDING = 40; // число: рабов на постройку (своё; больше мест — assignWorkers возьмёт сколько влезет)
const US_PER_MS = 1000; // число: мкс в мс (сутки Realm = msPerDay мс)
/** Размеры: людей игрока в 25 и врагов (своё, для замера; у человека — 1 000–1 191 своих и 100 испанцев). */
export const PERF72_SIZES: readonly { men: number; foes: number }[] = [
  { men: 500, foes: 50 },   // число: своё
  { men: 1000, foes: 100 }, // число: своё
  { men: 2000, foes: 200 }, // число: своё
];
export const PERF72_PROVINCE = 25; // число: Halls of Freedom — своя на старте Prophecy
const FOE_CASTES = ['Swordsman', 'Spearman', 'Archer'] as const;

function maxManIndex(s: GameState): number {
  const g = s.save.game;
  const all = [...g.realm.provinces.items.flatMap(p => p.men.flatMap(menOf)), ...g.realm.realmUnits.items.flatMap(u => menOf(u.men))];
  return all.reduce((a, m) => Math.max(a, m.index), 0);
}

/** Враг касты `name` племени FOE_TRIBE без места (встанет при входе): копия раба, поля класса по cMan::cMan (manExtraOf),
 *  характеристики — Man_RecalcStats (новичок) ❓ — как «консольные» люди states/built/combat.ts. */
function foeMan(s: GameState, env: BuildEnv, proto: Man, name: string, index: number): Man {
  const c = caste(name), props = CASTE_PROPS[c]!;
  const m: Man = { ...structuredClone(proto), caste: c, casteField: c, index, x: NO_POS, y: NO_POS, doing: 0, building: 0, tribe: FOE_TRIBE,
    voidPosReason: REASON_BORN, unk100: 0, sphere: props.sphere, visionBase: props.vision, magicRes: proto.magicRes.map(() => props.resist),
    cur: [1, 1, 1, 1], max: [1, 1, 1, 1], xp: 0, unkB1: 0, unk1a0: ((1 << FOE_TRIBE) | ALIVE) >>> 0, cargo: proto.cargo.map(() => 0) };
  delete m.workBuilding; delete m.isHighPriest; delete m.formationLeading; delete m.heroId;
  if (manExtraOf(c) === 'worker') m.workBuilding = 0;
  recalcStats(m, s.save.game.tribes[FOE_TRIBE]?.unkRect ?? QUALITY_100, env.params);
  return m;
}

/** Новая партия; к людям 25 — рабы-копии без места до `men`; всем постройкам — по PER_BUILDING рабов (assignWorkers, сколько
 *  влезет); враги `foes` (мечники, копейщики, лучники по кругу) без места; 1 сутки Realm. */
export function perf72(start: GameState, env: BuildEnv | undefined, men: number, foes: number): GameState {
  if (!env) throw new Error('состояние этапа 72 собирается командами: нужен BuildEnv (параметры и модули; каталог лаборатории даёт его сам)');
  const s = startNewGame(start);
  const p: Province = homeProvince(s.save);
  const i = s.save.game.realm.provinces.items.indexOf(p), tribe = s.save.game.playerTribe;
  const own = p.men[tribe];
  const proto = own.singles.find(m => m.caste === SLAVE)!;
  let next = maxManIndex(s) + 1;
  for (let k = menOf(own).length; k < men; k++)
    own.singles.push({ ...structuredClone(proto), index: next++, x: NO_POS, y: NO_POS, voidPosReason: REASON_BORN, building: 0, workBuilding: 0, cargo: proto.cargo.map(() => 0) });
  const foe = (p.men[FOE_TRIBE] ??= { groups: [], singles: [] });
  for (let k = 0; k < foes; k++) foe.singles.push(foeMan(s, env, proto, FOE_CASTES[k % FOE_CASTES.length], next++));
  const r = createRunner(s, env.modules, env.params);
  const cmds: Command[] = p.buildings.map(b => ({ type: 'assignWorkers', tribe, province: i, building: b.index, caste: SLAVE, count: PER_BUILDING }));
  for (const c of cmds) r.send(c);
  const bad = r.stepBy(0).filter(e => e.type === 'unhandled');
  if (bad.length) throw new Error(`perf72: команда не исполнена: ${JSON.stringify(bad)}`);
  r.send({ type: 'resume' });
  r.stepBy(s.save.game.realm.msPerDay * US_PER_MS);
  r.send({ type: 'pause' }); r.stepBy(0);
  return s;
}

const look = 'Смотреть: view=play&modules=<игра>&cmd=enterProvince:province=25&t=N (люди встают при входе, носильщики, бой).';
export const PERF72_STATES: readonly BuiltState[] = PERF72_SIZES.map(({ men, foes }) => ({
  id: `perf72-crowd-${men}`,
  title: `${men} людей в 25 и ${foes} врагов — тысячи юнитов в бою (замечание 42, скорость)`,
  description: `Новая партия; к 110 людям провинции 25 добавлены рабы — копии раба с новыми номерами без места (x = y = 0xffff, ` +
    `причина 0 — встанут при входе, как econ-crowd) до ${men}; всем постройкам командой assignWorkers назначено до ${PER_BUILDING} ` +
    `рабов (сколько влезет); в 25 — ${foes} врагов племени 1 (мечники, копейщики, ` +
    `лучники по кругу, «консольные» без места, характеристики новичка ❓); 1 сутки Realm. При враге в провинции (тревога, ` +
    `этап 73) новых носильщиков нет — нагрузка на бой и поиск пути. Числа людей — свои (замер), не эталон. ${look}`,
  build: (st, env) => perf72(st, env, men, foes),
}));
/** Те же толпы без врагов: спокойная провинция — носильщики ходят (Building_DispatchCarriers 📖; при тревоге их нет). */
export const PERF72_CALM_STATES: readonly BuiltState[] = PERF72_SIZES.map(({ men }) => ({
  id: `perf72-calm-${men}`,
  title: `${men} людей в 25 без врагов — носильщики (замечание 42, скорость)`,
  description: `Как perf72-crowd-${men}, но без врагов: спокойная провинция, рабы построек выходят носить ` +
    `(Building_DispatchCarriers 📖) — нагрузка на экономику кадра. Числа людей — свои (замер), не эталон. ${look}`,
  build: (st, env) => perf72(st, env, men, 0),
}));
