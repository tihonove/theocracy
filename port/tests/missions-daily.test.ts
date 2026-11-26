// Сутки обработчика миссий — cMissionHandler::DailyTick 0x8216480: условия запуска и задержки 11 миссий, WallChecker,
// таймеры дракона, цепочки (stages/12-missions/out/formulas.md §1.6, §2; stages/4-balance/out/balance/missions.md).
// Числа сроков — параметры selap.txt; литералы кода (15 суток М9/М11, 10 лет / 1 год Dragon0) — formulas §1.6.
import { describe, expect, it } from 'vitest';
import { addDays, spanDays, type GameState } from '../src/core/index.ts';
import {
  COMPLETE, M, NEUTRAL, RESULT, T, T_ARMED, T_FIRED, T_MISSION, IZTAHUACAN, dailyTick, mission, setFlag, timer,
} from '../src/missions/index.ts';
import { date, days, flags, mctx, own, selap, start } from './lib/missions.ts';

const P = selap();
const today = (s: GameState) => s.save.game.realm.day;
/** Партия после первых суток (сроки М1, испанцев уже назначены). */
function fresh(): { s: GameState; c: ReturnType<typeof mctx> } {
  const s = start(); const c = mctx(s);
  return { s, c };
}
const infos = (c: ReturnType<typeof mctx>) => c.events.filter(e => e.type === 'missionInfo').map(e => (e as { text: string }).text);
/** Сделать дату миссии «сегодня» и прогнать сутки. */
function dueToday(s: GameState, c: ReturnType<typeof mctx>, n: number): void {
  mission(s, n).day = today(s);
  dailyTick(s, c, today(s));
}

describe('шаги 1–4: сутки обработчика, испанские таймеры, срабатывание таймеров (§1.6 п. 1–4)', () => {
  it('day := сегодня; Spain0 = (SPAIN_ENTER_YEAR,3,7) ✅ 1519/04/08, Spain1 = + SPAIN_TIME_OFFSET_DAY/2 ✅ 1519/06/13; missionNo 0xff', () => {
    const { s, c } = fresh();
    dailyTick(s, c, today(s));
    expect(s.save.game.missions.day).toBe(today(s));
    expect(date(timer(s, T.spain0).day)).toBe('1519/04/08');
    expect(date(timer(s, T.spain1).day)).toBe('1519/06/13');
    expect(timer(s, T.spain1).day - timer(s, T.spain0).day).toBe(P.SPAIN_TIME_OFFSET_DAY >> 1);
    for (const k of [T.spain0, T.spain1]) expect(timer(s, k).flags).toEqual([0xff, 0, 1]); // число: missionNo 0xff, fired 0, armed 1
    // однократно: перенесённая дата не перезаписывается
    timer(s, T.spain0).day = 7; // число: любая дата
    dailyTick(s, c, today(s) + 1);
    expect(timer(s, T.spain0).day).toBe(7); // число: та же
  });
  it('таймер срабатывает только в свой день (точное равенство), один раз (fired)', () => {
    const { s, c } = fresh();
    own(s, 42); // P(42) → Dragon0 через 1 год
    dailyTick(s, c, today(s));
    const d0 = timer(s, T.dragon0);
    expect(d0.flags[T_ARMED]).toBe(1);
    dailyTick(s, c, d0.day + 1); // пропущенный день больше не наступит
    expect(c.events.some(e => e.type === 'missionTimer')).toBe(false);
    dailyTick(s, c, d0.day);
    expect(d0.flags[T_FIRED]).toBe(1);
    expect(c.events.filter(e => e.type === 'missionTimer')).toEqual([{ type: 'missionTimer', timer: T.dragon0, day: d0.day }]);
    dailyTick(s, c, d0.day);
    expect(c.events.filter(e => e.type === 'missionTimer').length).toBe(1);
  });
});

