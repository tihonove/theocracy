// Автомат миссии и списки провинции (stages/12-missions/out/formulas.md §1.2–1.5, §1.7, §6а): Start при входе (раньше
// срока — тексты *1), Check каждый кадр провинции, развязка через MISSION_END_SHOW_DELAY + 1 кадров, провал при выходе,
// «бежать» (FailAll), молчаливый провал при захвате испанцами, запрос ИИ «обработчик держит провинцию», вопросы к списку.
// Шов ядра: хуки provinceEnter/Frame/Leave, ownerChanged (событие provinceOwner), исход с кодом.
import { describe, expect, it } from 'vitest';
import {
  GAME_END, PROVINCE_FRAME_US, resolveModules, stepInPlace, STUBS, type Command, type GameEvent, type GameState, type Man,
} from '../src/core/index.ts';
import { isMissionLocked } from '../src/ai/index.ts';
import { REGISTRY } from '../src/registry.ts';
import {
  ACTIVE, ANY_TRIBE, COMPLETE, DESCR, INITIALIZED, M, RESULT, SPAIN, allDone, allowAutoBattle, allowSurrender,
  battleAiAllowed, descrOf, finish, keepsBattle, liveMission, mctx as slot, mission, missionAllows, objectives,
  objectivesButton, originalMissions, provinceList, reset, setFlag, sync, windowOf,
} from '../src/missions/index.ts';
import { flags, mctx, own, selap, start } from './lib/missions.ts';

const P = selap();
const mods = (spec = 'missions=original') => resolveModules(spec, REGISTRY);
function tick(s: GameState, commands: Command[] = [], spec?: string, dtUs = 0): GameEvent[] {
  return stepInPlace(s, { dtUs, commands }, mods(spec), P);
}
const frame = (s: GameState, spec?: string) => tick(s, [], spec, PROVINCE_FRAME_US);
const texts = (ev: GameEvent[]) => ev.filter(e => e.type === 'missionInfo').map(e => (e as { text: string }).text);
/** Первые сутки обработчика (М5, М8 активны). */
function day1(): GameState {
  const s = start();
  originalMissions().day(s, mctx(s));
  return s;
}
/** Живой человек игрока в провинции (копия человека из провинции 25 — подмостки теста). */
function playerMan(s: GameState, prov: number): Man {
  const src = s.save.game.realm.provinces.items[25].men[0];
  const m = structuredClone(src.singles[0] ?? src.groups[0].leader);
  s.save.game.realm.provinces.items[prov].men[0].singles.push(m);
  return m;
}

