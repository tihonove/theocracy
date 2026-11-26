// Этап 29, баг человека №1 «не высадиться в соседней провинции» (stages/29-feedback-2/out/feedback.md). Вся цепочка — в node
// тем же кодом страницы игры (AppSession, ввод — события мыши и клавиш):
//   (0) так в оригинале: после выхода из провинции время Realm стоит — отряд не идёт, пока не нажата Pause (✅ этап 10 В2);
//   (1) дефект порта: камера провинции с рамкой края всегда — в бою (рамки нет, edgeMargin = 0) камера не доходит до края,
//       где точки входа и отряд игрока: «юниты не появляются нигде» (FUN_081d90a0 / FUN_081d9190 читают edgeMargin);
//   (2) дефект порта: при входе к своим у точки входа оригинал ставит ближний вид и камеру (cProvince::vslot1) — ✅ c2 эталона:
//       «Coord1 0;3714», won.tsg viewX 0 / viewY 3714 / enterView 0.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { AppSession, slotPath } from '../src/app/session.ts';
import { menOf, saveGame, type GameState } from '../src/core/index.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { mapWindow, peopleOnScreen } from '../src/view/province/index.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession } from '../src/lab/session.ts';
import { playLabFrame } from '../src/app/playthrough-lab.ts';
import { LANDING_STATES } from '../states/built/landing.ts';
import { click, key } from './lib/port-saves.ts';
import { chunkRecord, hasPlay, playBytes } from './playthrough/lib/play.ts';

const files = diskFiles();
const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const TARGET = 32; // число: Mirror of Kauni (Axocopan) — цель похода (c1 эталона)
const ARROW_UP = 0x32, ARROW_DOWN = 0x34, ARROW_LEFT = 0x35, F1 = 0x26; // число: eKeyCode стрелок и F1 (KeyTableConvert)
const FRAME = 83333; // число: кадр провинции, мкс (PROVINCE_FRAME_US)
const RIGHT = 2; // число: правая кнопка мыши

/** .tsg → слот 0 → Load → Realm (как человек). */
async function loaded(bytes: Uint8Array): Promise<AppSession> {
  const saves = memoryStore();
  await saves.putMany([[slotPath(0), bytes]]);
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, saves);
  const b = app.lay.menu.buttons.find(x => x.id === 'load')!.rect;
  click(app, { x: b.x + 5, y: b.y + 5 }); // число: внутри кнопки
  await app.settled();
  click(app, { x: app.lay.saveLoad.slots[0].x + 5, y: app.lay.saveLoad.slots[0].y + 5 }); // число: внутри слота
  await app.settled(); app.tick(0);
  expect(app.shell.screen).toBe('realm');
  return app;
}
const stateOf = async (id: string): Promise<GameState> => cat.find(e => e.id === `built/${id}`)!.load(src);
/** Город провинции на карте Realm (крест: поля 0, 1; карта — с y = 23). */
const townAt = (s: GameState, p: number) => { const f = s.save.game.realm.crosses.items.find(c => c.province === p)!.fields; return { x: f[0], y: f[1] + 23 }; }; // число: верх карты Realm
async function enter(app: AppSession, p: number): Promise<void> {
  click(app, townAt(app.game!.state, p), RIGHT);
  await app.settled(); app.tick(0);
  expect(app.shell).toMatchObject({ screen: 'game', province: p });
}
const ownOnScreen = (app: AppSession): number => {
  const c = app.shell.prov!, p = app.game!.state.save.game.realm.provinces.items[app.shell.province!];
  return peopleOnScreen(p, c.view, mapWindow(c.panel)).filter(x => x.man.tribe === 0 && x.man.cur[0] > 0).length; // число: племя игрока
};

