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
//                письмо державы игроку (diplomacyLetter из хода ИИ) прерывает сутки: такт кончается, остаток — в начале
//                следующего такта, до команд, и при запертом времени (dayRest.letter, этап 90);
//                magic.provincesPass? (пирамиды), economy.provincesPass; missions.afterDays;
//        missions.check каждый кадр; карта Realm, если сброшена, — обзор провинций и знакомства (realmmap.ts, этап 94);
//      экран провинции — не больше одного кадра провинции на такт, раз в 83 333 мкс без догона:
//        economy.provinceFrame? (здания FUN_0813c1b0 и люди экономики; при настоящем бое — из его кадра после шага 4, этап 73), combat.provinceFrame, magic.provinceFrame,
//        missions.provinceFrame? (MissionList_TickResults — шаг 13 cProvince::Do, этап 12);
//        ai.provinceFrame — из кадра боя на шаге 14 (SimContext.provinceAi, этап 17; ❓ в порте раньше миссий).
//   Вход в провинцию: combat.shellEnter? (панель оболочки) → economy.provinceEnter? → мана ИИ → ai.provinceEnter? (AISpawnArmy,
//   [mapPrep: combat.mapPrep? и economy.placeBuildings?], AIPlaceWorkers) → люди без места (cProvince::vslot1 0x81c81d0) →
//   missions.provinceEnter? (список миссий и MissionList_Start 0x81c8f83) → combat.radarPrep? (земля радара).
//   Выход из провинции: missions.provinceLeave? (MissionList_OnLeaveProvince, FinishDecided — FUN_080bb590), затем
//   magic.provinceLeave? (деструкторы заклинаний), economy.provinceLeave? (cProvince::vslot2 0x81c9110 —
//   снесённые постройки, наместник), ai.provinceLeave? (AIMenToArmy владельца при входе), затем realm.provinceLeave?
//   (FUN_081fa220 — люди в постройках-выходах уходят отрядом Realm).

import type { Command, GameEvent } from './command.ts';
import type { Params } from './params/index.ts';
import type { DayRest, GameState } from './state.ts';
import type { RngState } from './random.ts';
import { mapEditsOf, withMapEdits } from './mapedit.ts';
import { SIM_ASPECTS, type MissionsModule, type ModuleSet, type SimContext, type SimRules, type SpellCaster, type World } from './seams.ts';
import {
  PROVINCE_FRAME_US, clampTimeScale, provinceFrameDue, daysForFrame, msPerDayForScale, timerAdvance, timerElapsedMs,
  timerForceUnlock, timerLock, timerLocked, timerReset, timerUnlock,
} from './time.ts';
import { addDays } from './calendar.ts';
import { aiManaOnProvinceEnter } from './newgame.ts';
import { menOf } from './query.ts';
import { ruinOnEnter } from './ruin.ts';
import { placeEntryMen, placeVoidMen, type EnterHooks } from './placemen.ts';
import { realmGameEnd } from './gameend.ts';
import { realmMapDraw } from './realmmap.ts';
import { realmMsgAge, realmMsgPost, realmMsgRead } from './msgbar.ts';

/** Племена с ИИ державы: 0…7 кроме игрока (FUN_081f94a0: `bVar7 < 8`). */
export const AI_TRIBES = 8; // число: FUN_081f94a0, цикл bVar7 < 8

export interface StepInput {
  /** Настенное время с прошлого такта, мкс (от Clock; 0 — время не шло). */
  dtUs: number;
  commands?: readonly Command[];
}

export interface StepResult { state: GameState; events: GameEvent[] }

/** Контекст такта: letter — команда ИИ послала игроку письмо державы (dailyTasks). */
interface StepContext extends SimContext { letter?: boolean }

/** Чистый такт: копия состояния + stepInPlace. */
export function step(state: GameState, input: StepInput, mods: ModuleSet, params: Params, world?: World, rules?: SimRules): StepResult {
  const s = structuredClone(state);
  const events = stepInPlace(s, input, mods, params, world, rules);
  return { state: s, events };
}

