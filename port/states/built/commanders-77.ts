// Состояния каталога этапа 77, замечание 47 (stages/77-commanders-stuck/out/research.md): «при атаке командиры стоят, воины
// ходят». Новая партия (startNewGame), своя 25: командир Comm1 №1612 (строевой) с отрядом мечников — в точке входа 25 (как
// войско, пришедшее из Realm), все «сохранены шедшими» (doing 1) — как люди точки входа в сохранении человека save07 (100 из
// 176 — doing 1). Вход в 25 ставит их волной от клетки точки (FUN_081c6500 📖: у отряда — подчинённые, затем командир) —
// командир с краю, зажат своими (5 из 8 соседних клеток). Правка порта (этап 77): при входе они стоят (doing 0 ✅ эталон
// oracle/one), командир с подчинёнными просит путь без проверки соседей (FUN_0809c660 → FUN_08153360(…, 0) 📖), упёршийся —
// приказ заново (FUN_080a85d0, 0x80a19ef 📖 ✅), не охрана. Смотреть: вид play со входом в 25, выделить 1612, «идти».
// Модуль `states` — слой sim: знает только ядро.
import { CASTES, createRunner, readSave, saveGame, startNewGame, type Command, type GameState, type Man } from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';
import { tribeMan } from './combat.ts';

const HOME = 25; // число: Halls of Freedom — своя на старте Prophecy
const TRIBE = 0; // число: племя игрока
export const C77_LEADER = 1612; // число: Comm1 провинции 25 (init.dat; командир отряда A эталона x69-circles)
const SWORDSMAN = 26; // число: каста мечника (CASTES)
const WALK = 1; // число: doing 1 — идёт (сохранён в шаге)
const VOID = 0xffff; // число: x = y = 0xffff — места нет (cMan +0xeb/+0xed)
export const C77_MEMBERS = 12; // число: все 12 мечников-одиночек 25 (у человека в отряде 760 — 32)

/** Отряд 1612 из C77_MEMBERS мечников — в точку входа `entry` 25: без места, doing 1. */
export function c77Entry(start: GameState, entry = 0): GameState {
  const s = startNewGame(start);
  const p = s.save.game.realm.provinces.items[HOME], l = p.men[TRIBE];
  const g = l.groups.find(x => x.leader.index === C77_LEADER);
  if (!g) throw new Error(`c77: нет командира ${C77_LEADER}`);
  const e = p.enterPositions[entry];
  if (!e) throw new Error(`c77: нет точки входа ${entry} у 25`);
  const members = l.singles.filter(m => m.caste === SWORDSMAN && !m.building && !m.workBuilding).slice(0, C77_MEMBERS);
  if (members.length < C77_MEMBERS) throw new Error('c77: мало мечников-одиночек');
  l.singles.push(...g.members); // прежний отряд — в одиночки
  l.singles = l.singles.filter(m => !members.includes(m));
  l.groups = l.groups.filter(x => x !== g);
  e.men.groups.push({ leader: g.leader, members });
  for (const m of [g.leader, ...members] as Man[]) { m.x = VOID; m.y = VOID; m.doing = WALK; m.unkF8 &= 0xf0; } // число: младшие 4 бита — подклетка
  return s;
}

const FOE_TRIBE = 1; // число: племя врага (как бои этапа 8, states/built/combat.ts)
const DIR_LEFT = 6; // число: направление 6 — влево (DAT_085c1060)
/** Клетка врагов при сборке — «особая клетка» 25 (cProvince::vslot1, core/placemen.ts: (112, 210) ✅ s3-built). Где они встанут,
 *  решает вход: люди племён ИИ (0…7, не игрок) при боевом ИИ ставит cBattleAI, не FUN_081ca040 (placemen.ts skip 📖 этап 17). */
const FOE_AT = { x: 112, y: 210 }; // число: клетка людей
export const C77_FOES = 10; // число: врагов. Один сдаётся сразу (капитуляция, шаг 16 cProvince::Do: перевес R ≥ 10 📖, battle.ts surrenderLoser): у 25 ≈ 57 бойцов

/** Мечники племени 1 в 25 — при входе в провинции «враги и свои»: тревога (hostilesPresent, FUN_081d7e40 📖). */
export function c77AddFoes(s: GameState, env: BuildEnv, n = C77_FOES): Man[] {
  const p = s.save.game.realm.provinces.items[HOME];
  return Array.from({ length: n }, (_, k) => tribeMan(s, env.params, p, 'Swordsman', FOE_TRIBE, FOE_AT.x, FOE_AT.y + 2 * k, DIR_LEFT)); // число: через строку
}
/** c77Entry + враги: тот же отряд 1612 в точке входа, в провинции — тревога. */
export function c77Alarm(start: GameState, env: BuildEnv | undefined): GameState {
  if (!env) throw new Error('c77-alarm: нужен BuildEnv (параметры selap)');
  const s = c77Entry(start);
  c77AddFoes(s, env);
  return s;
}

