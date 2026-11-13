// Команды экономики через такт ядра (stepInPlace): модуль economy=original из реестра (src/registry.ts) исполняет
// build/demolish/setJob/train (команды ядра) и свои assignWorkers/educate/buyGovernor; чужое — unhandled.
import { describe, expect, it } from 'vitest';
import { describeModules, resolveModules, stepInPlace, type Command, type GameEvent, type GameState } from '../src/core/index.ts';
import { C, R, enterProvinceEconomy, provinceFrame, originalEconomy } from '../src/economy/index.ts';
import { REGISTRY } from '../src/registry.ts';
import { ctxOf, first, hall, hallIndex, selap, start, typeId } from './lib/economy.ts';

const mods = () => resolveModules('economy=original', REGISTRY);
function run(s: GameState, ...commands: Command[]): GameEvent[] { return stepInPlace(s, { dtUs: 0, commands }, mods(), selap()); }
const unhandled = (ev: GameEvent[]) => ev.filter(e => e.type === 'unhandled');

describe('реестр и набор модулей', () => {
  it('economy=original — настоящая экономика; остальное — заглушки', () => {
    expect(describeModules(mods()).economy).toBe('original');
    expect(originalEconomy().impl).toBe('original');
  });
});

describe('команды экономики', () => {
  it('build: фундамент лесопилки (Need 100, стройка); не своя провинция и не строящийся тип — отказ', () => {
    const s = start(), i = hallIndex(s), n = hall(s).buildings.length;
    expect(unhandled(run(s, { type: 'build', tribe: 0, province: i, building: typeId('Hut'), x: 10, y: 20 }))).toEqual([]);
    const b = hall(s).buildings[n];
    expect([b.type, b.underConstruction, b.needLeft[R.wood], b.x, b.y, b.w, b.h]).toEqual([typeId('Hut'), 1, 100, 10, 20, 2, 2]);
    expect(new Set(s.save.game.realm.provinces.items.flatMap(p => p.buildings.map(x => x.index))).size)
      .toBe(s.save.game.realm.provinces.items.reduce((a, p) => a + p.buildings.length, 0));
    expect(unhandled(run(s, { type: 'build', tribe: 1, province: i, building: typeId('Hut'), x: 1, y: 1 }))).toHaveLength(1);
    expect(unhandled(run(s, { type: 'build', tribe: 0, province: i, building: typeId('Quarry'), x: 1, y: 1 }))).toHaveLength(1);
  });
  it('build: школа (учит земледельца), казарма (мечника), логово, пирамида, шахта нельзя', () => {
    const s = start(), i = hallIndex(s), p = hall(s);
    for (const t of ['School1', 'Barracka2', 'Jaguarlair', 'PyramidA1', 'Goldsmith1', 'Armourer'])
      expect(unhandled(run(s, { type: 'build', tribe: 0, province: i, building: typeId(t), x: 1, y: 1 })), t).toEqual([]);
    const by = (t: string) => p.buildings.filter(b => b.type === typeId(t)).at(-1)!;
    expect(by('School1').school!.educatedCaste).toBe(C.Farmer);
    expect(by('Barracka2').school!.educatedCaste).toBe(C.Swordsman);
    expect(by('Jaguarlair').school!.educatedCaste).toBe(C.MoJaguar);
    expect(by('Jaguarlair').birthTimer).toBe(180 * 86400);
    expect(by('PyramidA1').pyramid!.victimsLeft).toHaveLength(42);
    expect(by('Goldsmith1').progress).toBe(0);
    expect(by('Armourer').armoury).toHaveLength(4);
  });
  it('demolish: снос склада; шахта не сносится; чужое здание — отказ', () => {
    const s = start(), i = hallIndex(s), p = hall(s);
    expect(unhandled(run(s, { type: 'demolish', tribe: 0, province: i, building: first(p, 'Store1').index }))).toEqual([]);
    expect(first(p, 'Store1').unkB9).toBe(1);
    expect(unhandled(run(s, { type: 'demolish', tribe: 0, province: i, building: first(p, 'Quarry').index }))).toHaveLength(1);
    expect(unhandled(run(s, { type: 'demolish', tribe: 0, province: i, building: 9999 }))).toHaveLength(1);
  });
  it('assignWorkers: стрелки панели — 8 рабов лесопилке, потом 3', () => {
    const s = start(), i = hallIndex(s), b = first(hall(s), 'Hut');
    run(s, { type: 'assignWorkers', tribe: 0, province: i, building: b.index, caste: C.Slave, count: 8 });
    expect(b.assignedMen[C.Slave]).toBe(8);
    run(s, { type: 'assignWorkers', tribe: 0, province: i, building: b.index, caste: C.Slave, count: 3 });
    expect(b.assignedMen[C.Slave]).toBe(3);
    expect(hall(s).men[0].singles.filter(m => m.workBuilding === b.index)).toHaveLength(3);
    expect(unhandled(run(s, { type: 'assignWorkers', tribe: 0, province: i, building: 4242, caste: C.Slave, count: 1 }))).toHaveLength(1);
  });
  it('educate: дворец — разведчик; казарма — земледельца не учит (отказ); не школа — отказ', () => {
    const s = start(), i = hallIndex(s), p = hall(s);
    run(s, { type: 'educate', tribe: 0, province: i, building: first(p, 'Bossbld').index, caste: C.Spy, count: 3 });
    expect(first(p, 'Bossbld').school!.educatedCaste).toBe(C.Spy);
    expect(unhandled(run(s, { type: 'educate', tribe: 0, province: i, building: first(p, 'Barrack1').index, caste: C.Farmer, count: 1 }))).toHaveLength(1);
    expect(unhandled(run(s, { type: 'educate', tribe: 0, province: i, building: first(p, 'Hut').index, caste: C.Farmer, count: 1 }))).toHaveLength(1);
  });
  it('educate у пирамиды: счётчик не больше назначенных рабов', () => {
    const s = start(), i = hallIndex(s), p = hall(s);
    run(s, { type: 'build', tribe: 0, province: i, building: typeId('Pyramc1'), x: 1, y: 1 });
    const pyr = p.buildings.at(-1)!;
    pyr.underConstruction = 0;
    run(s, { type: 'assignWorkers', tribe: 0, province: i, building: pyr.index, caste: C.Slave, count: 2 },
      { type: 'educate', tribe: 0, province: i, building: pyr.index, caste: C.JudasPriest, count: 5 });
    expect(pyr.school!.educateCount).toBe(2);
  });
  it('buyGovernor: казна 450 → 300 ✅ G1; наместник в дворце (HP 240, ST 12000 ✅ К3); второй раз нельзя', () => {
    const s = start(), i = hallIndex(s), boss = first(hall(s), 'Bossbld').index;
    run(s, { type: 'buyGovernor', tribe: 0, province: i, building: boss });
    expect(s.save.game.tribes[0].jewel).toBe(300);
    const g = hall(s).men[0].singles.at(-1)!;
    expect([g.caste, g.building, g.max[0], g.max[1]]).toEqual([C.Governor, boss, 240, 12000]);
    expect(unhandled(run(s, { type: 'buyGovernor', tribe: 0, province: i, building: boss }))).toHaveLength(1);
    expect(unhandled(run(s, { type: 'buyGovernor', tribe: 3, province: i, building: boss }))).toHaveLength(1);
  });
  it('setJob (вес работы наместника) и train (квота обучения)', () => {
    const s = start(), i = hallIndex(s), p = hall(s);
    run(s, { type: 'setJob', tribe: 0, province: i, job: 2, value: 4000 }, { type: 'train', tribe: 0, province: i, caste: C.Farmer, count: 3 });
    expect([p.jobs.find(j => j.type === 2)!.value, p.eduQuota[C.Farmer]]).toEqual([4000, 3]);
    expect(unhandled(run(s, { type: 'setJob', tribe: 0, province: i, job: 2, value: 20000 }))).toHaveLength(1);
    expect(unhandled(run(s, { type: 'train', tribe: 0, province: i, caste: 99, count: 1 }))).toHaveLength(1);
  });
  it('governor (Enable/Disable) и jobSlider (SetJobKeepSum): наместник раздаёт рабов сразу', () => {
    const s = start(), i = hallIndex(s), p = hall(s);
    run(s, { type: 'jobSlider', tribe: 0, province: i, job: R.corn, value: 4000 });
    expect(p.jobs.map(j => j.value)).toEqual([4000, 1500, 1500, 1500, 0, 0, 0, 0, 1500]);
    expect(unhandled(run(s, { type: 'jobSlider', tribe: 0, province: i, job: 42, value: 1 }))).toHaveLength(1);
    run(s, { type: 'governor', tribe: 0, province: i, on: true });
    expect(p.governorOn).toBe(1);
    run(s, { type: 'governor', tribe: 0, province: i, on: false });
    expect(p.governorOn).toBe(0);
    expect(unhandled(run(s, { type: 'governor', tribe: 3, province: i, on: true }))).toHaveLength(1);
  });
  it('upgradePalace — Education Centre (Palace_UpgradeToECenter 0x8290900, construction.md «Прочие требования»): '
    + 'казна 450 → 450 − JEWEL_TO_ECENTER, upgraded 1; второй раз и при нехватке — отказ (vslot27)', () => {
    const s = start(), i = hallIndex(s), boss = first(hall(s), 'Bossbld');
    const P = selap(), price = P.JEWEL_TO_ECENTER;
    expect(boss.upgraded).toBe(0);
    run(s, { type: 'upgradePalace', tribe: 0, province: i, building: boss.index });
    expect([s.save.game.tribes[0].jewel, boss.upgraded]).toEqual([450 - price, 1]);
    expect(unhandled(run(s, { type: 'upgradePalace', tribe: 0, province: i, building: boss.index }))).toHaveLength(1);
    const t = start(), b2 = first(hall(t), 'Bossbld');
    t.save.game.tribes[0].jewel = price - 1;
    expect(unhandled(run(t, { type: 'upgradePalace', tribe: 0, province: i, building: b2.index }))).toHaveLength(1);
    expect([t.save.game.tribes[0].jewel, b2.upgraded]).toEqual([price - 1, 0]);
    expect(unhandled(run(t, { type: 'upgradePalace', tribe: 3, province: i, building: b2.index }))).toHaveLength(1);
    // с Education Centre наместник ставит квоты обучения (Governor_Run: без центра квоты = 0) — tests/economy-governor.test.ts
  });
  it('чужие команды экономика не берёт (march — unhandled у заглушек)', () => {
    const s = start();
    expect(unhandled(run(s, { type: 'march', tribe: 0, from: 1, to: 2, count: 1 }))).toHaveLength(1);
  });
});

