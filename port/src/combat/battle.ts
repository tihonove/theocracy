// Состояние боя провинции — mechanics.md §6.1–6.3, §6.5 (FUN_081d7e40, шаг 4 кадра; капитуляция — шаг 16). Здесь —
// флаг боя, начало (сброс приказов), конец через 50 кадров без врагов (смена владельца, пересчёт владельца, данные окна
// итогов cVOBattleStat, флаг выхода из провинции +0x40aad), решение о капитуляции и переход племени. Смена владельца и
// переход людей — capture.ts; GAME OVER — ядро (core/gameend.ts) при выходе в Realm. Пометки: ✅ эталон / 📖 код / ❓.

import { rndScaled, type GameState, type Man, type ManList } from '../core/index.ts';
import { isAlive } from './fighter.ts';
import { isFighter } from './formulas.ts';
import { provLive, type BattleState, type BattleSummary } from './live.ts';
import { fighterFor, goToWork, type MoveCtx } from './move.ts';
import { changeOwner, isStrong, recountOwner, transferTribe } from './capture.ts';

const TRIBES = 11; // число: племена 0…10
const TRIBE_ITEMS = 9; // число: племя 9 — предметы на карте
const STAT_FRAMES = 50; // число: DAT_084c80c4 = 50 — кадров до конца боя без врагов
const CATS = 7; // число: категорий окна итогов (cMan vslot43)
/** Категория человека для окна итогов — cMan_<класс>::vslot43 (0 герои, Cortes, BigVampire; 1 жрецы; 2 воины; 3 работники;
 *  4 рабы; 5 животные; 6 наместник), по касте 📖 (константы методов классов). */
export const STAT_CATEGORY: readonly number[] = [ // число: категория по касте 0…41
  1, 2, 5, 2, 2, -1, 2, 6, 3, -1, 2, -1, -1, 0, 3, 3, 2, 2, 2, 3, 3, 1, 1, 1, 1, 4, 2, 1, 5, 2, 3, 2, 3, 0, 0, 0, 2, 2, 2, 0, 2, 5, // число: vslot43 касты (−1 — нет класса)
];
const SURRENDER_MIN = 20, SURRENDER_N = 31; // число: DAT_084ca13d := trunc(20 + 31·Rnd) — следующая проверка через 20…50 кадров
const SURRENDER_TRIBES = 8; // число: проверка капитуляции — племена 0…7
const SURRENDER_R = 10, SURRENDER_R_STRONG = 20; // число: перевес для сдачи: 10, при «сильном» человеке у врага (vslot 0x5c/0x8c) — 20
const SPAIN = 6; // число: испанцы (6) — не сдаются по перевесу
const PCT = 100; // число: проценты
const DRAGON_PROVINCE = 0x2b; // число: FUN_081d7e40 — провинция 0x2b (43) с нерешённой миссией считается «врагом»

/** Замена решений боя (тесты, лаборатория). Без хуков — правила оригинала (capture.ts). */
export interface BattleHooks {
  /** Province_TransferTribe(провинция, из, в, цепочка 1): капитуляция. */
  transfer?(from: number, to: number): void;
  /** Конец боя: Province_ChangeOwner / FUN_081c94c0 / окно итогов (FUN_081d85d0). */
  end?(b: BattleState): void;
  /** Миссии провинции (prov+0x40aa4 ≠ 0): слот 13 MissionList_AllowAutoBattle и слот 14 MissionList_AllSlot14 — можно ли сдаться
   *  врагу / игроку (шаг 16 cProvince::Do 0x81dad36, 0x81dad5e, 0x81dae1d). Нет — разрешено (провинция без миссий). Этап 41. */
  allow?: { autoBattle(): boolean; surrender(): boolean; keepsBattle?(): boolean; allDone?(): boolean };
}

/** Запрос к обработчику миссий для боя (модуль боя миссий не видит — подставляет реестр: missions allowAutoBattle/allowSurrender). */
export interface MissionGate {
  autoBattle(s: GameState, province: number): boolean; surrender(s: GameState, province: number): boolean;
  /** MissionList_AnyKeepsBattle 0x820f1a0 и FUN_0820f240 (все миссии решены) — вопросы FUN_081d7e40 к списку (этап 51). */
  keepsBattle?(s: GameState, province: number): boolean; allDone?(s: GameState, province: number): boolean;
}

/** FUN_08147e70: в списке племени есть живой (подчинённые — только при живом командире) 📖. */
export function anyAlive(l: ManList | undefined): boolean {
  if (!l) return false;
  for (const g of l.groups) if (isAlive(g.leader) || false) return true;
  for (const m of l.singles) if (isAlive(m)) return true;
  for (const g of l.groups) if (isAlive(g.leader) && g.members.some(isAlive)) return true;
  return false;
}

