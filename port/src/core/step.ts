// Такт симуляции: step(состояние, {dt, команды}, модули, параметры) → {состояние, события}.
// Чистая функция: вход не меняется (работает на structuredClone), настенных часов не читает — dt приходит снаружи
// (шов Clock). Тот же вход → тот же результат (тест determinism.test.ts). stepInPlace — то же на месте (игровой цикл).
//
// Порядок — как в оригинале (time.md §3; decomp cApplication.c FUN_081f97e0 / FUN_081f94a0, _other FUN_081fa470):
//   1. таймер Realm получает dt (если не заперт);
//   2. команды по порядку: ядро (время, экран), иначе модули по очереди economy, combat, magic, realm, ai, missions;
//   3. экран Realm — кадр Realm:
//        n = min(прошло_мс / мс_на_сутки, 10);
//        если n: realm.unitsAdvance(n); пока n и партия идёт: [missions.day; ai.think за племена 0…7 ≠ игрок;
//                realm.day]; дата +1; n−1.  Событие days; сброс таймера (остаток теряется);
//                magic.provincesPass? (пирамиды), economy.provincesPass; missions.afterDays;
//        missions.check каждый кадр;
//      экран провинции — не больше одного кадра провинции на такт, раз в 83 333 мкс без догона:
//        economy.provinceFrame? (здания FUN_0813c1b0 — первыми, 📖 этап 7), combat.provinceFrame, magic.provinceFrame,
//        missions.provinceFrame? (MissionList_TickResults — шаг 13 cProvince::Do, этап 12),
//        ai.provinceFrame (❓ порядок остальных внутри cProvince::Do — этапы 8, 9, 11).
//   Вход в провинцию: economy.provinceEnter? → мана ИИ → ai.provinceEnter? (AISpawnArmy, AIPlaceWorkers) → люди без места
//   (cProvince::vslot1 0x81c81d0) → missions.provinceEnter? (список миссий и MissionList_Start 0x81c8f83).
//   Выход из провинции: missions.provinceLeave? (MissionList_OnLeaveProvince, FinishDecided — FUN_080bb590), затем
//   magic.provinceLeave? (деструкторы заклинаний), economy.provinceLeave? (cProvince::vslot2 0x81c9110 —
//   снесённые постройки, наместник), ai.provinceLeave? (AIMenToArmy владельца при входе), затем realm.provinceLeave?
//   (FUN_081fa220 — люди в постройках-выходах уходят отрядом Realm).

import type { Command, GameEvent } from './command.ts';
import type { Params } from './params/index.ts';
import type { GameState } from './state.ts';
import { SIM_ASPECTS, type ModuleSet, type SimContext, type SpellCaster, type World } from './seams.ts';
import {
  PROVINCE_FRAME_US, clampTimeScale, provinceFrameDue, daysForFrame, msPerDayForScale, timerAdvance, timerElapsedMs,
  timerForceUnlock, timerLock, timerLocked, timerReset, timerUnlock,
} from './time.ts';
import { addDays } from './calendar.ts';
import { aiManaOnProvinceEnter } from './newgame.ts';
import { placeVoidMen } from './placemen.ts';
import { realmGameEnd } from './gameend.ts';

/** Племена с ИИ державы: 0…7 кроме игрока (FUN_081f94a0: `bVar7 < 8`). */
export const AI_TRIBES = 8; // число: FUN_081f94a0, цикл bVar7 < 8

export interface StepInput {
  /** Настенное время с прошлого такта, мкс (от Clock; 0 — время не шло). */
  dtUs: number;
  commands?: readonly Command[];
}

export interface StepResult { state: GameState; events: GameEvent[] }

/** Чистый такт: копия состояния + stepInPlace. */
export function step(state: GameState, input: StepInput, mods: ModuleSet, params: Params, world?: World): StepResult {
  const s = structuredClone(state);
  const events = stepInPlace(s, input, mods, params, world);
  return { state: s, events };
}

/** Такт на месте: меняет `s`, возвращает события. */
export function stepInPlace(s: GameState, input: StepInput, mods: ModuleSet, params: Params, world?: World): GameEvent[] {
  const events: GameEvent[] = [];
  const ctx: SimContext = {
    params,
    terrain: world ? p => world.terrain(p) : undefined,
    tribeDescr: world?.tribeDescr ? t => world.tribeDescr!(t) : undefined,
    gameText: world?.gameText ? p => world.gameText!(p) : undefined,
    rng: s.rng.main,
    emit: e => {
      events.push(e);
      if (e.type === 'provinceOwner') mods.missions.ownerChanged?.(s, e.province, e.from, e.to, ctx); // Province_ChangeOwner 0x81d68c1 → миссии
    },
    dispatch: c => { applyCommand(s, c, mods, ctx); },
    stepToward: mods.combat.stepToward ? (st, p, m, g) => mods.combat.stepToward!(st, p, m, g, ctx) : undefined,
    manOrdered: mods.combat.ordered ? m => mods.combat.ordered!(m) : undefined,
    spellBody: mods.combat.spellBody ? (st, p) => mods.combat.spellBody!(st, p, ctx) : undefined,
  };
  (ctx as { spells?: SpellCaster }).spells = mods.magic.caster?.(ctx); // шов магии видит тот же ctx (этап 9)
  s.tick++;
  timerAdvance(s.timer, Math.max(0, Math.trunc(input.dtUs)));
  for (const c of input.commands ?? []) applyCommand(s, c, mods, ctx);
  if (s.screen.kind === 'realm') realmFrame(s, mods, ctx);
  else provinceTick(s, Math.max(0, Math.trunc(input.dtUs)), mods, ctx);
  return events;
}