export const C77_KNIGHT_TEAM = 12; // число: всадников в отряде MainKnight (как отряд 1612 в c77-entry)
export const C77_RIDER_SINGLES = 4; // число: всадников-одиночек в той же точке входа
/** Всадники: командир MainKnight (каста 36, cFormationLeader) с отрядом Lovas (каста 17) и одиночки Lovas — в точке входа `entry`
 *  25, без места, doing 1 (как c77Entry). Люди — «консольные» (states/built/combat.ts tribeMan: характеристики новичка по
 *  Man_RecalcStats, поля класса по касте), племя игрока. */
export function c77Riders(start: GameState, env: BuildEnv | undefined, entry = 0): GameState {
  if (!env) throw new Error('c77-riders: нужен BuildEnv (параметры selap)');
  const s = startNewGame(start);
  const p = s.save.game.realm.provinces.items[HOME], l = p.men[TRIBE];
  const e = p.enterPositions[entry];
  if (!e) throw new Error(`c77: нет точки входа ${entry} у 25`);
  const mk = (name: string) => tribeMan(s, env.params, p, name, TRIBE, VOID, VOID, 0); // число: направление 0
  const leader = mk('MainKnight');
  const team = Array.from({ length: C77_KNIGHT_TEAM }, () => mk('Lovas'));
  const singles = Array.from({ length: C77_RIDER_SINGLES }, () => mk('Lovas'));
  const made = new Set([leader, ...team, ...singles]);
  l.singles = l.singles.filter(m => !made.has(m)); // tribeMan кладёт в одиночки провинции — переносим в точку входа
  e.men.groups.push({ leader, members: team });
  e.men.singles.push(...singles);
  for (const m of made) { m.x = VOID; m.y = VOID; m.doing = WALK; m.unkF8 &= 0xf0; } // число: младшие 4 бита — подклетка
  if (CASTES[leader.caste] !== 'MainKnight') throw new Error('c77-riders: каста');
  return s;
}

const US_PER_MS = 1000; // число: мкс в мс (сутки Realm — msPerDay мс)
const MAX_DAYS = 30; // число: предел ожидания «отряд встал в городе», суток
const UNIT_TRIBE = 4, UNIT_X = 10, UNIT_Y = 11; // число: поля записи cRealmUnit — племя, точка на карте (как states/built/feedback-35b.ts)
/** Палатка: отряд 1612 с C77_MEMBERS мечниками — отрядом Realm в городе своей 25 (march 25 → 25: GoTown + Wait), пауза. Дальше
 *  (у человека — окно команды отряду → Tent → Pause, cUCMDTenting → Realm_EnterOwnProvince ✅ М4, b35-tent-own2): палатка в (0, 0),
 *  люди внутри; вход в 25 — палатка у центра (FUN_0813c010), люди рядом (FUN_081ce810). Собрано командами (как feedback-35b.ts). */
export function c77Tent(start: GameState, env: BuildEnv | undefined): GameState {
  if (!env?.play) throw new Error('c77-tent: нужен env.play (модули игры; каталог лаборатории даёт его сам)');
  const s = startNewGame(start);
  const r = createRunner(s, env.play, env.params, undefined, env.world);
  const run = (...cs: Command[]) => {
    for (const c of cs) r.send(c);
    const bad = r.stepBy(0).filter(e => e.type === 'unhandled');
    if (bad.length) throw new Error(`c77-tent: команда не исполнена: ${JSON.stringify(bad)}`);
  };
  run({ type: 'enterProvince', province: HOME }, { type: 'leaveProvince' }); // заставка Ok → 25 → Escape
  const l = s.save.game.realm.provinces.items[HOME].men[TRIBE];
  const g = l.groups.find(x => x.leader.index === C77_LEADER);
  if (!g) throw new Error(`c77-tent: нет командира ${C77_LEADER}`);
  const members = l.singles.filter(m => m.caste === SWORDSMAN && !m.building && !m.workBuilding && m.cur[0] > 0).slice(0, C77_MEMBERS);
  if (members.length < C77_MEMBERS) throw new Error('c77-tent: мало мечников-одиночек');
  l.singles.push(...g.members);
  l.singles = l.singles.filter(m => !members.includes(m));
  g.members = members;
  run({ type: 'march', tribe: TRIBE, from: HOME, to: HOME, count: 1 + members.length, men: [C77_LEADER] }, { type: 'resume' });
  const realm = s.save.game.realm, town = realm.crosses.items[realm.provinces.items[HOME].town].fields;
  const waiting = () => realm.realmUnits.items.some(u => u.fields[UNIT_TRIBE] === TRIBE && u.fields[UNIT_X] === town[0] && u.fields[UNIT_Y] === town[1]
    && u.cmds.items.at(-1)?.cls === 'cUCMDWait' && u.currentCmd === u.cmds.items.length - 1);
  for (let k = 0; k < MAX_DAYS && !waiting(); k++) r.stepBy(realm.msPerDay * US_PER_MS);
  if (!waiting()) throw new Error('c77-tent: отряд не встал в городе 25');
  run({ type: 'pause' });
  s.save = readSave(saveGame(s));
  return s;
}

