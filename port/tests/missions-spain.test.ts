// Испанцы и конец игры (stages/12-missions/out/formulas.md §4, §5; stages/4-balance/out/balance/missions.md «Испанцы»,
// «Победа и поражение»): 8 высадок (D, D+45, …, D+315 при selap), сила SPAIN_UNIT1/2_FORCE, счётчик realm+0x838,
// выбор места (1 Rnd), ранний приход (1 Rnd, однократно), победа после 6-й высадки, поражение AZTEC/SPAIN.
import { describe, expect, it } from 'vitest';
import { addDays, rngCount, GAME_END, type GameState } from '../src/core/index.ts';
import {
  LANDING_PROVINCES, M, RESULT, SPAIN, T, checkGameEnd, chooseLandingProvince, dailyTick, earlyArrival, landingsLeft, mission,
  setFlag, spainEnterDay, spainPending, timer, COMPLETE,
} from '../src/missions/index.ts';
import { forceRnd, mctx, own, selap, start } from './lib/missions.ts';

const P = selap();
type Landing = { type: 'spainLanding'; timer: number; province: number; unit: number; force: number; landingsLeft: number; first: boolean };

/** Партия после первых суток; испанских провинций нет. */
function armed(): { s: GameState; c: ReturnType<typeof mctx> } {
  const s = start(), c = mctx(s);
  for (const p of s.save.game.realm.provinces.items) if (p.owner === SPAIN) p.owner = 7; // число: нейтралы
  dailyTick(s, c, s.save.game.realm.day);
  return { s, c };
}