describe('вход, кадр, выход (MissionList_Start / TickResults / OnLeave + FinishDecided, §1.4)', () => {
  it('вход в 19 раньше срока: Start — active 1, initialized 0, firstTime 0, окно mission01_text_s1', () => {
    const s = day1();
    playerMan(s, 19);
    const ev = tick(s, [{ type: 'enterProvince', province: 19 }]);
    expect(flags(s, M.mountainVillage)).toBe('01010');
    expect(texts(ev)).toEqual(['mission01_text_s1']);
    expect(ev).toContainEqual({ type: 'missionStarted', mission: M.mountainVillage, province: 19, early: true });
    expect(s.missionsLive!.list).toEqual([M.mountainVillage]);
    expect(s.save.game.realm.missions2).toEqual(s.save.game.missions);
  });
  it('нет живых людей игрока — провал; развязка (Finish) через MISSION_END_SHOW_DELAY + 1 кадров: окно f1, active 0', () => {
    const s = day1();
    tick(s, [{ type: 'enterProvince', province: 19 }]); // такт входа — и первый кадр провинции
    expect(mission(s, M.mountainVillage).flags[COMPLETE]).toBe(RESULT.fail);
    let at = 0;
    for (let f = 2; f <= P.MISSION_END_SHOW_DELAY + 5 && !at; f++) { // число: кадр 2 и запас кадров
      const ev = frame(s);
      if (ev.some(e => e.type === 'missionResult')) { at = f; expect(texts(ev)).toEqual(['mission01_text_f1']); }
    }
    expect(at).toBe(P.MISSION_END_SHOW_DELAY + 1);
    expect(flags(s, M.mountainVillage)).toBe('20010');
    expect(provinceList(s, 19)).toEqual([]); // исход — больше не в списке, ИИ провинцию отпускает
  });
  it('выход без исхода: М1 — провал и Finish сразу (OnLeave 0x82184d0); список освобождён', () => {
    const s = day1();
    tick(s, [{ type: 'enterProvince', province: 19 }]);
    const ev = tick(s, [{ type: 'leaveProvince' }]);
    expect(flags(s, M.mountainVillage)).toBe('20010');
    expect(ev).toContainEqual({ type: 'missionResult', mission: M.mountainVillage, result: RESULT.fail, silent: false });
    expect(texts(ev)).toEqual(['mission01_text_f1']);
    expect(s.missionsLive!.list).toBeNull();
  });
  it('М8 (11): Start — окно s0; выход — миссия переживает (OnLeave базы)', () => {
    const s = day1();
    playerMan(s, 11);
    const ev = tick(s, [{ type: 'enterProvince', province: 11 }]);
    expect(texts(ev)).toEqual(['mission08_text_s0']);
    tick(s, [{ type: 'leaveProvince' }]);
    expect(flags(s, M.twoRings)).toBe('01100');
  });
  it('выход с исходом до развязки — FinishDecided (не дожидаясь отсчёта)', () => {
    const s = day1();
    tick(s, [{ type: 'enterProvince', province: 11 }]);
    frame(s); // нет людей игрока — провал, отсчёт идёт
    expect(mission(s, M.twoRings).flags[COMPLETE]).toBe(RESULT.fail);
    const ev = tick(s, [{ type: 'leaveProvince' }]);
    expect(texts(ev)).toEqual(['mission08_text_f0']);
    expect(flags(s, M.twoRings)).toBe('20100');
  });
  it('«бежать» (missionsFailAll, кнопка 0x7c0): активные — провал и Finish', () => {
    const s = day1();
    tick(s, [{ type: 'enterProvince', province: 23 }]);
    const ev = tick(s, [{ type: 'missionsFailAll', tribe: 0 }]);
    expect(flags(s, M.vampire)).toBe('20100');
    expect(texts(ev)).toEqual(['mission05_text_f0']);
    expect(STUBS.missions().command).toBeUndefined();
    expect(originalMissions().command!(s, { type: 'pause' }, mctx(s))).toBe(false);
  });
  it('М9 при входе в 38: провинция даром (ChangeOwner игроку), сразу успех; развязка — сообщение панели', () => {
    const s = day1();
    setFlag(mission(s, M.josdaPre), ACTIVE, 1); setFlag(mission(s, M.josdaPre), INITIALIZED, 1);
    const ev = tick(s, [{ type: 'enterProvince', province: 38 }], 'missions=original,realm=original');
    expect(s.save.game.realm.provinces.items[38].owner).toBe(0);
    expect(texts(ev)).toEqual(['mission09_text_s0']);
    expect(mission(s, M.josdaPre).flags[COMPLETE]).toBe(RESULT.success);
    const all: GameEvent[] = [];
    for (let f = 0; f <= P.MISSION_END_SHOW_DELAY; f++) all.push(...frame(s, 'missions=original,realm=original'));
    expect(all).toContainEqual({ type: 'missionMessage', mission: M.josdaPre, key: 'mission09_msg_epites' });
    expect(flags(s, M.josdaPre)).toBe('10100');
  });
  it('М10: врагов (все племена кроме игрока и 9) не осталось — успех; Finish — мана Soul + SUV_JOSDA_MANA, владелец не меняется', () => {
    const s = day1();
    own(s, 38);
    setFlag(mission(s, M.josda), ACTIVE, 1); setFlag(mission(s, M.josda), INITIALIZED, 1);
    playerMan(s, 38);
    const p = s.save.game.realm.provinces.items[38];
    for (let t = 1; t < p.men.length; t++) p.men[t] = { groups: [], singles: [] }; // только игрок и один враг
    const enemy = structuredClone(p.men[0].singles.at(-1)!); p.men[3].singles.push(enemy); // число: враг племени 3
    tick(s, [{ type: 'enterProvince', province: 38 }]);
    expect(mission(s, M.josda).flags[COMPLETE]).toBe(RESULT.none);
    expect(objectives(s, 38)!.items[0]).toEqual({ text: 'mission10_obj_0', done: false });
    enemy.cur[0] = 0; // погиб
    const mana = s.save.game.tribes[0].mana[4]; // число: сфера 4 (Soul)
    for (let f = 0; f <= P.MISSION_END_SHOW_DELAY; f++) frame(s);
    expect(flags(s, M.josda)).toBe('10100');
    expect(s.save.game.tribes[0].mana[4]).toBe(Math.min(mana + P.SUV_JOSDA_MANA, P.MAX_MANA)); // число: сфера 4
    expect(p.owner).toBe(0);
  });
  it('М4: врагов племён 0…7 (кроме игрока) нет — успех перекрывает «нет людей»', () => {
    const s = day1();
    const c = slot(s, mctx(s), M.scrollLost);
    for (const t of [1, 2, 3, 4, 5, 6, 7]) s.save.game.realm.provinces.items[28].men[t] = { groups: [], singles: [] }; // число: племена 1…7
    expect(descrOf(M.scrollLost).check(c)).toBe(RESULT.success);
  });
});

