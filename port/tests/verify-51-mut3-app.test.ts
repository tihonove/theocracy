// Этап 51, заход 2: тесты-убийцы дыр валидатора №1 (stages/51-verify-tails-2/out/validation.md, V1, V2) и прохода по проводке
// (out/mutations.md, «Заход 2»). Постройка «в руке» кнопкой стройки — картинка стадии 2 (+0xa8 := 2 у cVOBuildings после
// cProvince vslot10 📖, ✅ кадры k_ghost.py): файлы стадии 2 должны грузиться и для типа, которого в провинции нет (иначе призрак не
// рисуется — ghostPlace молчит без файла). Store1 / Farm1 этого не ловят: они стоят в провинции 25, их стадия 2 загружена входом.
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { tentLabRun } from '../src/app/tent-lab.ts';
import { provinceLabScreen } from '../src/app/lab-views.ts';
import { PHASE, type ActiveSpell } from '../src/magic/index.ts';
import { BUILD_HOTKEY } from '../src/app/panels.ts';
import { BUILDING_TYPES, newGame } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { createFrame, type Frame } from '../src/view/index.ts';
import { BUILD_PANEL, buildButtonId, panelRegions } from '../src/view/panels/index.ts';
import { ghostFiles, mapWindow, paintProvinceScreen, screenFiles, type ProvinceScreen } from '../src/view/province/index.ts';
import { click, key } from './lib/port-saves.ts';
import { gameFile } from './lib/data.ts';
import { readFileSync } from 'node:fs';
import { slotPath } from '../src/app/session.ts';
import { menOf, saveGame, type GameState, type Man, type Province } from '../src/core/index.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { memoryStore } from '../src/platform/store.ts';
import { cellCenter, manRect, MAN_H, MAN_W, screenPeople, SIGHT_NONE, SIGHT_SEEN, VIEW_NEAR } from '../src/view/province/index.ts';

const PROV = 25; // число: провинция игрока Prophecy
const STAGE = 2; // число: +0xa8 постройки «в руке» с кнопки стройки (cVOBuildings)
const ENTER = 0x48; // число: eKeyCode Return — Ok заставки
/** Типы, которых в провинции 25 новой партии нет (их картинки вход не грузит). */
const ABSENT = ['Goldsmith1', 'Blacksmith', 'Store2'];
const T = (n: string) => BUILDING_TYPES.indexOf(n);
const center = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });

/** Пиксели кадра провинции с призраком, отличные от того же кадра без призрака. */
function ghostPixels(app: AppSession, sc: ProvinceScreen): number {
  const a: Frame = createFrame(), b: Frame = createFrame();
  paintProvinceScreen(a, app.res, sc, app.params);
  paintProvinceScreen(b, app.res, { ...sc, ghost: undefined }, app.params);
  let n = 0;
  for (let i = 0; i < a.px.length; i++) if (a.px[i] !== b.px[i]) n++;
  return n;
}