// ------------------------------------------------------------------ команды

/** FUN_081f93f0: запереть; если был не заперт — сообщение «пауза». */
function lockRealm(s: GameState, ctx: SimContext): void {
  if (!timerLocked(s.timer)) ctx.emit({ type: 'paused' });
  timerLock(s.timer);
}

/** FUN_081f9470: снять все запирания, сообщение «пошло». */
function resumeRealm(s: GameState, ctx: SimContext): void {
  timerForceUnlock(s.timer);
  ctx.emit({ type: 'resumed' });
}

/** FUN_081f9430: снять одно; если отперт — «пошло». */
function unlockRealm(s: GameState, ctx: SimContext): void {
  if (!timerUnlock(s.timer)) ctx.emit({ type: 'warning', text: 'cGameTimer::Unlock() : object is not locked' });
  if (!timerLocked(s.timer)) ctx.emit({ type: 'resumed' });
}

function setMsPerDay(s: GameState, msPerDay: number, ctx: SimContext): void {
  s.save.game.realm.msPerDay = msPerDay;
  ctx.emit({ type: 'timeScale', msPerDay });
}

function applyCommand(s: GameState, c: Command, mods: ModuleSet, ctx: SimContext): void {
  switch (c.type) {
    case 'pause': lockRealm(s, ctx); return;
    case 'resume':
      if (s.screen.kind !== 'realm') return reject(c, 'в провинции время Realm заперто', ctx);
      resumeRealm(s, ctx); return;
    case 'timeLock': lockRealm(s, ctx); return;
    case 'timeUnlock': unlockRealm(s, ctx); return;
    case 'timeScale': setMsPerDay(s, msPerDayForScale(clampTimeScale(c.value)), ctx); return;
    case 'speedKey': { // FUN_081f9390
      const v = Math.trunc(c.value);
      if (!timerLocked(s.timer)) {
        if (v < 0) return;
        if (v === 0) { lockRealm(s, ctx); return; }
      } else {
        if (v < 1) return;
        resumeRealm(s, ctx);
      }
      setMsPerDay(s, msPerDayForScale(v), ctx);
      return;
    }
    case 'enterProvince': {
      if (s.screen.kind !== 'realm') return reject(c, 'уже в провинции', ctx);
      const n = s.save.game.realm.provinces.items.length;
      if (!(c.province >= 0 && c.province < n)) return reject(c, `нет провинции ${c.province}`, ctx);
      lockRealm(s, ctx); // FUN_081fa470: FUN_081f93f0 до цикла провинции
      // cProvince::vslot1 0x81c81d0 (вход): экономика входа (Governor_Run, Emulate, EatHealBirth) — шов economy, затем мана ИИ
      mods.economy.provinceEnter?.(s, c.province, ctx);
      aiManaOnProvinceEnter(s.save, ctx.params);
      mods.ai.provinceEnter?.(s, c.province, ctx); // AISpawnArmy, AIPlaceWorkers (там же, после маны; этап 11)
      // FUN_081ca040 (там же, после маны): люди без места — на карту (placemen.ts); нужна карта провинции (шов World)
      const terrain = ctx.terrain?.(c.province);
      if (terrain) placeVoidMen(s.save, c.province, terrain);
      s.screen = { kind: 'province', province: c.province, accUs: PROVINCE_FRAME_US, frames: 0, owner: s.save.game.realm.provinces.items[c.province].owner };
      mods.missions.provinceEnter?.(s, c.province, ctx); // список миссий провинции и MissionList_Start (0x81c8f83, конец входа; этап 12)
      ctx.emit({ type: 'enteredProvince', province: c.province });
      return;
    }
    case 'leaveProvince': {
      if (s.screen.kind !== 'province') return reject(c, 'не в провинции', ctx);
      const p = s.screen.province;
      mods.missions.provinceLeave?.(s, p, ctx); // MissionList_OnLeaveProvince + FinishDecided — первыми (FUN_080bb590; этап 12)
      mods.magic.provinceLeave?.(s, p, ctx); // ChangeToRealMode жрецов и удаление ufoList: деструкторы заклинаний (этап 9) ❓ порядок
      const ownerAtEnter = s.screen.owner ?? s.save.game.realm.provinces.items[p].owner;
      mods.economy.provinceLeave?.(s, p, ctx); // cProvince::vslot2 0x81c9110: снесённые постройки, наместник
      mods.ai.provinceLeave?.(s, p, ownerAtEnter, ctx); // там же: AIMenToArmy владельца при входе (DAT_0865aa8c; этап 11)
      s.screen = { kind: 'realm' };
      unlockRealm(s, ctx); // FUN_081f9430
      if (!timerLocked(s.timer)) lockRealm(s, ctx); // и сразу снова пауза
      mods.realm.provinceLeave?.(s, p, ctx); // FUN_081fa220: люди в постройках-выходах → отряды Realm (этап 10)
      ctx.emit({ type: 'leftProvince', province: p });
      checkOutcome(s, mods, ctx); // FUN_081fa4f0 в конце FUN_081fa470
      return;
    }
  }
  for (const a of SIM_ASPECTS) if (mods[a].command?.(s, c, ctx)) return;
  reject(c, 'ни один модуль не исполнил', ctx);
}

