// Этап 24, кусок Б: полоса сообщений провинции (app/msgbar.ts — cVOMsgBar, cVOMsgBar.c) и условия предупреждений cWarningMsg
// (app/warnings.ts). Источник — код оригинала (адреса у тестов); сверка с эталоном — tests/msgbar-frames.test.ts.
import { describe, expect, it } from 'vitest';
import { msgBarEmpty, msgBarPost, msgBarScroll, msgBarShown, msgBarTick, SCROLL_DELAY, TEXT_DX, WARNING_DURATION } from '../src/app/msgbar.ts';
import {
  governorScan, governorWarning, govWarnIdle, noManToAssign, tooManyToBuilding, GROUP_NOT_ALL, tutorActive, tutorDone, tutorNew, tutorOff, tutorStep, warningOfEvent, workChanges, workSnapshot,
  TUTOR_PROVINCE, type Tutor,
} from '../src/app/warnings.ts';
import { BUILDING_TYPES, loadGame, type GameEvent, type Man, type Province } from '../src/core/index.ts';
import { C } from '../src/economy/index.ts';
import { gameFile } from './lib/data.ts';

describe('полоса сообщений (cVOMsgBar)', () => {
  it('FUN_0818d720: в конец, текущее — новое; срок = часы + длительность (cMsg::cMsg 0x818bfb0)', () => {
    let b = msgBarEmpty(500); // число: часы — любые
    b = msgBarPost(b, 'provmsg_1', 6000); // число: срок provmsg_1
    b = msgBarPost(b, 'warning_castmana');
    expect(b.msgs.map(m => [m.key, m.expire])).toEqual([['provmsg_1', 6500], ['warning_castmana', 500 + WARNING_DURATION]]); // число: 500 + 6000
    expect(b.current).toBe(1);
  });

  it('FUN_0818c590: часы +10, истёкшее (срок < часы) убрано, текущее сдвигается; после — предыдущее (✅ place-019)', () => {
    let b = msgBarPost(msgBarPost(msgBarEmpty(0), 'provmsg_4', 6000), 'warning_bldplace_nonpassable'); // число: срок provmsg_4
    for (let i = 0; i < 100; i++) b = msgBarTick(b); // число: 100 кадров — часы 1000 = срок, ещё не истекло
    expect(b.clock).toBe(1000); // число: 100 · 10
    expect(b.current).toBe(1);
    b = msgBarTick(b);
    expect(b.msgs.map(m => m.key)).toEqual(['provmsg_4']);
    expect(b.current).toBe(0);
    expect(msgBarShown(b)).toEqual({ msg: b.msgs[0] });
  });

  it('истекает не текущее, а раньше него — текущее −1; позже него — не меняется', () => {
    let b = msgBarEmpty(0);
    b = msgBarPost(b, 'a', 10); b = msgBarPost(b, 'b', 1000); b = msgBarPost(b, 'c', 10); // число: сроки
    b = { ...b, current: 1 };
    b = msgBarTick(msgBarTick(b));
    expect(b.msgs.map(m => m.key)).toEqual(['b']);
    expect(b.current).toBe(0);
  });

  it('+0x84: та же строка — +1, другая — 0 (Process 0x40)', () => {
    let b = msgBarPost(msgBarEmpty(0), 'provmsg_1', 6000); // число: срок
    b = msgBarTick(b); expect(b.same).toBe(0);
    b = msgBarTick(b); expect(b.same).toBe(1);
    b = msgBarPost(b, 'warning_castmana'); b = msgBarTick(b); expect(b.same).toBe(0);
  });

  it('сдвиг «маятника» (cVOMsgBar::Paint 0x818e4f0): до 0x14 кадров и короткая строка — 5; длинная — туда и обратно', () => {
    expect(msgBarScroll(SCROLL_DELAY, 1000, 400)).toBe(TEXT_DX); // число: ширины для примера
    expect(msgBarScroll(100, 300, 400)).toBe(TEXT_DX); // число: строка помещается
    // ширина 500, окно 400: период 500 + 20 − 400 = 120 (число: пример)
    expect(msgBarScroll(SCROLL_DELAY + 10, 500, 400)).toBe(TEXT_DX - 10); // число: проход 0 — влево
    expect(msgBarScroll(SCROLL_DELAY + 119, 500, 400)).toBe(TEXT_DX - 119); // число: конец прохода 0
    expect(msgBarScroll(SCROLL_DELAY + 120, 500, 400)).toBe(TEXT_DX - 120); // число: проход 1, m = 0 → 5 − 120
    expect(msgBarScroll(SCROLL_DELAY + 130, 500, 400)).toBe(TEXT_DX - 110); // число: проход 1 — обратно
  });
});