describe('V1: сеанс игры — постройка, которой нет в провинции, взята кнопкой стройки — призрак стадии 2 рисуется (session.ts provinceFiles)', () => {
  it('Goldsmith1, Blacksmith, Store2: файлы стадии 2 загружены, призрак в кадре (пиксели ≠ кадру без него)', async () => {
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY);
    click(app, center(app.lay.menu.buttons.find(b => b.id === 'single')!.rect));
    key(app, ENTER);
    await app.settled(); app.tick(0);
    expect(app.shell).toMatchObject({ screen: 'game', province: PROV });
    const p = app.game!.state.save.game.realm.provinces.items[PROV];
    key(app, BUILD_HOTKEY);
    const out: string[] = [];
    for (const name of ABSENT) {
      const t = T(name), stage2 = ghostFiles(t, STAGE);
      expect(p.buildings.some(b => b.type === t), `${name} в провинции нет`).toBe(false);
      expect(stage2.length, `${name}: картинки стадии 2`).toBe(2); // число: ближний и дальний
      expect(stage2.some(f => app.res.has(f)), `${name}: стадия 2 до кнопки не загружена`).toBe(false);
      const btn = panelRegions(BUILD_PANEL, app.panelCtx()!).find(r => r.id === buildButtonId(t));
      expect(btn, `${name}: кнопка на странице`).toBeDefined();
      click(app, center(btn!.rect));
      await app.settled(); app.tick(0);
      expect(app.shell.prov!.panels!.placing, `${name}: в руке`).toBe(t);
      const win = mapWindow(app.shell.prov!.panel, app.shell.prov!.slide?.off);
      app.input({ kind: 'move', x: win.x + (win.w >> 1), y: win.y + (win.h >> 1) }); app.tick(0); // число: середина окна карты
      await app.settled(); app.tick(0);
      for (const f of stage2) expect(app.res.has(f), `${name}: ${f} загружен`).toBe(true);
      const sc = app.provinceScreen()!;
      expect(sc.ghost?.type).toBe(t);
      expect(sc.ghost?.stage).toBe(STAGE);
      const n = ghostPixels(app, sc);
      out.push(`${name}: ${n}`);
      expect(n, `${name}: пиксели призрака`).toBeGreaterThan(1000); // число: призрак — тысячи пикселей (Goldsmith1 ≈ 11 000)
      click(app, center(btn!.rect)); // повторный щелчок — из руки
      await app.settled(); app.tick(0);
    }
    console.log(out.join('\n'));
  }, 180_000);
});

describe('V2: лаборатория tent-hand — постройка, которой нет в провинции, рисуется картинкой стадии 2 (tent-lab.ts)', () => {
  it('Goldsmith1, Blacksmith, Store2 в провинции 25 новой партии: призрак — тысячи пикселей', async () => {
    const st = newGame(gameFile('data/campaign/init.dat'));
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY);
    const p = st.save.game.realm.provinces.items[PROV];
    await app.res.load(screenFiles(p));
    for (const name of ABSENT) {
      const t = T(name);
      expect(p.buildings.some(b => b.type === t), `${name} в провинции нет`).toBe(false);
      expect(ghostFiles(t, STAGE).some(f => app.res.has(f)), `${name}: стадия 2 до вида не загружена`).toBe(false);
      const r = await tentLabRun(app, st, { prov: PROV, type: t });
      expect(r.ghost?.stage).toBe(STAGE);
      expect(ghostPixels(app, r.sc), name).toBeGreaterThan(1000); // число: призрак — тысячи пикселей
    }
  }, 180_000);
});

// ---------------------------------------------------------------- портрет: человек под курсором (cVOManPanel::vslot2, +0x40e44)
// Как verify-51-mut-app.test.ts: built/land-gates-32 (враги в тумане вдали от своих), сохранение — в слот, загрузка, вход в 32.
const files = diskFiles();
const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
};
const TARGET = 32; // число: Mirror of Kauni (Axocopan)
const RIGHT = 2; // число: правая кнопка мыши
async function loaded(bytes: Uint8Array): Promise<AppSession> {
  const saves = memoryStore();
  await saves.putMany([[slotPath(0), bytes]]);
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, saves);
  const b = app.lay.menu.buttons.find(x => x.id === 'load')!.rect;
  click(app, { x: b.x + 5, y: b.y + 5 }); // число: внутри кнопки
  await app.settled();
  click(app, { x: app.lay.saveLoad.slots[0].x + 5, y: app.lay.saveLoad.slots[0].y + 5 }); // число: внутри слота
  await app.settled(); app.tick(0);
  const f = app.game!.state.save.game.realm.crosses.items.find(c => c.province === TARGET)!.fields;
  click(app, { x: f[0], y: f[1] + 23 }, RIGHT); // число: верх карты Realm
  await app.settled(); app.tick(0);
  expect(app.shell).toMatchObject({ screen: 'game', province: TARGET });
  return app;
}