describe('захват испанцами — молчаливый провал (Province_ChangeOwner 0x81d68c1, §1.7)', () => {
  it('провинция 19 → испанцам: М1 complete 2 без Finish и текстов (через событие provinceOwner ядра)', () => {
    const s = day1();
    const ev = tick(s, [{ type: 'provinceChangeOwner', province: 19, tribe: SPAIN }], 'missions=original,realm=original');
    expect(flags(s, M.mountainVillage)).toBe('20001');
    expect(ev).toContainEqual({ type: 'missionResult', mission: M.mountainVillage, result: RESULT.fail, silent: true });
    expect(texts(ev)).toEqual([]);
    expect(s.save.game.realm.missions2).toEqual(s.save.game.missions);
  });
  it('открытая провинция → испанцам: список пересобирается; не испанцам — ничего', () => {
    const s = day1();
    playerMan(s, 23);
    tick(s, [{ type: 'enterProvince', province: 23 }]);
    tick(s, [{ type: 'provinceChangeOwner', province: 23, tribe: 3 }], 'missions=original,realm=original'); // число: не испанцы
    expect(flags(s, M.vampire)).toBe('01100');
    tick(s, [{ type: 'provinceChangeOwner', province: 23, tribe: SPAIN }], 'missions=original,realm=original');
    expect(flags(s, M.vampire)).toBe('20000');
    expect(s.missionsLive!.list).toEqual([]);
  });
});

describe('«обработчик держит провинцию» (AIProvince_IsMissionLocked 0x8053b70, §6а)', () => {
  it('5, 19, 26 — с начала партии до исхода; 2 — пока TheWall без исхода; 11, 23 — пока активны', () => {
    const s = start();
    for (const p of [5, 19, 26, 2]) expect(missionAllows(s, p, 1)).toBe(false); // число: племя 1
    for (const p of [11, 23, 43, 28, 38, 7]) expect(missionAllows(s, p, 1)).toBe(true); // число: провинции и племя 1
    originalMissions().day(s, mctx(s));
    for (const p of [11, 23]) expect(missionAllows(s, p, 1)).toBe(false); // число: племя 1
    setFlag(mission(s, M.mountainVillage), COMPLETE, RESULT.success);
    expect(missionAllows(s, 19, 1)).toBe(true); // число: племя 1
    setFlag(mission(s, M.theWall), COMPLETE, RESULT.fail);
    expect(provinceList(s, 2)).toEqual([M.wallChecker]);
    expect(missionAllows(s, 2, 1)).toBe(true); // WallChecker: слот 17 → 1
    expect(missionAllows(s, 2, ANY_TRIBE)).toBe(false); // FUN_0820f240: WallChecker complete = 0
    expect(allDone(s, 5)).toBe(false);
    s.save.game.scenarioId = 1;
    expect(missionAllows(s, 19, 1)).toBe(true); // число: не Prophecy — миссий нет
  });
  it('ИИ: провинция игрока 19 с миссией без исхода заперта (registry: originalAi(missionAllows))', () => {
    const s = start();
    own(s, 19);
    expect(isMissionLocked(s, 19, 1, missionAllows)).toBe(true); // число: племя 1
    expect(isMissionLocked(s, 19, 1)).toBe(false); // без обработчика — своя провинция игрока не заперта
    expect(REGISTRY.missions!.original().impl).toBe('original');
  });
});