/** Такт на месте: меняет `s`, возвращает события. */
export function stepInPlace(s: GameState, input: StepInput, mods: ModuleSet, params: Params, world?: World, rules?: SimRules): GameEvent[] {
  const events: GameEvent[] = [];
  const ctx: SimContext = {
    params,
    // карта провинции из файлов (шов World) + правки карты открытой провинции (mapedit.ts: FUN_08215c30 — этап 41)
    terrain: world ? p => withMapEdits(world.terrain(p, s.edgeFramed ?? true), mapEditsOf(s, p)) : undefined,
    tribeDescr: world?.tribeDescr ? t => world.tribeDescr!(t) : undefined,
    gameText: world?.gameText ? p => world.gameText!(p) : undefined,
    rng: s.rng.main,
    rules, // этап 107: отступления веб-режима; нет — как у оригинала
    emit: e => {
      events.push(e);
      if (e.type === 'diplomacyLetter') (ctx as StepContext).letter = true; // этап 90: сутки прерываются после этой команды ИИ
      if (e.type === 'provinceOwner') mods.missions.ownerChanged?.(s, e.province, e.from, e.to, ctx); // Province_ChangeOwner 0x81d68c1 → миссии
    },
    dispatch: c => { applyCommand(s, c, mods, ctx); },
    stepToward: mods.combat.stepToward ? (st, p, m, g, a) => mods.combat.stepToward!(st, p, m, g, ctx, a) : undefined,
    manOrdered: mods.combat.ordered ? m => mods.combat.ordered!(m) : undefined,
    buildingMask: mods.economy.buildingMask ? b => mods.economy.buildingMask!(b.type) ?? [] : undefined, // этап 51: след для живого тумана
    animLength: mods.combat.animLength ? (m, d) => mods.combat.animLength!(m, d) : undefined, // этап 50: ворота cMan::Process у экономики
    manReferenced: mods.combat.referenced ? (st, p, m) => mods.combat.referenced!(st, p, m) : undefined,
    aiRefs: mods.ai.refCount ? (st, p, m) => mods.ai.refCount!(st, p, m) : undefined,
    spellBody: mods.combat.spellBody ? (st, p) => mods.combat.spellBody!(st, p, ctx) : undefined,
    battleOps: mods.combat.battleOps ? (st, p) => mods.combat.battleOps!(st, p, ctx) : undefined,
    leaveOrder: mods.combat.leaveOrder ? m => mods.combat.leaveOrder!(m) : undefined, // этап 47: userCmd 5 и в Realm
    tribeForms: world?.tribeForms ? t => world.tribeForms!(t) : undefined,
    provinceAi: mods.ai.provinceFrame ? (st, p) => mods.ai.provinceFrame!(st, p, ctx) : undefined,
    addMan: mods.economy.addMan ? (st, p, b, m) => mods.economy.addMan!(st, p, b, m, ctx) : undefined, // этап 39: vslot7 при выходе
    leavingPos: mods.economy.leavingPos ? (st, p, b, m, push) => mods.economy.leavingPos!(st, p, b, m, ctx, push) : undefined, // этап 50: FUN_081b4360
    lamaUnload: mods.economy.lamaUnload ? (m, b) => mods.economy.lamaUnload!(m, b, ctx) : undefined, // этап 48: груз ламы в постройке
    workerToWork: mods.economy.workerToWork ? (st, p, m) => mods.economy.workerToWork!(st, p, m, ctx) : undefined, // этап 73: Man_GoToWork начала боя
    // этап 73: люди экономики — после шага 4 кадра (у оригинала все люди — шаг 9, флаг hostilesPresent — шаг 4)
    economyMen: mods.economy.menFrame && mods.combat.economyMenAfterFlag ? (st, p) => mods.economy.menFrame!(st, p, ctx) : undefined,
  };
  (ctx as { spells?: SpellCaster }).spells = mods.magic.caster?.(ctx); // шов магии видит тот же ctx (этап 9)
  s.tick++;
  // этап 94: загруженная партия — у оригинала первый кадр Realm рисуется до первых суток (время после загрузки заперто)
  if (s.screen.kind === 'realm' && !s.dayRest?.letter) realmMapDraw(s);
  // этап 90: письмо закрыто (хозяин с окном тактов под ним не даёт) — остаток суток, пока без команд игрока: у оригинала цикл
  // письма FUN_08162390 вложен в сутки, ввод доходит до игры только после них; замок времени остаток не держит 📖 ✅ fast
  if (s.screen.kind === 'realm' && s.dayRest?.letter) { const r = s.dayRest; delete s.dayRest; realmDays(s, r, true, mods, ctx); }
  timerAdvance(s.timer, Math.max(0, Math.trunc(input.dtUs)));
  for (const c of input.commands ?? []) applyCommand(s, c, mods, ctx);
  if (s.screen.kind === 'realm') realmFrame(s, mods, ctx);
  else provinceTick(s, Math.max(0, Math.trunc(input.dtUs)), mods, ctx);
  // конец кадра Realm — рисование карты (FUN_081a67a0: ввод → Realm_AdvanceTime → EndRefresh): сброс этого такта — пересчёт
  // обзора и знакомств; в провинции карта не рисуется; под письмом — тоже: его кадр уже был (diplomacy.ts), а сбросы той
  // же команды ИИ после письма (война другим державам) у оригинала случаются, когда оно закрыто (этап 94)
  if (s.screen.kind === 'realm' && !s.dayRest?.letter) realmMapDraw(s);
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
    // Кнопка времени (cVOTime::Notify 0x81af5a0: нажата — FUN_081f93f0, отжата — FUN_081f9470). Пока у Realm есть осады
    // (+0x5c0 ≠ 0, FUN_081fcb40), cVOTime::vslot2 0x81af620 возвращает «занято» — кнопка не действует: ✅ этап 28 spain-closed
    // (после высадки испанцев в 25 шесть нажатий паузы время не пускают); снимает осаду только вход/выход игрока. `pause` при
    // осаде не отклоняется: время и так заперто осадой (кнопка в этот миг показана нажатой — оболочка шлёт `resume`) ❓.
    case 'pause': lockRealm(s, ctx); return;
    case 'resume':
      if (s.screen.kind !== 'realm') return reject(c, 'Realm time is locked while in a province', ctx);
      if (s.save.game.realm.unk5c0 !== 0) return reject(c, 'siege: the time button does nothing', ctx);
      resumeRealm(s, ctx); return;
    case 'timeLock': lockRealm(s, ctx); return;
    case 'timeUnlock': unlockRealm(s, ctx); return;
    case 'timeScale': setMsPerDay(s, msPerDayForScale(clampTimeScale(c.value)), ctx); return;
    case 'realmMsgPost': realmMsgPost(s, c.msg); return; // этап 68: очередь полосы Realm (core/msgbar.ts)
    case 'realmMsgAge': realmMsgAge(s, c.by); return;
    case 'realmMsgRead': realmMsgRead(s, c.province); return;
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
      if (s.screen.kind !== 'realm') return reject(c, 'already in a province', ctx);
      const n = s.save.game.realm.provinces.items.length;
      if (!(c.province >= 0 && c.province < n)) return reject(c, `no province ${c.province}`, ctx);
      lockRealm(s, ctx); // FUN_081fa470: FUN_081f93f0 до цикла провинции
      delete s.mapEdits; // карта провинции — заново из файла (cProvince::vslot1); правки (mapedit.ts) — только от миссий входа (этап 41)
      mods.combat.shellEnter?.(s, c.province, ctx); // оболочка провинции FUN_080bb590+0x103 до vslot1: боковая панель (ГСЧ; этап 26)
      // cProvince::vslot1 0x81c81d0 (вход): экономика входа (Governor_Run, Emulate, EatHealBirth) — шов economy, затем мана ИИ
      mods.economy.provinceEnter?.(s, c.province, ctx);
      aiManaOnProvinceEnter(s.save, ctx.params);
      // подготовка карты (vslot1 +0x3d1 анимации, +0xa7a птицы, +0xb27 Place построек — ГСЧ) — между AISpawnArmy и
      // AIPlaceWorkers: модуль ИИ зовёт её между ними (SimContext.mapPrep), иначе — сразу после него (этап 26)
      let prepped = false, prepRng: RngState | undefined;
      const mapPrep = (): void => {
        if (prepped) return;
        prepped = true;
        prepRng = { ...ctx.rng }; // виду: стартовые кадры анимаций карты и птиц (этап 25) — копия, ГСЧ не тратится
        mods.combat.mapPrep?.(s, c.province, ctx);
        mods.economy.placeBuildings?.(s, c.province, ctx);
        const pv = s.save.game.realm.provinces.items[c.province];
        if (pv) ruinOnEnter(pv, ctx.params); // провинция испанцев: каждой постройке vslot59 — сразу после Place (0x81c8dc0…; этап 93)
      };
      mods.ai.provinceEnter?.(s, c.province, { ...ctx, mapPrep }); // AISpawnArmy, AIPlaceWorkers (там же, после маны; этап 11)
      mapPrep();
      s.edgeFramed = !hostilesAtEntry(s, c.province, mods.missions); // edgeMargin: FUN_081d7e40(this, 1) → vslot43 (этап 17)
      // FUN_081ca040 (там же, после маны): люди без места — на карту (placemen.ts); нужна карта провинции (шов World)
      // SetupBattleAI 0x8060ec0 (в оригинале — между AISpawnArmy и AIPlaceWorkers; в порте ГСЧ между ними нет — этап 17)
      const battle = mods.ai.battleSetup?.(s, c.province, ctx) ?? false;
      const terrain = ctx.terrain?.(c.province);
      const player = s.save.game.playerTribe;
      if (terrain) {
        const ops = ctx.battleOps?.(s, c.province) ?? null, eco = mods.economy;
        const hooks: EnterHooks | undefined = eco.takeWorker ? { // этап 39: проходы работников, подчинённые — швы экономики и боя
          takeWorker: (b, m, cells) => eco.takeWorker!(s, c.province, b, m, cells, ctx),
          addMan: eco.addMan ? (b, m) => eco.addMan!(s, c.province, b, m, ctx) : undefined,
          formPos: ops ? m => ops.formPos(m) : undefined,
          patrol: mods.combat.patrolEnter ? (m, search) => mods.combat.patrolEnter!(s, c.province, m, ctx, search) : undefined,
          menReach: ops?.menReach ? (a, b, f) => ops.menReach!(a, b, f) : undefined,
        } : undefined;
        placeVoidMen(s.save, c.province, terrain, battle ? t => t < AI_TRIBES && t !== player : undefined, hooks);
      }
      if (battle) {
        mods.ai.battleInit?.(s, c.province, ctx); // cBattleAI::Init 0x805f200 — до точек входа (этап 17)
        s.save.game.realm.provinces.items[c.province].men.forEach((l, t) => { // Man_PlaceOnMap племён ИИ — патрульные (этап 88)
          if (t < AI_TRIBES && t !== player) for (const m of menOf(l)) if (m.patrol[0]) mods.combat.patrolEnter?.(s, c.province, m, ctx);
        });
      }
      const ops = ctx.battleOps?.(s, c.province); // FUN_081c6500: люди точек входа — в провинцию (шов боя; этап 17)
      if (ops) placeEntryMen(s.save, c.province, ops);
      s.screen = { kind: 'province', province: c.province, accUs: PROVINCE_FRAME_US, frames: 0, owner: s.save.game.realm.provinces.items[c.province].owner, prepRng };
      mods.missions.provinceEnter?.(s, c.province, ctx); // список миссий провинции и MissionList_Start (0x81c8f83, конец входа; этап 12)
      mods.combat.radarPrep?.(s, c.province, ctx); // земля радара FUN_08124a80 (vslot1+0xdd0, после MissionList_Start — ГСЧ; этап 26)
      ctx.emit({ type: 'enteredProvince', province: c.province });
      return;
    }
    case 'leaveProvince': {
      if (s.screen.kind !== 'province') return reject(c, 'not in a province', ctx);
      const p = s.screen.province;
      mods.missions.provinceLeave?.(s, p, ctx); // MissionList_OnLeaveProvince + FinishDecided — первыми (FUN_080bb590; этап 12)
      mods.combat.provinceLeave?.(s, p, ctx); // cProvince::vslot2 → FUN_081c9da0: ChangeToEmuMode всех людей (этап 26)
      mods.magic.provinceLeave?.(s, p, ctx); // ChangeToRealMode жрецов и удаление ufoList: деструкторы заклинаний (этап 9) ❓ порядок
      const ownerAtEnter = s.screen.owner ?? s.save.game.realm.provinces.items[p].owner;
      mods.economy.provinceLeave?.(s, p, ctx); // cProvince::vslot2 0x81c9110: снесённые постройки, наместник
      mods.ai.provinceLeave?.(s, p, ownerAtEnter, ctx); // там же: AIMenToArmy владельца при входе (DAT_0865aa8c; этап 11)
      // там же, следом: FUN_081db1d0 — снять флаг «под атакой» (+0x40a31) и счётчик осад Realm (+0x5c0, FUN_081fcb20) 📖
      // ✅ c2/won.tsg: 0 и 0 (этап 26)
      const pv = s.save.game.realm.provinces.items[p];
      if (pv && c.camera) { pv.viewX = c.camera.x >>> 0; pv.viewY = c.camera.y >>> 0; pv.enterView = c.camera.view; pv.panelToggle = c.camera.panel ? 1 : 0; } // этап 30: камера — в провинции (command.ts)
      // FUN_081fcb20 после −− зовёт FUN_081f9430 — снимает запирание осады (FUN_081fcb00, realm/enter.ts) ✅ этап 28
      if (pv?.underAttack) { pv.underAttack = 0; s.save.game.realm.unk5c0--; timerUnlock(s.timer); }
      s.screen = { kind: 'realm' };
      delete s.edgeFramed;
      delete s.mapEdits; // карта открытой провинции освобождается с ней (этап 41)
      unlockRealm(s, ctx); // FUN_081f9430
      if (!timerLocked(s.timer)) lockRealm(s, ctx); // и сразу снова пауза
      mods.realm.provinceLeave?.(s, p, ctx); // FUN_081fa220: люди в постройках-выходах → отряды Realm (этап 10)
      ctx.emit({ type: 'leftProvince', province: p });
      checkOutcome(s, mods, ctx); // FUN_081fa4f0 в конце FUN_081fa470
      if (s.dayRest) { const r = s.dayRest; delete s.dayRest; realmDays(s, r, true, mods, ctx); } // вход был посреди суток (этап 88)
      return;
    }
  }
  for (const a of SIM_ASPECTS) if (mods[a].command?.(s, c, ctx)) return;
  reject(c, 'no module handled the command', ctx);
}

