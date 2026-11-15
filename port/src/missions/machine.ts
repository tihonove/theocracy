// Автомат cMission (база 0x820e440) и списки миссий провинции (MissionList_* 0x820f080…0x820f3b0) 📖 formulas.md §1.2–1.5,
// §1.7. Подклассы — descr/.

import type { GameState, Mission, SimContext } from '../core/index.ts';
import {
  ACTIVE, ANY_TRIBE, COMPLETE, FIRST_TIME, INITIALIZED, M, RESULT, TIME_ACTIVE, isActive, liveMission, liveOf, mission, setFlag,
} from './handler.ts';
import { descrOf, type MCtx } from './descr/index.ts';

/** Контекст слота миссии `n` (провинция — из таблицы §1.1). */
export function mctx(s: GameState, ctx: SimContext, n: number): MCtx {
  const d = descrOf(n);
  const c: MCtx = {
    s, ctx, P: ctx.params, n, m: mission(s, n), live: liveMission(s, ctx.params, n), prov: d.province,
    finish: () => finish(c),
  };
  return c;
}

// ------------------------------------------------------------------ слоты базы

/** Слот 5 Initialize (обработчик суток, по сроку). */
export function initialize(s: GameState, ctx: SimContext, n: number): void { descrOf(n).initialize(mctx(s, ctx, n)); }

/** Слот 3 Start: firstTime := 0, finished := 0, затем подкласс 📖. */
export function start(c: MCtx): void {
  setFlag(c.m, FIRST_TIME, 0);
  c.live.finished = false;
  descrOf(c.n).start(c);
}

/** GetResult 0x820e6f0: complete ≠ 0 ? complete : Check() (Check пишет complete) 📖. */
export function getResult(c: MCtx): number {
  if (c.m.flags[COMPLETE] !== RESULT.none) return c.m.flags[COMPLETE];
  const r = descrOf(c.n).check(c);
  setFlag(c.m, COMPLETE, r);
  return r;
}

/** TickEndDelay 0x820e730: endDelay < 1 → 1; иначе endDelay − 1 и 0 📖. */
export function tickEndDelay(c: MCtx): boolean {
  if (c.live.endDelay < 1) return true;
  c.live.endDelay--;
  return false;
}

/** Слот 9 Finish: только при finished = 0; исход подкласса; затем active := 0, база finished := 1 📖. */
export function finish(c: MCtx): void {
  if (c.live.finished) return;
  if (descrOf(c.n).finish(c) === 'continue') return;
  setFlag(c.m, ACTIVE, 0);
  c.live.finished = true;
  c.ctx.emit({ type: 'missionResult', mission: c.n, result: c.m.flags[COMPLETE], silent: false });
}

/** Reset 0x820e6b0: active = complete = timeIsActive = initialized = 0; +0x24 := 0; endDelay := MISSION_END_SHOW_DELAY;
 *  дата 0; затем подкласс 📖. Зовёт FUN_0820ff40 (новый Realm) — у порта новая партия идёт из init.dat, где всё и так 0. */
export function reset(c: MCtx): void {
  for (const i of [ACTIVE, COMPLETE, TIME_ACTIVE, INITIALIZED]) setFlag(c.m, i, 0);
  c.live.endDelay = c.P.MISSION_END_SHOW_DELAY;
  c.m.day = 0;
  c.live.sub = {};
  descrOf(c.n).reset?.(c);
}

/** FUN_0820e7d0 — молчаливый провал (захват испанцами §1.7): active 0, initialized 0, timeIsActive 0, complete 2,
 *  finished 1 — без Finish (без текстов и наград) 📖. */
export function silentFail(c: MCtx): void {
  for (const i of [ACTIVE, INITIALIZED, TIME_ACTIVE]) setFlag(c.m, i, 0);
  setFlag(c.m, COMPLETE, RESULT.fail);
  c.live.finished = true;
  c.ctx.emit({ type: 'missionResult', mission: c.n, result: RESULT.fail, silent: true });
}

// ------------------------------------------------------------------ список миссий провинции

