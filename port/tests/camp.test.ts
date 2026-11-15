// Лагерь игрока Caravan Camp (этап 20, Р-1 этапа 13): постановка — команда build с типом Tent (экономика, src/economy/camp.ts),
// ввод — кнопка sator / клавиша l (cVOProvince::Notify 0xc5), щелчок по карте; правый клик выделенными по лагерю —
// manToBuilding (бой); Escape — отряд Realm (realm/leave.ts). Источник: cBld_Tent, cBldReg_Tent, cProvince 0x81e1290 case 5,
// cVOProvince.c case 0xc5; эталон — c0 этапа 13 (play_oracle.py: L, щелчок (250, 450), рамка, правый клик (240, 440)).
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { placingCamp, TENT } from '../src/app/panels.ts';
import { BUILDING_TYPES, type GameEvent } from '../src/core/index.ts';
import { isCamp, newCamp } from '../src/economy/camp.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { TOP_BUTTONS, type Pt } from '../src/view/province/index.ts';
import type { TextButton } from '../src/view/index.ts';
import { start } from './lib/economy.ts';
import { apply, playWorld } from './playthrough/lib/play.ts';

const files = diskFiles();
const KEY_L = 0x17, KEY_ESC = 1, KEY_ENTER = 0x48; // число: eKeyCode l, Escape, Return (KeyTableConvert)
const center = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
function click(app: AppSession, p: Pt, button = 0) {
  app.input({ kind: 'move', ...p }); app.tick(0);
  app.input({ kind: 'down', ...p, button }); app.tick(0);
  app.input({ kind: 'up', ...p, button }); app.tick(0);
}
function drag(app: AppSession, a: Pt, b: Pt) {
  app.input({ kind: 'move', ...a }); app.tick(0);
  app.input({ kind: 'down', ...a, button: 0 }); app.tick(0);
  app.input({ kind: 'move', ...b }); app.tick(0);
  app.input({ kind: 'up', ...b, button: 0 }); app.tick(0);
}
const key = (app: AppSession, code: number) => { app.input({ kind: 'key', code, qualifier: 0 }); app.tick(0); };
async function inProvince(): Promise<AppSession> {
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
  click(app, center(app.lay.menu.buttons.find((b: TextButton) => b.id === 'single')!.rect));
  key(app, KEY_ENTER); // Ok заставки
  await app.settled();
  app.tick(0);
  return app;
}
const prov = (app: AppSession) => app.game!.state.save.game.realm.provinces.items[25];
const tents = (app: AppSession) => prov(app).buildings.filter(b => b.type === TENT);
const refused = (app: AppSession) => app.log.filter(e => e.type === 'buildRefused' || (e.type === 'unhandled' && (e as Extract<GameEvent, { type: 'unhandled' }>).command.type === 'build'));

describe('лагерь: экономика', () => {
  it('newCamp: Tent 2×2 в (x, y), готов (не стройка), без цены, первый свободный хэндл (cBld_Tent::cBld_Tent 0x827af40, vslot10)', () => {
    const s = start();
    expect(TENT).toBe(52); // число: cBld_Tent::vslot3 = 0x34
    expect(isCamp(TENT) && !isCamp(BUILDING_TYPES.indexOf('Hut'))).toBe(true);
    const b = newCamp(s, TENT, 0, 10, 20)!; // число: произвольная клетка
    expect(b).toMatchObject({ type: TENT, index: 629, tribe: 0, x: 10, y: 20, w: 2, h: 2, stage: 0, underConstruction: 0, capacity: 0, menInside: 0 }); // число: 629 — первый свободный (как у эталона c0)
    expect(b.needLeft.every(v => v === 0)).toBe(true);
  });
  it('build Tent: место проверяет cBuilding::vslot5 (своей у Tent нет) — на постройке отказ; ресурсы не списываются', async () => {
    const s = start();
    const w = await playWorld(s, [25]); // число: Halls of Freedom
    apply(s, [{ type: 'enterProvince', province: 25 }], w);
    const p = s.save.game.realm.provinces.items[25], n = p.buildings.length, stock = JSON.stringify(p.buildings.map(b => b.stock));
    const on = p.buildings[0];
    const ev = apply(s, [{ type: 'build', tribe: 0, province: 25, building: TENT, x: on.x, y: on.y }], w);
    expect(ev.find(e => e.type === 'buildRefused')).toBeTruthy(); // код места ≠ 0 (cWarningMsg warning_bldplace_*)
    expect(p.buildings.length).toBe(n);
    apply(s, [{ type: 'build', tribe: 1, province: 25, building: TENT, x: 39, y: 80 }], w); // чужое племя — не своя провинция
    expect(p.buildings.length).toBe(n);
    apply(s, [{ type: 'build', tribe: 0, province: 25, building: TENT, x: 39, y: 80 }], w); // число: клетка TD(39,80) лагеря c0
    expect(p.buildings.length).toBe(n + 1);
    expect(JSON.stringify(p.buildings.slice(0, n).map(b => b.stock))).toBe(stock);
  }, 60000);
});

describe('лагерь: ввод → команды → отряд Realm (как c0 эталона)', () => {
  it('l — палатка в руке (sator нажата); щелчок — Tent; рамка; правый клик — люди входят; Escape — отряд с ними', async () => {
    const app = await inProvince();
    expect(app.shell.screen).toBe('game');
    key(app, KEY_L);
    expect(placingCamp(app.shell.prov!.panels!)).toBe(true);
    expect(app.provinceScreen()!.top.pressed!.has('sator')).toBe(true);
    key(app, KEY_L); // второй раз — убрать (0xc5 с параметром 0)
    expect(placingCamp(app.shell.prov!.panels!)).toBe(false);
    const sat = TOP_BUTTONS.find(b => b.id === 'sator')!;
    click(app, { x: sat.x + 10, y: sat.y + 10 }); // число: внутри кнопки 23×23 — кнопкой то же, что клавишей
    expect(placingCamp(app.shell.prov!.panels!)).toBe(true);
    click(app, { x: 250, y: 450 }); // число: CAMP_AT play_oracle.py
    app.tick(100_000); // такт: команда в ядро
    expect(refused(app)).toEqual([]);
    expect(tents(app).length).toBe(1);
    expect(placingCamp(app.shell.prov!.panels!)).toBe(false); // поставлен — кнопка отпущена (cProvince 0x81e1290 case 5)
    const camp = tents(app)[0];
    await app.settled(); app.tick(0); // картинка палатки догружается (попадание правого клика — по её пикселям)
    drag(app, { x: 160, y: 180 }, { x: 300, y: 365 }); // число: WARRIORS_RECT play_oracle.py
    expect(app.shell.prov!.selectedMen.length).toBe(24); // число: 24 воина (c0 эталона)
    click(app, { x: 240, y: 440 }, 2); // число: CAMP_CLICK play_oracle.py, правая кнопка
    for (let k = 0; k < 400 && camp.menInside < 24; k++) app.tick(83_334); // число: кадры провинции (предел — с запасом)
    expect(camp.menInside).toBe(24); // число: inCamp эталона c0
    key(app, KEY_ESC);
    await app.settled(); app.tick(0);
    expect(app.shell.screen).toBe('realm');
    const units = app.game!.state.save.game.realm.realmUnits.items;
    expect(units.length).toBe(1);
    expect(units[0].men.groups.reduce((n, g) => n + 1 + g.members.length, units[0].men.singles.length)).toBe(24); // число: отряд эталона c0 — 24
    expect(tents(app)).toEqual([]);
  }, 120000);
});