describe('подсказки обучения provmsg_* (FUN_081c7540 из cProvince::Do 0x81da420)', () => {
  const run = (t: Tutor, n: number) => { const posts: [number, string, number][] = []; for (let i = 0; i < n; i++) { const r = tutorStep(t); if (r.post) posts.push([t.counter, r.post.key, r.post.duration]); t = r.tutor; } return { t, posts }; };

  it('новая партия (cApplication::Start case 1): кадры 300/900/1500/2100/2700/3300/4500 — provmsg_1…6 (✅ эталон: 300…2700)', () => {
    const { posts } = run(tutorNew(), 5000); // число: кадров
    expect(posts).toEqual([[300, 'provmsg_1', 6000], [900, 'provmsg_2', 6000], [0x5dc, 'provmsg_3', 6000], [0x834, 'provmsg_4', 6000], // число: таблица FUN_081c7540
      [0xa8c, 'provmsg_5', 6000], [0xce4, 'provmsg_5', 12000], [0x1194, 'provmsg_6', 24000]]); // число: таблица FUN_081c7540
  });

  it('на 10000 счётчик −1, затем +1 — снова 0 (подсказки повторяются)', () => {
    expect(tutorStep({ ...tutorNew(), counter: 10000 }).tutor.counter).toBe(0); // число: FUN_081c7540
  });

  it('выключено (−1: вне партии, загрузка из главного меню case 4) — счётчик стоит', () => {
    const { t, posts } = run(tutorOff(), 400); // число: кадров
    expect(t.counter).toBe(-1);
    expect(posts).toEqual([]);
  });

  it('флаги: назначение на ферму/ранчо/рыбаков — provmsg_1 нет; на лесопилку/каменоломню — provmsg_2; Province Info — 3; постройка — 4; выход — 5; лагерь — 6', () => {
    const T = (n: string) => BUILDING_TYPES.indexOf(n);
    let t = tutorNew();
    t = tutorDone(t, { kind: 'assigned', btype: T('Ranch') });
    t = tutorDone(t, { kind: 'assigned', btype: T('Hut') });
    t = tutorDone(t, { kind: 'info' });
    t = tutorDone(t, { kind: 'placed', btype: T('School1') });
    t = tutorDone(t, { kind: 'exit' });
    expect(t.flags).toEqual([false, false, false, false, false, true]);
    t = tutorDone(t, { kind: 'placed', btype: T('Tent') });
    expect(run(t, 5000).posts).toEqual([]); // число: кадров
    expect(tutorDone(tutorNew(), { kind: 'assigned', btype: T('Armourer') }).flags.every(Boolean)).toBe(true);
  });

  it('условие шага: кампания (scenarioId 0), провинция 0x19, нет чужих (+0x40e7c)', () => {
    expect(tutorActive(0, TUTOR_PROVINCE, false)).toBe(true);
    expect(tutorActive(1, TUTOR_PROVINCE, false)).toBe(false);
    expect(tutorActive(0, TUTOR_PROVINCE + 1, false)).toBe(false);
    expect(tutorActive(0, TUTOR_PROVINCE, true)).toBe(false);
  });
});

describe('предупреждения из событий такта', () => {
  it('отказ места (FUN_081e0510), нет маны (cMan.c 0x80a9e60…), подбор предмета (0x80a0c60/0x80a8120/0x80a81f0), обучение (0x81b92d0)', () => {
    const ev = (e: object) => e as GameEvent;
    expect(warningOfEvent(ev({ type: 'buildRefused', province: 25, warning: 'warning_bldplace_obstruct' }), 25)).toBe('warning_bldplace_obstruct'); // число: провинция
    expect(warningOfEvent(ev({ type: 'buildRefused', province: 3, warning: 'warning_bldplace_obstruct' }), 25)).toBeNull(); // число: чужая провинция
    expect(warningOfEvent(ev({ type: 'warning', text: 'warning_castmana' }), 25)).toBe('warning_castmana'); // число: провинция
    expect(warningOfEvent(ev({ type: 'warning', text: 'warning_noslaveedu' }), 25)).toBe('warning_noslaveedu'); // число: провинция
    expect(warningOfEvent(ev({ type: 'warning', text: 'cGameTimer::Unlock() : object is not locked' }), 25)).toBeNull(); // число: провинция
    expect(warningOfEvent(ev({ type: 'itemWarning', province: 25, warning: 'oneType' }), 25)).toBe('warning_mitemonetype'); // число: провинция
    expect(warningOfEvent(ev({ type: 'warning', text: GROUP_NOT_ALL }), 25)).toBe('warning_group_manypeople'); // число: провинция (FUN_081c4f40)
    expect(warningOfEvent(ev({ type: 'surrender', province: 25, from: 0, to: 3 }), 25, 0)).toBe('warning_playersurrenders'); // число: провинция, племена (0x81da420)
    expect(warningOfEvent(ev({ type: 'surrender', province: 25, from: 3, to: 0 }), 25, 0)).toBeNull(); // число: враг сдаётся — без предупреждения
  });
});