describe('высадки испанцев (cMissionTimer_Spain0/1::Fire, Rearm; formulas §4.3)', () => {
  it('8 высадок: Spain0 D, D+90, D+180, D+270; Spain1 D+45 … D+315; сила 80/100; по 1 Rnd; realm+0x838 до 2·SPAIN_UNITS_BY_PROV', () => {
    const { s, c } = armed();
    const D = spainEnterDay(P), off = P.SPAIN_TIME_OFFSET_DAY, half = off >> 1, n = P.SPAIN_UNITS_BY_PROV;
    const want: [number, number, number][] = []; // [день, таймер, сила]
    for (let i = 0; i <= n; i++) {
      want.push([D + i * off, T.spain0, P.SPAIN_UNIT1_FORCE]);
      want.push([D + half + i * off, T.spain1, P.SPAIN_UNIT2_FORCE]);
    }
    want.sort((a, b) => a[0] - b[0]);
    const units0 = s.save.game.realm.realmUnits.items.length;
    const got: [number, number, number][] = [], u838: number[] = [];
    for (let d = D - 1; d <= D + (n + 1) * off; d++) {
      const r0 = rngCount(c.rng), before = c.events.length;
      dailyTick(s, c, d);
      const l = c.events.slice(before).filter(e => e.type === 'spainLanding') as Landing[];
      for (const e of l) { got.push([d, e.timer, e.force]); u838.push(s.save.game.realm.unk838); }
      expect(rngCount(c.rng) - r0).toBe(l.length); // ровно 1 Rnd на высадку
    }
    expect(got).toEqual(want);
    expect(got.length).toBe(2 * (n + 1)); // 8 при selap
    expect(u838).toEqual([1, 2, 3, 4, 5, 6, 6, 6]); // число: +1 на каждой, кроме последней у таймера (selap: 3 + 1 высадки)
    expect(s.save.game.realm.unk838).toBe(2 * n);
    expect(landingsLeft(timer(s, T.spain0))).toBe(0);
    expect(s.save.game.realm.realmUnits.items.length - units0).toBe(8); // число: 8 отрядов
    // отряд: племя 6, сила, команда входа в город провинции, стоит в городе
    const u = s.save.game.realm.realmUnits.items[units0];
    const town = s.save.game.realm.provinces.items[25].town; // число: испанских нет — провинция игрока (25) из таблицы
    expect([u.fields[4], u.fields[12], u.fields[6]]).toEqual([SPAIN, P.SPAIN_UNIT1_FORCE, 0]); // число: поля племя, армия, направление
    expect(u.cmds.items).toEqual([{ cls: 'cUCMDEnter', unk14: 1, unk4: 1, unk10: town + 1 }]);
    expect(s.save.game.realm.crosses.items[town].units.ids).toContain(units0);
    expect(u.province).toBe(s.save.game.realm.crosses.items[town].province + 1);
  });
  it('победа — только с 6-й высадки (realm+0x838 = 2·SPAIN_UNITS_BY_PROV) и при 0 испанских провинций', () => {
    const { s, c } = armed();
    const D = spainEnterDay(P);
    let landings = 0;
    for (let d = D; landings < 6; d++) { // число: шестая высадка
      dailyTick(s, c, d);
      landings = c.events.filter(e => e.type === 'spainLanding').length;
      if (landings < 6) expect(checkGameEnd(s, c)).toBeNull(); // число: до шестой — нет
    }
    expect(checkGameEnd(s, c)).toEqual({ result: 'won', code: GAME_END.win });
    expect(c.events.at(-1)).toEqual({ type: 'gameEnd', code: GAME_END.win, text: 'gameover_0', bg: 'gameover_1', overlay: 'gameover_1b', credits: true });
    s.save.game.realm.provinces.items[15].owner = SPAIN; // число: провинция 15 у испанцев — победы нет
    expect(checkGameEnd(s, c)).toBeNull();
  });
  it('первая высадка — окно missionSpain_info_1 (М10 не выиграна) / _0 (выиграна); фон n1 + sp2', () => {
    for (const won of [false, true]) {
      const { s, c } = armed();
      if (won) setFlag(mission(s, M.josda), COMPLETE, RESULT.success);
      dailyTick(s, c, spainEnterDay(P));
      expect(c.events.filter(e => e.type === 'missionInfo')).toEqual([{ type: 'missionInfo', mission: 0, text: won ? 'missionSpain_info_0' : 'missionSpain_info_1', bg: 'n1', overlay: 'sp2' }]);
      dailyTick(s, c, spainEnterDay(P) + (P.SPAIN_TIME_OFFSET_DAY >> 1)); // Spain1 — без окна
      expect(c.events.filter(e => e.type === 'missionInfo').length).toBe(1);
      expect((c.events.filter(e => e.type === 'spainLanding') as Landing[]).map(e => e.first)).toEqual([true, false]);
    }
  });
});

describe('выбор места высадки (Spain_ChooseLandingProvince 0x82137a0, formulas §4.4)', () => {
  it('таблица {15, 25, 32, 5}; испанские — первыми, иначе игрока, иначе вся таблица; ровно 1 Rnd', () => {
    const s = start(), c = mctx(s);
    const set = (o: Record<number, number>) => { for (const p of LANDING_PROVINCES) s.save.game.realm.provinces.items[p].owner = o[p] ?? 7; }; // число: нейтралы
    set({ 15: SPAIN, 32: SPAIN, 25: 0 }); // число: владельцы
    forceRnd(c.rng, 0.0); expect(chooseLandingProvince(s, c)).toBe(15);
    forceRnd(c.rng, 0.99); expect(chooseLandingProvince(s, c)).toBe(32);
    set({ 25: 0, 5: 0 }); // число: у игрока 25 и 5
    forceRnd(c.rng, 0.6); expect(chooseLandingProvince(s, c)).toBe(5);
    set({});
    forceRnd(c.rng, 0.3); expect(chooseLandingProvince(s, c)).toBe(25);
    forceRnd(c.rng, 0.8); expect(chooseLandingProvince(s, c)).toBe(5);
    const r0 = rngCount(c.rng); chooseLandingProvince(s, c); expect(rngCount(c.rng) - r0).toBe(1);
  });
});