describe('сутки через такт ядра и открытая провинция', () => {
  it('такт Realm с днями зовёт provincesPass: лесопилка с рабами даёт дерево', () => {
    const s = start(), i = hallIndex(s), b = first(hall(s), 'Hut');
    run(s, { type: 'assignWorkers', tribe: 0, province: i, building: b.index, caste: C.Slave, count: 8 }, { type: 'resume' }, { type: 'timeScale', value: 100 });
    for (let k = 0; k < 40; k++) stepInPlace(s, { dtUs: 100000 }, mods(), selap());
    expect(b.progress).toBeGreaterThan(0);
  });
  it('вход в провинцию: Emulate/EatHealBirth за 0 суток ничего не меняют; кадр — стадия шахты по тем, кто внутри', () => {
    const s = start(), i = hallIndex(s), p = hall(s), ctx = ctxOf(s);
    const noWork = (k: string, v: unknown) => (k === 'work' ? undefined : v); // живое поле кадра (work.ts)
    const before = JSON.stringify(p.buildings, noWork);
    enterProvinceEconomy(s, i, ctx);
    expect(JSON.stringify(p.buildings, noWork)).toBe(before);
    const q = first(p, 'Quarry');
    provinceFrame(s, i, ctx);
    expect(q.stage).toBe(0);
    const m = p.men[0].singles.find(x => x.caste === C.Slave)!; m.building = q.index;
    provinceFrame(s, i, ctx);
    expect(q.stage).toBe(1);
  });
  it('шов ядра: enterProvince зовёт economy.provinceEnter (наместник раздаёт), кадры провинции — economy.provinceFrame (люди идут)', () => {
    const s = start(), i = hallIndex(s), p = hall(s);
    run(s, { type: 'buyGovernor', tribe: 0, province: i, building: first(p, 'Bossbld').index });
    p.governorOn = 1; // веса старта по 20 % (Enable взял бы раскладку: все рабы свободны — 100 % rest)
    run(s, { type: 'enterProvince', province: i });
    expect(first(p, 'Hut').assignedMen[C.Slave]).toBeGreaterThan(0); // Governor_Run на входе
    const sl = p.men[0].singles.find(m => m.caste === C.Slave && m.workBuilding)!;
    const at = [sl.x, sl.y];
    for (let k = 0; k < 20; k++) stepInPlace(s, { dtUs: 83334 }, mods(), selap());
    expect([sl.x, sl.y]).not.toEqual(at);
  });
});