/** Живые по категориям (FUN_08148520): игрок и «враги» (не игрок, не племя 9) 📖. */
export function census(c: MoveCtx): { player: number[]; enemy: number[] } {
  const player = new Array<number>(CATS).fill(0), enemy = new Array<number>(CATS).fill(0);
  c.p.men.forEach((l, t) => {
    if (t === TRIBE_ITEMS || !l) return;
    for (const m of [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles]) {
      const k = STAT_CATEGORY[m.caste];
      if (!isAlive(m) || k === undefined || k < 0) continue;
      (t === c.env.playerTribe ? player : enemy)[k]++;
    }
  });
  return { player, enemy };
}

/** cProvince::cProvince / вход (vslot1): battleSituation 0, battleEnding 0, battleStatFrames := 50 📖 (0x81c… строки 18632–18636,
 *  18803–18805 разбора). */
export const battleOf = (c: MoveCtx): BattleState => (provLive(c.p).battle ??= {
  hostiles: false, situation: false, ending: false, statFrames: STAT_FRAMES, endFlag: false, before: null, losses: { player: 0, enemy: 0 },
});

/** FUN_081d7e40 (шаг 4 кадра; при входе — `enter`: только флаг) 📖. Враги — живой не-игрок любого племени ≠ 9; бой
 *  начинается, если нет флага боя и (враги или провинция чужая): снимок «до», 50 кадров, всем командирам и одиночкам 11
 *  племён Man_GoToWork(0). Без врагов — счётчик −1 за кадр; 0 — конец боя (хуки Д2), снова 50 кадров. */
export function battleFrame(c: MoveCtx, hooks: BattleHooks = {}, enter = false): void {
  const b = battleOf(c), player = c.env.playerTribe;
  let mine = false, foes = false;
  for (let t = 0; t < TRIBES; t++) {
    if (t === TRIBE_ITEMS || !anyAlive(c.p.men[t])) continue;
    if (t === player) mine = true; else foes = true;
  }
  // точки входа (cEnterPosition с людьми) — этап 12 ❓. Миссии (этап 51) 📖: провинция 0x2b с нерешённой миссией — «враг»
  // (FUN_081ca000 = 0x2b, FUN_0820f240 = 0; только для флага, не для конца боя), список миссий — ИЛИ MissionList_AnyKeepsBattle
  // ✅ b-m7: бой начинается в кадре входа (Man_GoToWork всем — люди идут), хотя врагов нет.
  const dragonFoe = c.province === DRAGON_PROVINCE && hooks.allow?.allDone?.() === false;
  b.hostiles = ((foes || dragonFoe) && mine) || !!hooks.allow?.keepsBattle?.();
  if (enter) return;
  if (!b.situation && (b.hostiles || c.p.owner !== player)) {
    b.before = census(c);
    b.situation = true; b.ending = false; b.statFrames = STAT_FRAMES; b.losses = { player: 0, enemy: 0 };
    c.emit?.({ type: 'battleBegin', province: c.province });
    for (const l of c.p.men) {
      if (!l) continue;
      // Man_GoToWork (FUN_081c78c0) — и поход работника экономики снят (этап 73 ✅ a-newgame: в кадре начала боя носильщики —
      // mode 6, цель +0x174 = 0; дальше cWorker::vslot52 ведёт к месту работы)
      for (const g of l.groups) { goToWork(c, g.leader); c.workerToWork?.(g.leader); }
      for (const m of l.singles) { goToWork(c, m); c.workerToWork?.(m); }
    }
  }
  if (b.statFrames !== 0) {
    if (b.ending) return;
    if (b.situation && !b.hostiles) b.statFrames--;
  }
  if (!b.ending && b.statFrames === 0) { // «Battle situation end.»
    b.situation = false;
    if (hooks.end) hooks.end(b);
    else {
      if (mine && c.p.owner !== player) changeOwner(c, player, true); // Province_ChangeOwner(this, игрок, 1)
      if (foes || (!mine && c.p.owner !== player)) b.endFlag = true;
      recountOwner(c); // FUN_081d85d0 → FUN_081c94c0
    }
    statWindow(c, b, mine, foes); // FUN_081d81d0 → cVOBattleStat
    b.ending = true; b.statFrames = STAT_FRAMES; b.endFlag = true;
  }
}

/** FUN_081d81d0: данные окна итогов (cVOBattleStat) и событие конца боя. `mine` / `foes` — живые люди игрока / чужих. */
function statWindow(c: MoveCtx, b: BattleState, mine: boolean, foes: boolean): void {
  b.summary = summaryOf(c, b);
  const sm = b.summary;
  c.emit?.({ type: 'battleEnd', province: c.province, playerAlive: mine, enemyAlive: foes, losses: { ...b.losses },
    victory: sm.victory, before: sm.before, after: sm.after });
}

