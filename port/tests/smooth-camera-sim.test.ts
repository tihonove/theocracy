// Этап 52, критерий 4: симуляция от прокрутки не зависит. Партия Prophecy с одними и теми же командами (такт в такт):
// веб-режим без прокрутки, веб-режим с прокруткой (стрелки и край), классический с прокруткой — состояние ядра одно и то же.
// Из сравнения исключены поля камеры провинции (вид, не правила; пишутся только при выходе из провинции —
// leaveProvince.camera, core/step.ts): Province.viewX, viewY, enterView, panelToggle — stages/52-smooth-scroll/out/assumptions.md.
// И: Load ставит камеру одинаково в веб и классике; сохранение и загрузка в веб-режиме работают.
import { describe, expect, it } from 'vitest';
import { AppSession, slotPath } from '../src/app/session.ts';
import { formatDay, loadGame, loadNormalize, readSave, saveGame, withTitle, writeSave, type Command, type GameState } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { click, newGame, OWN_PROVINCE_AT, saveVia, toRealm } from './lib/port-saves.ts';

const files = diskFiles();
const RIGHT = 2, UP = 0x32, ARROW_RIGHT = 0x33, ARROW_DOWN = 0x34, ARROW_LEFT = 0x35; // число: правая кнопка; eKeyCode стрелок
/** Поля камеры провинции — исключены из сравнения (вид). */
export const CAMERA_FIELDS = ['viewX', 'viewY', 'enterView', 'panelToggle'] as const;
const jitter = (i: number) => 16667 + ((i * 7919) % 2001) - 1000; // число: кадр 60 Гц ±1 мс (как app-frame-version)
const simJson = (s: GameState) => JSON.stringify(s, (k, v: unknown) => (CAMERA_FIELDS as readonly string[]).includes(k) ? undefined : v);

interface Run { app: AppSession; cmds: Command[] }
/** Партия: провинция 25, 600 тактов. Команды — одни и те же: приказ правой кнопкой на такте 5 (камера ещё одна во всех
 *  прогонах), затем на такте 300 — та же команда ядру (копия первой со сдвигом клетки). `scroll` — стрелки и край экрана
 *  между тактами 20 и 450. */
async function play(mode: 'web' | 'classic', scroll: boolean, second?: Command): Promise<Run> {
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, undefined, undefined, { mode });
  await newGame(app);
  const p = app.game!.state.save.game.realm.provinces.items[25], c = app.shell.prov!; // число: провинция 25
  const man = [...p.men[0]!.groups.flatMap(g => [g.leader, ...g.members]), ...p.men[0]!.singles]
    .map(m => ({ m, sx: m.x * 32 - (m.y & 1 ? 16 : 0) + 16 - c.view.x, sy: m.y * 10 - c.view.y + 30 })) // число: клетка людей 32×20 (как app-frame-version)
    .find(x => x.m.building === 0 && x.m.cur[0] > 0 && x.sx > 150 && x.sx < 500 && x.sy > 150 && x.sy < 450)!; // число: середина окна
  for (let i = 0; i < 600; i++) { // число: 10 с
    if (i === 5) { click(app, { x: man.sx, y: man.sy - 10 }); click(app, { x: man.sx - 128, y: man.sy }, RIGHT); } // число: 4 клетки левее
    if (i === 300 && second) app.game!.runner.send(second); // число: такт второй команды
    if (scroll) {
      if (i === 20) { app.input({ kind: 'key', code: ARROW_RIGHT, qualifier: 0 }); app.input({ kind: 'key', code: ARROW_DOWN, qualifier: 0 }); } // число: такты прокрутки
      if (i === 150) { app.input({ kind: 'keyup', code: ARROW_RIGHT }); app.input({ kind: 'keyup', code: ARROW_DOWN }); app.input({ kind: 'move', x: 0, y: 599 }); } // число: левый нижний угол
      if (i === 300) { app.input({ kind: 'move', x: 400, y: 0 }); app.input({ kind: 'key', code: ARROW_LEFT, qualifier: 0 }); } // число: верхний край
      if (i === 450) { app.input({ kind: 'move', x: 400, y: 300 }); app.input({ kind: 'keyup', code: ARROW_LEFT }); app.input({ kind: 'key', code: UP, qualifier: 0 }); app.input({ kind: 'keyup', code: UP }); } // число: середина
    }
    app.tick(jitter(i));
  }
  await app.settled();
  const cmds = app.log.filter(a => a.type === 'command').map(a => (a as { command: Command }).command);
  return { app, cmds };
}