describe('условия запуска и задержки миссий (§1.6 п. 5–16)', () => {
  it('М1: срок сразу — сегодня + MISSION_001_YEARLEFT лет ✅; в срок — Initialize: active, initialized, окно mission01_info', () => {
    const { s, c } = fresh();
    dailyTick(s, c, today(s));
    expect(mission(s, M.mountainVillage).day).toBe(addDays(today(s), spanDays(P.MISSION_001_YEARLEFT, 0, 0)));
    expect(flags(s, M.mountainVillage)).toBe('00011');
    dailyTick(s, c, mission(s, M.mountainVillage).day);
    expect(flags(s, M.mountainVillage)).toBe('01111');
    expect(infos(c)).toEqual(['mission01_info']);
  });
  it.each([[32], [33], [18]])('М2: P(%i) → + MISSION_002_YEARLEFT лет ✅; без них — срока нет', prov => {
    const { s, c } = fresh();
    dailyTick(s, c, today(s));
    expect(flags(s, M.villageOfJaguar)).toBe('00001');
    own(s, prov);
    dailyTick(s, c, today(s));
    expect(mission(s, M.villageOfJaguar).day).toBe(addDays(today(s), spanDays(P.MISSION_002_YEARLEFT, 0, 0)));
    dailyTick(s, c, mission(s, M.villageOfJaguar).day);
    expect(flags(s, M.villageOfJaguar)).toBe('01111');
    expect(infos(c)).toContain('mission02_info');
  });
  it('М3: P(28) → + MISSION_003_MONTHLEFT мес. и сразу окно mission03_info; в срок — окно mission03_text_s0', () => {
    const { s, c } = fresh();
    own(s, 28);
    dailyTick(s, c, today(s));
    expect(mission(s, M.scroll).day).toBe(addDays(today(s), spanDays(0, P.MISSION_003_MONTHLEFT, 0)));
    expect(infos(c)).toEqual(['mission03_info']);
    dailyTick(s, c, mission(s, M.scroll).day);
    expect(flags(s, M.scroll)).toBe('01111');
    expect(infos(c)).toEqual(['mission03_info', 'mission03_text_s0']);
  });
  it('М4: провал М3 → + MISSION_004_YEARLEFT лет; в срок при P(28) — active, окно s0; без 28 — молча гаснет', () => {
    for (const mine of [true, false]) {
      const { s, c } = fresh();
      setFlag(mission(s, M.scroll), COMPLETE, RESULT.fail);
      dailyTick(s, c, today(s));
      expect(mission(s, M.scrollLost).day).toBe(addDays(today(s), spanDays(P.MISSION_004_YEARLEFT, 0, 0)));
      if (mine) own(s, 28);
      dailyTick(s, c, mission(s, M.scrollLost).day);
      expect(flags(s, M.scrollLost)).toBe(mine ? '01111' : '00111');
      expect(infos(c).includes('mission04_text_s0')).toBe(mine);
    }
  });
  it('М5 и М8: Initialize каждые сутки, пока не active и без исхода — с первых суток ✅ (без окна)', () => {
    const { s, c } = fresh();
    dailyTick(s, c, today(s));
    expect(flags(s, M.vampire)).toBe('01101');
    expect(flags(s, M.twoRings)).toBe('01101');
    expect(infos(c)).toEqual([]);
    setFlag(mission(s, M.vampire), 1, 0); // число: active := 0 (как после выхода)
    dailyTick(s, c, today(s) + 1);
    expect(flags(s, M.vampire)).toBe('01101');
    setFlag(mission(s, M.twoRings), COMPLETE, RESULT.success); setFlag(mission(s, M.twoRings), 1, 0); // число: active 0
    dailyTick(s, c, today(s) + 2); // число: следующие сутки
    expect(flags(s, M.twoRings)).toBe('10101');
  });
  it('Dragon0: успех М3 → + 10 лет (литерал 0x8216c0e), missionNo 6; Fire — окно mission06_info', () => {
    const { s, c } = fresh();
    setFlag(mission(s, M.scroll), COMPLETE, RESULT.success);
    dailyTick(s, c, today(s));
    const d0 = timer(s, T.dragon0);
    expect(d0.day).toBe(addDays(today(s), spanDays(10, 0, 0))); // число: 10 лет — литерал кода
    expect(d0.flags[T_MISSION]).toBe(M.dragon);
    dailyTick(s, c, d0.day);
    expect(infos(c)).toEqual(['mission06_info']);
  });
  it('Dragon0: P(42) → + 1 год (литерал 0x8216ca8)', () => {
    const { s, c } = fresh();
    own(s, 42);
    dailyTick(s, c, today(s));
    expect(timer(s, T.dragon0).day).toBe(addDays(today(s), spanDays(1, 0, 0)));
  });
  it('М6: P(43) → Dragon1 + MISSION_006_YEARLEFT лет, М6 + (лет, 1 мес., 10 сут.), Dragon0 гасится навсегда; в срок — окно s0', () => {
    const { s, c } = fresh();
    own(s, 43);
    dailyTick(s, c, today(s));
    const d1 = timer(s, T.dragon1), d0 = timer(s, T.dragon0);
    expect(d1.day).toBe(addDays(today(s), spanDays(P.MISSION_006_YEARLEFT, 0, 0)));
    expect(d1.flags).toEqual([M.dragon, 0, 1]);
    expect(mission(s, M.dragon).day).toBe(addDays(today(s), spanDays(P.MISSION_006_YEARLEFT, 1, 10))); // число: 1 мес. 10 сут.
    expect(mission(s, M.dragon).day - d1.day).toBe(30); // число: 1 мес. (20 сут.) + 10 сут.
    expect([d0.flags[T_FIRED], d0.flags[T_ARMED]]).toEqual([1, 1]);
    own(s, 42); // Dragon0 уже не взведётся
    dailyTick(s, c, today(s) + 1);
    expect(d0.day).toBe(0);
    dailyTick(s, c, mission(s, M.dragon).day);
    expect(flags(s, M.dragon)).toBe('01111');
    expect(infos(c)).toEqual(['mission06_text_s0']);
  });
  it('Dragon1 Fire: провинция 43 → нейтралам (7)', () => {
    const { s, c } = fresh();
    own(s, 43);
    dailyTick(s, c, today(s));
    dailyTick(s, c, timer(s, T.dragon1).day);
    expect(c.dispatched).toContainEqual({ type: 'provinceChangeOwner', province: 43, tribe: NEUTRAL, chain: true }); // Province_ChangeOwner(43, 7, 1) (этап 28 К2)
    expect(s.save.game.realm.provinces.items[43].owner).toBe(NEUTRAL);
  });
  it.each([[15], [16], [3], [8]])('М7: P(%i) → + MISSION_007_YEARLEFT лет; в срок — окно mission07_info', prov => {
    const { s, c } = fresh();
    own(s, prov);
    dailyTick(s, c, today(s));
    expect(mission(s, M.heavyArmory).day).toBe(addDays(today(s), spanDays(P.MISSION_007_YEARLEFT, 0, 0)));
    dailyTick(s, c, mission(s, M.heavyArmory).day);
    expect(infos(c)).toContain('mission07_info');
  });
  it('М9: провинций игрока > 5 → + 15 суток (литерал 0x8217163); в срок — окно i0 и дата М10 + MISSION_010_YEARLEFT', () => {
    const { s, c } = fresh();
    for (const p of [19, 22, 31, 32]) own(s, p); // число: 5 провинций с 25 — мало
    dailyTick(s, c, today(s));
    expect(flags(s, M.josdaPre)).toBe('00001');
    own(s, 33); // число: шестая
    dailyTick(s, c, today(s));
    expect(mission(s, M.josdaPre).day).toBe(addDays(today(s), 15)); // число: литерал 15 суток
    const d = mission(s, M.josdaPre).day;
    dailyTick(s, c, d);
    expect(flags(s, M.josdaPre)).toBe('01111');
    expect(infos(c)).toContain('mission09_text_i0');
    expect(mission(s, M.josda).day).toBe(addDays(d, spanDays(P.MISSION_010_YEARLEFT, 0, 0)));
  });
  it('М10 в срок: М9 без исхода — молча провал (слот 12); 38 игрока — active; иначе 38 → Iztahuacan, провал', () => {
    for (const mine of [true, false]) {
      const { s, c } = fresh();
      setFlag(mission(s, M.josda), 3, 1); // число: timeIsActive
      if (mine) own(s, 38);
      dueToday(s, c, M.josda);
      expect(mission(s, M.josdaPre).flags[COMPLETE]).toBe(RESULT.fail);
      expect(c.events).toContainEqual({ type: 'missionResult', mission: M.josdaPre, result: RESULT.fail, silent: true });
      if (mine) expect(flags(s, M.josda)).toBe('01111');
      else {
        expect(flags(s, M.josda)).toBe('20111');
        expect(c.dispatched).toContainEqual({ type: 'provinceChangeOwner', province: 38, tribe: IZTAHUACAN, chain: true }); // Province_ChangeOwner(38, 4, 1) ✅ m10f этапа 28
      }
    }
  });
  it('М10 в срок при успехе М9 — М9 не трогается', () => {
    const { s, c } = fresh();
    setFlag(mission(s, M.josda), 3, 1); // число: timeIsActive
    setFlag(mission(s, M.josdaPre), COMPLETE, RESULT.success);
    own(s, 38);
    dueToday(s, c, M.josda);
    expect(mission(s, M.josdaPre).flags[COMPLETE]).toBe(RESULT.success);
  });
  it('М11: провинций игрока > 4 → + 15 суток ✅ (литерал 0x821740f); в срок — окно mission11_info', () => {
    const { s, c } = fresh();
    for (const p of [19, 22, 31]) own(s, p); // число: 4 провинции — мало
    dailyTick(s, c, today(s));
    expect(flags(s, M.theWall)).toBe('00001');
    own(s, 32); // число: пятая
    dailyTick(s, c, today(s));
    expect(mission(s, M.theWall).day).toBe(addDays(today(s), 15)); // число: литерал 15 суток
    dailyTick(s, c, mission(s, M.theWall).day);
    expect(flags(s, M.theWall)).toBe('01111');
    expect(infos(c)).toContain('mission11_info');
  });
  it('WallChecker: исход → Initialize в начале суток (active 1, initialized 1, complete 0)', () => {
    const { s, c } = fresh();
    setFlag(mission(s, M.wallChecker), COMPLETE, RESULT.success);
    dailyTick(s, c, today(s));
    expect(flags(s, M.wallChecker)).toBe('01101');
  });
  it('пропущенный срок не наступает (точное равенство дат)', () => {
    const { s, c } = fresh();
    dailyTick(s, c, today(s));
    dailyTick(s, c, mission(s, M.mountainVillage).day + 1);
    dailyTick(s, c, mission(s, M.mountainVillage).day - 1);
    expect(flags(s, M.mountainVillage)).toBe('00011');
  });
});