/** Выход из цикла кадров провинции (флаг +0x40aad) при идущем бое — FUN_080bb590 после цикла (0x80bbeff) 📖: FUN_081ecab0
 *  (battleSituation +0x40a4c и не battleEnding +0x40a9c) — «Show battlestat, becouse you not waited for visualization.» ✅ журнал
 *  эталона e-lose / e-win (этап 51: Emulate из окна выхода) — FUN_081d85d0: FUN_081c94c0 (пересчёт владельца), окно итогов
 *  FUN_081d81d0, ending := 1, счётчик := 50, +0x40aad := 1. Боя нет или он уже кончился — ничего. */
export function battleLeaveEarly(c: MoveCtx): void {
  const b = battleOf(c), player = c.env.playerTribe;
  if (b.ending || !b.situation) return;
  recountOwner(c);
  let mine = false, foes = false;
  for (let t = 0; t < TRIBES; t++) {
    if (t === TRIBE_ITEMS || !anyAlive(c.p.men[t])) continue;
    if (t === player) mine = true; else foes = true;
  }
  statWindow(c, b, mine, foes);
  b.ending = true; b.statFrames = STAT_FRAMES; b.endFlag = true;
}

/** +0x40aad := 1 — выйти из провинции после кадра (Province_EmulatedBattle 0x81eb450 / Province_EmulatedEscape 0x81eb0f0 в конце;
 *  цикл кадров 0x8181b.. проверяет флаг после cProvince::Do — у оригинала ещё один кадр) 📖, ✅ e-lose / e-win (этап 51). */
export function battleEndFlag(c: MoveCtx): void { battleOf(c).endFlag = true; }

/** Данные окна итогов cVOBattleStat (FUN_081d81d0, ctor 0x80fd8a0) 📖: победа — есть живые люди игрока (FUN_08147e70),
 *  иначе owner == игрок (после пересчёта владельца); переопределение +0x400f0 — только сценарии (Prophecy 0). Числа —
 *  7 категорий (vslot43) × {игрок, враги} × {до — снимок начала боя, после — FUN_081c78c0(this, 0) сейчас}; «после» у
 *  игрока начинается с DAT_0865a980 (бежавшие из автобоя — в тактическом бою 0). Строка People — сумма ❓ (рисует вид).
 *  ✅ окна эталона: B1 р1 «Victory» Warrior 1/1 против 1/0; B6 — «Victory» при 0 своих и 0 врагов. */
export function summaryOf(c: MoveCtx, b: BattleState): BattleSummary {
  const player = c.env.playerTribe;
  const victory = anyAlive(c.p.men[player]) || c.p.owner === player;
  const before = b.before ?? { player: new Array<number>(CATS).fill(0), enemy: new Array<number>(CATS).fill(0) };
  return { victory, before: { player: [...before.player], enemy: [...before.enemy] }, after: census(c) };
}

/** Капитуляция (cProvince::Do шаг 16) 📖: при враге счётчик DAT_084ca13d −1 (начальное 1, при входе не сбрасывается ❓ —
 *  здесь на провинцию); дошёл до 0 — новый trunc(20 + 31·Rnd) и проверка: племена 0…7, главный враг — больше всех живых
 *  людей; суммы HP/ATT/DEF и число — по бойцам; нет бойцов у врага — сдаётся враг (без миссии); нет у игрока — игрок;
 *  иначе (враг не испанцы) R = ⌊⌊ΣHPp/dE⌋ / ⌊ΣHPe/dP⌋⌋ ≥ 10 (≥ 20 при «сильном» человеке у врагов — vslot 0x5c cHero /
 *  0x8c верховный жрец, isStrong). ✅ этап 17 (stages/17-ai-tactics/out/scenarios.md «Капитуляция»): R = 10 и 9, герой,
 *  испанцы, период trunc(20 + 31·Rnd). Решение — событие surrender и хук transfer (переход людей — Д2). */