describe('ранний приход (Spain_CheckEarlyArrival 0x81fa6a0, formulas §4.2)', () => {
  const few = (s: GameState) => { // не у игрока — ровно SPAIN_PROV_LIMIT провинций
    const items = s.save.game.realm.provinces.items;
    items.forEach((p, i) => { p.owner = i < P.SPAIN_PROV_LIMIT ? 7 : 0; }); // число: нейтралы / игрок
  };
  it('n ≤ SPAIN_PROV_LIMIT: 1 Rnd, d = ⌊Rnd·(SPAIN_RND_YEAR·365 + 1)⌋; Spain0 = сегодня + d, Spain1 = + OFFSET/2; однократно', () => {
    const { s, c } = armed();
    few(s);
    forceRnd(c.rng, 0.5001); // число: Rnd ≈ 0.5001
    const r0 = rngCount(c.rng), today = s.save.game.realm.day;
    earlyArrival(s, c);
    expect(rngCount(c.rng) - r0).toBe(1);
    const d = Math.trunc(0.5001 * (P.SPAIN_RND_YEAR * 365 + 1)); // число: Rnd и 365 суток в году
    expect(c.events).toContainEqual({ type: 'spainDateReset', days: d });
    expect(timer(s, T.spain0).day).toBe(addDays(today, d));
    expect(timer(s, T.spain1).day).toBe(addDays(today, d + Math.trunc(P.SPAIN_TIME_OFFSET_DAY / 2)));
    expect(spainPending(s, P)).toBe(true);
    earlyArrival(s, c);
    expect(rngCount(c.rng) - r0).toBe(1); // второй раз — ничего
  });
  it('d = 0 → высадка в ближайших сутках', () => {
    const { s, c } = armed();
    few(s);
    forceRnd(c.rng, 0);
    earlyArrival(s, c);
    dailyTick(s, c, s.save.game.realm.day);
    expect(c.events.filter(e => e.type === 'spainLanding').length).toBe(1);
  });
  it('n > SPAIN_PROV_LIMIT — ГСЧ не тратится; до взвода таймеров (дата не (ENTER,3,7)) — тоже', () => {
    const { s, c } = armed();
    const r0 = rngCount(c.rng);
    earlyArrival(s, c);
    const s2 = start(), c2 = mctx(s2);
    few(s2);
    earlyArrival(s2, c2);
    expect([rngCount(c.rng) - r0, rngCount(c2.rng)]).toEqual([0, 0]);
  });
  it('не Prophecy — ничего', () => {
    const { s, c } = armed();
    few(s); s.save.game.scenarioId = 1;
    earlyArrival(s, c);
    expect(rngCount(c.rng)).toBe(0);
  });
});

describe('конец игры (cMissionHandler::vslot4 0x8217bc0, formulas §5)', () => {
  it('AZTEC (код 1) — gameover_2 на gameover_3; SPAIN (код 0) — gameover_1 на gameover_2', () => {
    const s = start(), c = mctx(s);
    for (const p of s.save.game.realm.provinces.items) if (p.owner === 0) p.owner = 7; // число: нейтралы
    for (const u of s.save.game.realm.realmUnits.items) u.fields[4] = 7; // число: поле 4 — племя отряда
    for (const p of s.save.game.realm.provinces.items) if (p.owner === SPAIN) p.owner = 7; // число: нейтралы
    expect(checkGameEnd(s, c)).toEqual({ result: 'lost', code: GAME_END.aztec });
    expect(c.events.at(-1)).toMatchObject({ type: 'gameEnd', code: GAME_END.aztec, text: 'gameover_2', bg: 'gameover_3', overlay: 'gameover_3b', credits: false });
    s.save.game.realm.provinces.items[3].owner = SPAIN; // число: провинция у испанцев
    expect(checkGameEnd(s, c)).toEqual({ result: 'lost', code: GAME_END.spain });
    expect(c.events.at(-1)).toMatchObject({ text: 'gameover_1', bg: 'gameover_2', overlay: 'gameover_2b' });
  });
});