/** hostilesPresent при входе (FUN_081d7e40(this, 1)) 📖: живой человек не игрока (племя ≠ 9, любой касты) и живой человек
 *  игрока — в списках провинции или в точках входа (подчинённые — только при живом командире ❓ упрощено: все живые).
 *  Этап 51: «врагом» считается и провинция 0x2b с нерешённой миссией (FUN_081ca000 = 0x2b и FUN_0820f240 = 0), а при списке
 *  миссий — ИЛИ MissionList_AnyKeepsBattle (prov+0x40aa4 ≠ 0). Так у миссий, держащих бой (М7 в 5, М8 в 11…), вход идёт без
 *  рамки края мира (edgeMargin = 0) ✅ b-m8 (misi008 — 60 из 60 в «рамке»), b-m7. */
export function hostilesAtEntry(s: GameState, province: number, missions?: Pick<MissionsModule, 'keepsBattle' | 'allDone'>): boolean {
  const p = s.save.game.realm.provinces.items[province], player = s.save.game.playerTribe;
  const live = (m: { cur: number[]; doing: number }) => m.cur[0] > 0 && m.doing !== 2 && m.doing !== 10; // число: doing 2 умирает, 10 призрак
  let foe = false, mine = false;
  const scan = (l: { groups: { leader: { tribe: number; cur: number[]; doing: number }; members: { tribe: number; cur: number[]; doing: number }[] }[]; singles: { tribe: number; cur: number[]; doing: number }[] }) => {
    for (const m of [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles]) {
      if (!live(m)) continue;
      if (m.tribe === player) mine = true; else if (m.tribe !== NEUTRAL_ITEMS) foe = true;
    }
  };
  for (const l of p.men) if (l) scan(l);
  for (const e of p.enterPositions) scan(e.men);
  if (province === DRAGON_PROVINCE && missions?.allDone?.(s, province) === false) foe = true; // FUN_081ca000 == 0x2b && !FUN_0820f240
  return (foe && mine) || !!missions?.keepsBattle?.(s, province); // hostilesPresent = (враг & свой) | MissionList_AnyKeepsBattle
}
const NEUTRAL_ITEMS = 9; // число: племя 9 — предметы на карте (не враг)
const DRAGON_PROVINCE = 0x2b; // число: FUN_081d7e40 — провинция 0x2b (43, логово дракона М9) с нерешённой миссией — «враг»