describe('вопросы к списку (слоты 13–16, vslot5, окно целей; §1.2, §1.5, §7.2)', () => {
  it('19: нет авторасчёта; 28 (М3): нет сдачи, держит бой; 43 — авторасчёт можно; 2 — кнопка целей от TheWall', () => {
    const s = day1();
    expect(allowAutoBattle(s, 19)).toBe(false);
    expect(allowAutoBattle(s, 7)).toBe(true); // число: провинция без миссий
    setFlag(mission(s, M.scroll), ACTIVE, 1);
    expect([allowSurrender(s, 28), keepsBattle(s, 28)]).toEqual([false, true]);
    setFlag(mission(s, M.dragon), ACTIVE, 1);
    expect([allowAutoBattle(s, 43), keepsBattle(s, 43)]).toEqual([true, false]);
    expect(objectivesButton(s, 2)).toBe(true);
    setFlag(mission(s, M.theWall), COMPLETE, RESULT.success);
    expect(objectivesButton(s, 2)).toBe(false); // WallChecker — слот 16 → 0
  });
  it('vslot5 «можно ставить боевой ИИ»: 5/19/26 — после первого Start; 28 — пока М3 не активна; 2/11/23/43 — allDone; прочие — да', () => {
    const s = day1();
    expect([battleAiAllowed(s, 19), battleAiAllowed(s, 5), battleAiAllowed(s, 26)]).toEqual([false, false, false]);
    tick(s, [{ type: 'enterProvince', province: 19 }]);
    expect(battleAiAllowed(s, 19)).toBe(true);
    expect([battleAiAllowed(s, 28), battleAiAllowed(s, 11), battleAiAllowed(s, 38)]).toEqual([true, false, true]);
    setFlag(mission(s, M.scroll), ACTIVE, 1);
    expect(battleAiAllowed(s, 28)).toBe(false);
  });
  it('окно целей — по первой миссии списка: имя, цели (слоты 7, 8); нет миссий — null', () => {
    const s = day1();
    expect(objectives(s, 7)).toBeNull(); // число: провинция без миссий
    expect(objectives(s, 23)).toEqual({ mission: M.vampire, name: 'mission_name_05', items: [{ text: 'mission05_obj_0', done: false }, { text: 'mission05_obj_1', done: false }] });
    expect(objectives(s, 2)!.items.map(i => i.text)).toEqual(['mission11_obj_0', 'mission11_obj_1', 'mission11_obj_2']);
  });
});