describe('портрет (cVOManPanel::vslot2, charinfo): человек под курсором — только видимый (Man_IsVisibleToPlayer ≠ 2) 📖', () => {
  it('враг в тумане под курсором — не он; свой видимый — он', async () => {
    const st: GameState = await buildCatalog(readOracleDescs()).find(e => e.id === 'built/land-gates-32')!.load(src);
    const app = await loaded(saveGame(st));
    const p = app.game!.state.save.game.realm.provinces.items[TARGET];
    const sight = (m: Man) => screenPeople(app.res, app.provinceScreen()!)!.sight!(m);
    const onMap = (m: Man) => m.building === 0 && m.doing !== 10 && m.cur[0] > 0; // число: призрак
    const e = p.men.flatMap(menOf).find(m => m.tribe !== 0 && onMap(m) && sight(m) === SIGHT_NONE)!;
    const o = p.men.flatMap(menOf).find(m => m.tribe === 0 && onMap(m) && sight(m) === SIGHT_SEEN)!;
    expect(e).toBeDefined(); expect(o).toBeDefined();
    const c = app.shell.prov!;
    expect(c.viewId).toBe(VIEW_NEAR);
    const ci = app as unknown as { charinfoFrame(p: Province): void; charinfo: { hover: number | null } };
    const hover = (m: Man): number | null => {
      const r = manRect(m, cellCenter(m.x, m.y, MAN_W, MAN_H)), win = mapWindow(c.panel, c.slide?.off);
      c.view = { x: r.x + (r.w >> 1) - (win.w >> 1), y: r.y + (r.h >> 1) - (win.h >> 1) }; // число: человек — в середине окна
      app.shell.pointer = { x: win.x + (win.w >> 1), y: win.y + (win.h >> 1) }; // число: середина окна
      ci.charinfoFrame(p);
      return ci.charinfo.hover;
    };
    expect(hover(o), 'свой видимый').toBe(o.index);
    expect(hover(e), 'враг в тумане').not.toBe(e.index);
  }, 180_000);
});

describe('лаборатория (provinceLabScreen): снаряды и заклинания ufoList — в кадре; Stars2 видимого жреца рисуется', () => {
  it('свой видимый жрец: Stars2 в missiles кадра лаборатории и игры', async () => {
    const st: GameState = await buildCatalog(readOracleDescs()).find(e => e.id === 'built/land-gates-32')!.load(src);
    const app = await loaded(saveGame(st));
    const p = app.game!.state.save.game.realm.provinces.items[TARGET];
    const sight = (m: Man) => screenPeople(app.res, app.provinceScreen()!)!.sight!(m);
    const o = p.men.flatMap(menOf).find(m => m.tribe === 0 && m.building === 0 && m.cur[0] > 0 && sight(m) === SIGHT_SEEN)!;
    const sp = { id: 777, no: 14, sphere: 0, tribe: 0, caster: o.index, target: 0, startX: 100, startY: 50, targetX: 0, targetY: 0, dirX: 0, dirY: 0, posX: 100, posY: 50, // число: класс Stars2 (0xe), подмостки
      flightMode: 0, flightSteps: 0, flightAccel: 0, flightSpeed: 0, flightProgress: 0, flightFromX: 0, flightFromY: 0, spTurn: 0, spX: 0, spY: 0,
      spLeg: 0, spStep: 0, spDir: 0, cost: 0, phase: PHASE.act2, frame: 3, animFrames: 9, cancelled: false, totalDamage: 0, inserted: true, men: [], data: {} } as ActiveSpell; // число: подмостки; фаза 3 — Stars2 рисует только в ней (vslot9 0x8267fb0, этап 71)
    (p as { magic?: { spells: ActiveSpell[] } }).magic = { ...p.magic, spells: [...(p.magic?.spells ?? []), sp] };
    (p as { combat?: { ufos: unknown[] } }).combat = { ...p.combat, ufos: [...(p.combat?.ufos ?? []), { spell: sp.id }] } as never;
    const game = app.provinceScreen()!.missiles!.length;
    expect(game, 'кадр игры').toBeGreaterThan(0);
    expect((await provinceLabScreen(app, app.game!.state, { prov: TARGET })).missiles!.length, 'лаборатория').toBe(game);
  }, 180_000);
});