describe('предупреждения команд игрока (до исполнения)', () => {
  const p = (): Province => loadGame(gameFile('data/campaign/init.dat')).save.game.realm.provinces.items[TUTOR_PROVINCE];
  it('cVOBldMIB::Notify 0x80e1f70: «+» касты без свободного живого человека — warning_noman2assign', () => {
    const q = p();
    expect(noManToAssign(q, 0, C.Slave)).toBe(false); // свободные рабы есть
    expect(noManToAssign(q, 0, C.Miner)).toBe(true); // шахтёров нет
    for (const m of q.men[0]!.singles) if (m.casteField === C.Slave) m.building = 1; // все внутри построек (+0xe9 ≠ 0)
    expect(noManToAssign(q, 0, C.Slave)).toBe(true);
  });
  it('FUN_081c0d60: мест меньше, чем внутри + посланных — warning_manytobld', async () => {
    const q = p();
    const { defaultParams } = await import('../src/core/index.ts');
    const P = defaultParams();
    const farm = q.buildings.find(b => b.type === BUILDING_TYPES.indexOf('Farm1'))!;
    const men = q.men[0]!.singles.filter(m => m.casteField === C.Slave);
    const room = P.FARM1_ROOM_FOR_PEOPLE;
    expect(tooManyToBuilding(q, farm, men.slice(0, room - farm.workers.length), P)).toBe(false);
    expect(tooManyToBuilding(q, farm, men.slice(0, room - farm.workers.length + 1), P)).toBe(true);
  });
});

describe('наместник (FUN_081d86d0)', () => {
  const home = (): Province => {
    const s = loadGame(gameFile('data/campaign/init.dat'));
    return s.save.game.realm.provinces.items[TUTOR_PROVINCE];
  };
  const bt = (n: string) => BUILDING_TYPES.indexOf(n);
  const setup = () => {
    const p = home();
    const slaves = (p.men[p.owner]?.singles ?? []).filter(m => m.casteField === C.Slave);
    const gov = slaves[0]!; gov.casteField = C.Governor;
    const farm = p.buildings.find(b => b.type === bt('Farm1'))!;
    return { p, slave: slaves[1]! as Man, farm };
  };

  it('нет наместника — обход 0, предупреждения нет', () => {
    const p = home();
    const slave = (p.men[p.owner]?.singles ?? []).find(m => m.casteField === C.Slave)!;
    expect(governorScan(p)).toBe(0);
    expect(governorWarning(govWarnIdle(), 0, p, slave, p.buildings[0]).key).toBeNull();
  });

  it('живой наместник и дворец — warning_governor1 на не-школу (не оружейную), раз в 100 кадров', () => {
    const { p, slave, farm } = setup();
    if (!p.buildings.some(b => b.type === bt('Bossbld'))) return; // дворец есть в провинции 25 init.dat ✅ (кадры этапа 14)
    expect(governorScan(p)).toBe(1);
    let r = governorWarning(govWarnIdle(), 1000, p, slave, farm); // число: кадр
    expect(r.key).toBe('warning_governor1');
    expect(governorWarning(r.g, 1099, p, slave, farm).key).toBeNull(); // число: < 100 кадров
    expect(governorWarning(r.g, 1100, p, slave, farm).key).toBe('warning_governor1'); // число: 100 кадров
    const school = { ...farm, type: bt('School1') };
    expect(governorWarning(govWarnIdle(), 0, p, slave, school).key).toBeNull(); // школа без Education Centre
    expect(governorWarning(govWarnIdle(), 0, p, slave, { ...farm, type: bt('Armourer') }).key).toBeNull(); // тип 6
    const pal = p.buildings.find(b => b.type === bt('Bossbld'))!; pal.upgraded = 1;
    expect(governorScan(p)).toBe(2);
    expect(governorWarning(govWarnIdle(), 0, p, slave, school).key).toBe('warning_governor2');
    expect(governorWarning(govWarnIdle(), 0, p, slave, { ...farm, type: bt('Lamal') }).key).toBeNull(); // звериные (vslot25)
    r = governorWarning(govWarnIdle(), 0, p, { ...slave, casteField: C.JudasPriest } as Man, farm);
    expect(r.key).toBeNull(); // vslot42 = 6
  });

  it('изменения назначений за кадр: снятый — прежнее здание, назначенный — новое (вызовы UnassignMan / AssignMan)', () => {
    const { p, slave, farm } = setup();
    const before = workSnapshot(p, p.owner);
    const old = slave.workBuilding ?? 0;
    slave.workBuilding = farm.index;
    const ch = workChanges(before, p, p.owner);
    const exp = [...(old && old !== farm.index ? [{ man: slave.index, building: old, assigned: false }] : []), ...(old !== farm.index ? [{ man: slave.index, building: farm.index, assigned: true }] : [])];
    expect(ch.map(c => ({ man: c.man.index, building: c.building.index, assigned: c.assigned }))).toEqual(exp);
  });
});