describe('каждая миссия: слоты на собранном состоянии (formulas §2)', () => {
  it.each(DESCR.map(d => [d.no, d.province] as const))('миссия %i (провинция %i): Initialize, Start, Check, Finish успех/провал, OnLeave, Reset, цели', (n, prov) => {
    for (const result of [RESULT.success, RESULT.fail]) {
      const s = day1(), c = mctx(s);
      own(s, prov);
      playerMan(s, prov);
      const x = slot(s, c, n), d = descrOf(n);
      expect(d.name).toBe(`mission_name_${String(n).padStart(2, '0')}`); // число: ширина номера
      d.initialize(x);
      expect(x.m.flags[ACTIVE] === 1 || n === M.josda || n === M.scrollLost).toBe(true);
      x.m.flags[ACTIVE] = 1; x.m.flags[COMPLETE] = 0;
      x.live.finished = false;
      d.start(x);
      expect([0, 1, 2]).toContain(d.check(x)); // число: исходы
      for (let i = 0; i < d.objectives; i++) expect(d.objective(x, i)?.text).toMatch(/^mission\d\d_obj_\d$/);
      expect(d.objective(x, d.objectives + 1)).toBeNull();
      setFlag(x.m, COMPLETE, result);
      x.live.finished = false;
      finish(x);
      if (n === M.dragon && result === RESULT.fail) { // провал М6 не кончает миссию
        expect([x.m.flags[COMPLETE], x.m.flags[ACTIVE], x.live.finished, x.live.endDelay]).toEqual([0, 1, false, P.MISSION_END_SHOW_DELAY]);
        expect(texts(c.events)).toContain('mission06_text_f0');
      } else {
        expect([x.m.flags[ACTIVE], x.live.finished]).toEqual([0, true]);
        for (const t of texts(c.events)) expect(windowOf(t)[0] !== '' || t === 'mission05_text_e0').toBe(true);
      }
      finish(x); // повторно — ничего (finished)
      x.live.finished = false; x.m.flags[COMPLETE] = 0;
      d.onLeave(x);
      d.forceFail?.(x);
      reset(x);
      expect([x.m.flags[ACTIVE], x.m.flags[COMPLETE], x.m.day, liveMission(s, P, n).endDelay]).toEqual([0, 0, 0, P.MISSION_END_SHOW_DELAY]);
    }
  });
  it('успех М1/М2/М7 — провинция игроку и «постройка открыта» (байт глобальной таблицы 0xc/8/6)', () => {
    for (const [n, i] of [[M.mountainVillage, 0xc], [M.villageOfJaguar, 8], [M.heavyArmory, 6]] as const) { // число: байты таблицы 0x865a760
      const s = day1(), c = mctx(s), x = slot(s, c, n);
      x.live.finished = false; setFlag(x.m, ACTIVE, 1); setFlag(x.m, COMPLETE, RESULT.success);
      finish(x);
      expect(c.dispatched).toContainEqual({ type: 'provinceChangeOwner', province: x.prov, tribe: 0, chain: true }); // флаг 1 — formulas.md §2.1, §2.2, §2.7 (этап 28 К2)
      expect(s.save.game.realm.provinces.items.every(p => p.globalTable[i] === 1)).toBe(true);
    }
  });
  it('М11: initialized = 0 → провал; вход раньше срока — Activate(0) без окна info', () => {
    const s = day1(), c = mctx(s), x = slot(s, c, M.theWall);
    expect(descrOf(M.theWall).check(x)).toBe(RESULT.fail);
    descrOf(M.theWall).start(x);
    expect(texts(c.events)).toEqual(['mission11_text_s0']);
    expect(x.m.flags[INITIALIZED]).toBe(1);
  });
});

describe('шов ядра', () => {
  it('исход с кодом: партия проиграна → outcome { lost, code AZTEC } и окно gameEnd', () => {
    const s = day1();
    for (const p of s.save.game.realm.provinces.items) if (p.owner === 0) p.owner = 7; // число: нейтралы
    for (const u of s.save.game.realm.realmUnits.items) u.fields[4] = 7; // число: поле 4 — племя отряда
    const ev = tick(s);
    expect(ev).toContainEqual({ type: 'outcome', result: 'lost', code: GAME_END.aztec });
    expect(ev.some(e => e.type === 'gameEnd')).toBe(true);
    expect(s.flow).toBe('lost');
  });
  it('не Prophecy — модуль ничего не делает; сутки — обе копии обработчика равны', () => {
    const s = start();
    s.save.game.scenarioId = 1;
    const m = originalMissions();
    const before = structuredClone(s.save.game.missions);
    m.day(s, mctx(s));
    expect(s.save.game.missions).toEqual(before);
    expect(m.check(s, mctx(s))).toBeNull();
    s.save.game.scenarioId = 0;
    m.day(s, mctx(s));
    sync(s);
    expect(s.save.game.realm.missions2).toEqual(s.save.game.missions);
  });
  it('заглушка шва миссий по-прежнему рабочая: вход и выход без списков', () => {
    const s = start();
    tick(s, [{ type: 'enterProvince', province: 19 }], 'missions=stub');
    tick(s, [{ type: 'leaveProvince' }], 'missions=stub');
    expect(s.missionsLive).toBeUndefined();
  });
});
