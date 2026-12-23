// Испанцы: даты высадок, высадка (cMissionTimer_Spain0/1::Fire 0x82138d0 / 0x8213ad0, Rearm 0x8214230), выбор места
// (Spain_ChooseLandingProvince 0x82137a0), ранний приход (Spain_CheckEarlyArrival 0x81fa6a0) 📖 formulas.md §4.

import { addDays, rndScaled, spanDays, DAYS_PER_YEAR, type GameState, type RealmUnit, type SimContext, type UnitCmd } from '../core/index.ts';
import {
  M, SPAIN, T, T_FIRED, landingsLeft, mission, owns, setLandingsLeft, timer, COMPLETE, RESULT,
} from './handler.ts';
import { showInfo } from './windows.ts';
import { puntCheck } from './punt.ts';

/** Таблица провинций высадки DAT_084ca528 (.data) 📖 §4.4. */
export const LANDING_PROVINCES: readonly number[] = [15, 25, 32, 5]; // число: DAT_084ca528 = {15, 25, 32, 5}
/** Месяц и день первой даты: cTomyTime(SPAIN_ENTER_YEAR, 3, 7) — с нуля (1519/04/08 ✅) §1.6 п. 3. */
const ENTER_MONTH = 3, ENTER_DAY = 7; // число: аргументы cTomyTime в DailyTick 0x8216480

/** Дата Spain0 по умолчанию (номер суток). */
export const spainEnterDay = (P: SimContext['params']): number => spanDays(P.SPAIN_ENTER_YEAR, ENTER_MONTH, ENTER_DAY);

/** Spain_ChooseLandingProvince 0x82137a0: по таблице — испанские (S) и игрока (P); S ≠ ∅ → S[⌊Rnd·|S|⌋], иначе P, иначе
 *  таблица[⌊Rnd·4⌋] — ровно 1 Rnd (x87, отсечение) 📖 §4.4. */
export function chooseLandingProvince(s: GameState, ctx: SimContext): number {
  const sp: number[] = [], pl: number[] = [];
  for (const p of LANDING_PROVINCES) {
    const owner = s.save.game.realm.provinces.items[p]?.owner;
    if (owner === SPAIN) sp.push(p);
    else if (owns(s, p)) pl.push(p);
  }
  const from = sp.length ? sp : pl.length ? pl : LANDING_PROVINCES;
  return from[rndScaled(ctx.rng, from.length)];
}

/** Номера полей RealmUnit.fields (как src/realm/model.ts F, src/ai/realm-ops.ts) 📖 0x812ac60. */
const F = { province: 0, tribe: 4, speed: 5, heading: 6, x: 10, y: 11, army: 12 } as const; // число: номера полей записи cRealmUnit
const UNIT_FIELD_COUNT = 14, TAIL_COUNT = 5, STORE_BYTES = 0x1c, CARGO = 6; // число: размеры записи cRealmUnit (кодек)
const CMD_STEP = 3; // число: cCollection<cUnitCMD>(3) в FUN_0812aaa0
const NEW_HEADING = 4; // число: param_1[0x11] = 4 в FUN_0812aaa0
const ROUTE_ENTER = 1; // число: режим маршрута cUCMDEnter (ctor 0x812a630)
const CROSS_X = 0, CROSS_Y = 1; // число: номера полей Cross.fields (+4, +8 — точка города)

/** Новый отряд Realm — FUN_0812aaa0(племя, команда) 📖: в конец коллекции отрядов мира (FUN_082d0f70, realm+0x1f398), скорость 1,
 *  направление 4; людей, города и провинции нет, точка (0, 0).
 *  Повтор правила Realm (src/realm/model.ts newUnit) и ИИ (src/ai/realm-ops.ts spawnUnit) — модули друг друга не видят
 *  (помощник ядра — предложение formulas §8 п. 9). */
export function newRealmUnit(s: GameState, tribe: number, cmd: UnitCmd): RealmUnit {
  const fields = new Array<number>(UNIT_FIELD_COUNT).fill(0);
  fields[F.tribe] = tribe; fields[F.speed] = 1; fields[F.heading] = NEW_HEADING;
  const u: RealmUnit = {
    cmds: { step: CMD_STEP, items: [cmd] }, currentCmd: 0,
    unkA4: new Array<number>(STORE_BYTES).fill(0), unkC4: 0, province: 0, men: { groups: [], singles: [] }, id: 0, fields,
    unk28: new Array<number>(CARGO).fill(0), unk2e: new Array<number>(CARGO).fill(0), tail: new Array<number>(TAIL_COUNT).fill(0),
  };
  s.save.game.realm.realmUnits.items.push(u);
  return u;
}

/** Отряд испанцев (§4.3 п. 3, 6): FUN_0812aaa0(6, cUCMDEnter(town)) — newRealmUnit; затем +0x44 := 0, +4 := сила,
 *  FUN_081287c0(town, unit) — в список города, точка, город и провинция (+1) отряда (повтор src/realm/units.ts park). Возвращает индекс отряда. */
