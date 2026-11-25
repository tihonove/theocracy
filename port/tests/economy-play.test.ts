// Страница игры с настоящей экономикой (этап 7, кусок Г): /play.html по умолчанию — PLAY_MODULES (economy=original),
// `?modules=economy=stub` — без неё. Партия в node тем же кодом (AppSession): Prophecy → Ok → провинция 25 (рабы,
// назначенные на лесопилку, идут к ней) → Escape → Realm → Pause (пуск) → сутки идут, еда убывает, дерево растёт,
// рождаются рабы → пауза → Save → Exit → Load: то же состояние; вместимость складов после загрузки — из selap (B2).
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { describeModules, homeProvince, loadGame, menOf, provinceInfo, readSave, saveGame, storage, writeSave } from '../src/core/index.ts';
import { C, storageOf } from '../src/economy/index.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import { click, newGame, saveVia, toRealm } from './lib/port-saves.ts';
import { selap } from './lib/economy.ts';
import { slotPath } from '../src/app/session.ts';

const files = diskFiles();
const center = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
const FRAME = 83333; // число: кадр провинции, мкс (PROVINCE_FRAME_US)

describe('play.html: набор модулей по умолчанию', () => {
  it('PLAY_MODULES — экономика, бой, магия, Realm, ИИ, миссии (этапы 7–12) и звук (этап 21) оригинала, остальное заглушки; economy=stub — без неё', async () => {
    const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
    await newGame(app);
    const d = describeModules(app.game!.runner.modules);
    expect(d.economy).toBe('original');
    expect(d.combat).toBe('original'); // этап 8: движение и бой
    expect(d.realm).toBe('original'); // этап 10
    expect(d.magic).toBe('original'); // этап 9
    expect(d.ai).toBe('original'); // этап 11
    expect(d.missions).toBe('original'); // этап 12
    expect(d.sound).toBe('original'); // этап 21
    expect(Object.entries(d).filter(([k]) => !['economy', 'combat', 'realm', 'magic', 'ai', 'missions', 'sound'].includes(k)).every(([, v]) => ['stub', 'mute', 'stopped'].includes(v ?? ''))).toBe(true);
    const off = await AppSession.open(files, 'economy=stub', REGISTRY);
    await newGame(off);
    expect(describeModules(off.game!.runner.modules).economy).toBe('stub');
  });
});

describe('партия с настоящей экономикой', () => {
  it('провинция: назначенные рабы идут к лесопилке; Realm: сутки идут, еда убывает, дерево растёт, рабы рождаются; Save → Load', async () => {
    const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, memoryStore());
    await newGame(app);
    const g = app.game!, st = g.state, p = homeProvince(st.save), i = st.save.game.realm.provinces.items.indexOf(p);
    expect(app.shell).toMatchObject({ screen: 'game', province: 25 });
    const hut = p.buildings.find(b => b.type === 17)!; // число: тип Hut (BUILDING_TYPES)
    g.runner.send({ type: 'assignWorkers', tribe: 0, province: i, building: hut.index, caste: C.Slave, count: 8 });
    app.tick(0);
    const workers = () => menOf(p.men[0]).filter(m => m.workBuilding === hut.index);
    const pos0 = workers().map(m => `${m.x},${m.y}`).join(' ');
    const day0 = st.save.game.realm.day;
    for (let k = 0; k < 120; k++) app.tick(FRAME); // число: 10 с кадров провинции
    expect(workers()).toHaveLength(8);
    expect(workers().map(m => `${m.x},${m.y}`).join(' ')).not.toBe(pos0); // идут
    expect(st.save.game.realm.day).toBe(day0); // время Realm заперто
    await toRealm(app);
    expect(app.shell.screen).toBe('realm');
    const info0 = provinceInfo(st.save);
    click(app, center(app.lay.realm.find(b => b.id === 'pause')!.rect)); // пуск
    const ms = st.save.game.realm.msPerDay;
    for (let d = 0; d < 90; d++) app.tick(ms * 1000); // число: мкс в мс — сутки за такт; 90 суток
    click(app, center(app.lay.realm.find(b => b.id === 'pause')!.rect)); // пауза
    expect(st.save.game.realm.day - day0).toBe(90);
    const info1 = provinceInfo(st.save);
    expect(info1.stored[0] + info1.stored[1]).toBeLessThan(info0.stored[0] + info0.stored[1]); // кукуруза + мясо
    expect(info1.stored[2]).toBeGreaterThan(info0.stored[2]); // дерево
    expect(app.log.some(e => e.type === 'born')).toBe(true);
    expect(info1.people.get(C.Slave)!).toBeGreaterThan(info0.people.get(C.Slave)!);
    // Save → Exit → Load: то же (с точностью до переворота членов отрядов Д-1 — здесь отрядов нет в провинции игрока)
    const slot = await saveVia(app, 1);
    click(app, center(app.lay.realm.find(b => b.id === 'exit')!.rect));
    app.input({ kind: 'key', code: 0x48, qualifier: 0 }); await app.settled(); // число: Return — Yes окна выхода cVOExit (этап 14)
    click(app, center(app.lay.menu.buttons.find(b => b.id === 'load')!.rect)); await app.settled();
    click(app, center(app.lay.saveLoad.slots[1])); await app.settled();
    expect(app.shell.screen).toBe('realm');
    expect(Buffer.from(saveGame(app.game!.state)).equals(Buffer.from(saveGame(loadGame(slot))))).toBe(true);
    expect(provinceInfo(app.game!.state.save).stored).toEqual(info1.stored);
  }, 120_000); // число: 90 суток и 120 кадров
});

describe('вместимость складов после загрузки (B2): из selap, как конструктор-из-потока оригинала', () => {
  it('сохранение со «старой» вместимостью: экономика оригинала выравнивает сразу, заглушка — нет', async () => {
    const init = loadGame(await files.read('data/campaign/init.dat'));
    const s = readSave(saveGame(init));
    const store = homeProvince(s, 0).buildings.find(b => b.type === 1)!; // число: тип Store1
    store.capacity = 999; // число: «не та» вместимость в файле (своё, для проверки)
    const bytes = writeSave(s);
    const load = async (modules: string) => {
      const saves = memoryStore();
      await saves.putMany([[slotPath(0), bytes]]);
      const app = await AppSession.open(files, modules, REGISTRY, saves);
      click(app, center(app.lay.menu.buttons.find(b => b.id === 'load')!.rect)); await app.settled();
      click(app, center(app.lay.saveLoad.slots[0])); await app.settled();
      return homeProvince(app.game!.state.save, 0);
    };
    const real = await load(PLAY_MODULES), stub = await load('economy=stub');
    expect(storage(real)).toEqual(storageOf(real, selap()));
    expect(storage(real).total - storage(stub).total).toBe(1400 - 999); // число: STORE1_STORING_CAPACITY 1400 (selap) − 999
  });
});
