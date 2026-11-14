// Состояние боя провинции — mechanics.md §6.1–6.3, §6.5 (FUN_081d7e40, шаг 4 кадра; капитуляция — шаг 16). Здесь —
// флаг боя, начало (сброс приказов), конец через 50 кадров без врагов, снимки и потери для окна итогов, решение о
// капитуляции. Смена владельца, переход людей (Province_TransferTribe), окно итогов и GAME OVER — кусок Д2: события и
// хуки BattleHooks. Пометки: ✅ эталон / 📖 код / ❓ предположение.

import { rndScaled, type Man, type ManList } from '../core/index.ts';
import { isAlive } from './fighter.ts';
import { isFighter } from './formulas.ts';
import { provLive, type BattleState } from './live.ts';
import { fighterFor, goToWork, type MoveCtx } from './move.ts';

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

/** Куда кадр боя отдаёт решения куска Д2 (смена владельца, переход племени, окно итогов). Без хуков — только события. */
export interface BattleHooks {
  /** Province_TransferTribe(провинция, из, в): капитуляция. */
  transfer?(from: number, to: number): void;
  /** Конец боя: Province_ChangeOwner / FUN_081c94c0 / окно итогов (FUN_081d85d0). */
  end?(b: BattleState): void;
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

export const battleOf = (c: MoveCtx): BattleState => (provLive(c.p).battle ??= {
  hostiles: false, situation: false, ending: false, statFrames: 0, endFlag: false, before: null, losses: { player: 0, enemy: 0 },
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
  // точки входа (cEnterPosition с людьми) и миссии (№43, MissionList_AnyKeepsBattle) — этап 12 ❓
  b.hostiles = foes && mine;
  if (enter) return;
  if (!b.situation && (b.hostiles || c.p.owner !== player)) {
    b.before = census(c);
    b.situation = true; b.ending = false; b.statFrames = STAT_FRAMES; b.losses = { player: 0, enemy: 0 };
    c.emit?.({ type: 'battleBegin', province: c.province });
    for (const l of c.p.men) {
      if (!l) continue;
      for (const g of l.groups) goToWork(c, g.leader);
      for (const m of l.singles) goToWork(c, m);
    }
  }
  if (b.statFrames !== 0) {
    if (b.ending) return;
    if (b.situation && !b.hostiles) b.statFrames--;
  }
  if (!b.ending && b.statFrames === 0) {
    b.situation = false;
    if (foes || (!mine && c.p.owner !== player)) b.endFlag = true;
    c.emit?.({ type: 'battleEnd', province: c.province, playerAlive: mine, enemyAlive: foes, losses: { ...b.losses } });
    hooks.end?.(b);
    b.ending = true; b.statFrames = STAT_FRAMES; b.endFlag = true;
  }
}

/** Капитуляция (cProvince::Do шаг 16) 📖: при враге счётчик DAT_084ca13d −1 (начальное 1, при входе не сбрасывается ❓ —
 *  здесь на провинцию); дошёл до 0 — новый trunc(20 + 31·Rnd) и проверка: племена 0…7, главный враг — больше всех живых
 *  людей; суммы HP/ATT/DEF и число — по бойцам; нет бойцов у врага — сдаётся враг (без миссии); нет у игрока — игрок;
 *  иначе (враг не испанцы) R = ⌊⌊ΣHPp/dE⌋ / ⌊ΣHPe/dP⌋⌋ ≥ 10 (≥ 20 при «сильном» человеке ❓ vslot 0x5c/0x8c — не разобран,
 *  считается, что нет). Решение — событие surrender и хук transfer (переход людей — Д2). */
export function surrenderFrame(c: MoveCtx, hooks: BattleHooks = {}): void {
  const pc = provLive(c.p), b = battleOf(c);
  if (!b.hostiles) return;
  pc.surrender = (pc.surrender ?? 1) - 1;
  if (pc.surrender & 0xff) return; // число: счётчик — байт
  pc.surrender = rndScaled(c.rng, SURRENDER_N, SURRENDER_MIN);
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
      if (isFighter(fighterFor(c, m))) { s[0] += m.cur[0]; s[1] += m.cur[2]; s[2] += m.cur[3]; s[3]++; } // число: HP, ATT, DEF
    }
    if (t !== player && alive > best) { best = alive; main = t; }
  }
  if (best === 0) return;
  let loser: number;
  if (sum.e[3] === 0) loser = main; // миссия (MissionList_AllowAutoBattle) — этап 12 ❓
  else if (sum.p[3] === 0) loser = player;
  else {
    if (main === SPAIN) return;
    const dP = Math.trunc(Math.trunc(sum.p[1] / sum.p[3]) * (PCT - Math.trunc(sum.e[2] / sum.e[3])) / PCT) >>> 0;
    const dE = Math.trunc(Math.trunc(sum.e[1] / sum.e[3]) * (PCT - Math.trunc(sum.p[2] / sum.p[3])) / PCT) >>> 0;
    if (dP === 0) return;
    const he = Math.trunc(sum.e[0] / dP);
    if (dE !== 0 && he !== 0) {
      const r = Math.trunc(Math.trunc(sum.p[0] / dE) / he);
      if (r < (strong ? SURRENDER_R_STRONG : SURRENDER_R)) return;
    }
    loser = main;
  }
  const winner = loser === player ? main : player;
  c.emit?.({ type: 'surrender', province: c.province, from: loser, to: winner });
  hooks.transfer?.(loser, winner);
}