/** cMissionHandler::vslot1 0x8216310 — миссии провинции по порядку 📖 §1.3 (сетевой игры в порте нет). */
export function provinceList(s: GameState, prov: number): number[] {
  const m = (n: number): Mission => mission(s, n);
  const undecided = (n: number) => m(n).flags[COMPLETE] === RESULT.none;
  const running = (n: number) => isActive(m(n)) && undecided(n);
  const out: number[] = [];
  switch (prov) {
    case 2: if (undecided(M.theWall)) out.push(M.theWall); out.push(M.wallChecker); break; // число: провинция 2
    case 5: if (undecided(M.heavyArmory)) out.push(M.heavyArmory); break; // число: провинция 5
    case 19: if (undecided(M.mountainVillage)) out.push(M.mountainVillage); break; // число: провинция 19
    case 26: if (undecided(M.villageOfJaguar)) out.push(M.villageOfJaguar); break; // число: провинция 26
    case 11: if (running(M.twoRings)) out.push(M.twoRings); break; // число: провинция 11
    case 23: if (running(M.vampire)) out.push(M.vampire); break; // число: провинция 23
    case 43: if (running(M.dragon)) out.push(M.dragon); break; // число: провинция 43
    case 28: if (running(M.scroll)) out.push(M.scroll); if (running(M.scrollLost)) out.push(M.scrollLost); break; // число: провинция 28
    case 38: if (running(M.josda)) out.push(M.josda); if (running(M.josdaPre)) out.push(M.josdaPre); break; // число: провинция 38
  }
  return out;
}

/** Список открытой провинции (missionObj +0x40aa4), иначе временный (vslot1) — как AIProvince_IsMissionLocked 📖 §6а. */
export function listOf(s: GameState, prov: number): number[] {
  const live = s.missionsLive;
  if (live?.list && live.province === prov && s.screen.kind === 'province' && s.screen.province === prov) return live.list;
  return provinceList(s, prov);
}

/** Вход: список (vslot1) и MissionList_Start 0x820f370 — Start каждой миссии списка 📖 §1.4 (провинция списка = провинция
 *  миссии, +0x24). */
export function enterProvince(s: GameState, prov: number, ctx: SimContext): void {
  const live = liveOf(s, ctx.params);
  live.list = provinceList(s, prov);
  live.province = prov;
  for (const n of live.list) start(mctx(s, ctx, n));
}

/** Кадр провинции — MissionList_TickResults 0x820f300: каждой активной r = GetResult(); r ≠ 0 и TickEndDelay → Finish 📖. */
export function tickResults(s: GameState, prov: number, ctx: SimContext): void {
  const live = liveOf(s, ctx.params);
  if (!live.list || live.province !== prov) return;
  for (const n of live.list) {
    const c = mctx(s, ctx, n);
    if (!isActive(c.m)) continue;
    if (getResult(c) !== RESULT.none && tickEndDelay(c)) finish(c);
  }
}

/** Выход: MissionList_OnLeaveProvince 0x820f2c0 (всем — OnLeave), MissionList_FinishDecided 0x820f0c0 (активным с исходом —
 *  Finish), список освобождается (cProvince::vslot2) 📖 §1.4. */
export function leaveProvince(s: GameState, prov: number, ctx: SimContext): void {
  const live = liveOf(s, ctx.params);
  if (!live.list || live.province !== prov) { live.list = null; return; }
  for (const n of live.list) descrOf(n).onLeave(mctx(s, ctx, n));
  for (const n of live.list) {
    const c = mctx(s, ctx, n);
    if (isActive(c.m) && c.m.flags[COMPLETE] !== RESULT.none) finish(c);
  }
  live.list = null;
  live.province = -1;
}

/** MissionList_FailAll 0x820f080 (кнопка 0x7c0 «бежать»): активным complete := 2 и Finish 📖 §1.4. */
export function failAll(s: GameState, ctx: SimContext): void {
  const live = liveOf(s, ctx.params);
  for (const n of live.list ?? []) {
    const c = mctx(s, ctx, n);
    if (!isActive(c.m)) continue;
    setFlag(c.m, COMPLETE, RESULT.fail);
    finish(c);
  }
}

/** Province_ChangeOwner → испанцы (§1.7): миссиям списка провинции — молчаливый провал; список открытой провинции
 *  пересобирается 📖. */
export function ownerToSpain(s: GameState, prov: number, ctx: SimContext): void {
  const live = liveOf(s, ctx.params);
  const open = live.list !== null && live.province === prov;
  for (const n of open ? live.list! : provinceList(s, prov)) silentFail(mctx(s, ctx, n));
  if (open) live.list = provinceList(s, prov);
}