export function surrenderFrame(c: MoveCtx, hooks: BattleHooks = {}): void {
  const b = battleOf(c), rc = realmLive(c);
  if (!b.hostiles) return;
  rc.surrender = ((rc.surrender ?? 1) - 1) & 0xff; // число: счётчик DAT_084ca13d — байт, общий на игру
  if (rc.surrender) return;
  rc.surrender = rndScaled(c.rng, SURRENDER_N, SURRENDER_MIN);
  const player = c.env.playerTribe;
  const sum = { p: [0, 0, 0, 0], e: [0, 0, 0, 0] }; // HP, ATT, DEF, N
  let main = -1, best = 0, strong = false;
  for (let t = 0; t < SURRENDER_TRIBES; t++) {
    const l = c.p.men[t];
    if (!l) continue;
    let alive = 0;
    const s = t === player ? sum.p : sum.e;
    for (const m of [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles] as Man[]) {
      if (!isAlive(m)) continue;
      alive++;
      if (t !== player && isStrong(m)) strong = true; // vslot 0x5c / 0x8c — у любого живого врага (не только бойца)
      if (isFighter(fighterFor(c, m))) { s[0] += m.cur[0]; s[1] += m.cur[2]; s[2] += m.cur[3]; s[3]++; } // число: HP, ATT, DEF
    }
    if (t !== player && alive > best) { best = alive; main = t; }
  }
  if (best === 0) return;
  const loser = surrenderLoser(sum, main, player, strong, hooks.allow);
  if (loser === null) return;
  const winner = loser === player ? main : player;
  c.emit?.({ type: 'surrender', province: c.province, from: loser, to: winner });
  if (hooks.transfer) hooks.transfer(loser, winner);
  else transferTribe(c, loser, winner, true); // Province_TransferTribe(this, …, 1): «Enemy surrenders.» / «Player surrenders.»
}

/** Кто сдаётся (шаг 16 cProvince::Do 0x81dad20…0x81daee0) 📖: бойцов у врага нет — враг, если миссии провинции разрешают
 *  авторасчёт (слот 13); у игрока нет — игрок, если разрешают сдачу (слот 14); иначе к перевесу: испанцы не сдаются, миссия
 *  без авторасчёта — сдачи нет, R ≥ порога — враг. null — никто. ✅ этап 41 b-m11w (М11: жрец Teotitlan не сдался).
 *  `sum` — [ΣHP, ΣATT, ΣDEF, N] бойцов игрока `p` и врагов `e`; `allow` — нет: провинция без миссий. */
export function surrenderLoser(sum: { p: readonly number[]; e: readonly number[] }, main: number, player: number, strong: boolean,
  allow?: BattleHooks['allow']): number | null {
  if (sum.e[3] === 0 && (!allow || allow.autoBattle())) return main;
  if (sum.p[3] === 0 && (!allow || allow.surrender())) return player;
  if (main === SPAIN) return null;
  if (allow && !allow.autoBattle()) return null;
  if (sum.e[3] === 0 || sum.p[3] === 0) return null; // у оригинала сюда не доходит (слоты 13/14 миссий одни и те же) ❓
  return surrenderRatio(sum.p, sum.e) < surrenderThreshold(strong) ? null : main;
}

/** Перевес R капитуляции (cProvince::Do 0x81da420, ai.md §9) по суммам бойцов [ΣHP, ΣATT, ΣDEF, N] игрока `p` и врагов `e`
 *  (N > 0 у обоих) 📖: dP = ⌊⌊ΣATTp/Np⌋·(100 − ⌊ΣDEFe/Ne⌋)/100⌋, dE — наоборот (u32); R = ⌊⌊ΣHPp/dE⌋ / ⌊ΣHPe/dP⌋⌋.
 *  dP = 0 — сдачи нет (−1); dE = 0 или ⌊ΣHPe/dP⌋ = 0 — враг сдаётся без сравнения (+∞). */
export function surrenderRatio(p: readonly number[], e: readonly number[]): number {
  const dP = Math.trunc(Math.trunc(p[1] / p[3]) * (PCT - Math.trunc(e[2] / e[3])) / PCT) >>> 0;
  const dE = Math.trunc(Math.trunc(e[1] / e[3]) * (PCT - Math.trunc(p[2] / p[3])) / PCT) >>> 0;
  if (dP === 0) return -1;
  const he = Math.trunc(e[0] / dP);
  if (dE === 0 || he === 0) return Number.POSITIVE_INFINITY;
  return Math.trunc(Math.trunc(p[0] / dE) / he);
}
/** Порог R: 10, при «сильном» человеке у врагов (isStrong: герой, верховный жрец) — 20 📖 (0x81daec0 cmp $0x13 / 0x81daec7 cmp $0x9, ✅ этап 17 С4/С6). */
export const surrenderThreshold = (strong: boolean): number => (strong ? SURRENDER_R_STRONG : SURRENDER_R);

/** Живое состояние игры, общее для провинций (не в .tsg): счётчик капитуляции DAT_084ca13d (байт, начальное 1, при входе в
 *  провинцию не сбрасывается) 📖. */
export const realmLive = (c: MoveCtx): RealmCombat => (c.s.save.game.realm.combat ??= {});
export interface RealmCombat { surrender?: number }
declare module '../core/save/types.ts' {
  interface Realm { combat?: RealmCombat }
}