describe('баг №1: высадка в соседней провинции', () => {
  it('состояния воспроизведения — в каталоге (built/land-*)', () => {
    for (const b of LANDING_STATES) expect(BUILT_STATES).toContain(b);
    expect(LANDING_STATES.map(b => b.id)).toEqual(['land-paused', 'land-moving', 'land-gates-32']);
  });

  it.each(LANDING_STATES.map(b => b.id))('лаборатория: view=play&state=built/%s открывается (модули игры), кадр не пуст', async id => {
    const s = await openSession(cat, src, parseAddress(`view=play&state=built/${id}&modules=${PLAY_MODULES}&t=2`));
    const f = await playLabFrame(s.files, s.state);
    expect(f.px.reduce((a, v) => a + (v ? 1 : 0), 0)).toBeGreaterThan(800 * 300); // число: кадр в основном не чёрный
  }, 120_000);

  it('(0) так в оригинале: приказ отдан, Pause не нажата — дата и отряд стоят; land-gates-32 — отряд у входа 32', async () => {
    const paused = await stateOf('land-paused'), init = await stateOf('new-game');
    expect(paused.save.game.realm.day).toBe(init.save.game.realm.day); // ✅ этап 10 В2: после выхода из провинции — пауза
    const u = paused.save.game.realm.realmUnits.items.filter(x => x.fields[4] === 0); // число: поле 4 — племя отряда
    expect(u.map(x => [menOf(x.men).length, x.cmds.items.map(c => c.cls)])).toEqual([[24, ['cUCMDEnter']]]); // число: 24 бойца
    const moving = await stateOf('land-moving');
    expect(moving.save.game.realm.day).toBeGreaterThan(init.save.game.realm.day);
    const gates = await stateOf('land-gates-32');
    const at = gates.save.game.realm.provinces.items[TARGET].enterPositions.filter(e => menOf(e.men).length);
    expect(at.map(e => [e.x, e.y, menOf(e.men).length])).toEqual([[9, 129, 24]]); // число: западная точка входа 32, 24 бойца
  }, 300_000);

  it('(1) в бою рамки края нет: камера стрелками доходит до края карты, свои у точки входа — на экране', async () => {
    const app = await loaded(saveGame(await stateOf('land-gates-32')));
    await enter(app, TARGET);
    expect(app.game!.state.edgeFramed).toBe(false); // свои и враги при входе — бой
    key(app, F1); // ближний вид (если уже ближний — ничего)
    let seen = 0;
    const hold = (code: number, n: number) => { // держать стрелку n кадров провинции
      key(app, code);
      for (let i = 0; i < n; i++) { app.tick(FRAME); seen = Math.max(seen, ownOnScreen(app)); }
      app.input({ kind: 'keyup', code }); app.tick(0);
    };
    hold(ARROW_LEFT, 200); // число: кадров — с запасом до левого края
    expect(app.shell.prov!.view.x).toBe(0); // без рамки — до края (с рамкой было бы не меньше 16 клеток: 1536)
    hold(ARROW_UP, 200); hold(ARROW_DOWN, 300); // число: кадров — вся высота карты
    expect(seen).toBeGreaterThanOrEqual(20); // число: свои у точки входа видны (24 бойца, кто-то мог уже погибнуть)
  }, 300_000);

  it('(2) при входе к своим у точки входа — ближний вид, камера на точку входа (cProvince::vslot1), до края без рамки', async () => {
    const app = await loaded(saveGame(await stateOf('land-gates-32')));
    const before = app.game!.state.save.game.realm.provinces.items[TARGET];
    expect(before.enterView).toBe(1); // число: дальний вид в сохранении (init.dat)
    await enter(app, TARGET);
    const c = app.shell.prov!;
    expect(c.viewId).toBe(0); // ближний
    // точка (9, 129) → (3·96 − w/2, (43·60 >> 1) − 273) → BoundCoord1 без рамки → из дальнего: farToNear от (0, 0) → BoundCoord1
    expect(c.view.x).toBe(0);
  }, 300_000);

  it.skipIf(!hasPlay('c2', 'before.tsg'))('(2) ✅ эталон c2: вход в 32 от arr.tsg — камера (0, 3714), ближний вид (Coord1, won.tsg)', async () => {
    const app = await loaded(playBytes('c2', 'before.tsg'));
    await enter(app, TARGET);
    const x = chunkRecord('c2').extra as { end: { flags: { viewX: number; viewY: number } } };
    expect([app.shell.prov!.viewId, app.shell.prov!.view.x, app.shell.prov!.view.y]).toEqual([0, x.end.flags.viewX, x.end.flags.viewY]); // число: вид 0
    expect([x.end.flags.viewX, x.end.flags.viewY]).toEqual([0, 3714]); // число: «Coord1 0;3714» game.log c2
  }, 300_000);
});