function reject(c: Command, reason: string, ctx: SimContext): void {
  ctx.emit({ type: 'unhandled', command: c, reason });
}

// ------------------------------------------------------------------ кадры

/** FUN_081f97e0 — кадр Realm. */
function realmFrame(s: GameState, mods: ModuleSet, ctx: SimContext): void {
  const realm = s.save.game.realm;
  let n = daysForFrame(timerElapsedMs(s.timer), realm.msPerDay);
  if (n) {
    mods.realm.unitsAdvance(s, n, ctx);
    let passed = 0;
    // вход в провинцию посреди суток (миссия ведёт игрока в провинцию — FUN_081fa470 из Initialize, этап 12): у оригинала
    // цикл провинции идёт внутри суточного шага; в порте оставшиеся сутки кадра не идут — игрок уже в провинции
    while (n && s.flow === 'playing' && s.screen.kind === 'realm') {
      dailyTasks(s, mods, ctx);
      realm.day = addDays(realm.day, 1); // cTomyTime(0,0,1) + FUN_081a2180
      passed++;
      n--;
    }
    ctx.emit({ type: 'days', count: passed, day: realm.day });
    timerReset(s.timer); // FUN_081f5860
    mods.magic.provincesPass?.(s, passed, ctx); // vslot14 пирамид из Building_Emulate (этап 9) — до сдвига lastEmulateDay
    mods.economy.provincesPass(s, ctx); // FUN_081faba0
    mods.missions.afterDays(s, ctx); // FUN_081fa6a0
  }
  checkOutcome(s, mods, ctx); // FUN_081fa4f0
}

/** FUN_081f94a0 — суточные дела. */
function dailyTasks(s: GameState, mods: ModuleSet, ctx: SimContext): void {
  mods.missions.day(s, ctx);
  const player = s.save.game.playerTribe;
  for (let t = 0; t < AI_TRIBES; t++) {
    if (t === player) continue;
    const cmds = mods.ai.think({ tribe: t, state: s, memory: s.save.game.empireAI[t] ?? null }, ctx);
    for (const c of cmds) applyCommand(s, c, mods, ctx);
  }
  mods.realm.day(s, ctx);
}

/** FUN_081fa4f0: исход партии — шов миссий, иначе условие ядра Realm_CheckGameEnd 0x81fa4f0 (gameend.ts; у оригинала
 *  его зовёт Realm, а обработчик миссий только получает код — поэтому работает и на заглушке миссий). */
function checkOutcome(s: GameState, mods: ModuleSet, ctx: SimContext): void {
  if (s.flow !== 'playing') return;
  const r = mods.missions.check(s, ctx);
  if (r) {
    if (typeof r === 'string') { s.flow = r; ctx.emit({ type: 'outcome', result: r }); return; }
    s.flow = r.result; ctx.emit({ type: 'outcome', result: r.result, code: r.code }); return;
  }
  const e = realmGameEnd(s, ctx.params);
  if (e) { s.flow = e.result; ctx.emit({ type: 'outcome', result: e.result, code: e.code }); }
}

/** Кадр провинции раз в 83 333 мкс (provinceFrameDue: в ближайший такт); за такт не больше одного, отставание не догоняется
 *  (как ограничитель cProvince::Do). */
function provinceTick(s: GameState, dtUs: number, mods: ModuleSet, ctx: SimContext): void {
  const sc = s.screen;
  if (sc.kind !== 'province') return;
  const d = provinceFrameDue(sc.accUs, dtUs);
  sc.accUs = d.accUs;
  if (!d.due) return;
  sc.frames++;
  mods.economy.provinceFrame?.(s, sc.province, ctx); // FUN_0813c1b0 (здания) — до людей
  mods.combat.provinceFrame(s, sc.province, ctx);
  mods.magic.provinceFrame(s, sc.province, ctx);
  mods.missions.provinceFrame?.(s, sc.province, ctx); // MissionList_TickResults — шаг 13, до боевого ИИ (этап 12)
  if (s.screen.kind !== 'province') return; // миссия вывела игрока на Realm (провал М6: prov+0x40aad, этап 12)
  mods.ai.provinceFrame?.(s, sc.province, ctx);
}
