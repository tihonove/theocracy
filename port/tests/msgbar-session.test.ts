// Этап 24, кусок Б: полоса сообщений в игре (AppSession): подсказки обучения по кадрам провинции 25, предупреждения из событий
// такта и назначений (наместник) — вид и ввод состояние игры не меняют, всё приходит из такта ядра и команд.
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { msgBarShown } from '../src/app/msgbar.ts';
import { PROVINCE_FRAME_US, BUILDING_TYPES } from '../src/core/index.ts';
import { C } from '../src/economy/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import { key, newGame } from './lib/port-saves.ts';
import { INFO_HOTKEY } from '../src/app/panels.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';

const shown = (app: AppSession) => { const s = msgBarShown(app.msgBar); return s && 'msg' in s ? s.msg.key : null; };

describe('полоса сообщений в игре', () => {
  it('новая партия: provmsg_1 на кадре 300 провинции 25 (✅ эталон tutor1), до него — пусто; флаги и счётчик — сессии', async () => {
    const app = await AppSession.open(diskFiles(), {}, {}, memoryStore());
    await newGame(app);
    expect(app.shell.province).toBe(25); // число: провинция Prophecy
    expect(app.tutor.counter).toBeGreaterThanOrEqual(0);
    while (app.tutor.counter < 300) { app.tick(PROVINCE_FRAME_US); await app.settled(); } // число: кадр provmsg_1
    expect(shown(app)).toBeNull();
    app.tick(PROVINCE_FRAME_US);
    expect(shown(app)).toBe('provmsg_1');
    expect(app.msgBar.msgs[0].expire - app.msgBar.clock).toBe(6000); // число: срок provmsg_1
    expect(app.game!.state.save.game.realm.provinces.items[25].men.length).toBeGreaterThan(0); // число: провинция
  }, 120_000);

  it('назначение раба на ферму при живом наместнике (команда assignWorkers, экономика настоящая) — warning_governor1', async () => {
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY, memoryStore());
    await newGame(app);
    const g = app.game!, p = g.state.save.game.realm.provinces.items[25]; // число: провинция
    const slaves = (p.men[p.owner]?.singles ?? []).filter(m => m.casteField === C.Slave);
    const gov = slaves.at(-1)!; // наместник (как состояние built/msgbar-governor — покупка во дворце): каста 7, не работник
    gov.caste = gov.casteField = C.Governor; gov.workBuilding = undefined;
    const farm = p.buildings.find(b => b.type === BUILDING_TYPES.indexOf('Farm1'))!;
    const now = farm.assignedMen[C.Slave];
    g.runner.send({ type: 'assignWorkers', tribe: 0, province: 25, building: farm.index, caste: C.Slave, count: now + 1 }); // число: провинция, +1 раб (стрелка cVOBldMIB)
    app.tick(PROVINCE_FRAME_US);
    expect(farm.assignedMen[C.Slave]).toBe(now + 1);
    expect(shown(app)).toBe('warning_governor1');
    expect(app.tutor.flags[0]).toBe(false); // назначение на ферму — provmsg_1 больше не нужна (cProvince::vslot60)
    // ещё одно назначение в те же 100 кадров — второго предупреждения нет (FUN_081d86d0: _DAT_084ca124)
    g.runner.send({ type: 'assignWorkers', tribe: 0, province: 25, building: farm.index, caste: C.Slave, count: now + 2 }); // число: +2
    app.tick(PROVINCE_FRAME_US);
    expect(app.msgBar.msgs.length).toBe(1);
  }, 120_000);

  it('Province Info чужой провинции (FUN_0807b7e0): окна нет — warning_noprovinfo; своей — окно', async () => {
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY, memoryStore());
    await newGame(app);
    const p = app.game!.state.save.game.realm.provinces.items[25]; // число: провинция
    p.owner = 1; // число: чужое племя (как вход в чужую провинцию с боем)
    key(app, INFO_HOTKEY);
    expect(app.shell.prov!.panels!.info).toBe(false);
    expect(shown(app)).toBe('warning_noprovinfo');
    expect(app.tutor.flags[2]).toBe(false); // DAT_0865a66a = 0 — до проверки владельца
    p.owner = 0;
    key(app, INFO_HOTKEY);
    expect(app.shell.prov!.panels!.info).toBe(true);
  }, 120_000);
});