// ------------------------------------------------------------------ вопросы к списку

/** FUN_0820f240: у всех миссий списка complete ≠ 0 (пустой — да) 📖. */
export function allDone(s: GameState, prov: number): boolean {
  return listOf(s, prov).every(n => mission(s, n).flags[COMPLETE] !== RESULT.none);
}

/** «Обработчик разрешает ИИ трогать провинцию» (AIProvince_IsMissionLocked 0x8053b70, часть миссий): племя 11 — allDone;
 *  иначе И по миссиям слота 17 allows(племя) (FUN_0820f270) 📖 §6а. Чистая функция над состоянием. */
export function missionAllows(s: GameState, prov: number, tribe: number, ctx?: SimContext): boolean {
  if (s.save.game.scenarioId !== 0) return true; // число: обработчик Prophecy — только кампания (scenarioId 0)
  if (tribe === ANY_TRIBE) return allDone(s, prov);
  return listOf(s, prov).every(n => descrOf(n).allows(slotCtx(s, n, prov, ctx), tribe));
}

/** Слоты 13–16 по списку (И / ИЛИ) 📖 §1.4: авторасчёт и сдача, «игрок сдаётся», «держит бой», кнопка целей. */
export function allowAutoBattle(s: GameState, prov: number): boolean { return listOf(s, prov).every(n => descrOf(n).autoBattle(slotCtx(s, n, prov))); }
export function allowSurrender(s: GameState, prov: number): boolean { return listOf(s, prov).every(n => descrOf(n).surrender(slotCtx(s, n, prov))); }
export function keepsBattle(s: GameState, prov: number): boolean { return listOf(s, prov).some(n => descrOf(n).keepsBattle(slotCtx(s, n, prov))); }
export function objectivesButton(s: GameState, prov: number): boolean { return listOf(s, prov).some(n => descrOf(n).objectivesButton(slotCtx(s, n, prov))); }

/** handler.vslot5 0x8217cd0 — «можно ставить боевой ИИ» после AISpawnArmy (этап 17) 📖 §1.5. */
export function battleAiAllowed(s: GameState, prov: number): boolean {
  if (s.save.game.scenarioId !== 0) return true; // число: обработчик Prophecy — только кампания (scenarioId 0), как missionAllows
  switch (prov) {
    case 2: case 11: case 23: case 43: return allDone(s, prov); // число: провинции 2, 11, 23, 43
    case 5: return mission(s, M.heavyArmory).flags[FIRST_TIME] === 0; // число: провинция 5
    case 19: return mission(s, M.mountainVillage).flags[FIRST_TIME] === 0; // число: провинция 19
    case 26: return mission(s, M.villageOfJaguar).flags[FIRST_TIME] === 0; // число: провинция 26
    case 28: return !isActive(mission(s, M.scroll)); // число: провинция 28
    default: return true;
  }
}

/** Окно целей (cVOMissionObjective 0x82101b0): по первой миссии списка — имя и до 3 целей (слоты 7, 8) 📖 §7.2. */
export function objectives(s: GameState, prov: number, ctx?: SimContext): { mission: number; name: string; items: { text: string; done: boolean }[] } | null {
  const first = listOf(s, prov)[0];
  if (first === undefined) return null;
  const d = descrOf(first), c = slotCtx(s, first, prov, ctx), items: { text: string; done: boolean }[] = [];
  for (let i = 0; i < Math.min(d.objectives, MAX_OBJECTIVES); i++) { const o = d.objective(c, i); if (o) items.push(o); }
  return { mission: first, name: d.name, items };
}
const MAX_OBJECTIVES = 3; // число: окно целей — до 3 полей (§7.2)

/** Контекст для вопросов (без такта: emit/dispatch — никуда; живые поля — если есть). */
function slotCtx(s: GameState, n: number, prov: number, ctx?: SimContext): MCtx {
  const nop = () => {};
  const live = s.missionsLive?.missions[n - 1] ?? { finished: true, endDelay: 0, sub: {} };
  const c: MCtx = {
    s, ctx: ctx ?? ({ emit: nop, dispatch: nop } as unknown as SimContext), P: ctx?.params ?? ({} as SimContext['params']),
    n, m: mission(s, n), live, prov, finish: nop,
  };
  return c;
}