export function landUnit(s: GameState, town: number, force: number): number {
  const realm = s.save.game.realm;
  const u = newRealmUnit(s, SPAIN, { cls: 'cUCMDEnter', unk14: 1, unk4: ROUTE_ENTER, unk10: town + 1 });
  const idx = realm.realmUnits.items.length - 1;
  u.fields[F.heading] = 0;
  u.fields[F.army] = force >>> 0;
  const c = realm.crosses.items[town];
  if (c) {
    if (!c.units.ids.includes(idx)) c.units.ids.push(idx);
    u.fields[F.x] = c.fields[CROSS_X]; u.fields[F.y] = c.fields[CROSS_Y];
    u.id = town + 1;
    u.fields[F.province] = c.province + 1;
    u.province = c.province + 1;
  }
  return idx;
}

/** cMissionTimer_Spain0/1::Fire 📖 §4.3: место (1 Rnd), отряд в городе, лодка (FUN_081ed050), окно первой высадки (только Spain0 при
 *  landingsLeft = SPAIN_UNITS_BY_PROV: missionSpain_info_0, если М10 выиграна, иначе _1), сила, Rearm. */
export function fireSpain(s: GameState, ctx: SimContext, k: number): void {
  const P = ctx.params, t = timer(s, k);
  const prov = chooseLandingProvince(s, ctx);
  const town = s.save.game.realm.provinces.items[prov].town;
  const force = k === T.spain0 ? P.SPAIN_UNIT1_FORCE : P.SPAIN_UNIT2_FORCE;
  const unit = landUnit(s, town, force);
  puntCheck(s, prov, ctx.emit); // FUN_081ed050: puntChecked := 1; лодка — если игрок в провинции (этап 23, punt.ts)
  const left = landingsLeft(t);
  const first = k === T.spain0 && left === P.SPAIN_UNITS_BY_PROV;
  if (first) showInfo(ctx, 0, mission(s, M.josda).flags[COMPLETE] === RESULT.success ? 'missionSpain_info_0' : 'missionSpain_info_1');
  ctx.emit({ type: 'spainLanding', timer: k, province: prov, unit, force, landingsLeft: left, first });
  rearm(s, k, P.SPAIN_TIME_OFFSET_DAY);
}

/** cMissionTimer_Spain::Rearm 0x8214230: если landingsLeft ≠ 0 — дата += SPAIN_TIME_OFFSET_DAY, fired := 0, landingsLeft − 1,
 *  realm+0x838 + 1 («Incrasing spain units on realm») 📖 §4.3 п. 7. */
export function rearm(s: GameState, k: number, offset: number): void {
  const t = timer(s, k), left = landingsLeft(t);
  if (left === 0) return;
  t.day = addDays(t.day, offset);
  t.flags[T_FIRED] = 0;
  setLandingsLeft(t, left - 1);
  s.save.game.realm.unk838 = (s.save.game.realm.unk838 + 1) >>> 0;
}

/** MissionHandler_SpainPending 0x8217dd0: 0 («можно переносить»), когда дата Spain0 = (SPAIN_ENTER_YEAR,3,7) и
 *  landingsLeft ≥ SPAIN_UNITS_BY_PROV (беззнаково) 📖 §4.2 п. 2. */
export function spainPending(s: GameState, P: SimContext['params']): boolean {
  const t = timer(s, T.spain0);
  return !(t.day === spainEnterDay(P) && landingsLeft(t) >= (P.SPAIN_UNITS_BY_PROV >>> 0));
}

/** Spain_CheckEarlyArrival 0x81fa6a0 (после суток Realm): Prophecy; не pending; провинций не игрока n ≤ SPAIN_PROV_LIMIT →
 *  d = ⌊Rnd·(SPAIN_RND_YEAR·365 + 1)⌋ (1 Rnd, x87 отсечение); Spain0 := сегодня + d, Spain1 := сегодня + d +
 *  SPAIN_TIME_OFFSET_DAY/2 (деление к нулю); флаги и счётчики не трогает 📖 §4.2. */
export function earlyArrival(s: GameState, ctx: SimContext): void {
  const g = s.save.game, P = ctx.params;
  if (g.scenarioId !== 0 || spainPending(s, P)) return; // число: только кампания (scenarioId 0)
  const n = g.realm.provinces.items.filter(p => p.owner !== g.playerTribe).length;
  if ((n >>> 0) > (P.SPAIN_PROV_LIMIT >>> 0)) return;
  const d = rndScaled(ctx.rng, (P.SPAIN_RND_YEAR * DAYS_PER_YEAR + 1) | 0);
  const today = g.realm.day;
  timer(s, T.spain0).day = addDays(today, d);
  timer(s, T.spain1).day = addDays(today, d + Math.trunc(P.SPAIN_TIME_OFFSET_DAY / 2)); // число: деление C пополам
  ctx.emit({ type: 'spainDateReset', days: d });
}