describe('критерий 4: прокрутка не меняет симуляцию', () => {
  it('веб без прокрутки = веб с прокруткой = классика с прокруткой (без полей камеры)', { timeout: 300_000 }, async () => {
    const a = await play('web', false);
    const order = a.cmds.find(c => c.type === 'manMove') as Command & { x: number; y: number };
    expect(order).toBeDefined();
    const second = { ...order, x: order.x + 2 } as Command; // число: на 2 клетки правее
    const base = await play('web', false, second);
    const web = await play('web', true, second);
    const cls = await play('classic', true, second);
    // прокрутка была: камера уехала
    expect(web.app.shell.prov!.view).not.toEqual(base.app.shell.prov!.view);
    expect(cls.app.shell.prov!.view).not.toEqual(base.app.shell.prov!.view);
    expect(web.cmds).toEqual(base.cmds);
    expect(cls.cmds).toEqual(base.cmds);
    const s = simJson(base.app.game!.state);
    expect(simJson(web.app.game!.state)).toBe(s);
    expect(simJson(cls.app.game!.state)).toBe(s);
    expect(base.app.game!.state.screen.kind === 'province' && base.app.game!.state.screen.frames).toBeGreaterThan(100); // число: кадры провинции шли
  });
});

describe('Load и сохранение в веб-режиме', () => {
  it('Load: камера провинции после входа — та же в веб и классике (камера сохранения, в границах вида)', { timeout: 300_000 }, async () => {
    // партия: провинция 25, камера сдвинута, выход в Realm (камера → viewX/viewY), сохранение в слот
    const src = await AppSession.open(files, PLAY_MODULES, REGISTRY, undefined, undefined, { mode: 'web' });
    await newGame(src);
    src.input({ kind: 'key', code: ARROW_RIGHT, qualifier: 0 });
    for (let i = 0; i < 60; i++) src.tick(16667); // число: 1 с
    src.input({ kind: 'keyup', code: ARROW_RIGHT });
    for (let i = 0; i < 60; i++) src.tick(16667); // число: затухание
    const cam = { ...src.shell.prov!.view };
    await toRealm(src);
    const pv = src.game!.state.save.game.realm.provinces.items[25]; // число: провинция 25
    expect({ x: pv.viewX, y: pv.viewY }).toEqual(cam); // выход пишет камеру, как раньше
    const bytes = await saveVia(src, 1);
    const views: Record<string, { x: number; y: number }> = {};
    for (const mode of ['classic', 'web'] as const) {
      const saves = memoryStore();
      await saves.putMany([[slotPath(0), bytes]]);
      const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, saves, undefined, { mode });
      click(app, (r => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) }))(app.lay.menu.buttons.find(b => b.id === 'load')!.rect)); await app.settled();
      click(app, (r => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) }))(app.lay.saveLoad.slots[0])); await app.settled(); app.tick(0);
      expect(app.shell.screen).toBe('realm');
      click(app, OWN_PROVINCE_AT, RIGHT); await app.settled(); app.tick(0);
      for (let i = 0; i < 10; i++) app.tick(16667); // число: кадры без ввода — камера стоит
      views[mode] = { ...app.shell.prov!.view };
    }
    expect(views.web).toEqual(views.classic);
    expect(views.web).toEqual(cam);
  });
  it('веб-режим: Save → Load — та же партия (как app-flow: с точностью до переворота отрядов Д-1)', { timeout: 300_000 }, async () => {
    const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, undefined, undefined, { mode: 'web' });
    await newGame(app);
    app.input({ kind: 'move', x: 799, y: 300 }); // число: правый край — камера едет
    for (let i = 0; i < 30; i++) app.tick(16667); // число: ½ с
    app.input({ kind: 'move', x: 400, y: 300 });
    await toRealm(app);
    const before = saveGame({ ...app.game!.state, save: withTitle(app.game!.state.save, formatDay(app.game!.state.save.game.realm.day)) });
    const slot = await saveVia(app, 2);
    expect(Buffer.from(slot).equals(Buffer.from(before))).toBe(true); // имя по умолчанию — дата (как app-flow)
    expect(readSave(slot).game.realm.provinces.items[25].viewX).toBe(app.game!.state.save.game.realm.provinces.items[25].viewX); // число: провинция 25 — камера в .tsg
    const fresh = await AppSession.open(files, PLAY_MODULES, REGISTRY, app.saves, undefined, { mode: 'web' });
    click(fresh, (r => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) }))(fresh.lay.menu.buttons.find(b => b.id === 'load')!.rect)); await fresh.settled();
    click(fresh, (r => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) }))(fresh.lay.saveLoad.slots[2])); await fresh.settled(); fresh.tick(0);
    expect(fresh.shell.screen).toBe('realm');
    const after = saveGame(fresh.game!.state);
    expect(Buffer.from(writeSave(loadNormalize(readSave(after)))).equals(Buffer.from(slot))).toBe(true);
    expect(Buffer.from(after).equals(Buffer.from(saveGame(loadGame(slot))))).toBe(true);
  });
});