function reject(c: Command, reason: string, ctx: SimContext): void {
  ctx.emit({ type: 'unhandled', command: c, reason });
}

// ------------------------------------------------------------------ кадры

/** FUN_081f97e0 — кадр Realm. */
function realmFrame(s: GameState, mods: ModuleSet, ctx: SimContext): void {
  if (s.dayRest?.letter) return; // письмо: сутки не кончены — ни новых суток, ни конца партии (этап 90)
  const realm = s.save.game.realm;
  const n = daysForFrame(timerElapsedMs(s.timer), realm.msPerDay);
  if (n) {
    mods.realm.unitsAdvance(s, n, ctx);
    // вход в провинцию посреди суток (миссия ведёт игрока в провинцию — FUN_081fa470 из Initialize, этап 12): у оригинала
    // цикл провинции идёт внутри суточного шага: остаток этих суток и проход провинций — после выхода (dayRest) ✅ m4, m10 (этап 88)
    if (!realmDays(s, { n, passed: 0 }, false, mods, ctx)) return;
  }
  checkOutcome(s, mods, ctx); // FUN_081fa4f0
}

/** Сутки кадра Realm и проход провинций; `resumed` — первые из них продолжаются с места остановки (вход в провинцию или
 *  письмо). false — прерваны письмом державы: остаток — в s.dayRest, проход провинций и конец партии — после него. */