export const C77_STATES: readonly BuiltState[] = [
  {
    id: 'c77-entry',
    title: 'Командир Comm1 с отрядом в точке входа 25 — после входа зажат своими (сохранены шедшими)',
    description: `Новая партия, своя 25: Comm1 №${C77_LEADER} (строевой) с ${C77_MEMBERS} мечниками — в точке входа 0 провинции 25, без ` +
      'места, doing 1 (как люди точки входа в сохранении человека save07). Вход в 25 ставит их волной от точки, командира — после ' +
      'подчинённых (с краю, 5 из 8 соседних клеток заняты своими); все стоят (doing 0). Приказ командиру «идти» — путь без проверки ' +
      'соседей, ждёт, пока свои разойдутся, и идёт; в охрану не уходит (замечание 47, этап 77). ' +
      `Смотреть: view=play&state=built/c77-entry&cmd=enterProvince:province=${HOME}.`,
    build: s => c77Entry(s),
  },
  {
    id: 'c77-alarm',
    title: 'То же + 10 мечников племени 1 в 25 — при входе тревога (враги и свои)',
    description: `c77-entry и ${C77_FOES} мечников племени 1 («консольные», states/built/combat.ts); их место при входе ставит боевой ИИ ` +
      '(у города). В провинции враги и свои — тревога (hostilesPresent): у командира в кольце своих при упоре работает ветка «надо ' +
      'охранять» (FUN_080a0400) — строевому приказ заново, не охрана (этап 77). Смотреть: ' +
      `view=play&state=built/c77-alarm&cmd=enterProvince:province=${HOME}; выделить ${C77_LEADER}, «идти» или правый щелчок по врагу (w — к бою).`,
    build: (s, env) => c77Alarm(s, env),
  },
  {
    id: 'c77-riders',
    title: 'Всадники: MainKnight с 12 Lovas и 4 Lovas-одиночки в точке входа 25 (сохранены шедшими)',
    description: `Новая партия, своя 25: командир MainKnight (каста 36, строевой cFormationLeader) с ${C77_KNIGHT_TEAM} всадниками Lovas ` +
      `(каста 17) и ${C77_RIDER_SINGLES} всадника-одиночки — в точке входа 0, без места, doing 1, как c77-entry. У Lovas и MainKnight ` +
      'нет своих vslot движения (cMan_Lovas.c, cMan_MainKnight.c 📖) — путь и шаг общие, отличается скорость (CASTE_PROPS speed). ' +
      `Смотреть: view=play&state=built/c77-riders&cmd=enterProvince:province=${HOME}; выделить командира, «идти».`,
    build: (s, env) => c77Riders(s, env),
  },
  {
    id: 'c77-tent',
    title: 'Палатка: отряд Realm 1612 + 12 мечников в городе 25 (пауза) — приказ Tent, вход, приказ командиру',
    description: `Новая партия: ${C77_LEADER} с ${C77_MEMBERS} мечниками — отрядом Realm (march 25 → 25: GoTown + Wait) в городе своей 25, ` +
      'пауза. Как у человека: щелчок по отряду → правый по 25 → Tent → Pause — отряд входит палаткой (палатка в (0, 0), люди внутри, ' +
      '✅ М4, b35-tent-own2); вход в 25 — палатка у центра, люди рядом; приказ командиру «идти» — идёт (этап 77, критерий 1: «после ' +
      'входа палаткой»).',
    build: (s, env) => c77Tent(s, env),
  },
];