function realmDays(s: GameState, rest: DayRest, resumed: boolean, mods: ModuleSet, ctx: SimContext): boolean {
  const realm = s.save.game.realm;
  let { n, passed, letter } = rest;
  while (n && s.flow === 'playing') {
    if (!resumed) mods.missions.day(s, ctx);
    if (s.screen.kind === 'province') { s.dayRest = { n, passed }; return true; }
    resumed = false;
    letter = dailyTasks(s, letter, mods, ctx);
    if (letter) { s.dayRest = { n, passed, letter }; return false; }
    realm.day = addDays(realm.day, 1); // cTomyTime(0,0,1) + FUN_081a2180
    passed++;
    n--;
  }
  ctx.emit({ type: 'days', count: passed, day: realm.day });
  timerReset(s.timer); // FUN_081f5860
  mods.magic.provincesPass?.(s, passed, ctx); // vslot14 пирамид из Building_Emulate (этап 9) — до сдвига lastEmulateDay
  mods.economy.provincesPass(s, ctx); // FUN_081faba0
  mods.missions.afterDays(s, ctx); // FUN_081fa6a0
  return true;
}

/** FUN_081f94a0 — суточные дела после шага миссий; `from` — продолжить после письма. Письмо державы (FUN_08162390 — вложенный
 *  цикл в ходе ИИ) останавливает их → место остановки; undefined — сделаны все. */
function dailyTasks(s: GameState, from: DayRest['letter'], mods: ModuleSet, ctx: StepContext): DayRest['letter'] {
  const player = s.save.game.playerTribe;
  for (let t = from?.tribe ?? 0; t < AI_TRIBES; t++) {
    if (t === player) continue;
    const cmds = from ? from.commands : mods.ai.think({ tribe: t, state: s, memory: s.save.game.empireAI[t] ?? null }, ctx);
    from = undefined;
    for (let k = 0; k < cmds.length; k++) {
      ctx.letter = false;
      applyCommand(s, cmds[k], mods, ctx);
      if (ctx.letter) return { tribe: t, commands: cmds.slice(k + 1) };
    }
  }
  mods.realm.day(s, ctx);
  return undefined;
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
  mods.economy.provinceFrame?.(s, sc.province, ctx); // FUN_0813c1b0 (здания) и люди экономики — или из кадра боя (SimContext.economyMen)
  mods.combat.provinceFrame(s, sc.province, ctx);
  mods.magic.provinceFrame(s, sc.province, ctx); // ai.provinceFrame — внутри кадра боя (шаг 14, SimContext.provinceAi; этап 17)
  // этап 51: живой туман — шаги людей кадра и круги Nature1 (у оригинала — по событиям, в cMap), до миссий (М3 читает туман)
  mods.combat.fogFrame?.(s, sc.province, ctx);
  // MissionList_TickResults — шаг 13 cProvince::Do (этап 12); у оригинала до боевого ИИ (шаг 14), в порте ИИ — внутри кадра
  // боя, т. е. раньше миссий ❓ (этап 17: миссии в кадре видят ИИ того же кадра; ГСЧ миссий кадра не тратят)
  mods.missions.provinceFrame?.(s, sc.province, ctx);
}
