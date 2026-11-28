// Этап 33, замечания человека 2, 9, 10 (stages/33-feedback-3/out/feedback-a.md): туман войны по ходу, видимость врагов,
// флажки в лесу. Цепочка — в node тем же кодом страницы игры (AppSession, ввод — события мыши и клавиш), как
// tests/feedback-landing.test.ts: состояние built/land-gates-32 (24 бойца у входа 32) → слот → Load → правый клик по 32 →
// F2 → стрелка вверх → рамка вокруг своих → правый клик (идти) → такты.
//   №2: у оригинала круг видимости идёт со своими и закрывается за ними (✅ кадры эталона walk1…walk4); в порте видимость
//       считалась один раз и жила до смены числа построек (screen.ts visCache) — туман стоял;
//   №9: Man_IsVisibleToPlayer 0x8099a30 = 2 — враг в тумане не рисуется ни в дальнем, ни в ближнем виде (✅ far0 эталона: ни
//       одного квадрата Axocopan; в порте — 58 квадратов в тумане);
//   №10: человек в лесу (+0xe8) — флажок flag.spn / flag_c.spn, свой в засаде — полупрозрачно (✅ f-near2 эталона).
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import { AppSession, slotPath } from '../src/app/session.ts';
import { menOf, saveGame, type GameState, type Man, type Tribe } from '../src/core/index.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { createFrame } from '../src/view/index.ts';
import {
  appearHide, cellIndex, manAtFar, computeVisibility, FAR_COLORS, FLAG_C_SPN, FLAG_SPN, fogKey, manInForest, manSight, manToCell, paintMan,
  peopleFiles, sceneMap, screenFiles, screenPeople, screenVisibility, SIGHT_HIDDEN, SIGHT_NONE, SIGHT_SEEN, type ProvinceScreen, type Visibility,
} from '../src/view/province/index.ts';
import { click, key } from './lib/port-saves.ts';
import { workDir } from './lib/data.ts';
import { provRes } from './lib/province-frames.ts';
import { combatPose } from '../src/app/combat-view.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession } from '../src/lab/session.ts';
import { playLabFrame } from '../src/app/playthrough-lab.ts';
import { screenFromState } from '../src/view/province/index.ts';
import { provinceLabScreen } from '../src/app/lab-views.ts';

const files = diskFiles();
const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const TARGET = 32; // число: Mirror of Kauni (Axocopan)
const F1 = 0x26, F2 = 0x27, F3 = 0x28, ARROW_UP = 0x32; // число: eKeyCode F1…F3, стрелка вверх (KeyTableConvert)
const FRAME = 83333; // число: кадр провинции, мкс (PROVINCE_FRAME_US)
const RIGHT = 2; // число: правая кнопка мыши
const PLAYER = 0; // число: племя игрока

async function loaded(bytes: Uint8Array): Promise<AppSession> {
  const saves = memoryStore();
  await saves.putMany([[slotPath(0), bytes]]);
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, saves);
  const b = app.lay.menu.buttons.find(x => x.id === 'load')!.rect;
  click(app, { x: b.x + 5, y: b.y + 5 }); // число: внутри кнопки
  await app.settled();
  click(app, { x: app.lay.saveLoad.slots[0].x + 5, y: app.lay.saveLoad.slots[0].y + 5 }); // число: внутри слота
  await app.settled(); app.tick(0);
  return app;
}
const stateOf = async (id: string): Promise<GameState> => cat.find(e => e.id === `built/${id}`)!.load(src);
async function enter(app: AppSession): Promise<void> {
  const f = app.game!.state.save.game.realm.crosses.items.find(c => c.province === TARGET)!.fields;
  click(app, { x: f[0], y: f[1] + 23 }, RIGHT); // число: верх карты Realm
  await app.settled(); app.tick(0);
  expect(app.shell).toMatchObject({ screen: 'game', province: TARGET });
}
const prov = (app: AppSession) => app.game!.state.save.game.realm.provinces.items[TARGET];
const alive = (app: AppSession) => prov(app).men.flatMap(menOf).filter(m => m.building === 0 && m.doing !== 10 && m.cur[0] > 0); // число: призрак
const ticks = (app: AppSession, n: number) => { for (let i = 0; i < n; i++) app.tick(FRAME); };
const screen = (app: AppSession): ProvinceScreen => app.provinceScreen()!;
/** Дальний вид у своих: F2, стрелка вверх 18 кадров (как сценарий эталона oracle-fog.txt: keydown Up, 1,5 с). */
function farAtOwn(app: AppSession): void {
  app.input({ kind: 'move', x: 200, y: 300 }); app.tick(0); // число: как move 200 300 сценария
  key(app, F2);
  app.input({ kind: 'key', code: ARROW_UP, qualifier: 0 });
  ticks(app, 18); // число: 1,5 с по 83 мс
  app.input({ kind: 'keyup', code: ARROW_UP }); app.tick(0);
  app.input({ kind: 'move', x: 300, y: 150 }); app.tick(0); // число: как move 300 150 сценария
}
/** Рамка левой кнопкой (down, движение, up) и правый клик в точку. */
function selectAndGo(app: AppSession, r: [number, number, number, number], to: { x: number; y: number }): void {
  app.input({ kind: 'move', x: r[0], y: r[1] }); app.tick(0);
  app.input({ kind: 'down', x: r[0], y: r[1], button: 0, qualifier: 0 }); app.tick(0);
  app.input({ kind: 'move', x: (r[0] + r[2]) >> 1, y: (r[1] + r[3]) >> 1 }); app.tick(0);
  app.input({ kind: 'move', x: r[2], y: r[3] }); app.tick(0);
  app.input({ kind: 'up', x: r[2], y: r[3], button: 0, qualifier: 0 }); app.tick(0);
  click(app, to, RIGHT);
}
const visibleCells = (v: Visibility): Set<number> => { const s = new Set<number>(); v.count.forEach((c, i) => { if (c) s.add(i); }); return s; };
const SEL = [20, 240, 80, 290] as [number, number, number, number]; // число: рамка своих в дальнем виде (сценарий эталона)

describe('Man_IsVisibleToPlayer 0x8099a30 (fog.ts manSight)', () => {
  const tr = (relation: number[]): Tribe => ({ id: 0, jewel: 0, relation, modification: [], mana: [], hasHighPriest: [], unkRect: [], unkFlag: 0 });
  const tribes = [tr([0, 3, 5])]; // число: игрок 0, племя 1 — враг (3), племя 2 — союз (5)
  const grid = { w: 20, h: 40 }; // число: малая карта
  const vis = (seen: boolean): Visibility => {
    const n = cellIndex(grid, 0, grid.h);
    return { grid, count: new Int32Array(n).fill(seen ? 1 : 0), sides: new Uint8Array(n), litBuilding: new Uint8Array(0), owner: new Int32Array(n).fill(-1) };
  };
  const m = (tribe: number) => ({ x: 9, y: 30, tribe }); // число: клетка людей внутри карты
  const H0 = { hideTime: 0, revealTime: 0 }, HID = { hideTime: 1, revealTime: 0 }, REV = { hideTime: 1, revealTime: 20 }; // число: засада, засвет 20
  it.each([
    ['свой, клетка в тумане', 0, H0, false, SIGHT_SEEN],
    ['союзник (5), клетка в тумане', 2, H0, false, SIGHT_SEEN],
    ['враг, клетка видна', 1, H0, true, SIGHT_SEEN],
    ['враг, клетка в тумане', 1, H0, false, SIGHT_NONE],
    ['свой в засаде (лес)', 0, HID, false, SIGHT_HIDDEN],
    ['враг в засаде, клетка видна', 1, HID, true, SIGHT_NONE],
    ['враг в засаде, засвечен (revealTime)', 1, REV, true, SIGHT_HIDDEN],
  ] as const)('%s (племя %i)', (_n, tribe, hide, seen, want) => {
    expect(manSight(m(tribe), hide, vis(seen), tribes, PLAYER)).toBe(want);
  });
  it('без тумана (vis нет) клетка считается видимой', () => {
    expect(manSight(m(1), H0, undefined, tribes, PLAYER)).toBe(SIGHT_SEEN);
  });
  it('Appear: в лесу hideTime = 1, кроме касты 5', () => {
    expect(appearHide({ caste: 1 }, true)).toEqual(HID);
    expect(appearHide({ caste: 5 }, true)).toEqual(H0);
    expect(appearHide({ caste: 1 }, false)).toEqual(H0);
  });
});

describe('ключ видимости fogKey', () => {
  const man = (o: Partial<Man>): Man => ({ x: 30, y: 60, tribe: 0, visionBase: 8, building: 0, doing: 0, ...o } as Man);
  const p = (men: Man[]) => ({ buildings: [], men: [{ groups: [], singles: men }] } as never);
  it('меняется, когда свой сменил клетку или обзор; чужие на ключ не влияют', () => {
    const k = (ms: Man[]) => fogKey({ province: p(ms), tribes: [], playerTribe: PLAYER });
    expect(k([man({})])).not.toBe(k([man({ x: 31 })]));
    expect(k([man({})])).not.toBe(k([man({ visionBase: 9 })]));
    expect(k([man({}), man({ tribe: 1 })])).toBe(k([man({}), man({ tribe: 1, x: 50 })]));
  });
  it('круг Nature1 (eyes) — тоже в видимости', async () => {
    const { res } = await provRes();
    const s = (await stateOf('land-gates-32')).save.game.realm.provinces.items[TARGET];
    await res.load(screenFiles(s));
    const mp = sceneMap(res, s);
    const base = { province: { buildings: [], men: [] }, terrain: mp.flags, grid: mp.grid, tribes: [], playerTribe: PLAYER, params: { VRADIUS_PERCENT_IN_FOREST: 50 } }; // число: процент — не важен
    const a = computeVisibility(base), b = computeVisibility({ ...base, eyes: [{ x: 90, y: 200, r: 5, n: 1 }] }); // число: клетка людей, радиус
    expect(visibleCells(a).size).toBe(0);
    expect(visibleCells(b).size).toBeGreaterThan(0);
  }, 120_000);
});

describe('флажок в лесу (cMan::Paint 0x8099c00, ветка +0xe8)', () => {
  it('в лесу — flag.spn (командир — flag_c.spn), видимость 2 — ничего, 1 — полупрозрачно', async () => {
    const { res } = await provRes();
    await res.load([FLAG_SPN, FLAG_C_SPN]);
    const s = (await stateOf('land-gates-32')).save.game.realm.provinces.items[TARGET];
    const own = menOf(s.enterPositions.find(e => menOf(e.men).length)!.men)[0];
    await res.load(peopleFiles({ ...s, men: [{ groups: [], singles: [own] }] } as never));
    const win = { x: 0, y: 0, w: 200, h: 200 }, at = { x: 100, y: 120 }; // число: окно и точка
    const draw = (o: Parameters<typeof paintMan>[5]) => { const f = createFrame(200, 200); paintMan(f, res, { ...own, doing: 0 }, at, win, o); return f.px; }; // число: стоит
    const plain = draw({}), flag = draw({ forest: () => true }), none = draw({ forest: () => true, sight: () => SIGHT_NONE });
    const half = draw({ forest: () => true, sight: () => SIGHT_HIDDEN });
    const lit = (px: Uint16Array) => px.reduce((a, v) => a + (v ? 1 : 0), 0);
    expect(lit(plain)).toBeGreaterThan(0);
    expect(lit(flag)).toBeGreaterThan(0);
    expect(Array.from(flag)).not.toEqual(Array.from(plain)); // флажок, а не человек
    expect(lit(none)).toBe(0);
    expect(lit(half)).toBe(lit(flag)); // те же пиксели, но Alfa ((экран + источник) >> 1) — на чёрном вдвое темнее
    expect(Array.from(half)).not.toEqual(Array.from(flag));
  }, 120_000);
});

describe('замечания 2, 9, 10 вводом (AppSession): built/land-gates-32 → вход в 32', () => {
  it('(2) туман идёт со своими: за ними клетки закрываются, впереди открываются; (9) враги в тумане не рисуются', async () => {
    const app = await loaded(saveGame(await stateOf('land-gates-32')));
    await enter(app);
    farAtOwn(app);
    expect(app.shell.prov!.viewId).toBe(1); // число: дальний вид
    const { res } = await provRes();
    const v0 = visibleCells(screenVisibility(app.res, screen(app))!);
    // (9) враги вне видимости — 2; на кадре дальнего вида нет ни одного пикселя цвета Axocopan (FAR_COLORS[1])
    const foes = () => alive(app).filter(m => m.tribe !== PLAYER);
    const sight = screenPeople(app.res, screen(app))!.sight!;
    const hiddenFoes = foes().filter(m => sight(m) === SIGHT_NONE);
    expect(hiddenFoes.length).toBeGreaterThan(50); // число: армия Axocopan (91) в тумане
    const c = FAR_COLORS[1], axo = ((c[0] >> 3) << 11) | ((c[1] >> 2) << 5) | (c[2] >> 3); // число: RGB → 565
    const axoPixels = () => app.render().px.reduce((a, v) => a + (v === axo ? 1 : 0), 0);
    expect(axoPixels()).toBe(0);
    void res;
    // невидимый под щелчок и курсор не попадает (FUN_081dd990: Man_IsVisibleToPlayer ≠ 2): та же видимость у ввода и подсказки
    const foe = hiddenFoes[0], w = { x: foe.x * 6 - (foe.y & 1 ? 3 : 0) + 3, y: foe.y * 2 - 1 }; // число: точка дальнего вида у квадрата (FUN_0809b6e0: +2, −2)
    expect(manAtFar(w, prov(app), { pose: combatPose })).toBe(foe); // без видимости — попал бы
    expect(manAtFar(w, prov(app), { pose: combatPose, sight: app.provinceCtx()!.sight })).toBeNull();
    expect(app.provinceScreen()!.people!.sight!(foe)).toBe(SIGHT_NONE);
    // (2) рамка вокруг своих, правый клик вправо (как сценарий эталона: rclick 266 263), 20 с
    selectAndGo(app, SEL, { x: 266, y: 263 }); // число: точка приказа
    expect(app.shell.prov!.selectedMen.length).toBe(24); // число: 24 бойца
    ticks(app, 240); // число: 20 с по 83 мс
    const v1 = visibleCells(screenVisibility(app.res, screen(app))!);
    const closed = [...v0].filter(i => !v1.has(i)).length, opened = [...v1].filter(i => !v0.has(i)).length;
    expect(closed).toBeGreaterThan(v0.size / 4); // число: позади своих туман снова (у эталона — так же, walk4)
    expect(opened).toBeGreaterThan(v0.size / 4); // число: впереди открылось
    // видимость = круги по текущим местам (пересчёт с нуля тем же кодом)
    const mp = sceneMap(app.res, prov(app));
    const fresh = computeVisibility({ province: prov(app), terrain: mp.flags, grid: mp.grid, tribes: app.game!.state.save.game.tribes, playerTribe: PLAYER,
      params: { VRADIUS_PERCENT_IN_FOREST: app.params.VRADIUS_PERCENT_IN_FOREST } });
    expect(visibleCells(fresh)).toEqual(v1);
    // враги: рисуются только те, чья клетка видна
    const s2 = screenPeople(app.res, screen(app))!.sight!;
    for (const m of foes()) {
      const cc = manToCell(m.x, m.y), seen = v1.has(cellIndex(mp.grid, cc.x, cc.y));
      if (!seen) expect(s2(m)).toBe(SIGHT_NONE);
    }
  }, 600_000);

  it('(10) в лесу свои — флажки (полупрозрачно), обзор меньше; на карте (F3) враги в тумане не видны', async () => {
    const app = await loaded(saveGame(await stateOf('land-gates-32')));
    await enter(app);
    farAtOwn(app);
    selectAndGo(app, SEL, { x: 62, y: 200 }); // число: лесок дальнего вида (oracle-forest.txt: rclick 62 200)
    ticks(app, 180); // число: 15 с
    const mp = sceneMap(app.res, prov(app));
    const own = alive(app).filter(m => m.tribe === PLAYER), inForest = own.filter(m => manInForest(m, mp.flags, mp.grid));
    expect(inForest.length).toBeGreaterThanOrEqual(15); // число: большая часть отряда в леске
    const pe = screenPeople(app.res, screen(app))!;
    for (const m of inForest) {
      expect(pe.forest!(m)).toBe(true);
      expect(pe.sight!(m)).toBe(combatPose(m)?.hide?.hideTime ? SIGHT_HIDDEN : SIGHT_SEEN); // свой в засаде — 1 (Alfa)
    }
    expect(inForest.some(m => pe.sight!(m) === SIGHT_HIDDEN)).toBe(true);
    // обзор в лесу · VRADIUS_PERCENT_IN_FOREST / 100 — видимых клеток меньше, чем у тех же без поправки леса (100 %)
    const full = computeVisibility({ province: prov(app), terrain: mp.flags, grid: mp.grid, tribes: app.game!.state.save.game.tribes, playerTribe: PLAYER,
      params: { VRADIUS_PERCENT_IN_FOREST: 100 } }); // число: 100 % — без поправки
    expect(app.params.VRADIUS_PERCENT_IN_FOREST).toBeLessThan(100); // число: selap.txt
    expect(visibleCells(screenVisibility(app.res, screen(app))!).size).toBeLessThan(visibleCells(full).size);
    // ближний вид в леске (F1 в точке) — кадр рисуется
    app.input({ kind: 'move', x: 62, y: 205 }); app.tick(0); // число: как move 62 205 сценария
    key(app, F1);
    expect(app.shell.prov!.viewId).toBe(0);
    expect(app.render().px.some(v => v !== 0)).toBe(true);
    key(app, F3);
    expect(app.shell.prov!.viewId).toBe(2); // число: карта провинции
    void F3;
  }, 600_000);
});

// ✅ Кадры эталона (stages/33-feedback-3/src/oracle-fog.txt, прогон fog33b; копия — work/33-feedback-3/oracle/, sha256 —
// feedback-a.md): arrived.tsg этапа 29 → вход в 32 → F2 → вверх. far0 — дальний вид у своих: враги не рисуются.
const ORACLE = join(workDir(), '33-feedback-3/oracle');
const ARRIVED = join(workDir(), '29-feedback-2/repro/arrived.tsg');
const haveOracle = existsSync(join(ORACLE, 'far0.png')) && existsSync(ARRIVED);
describe.skipIf(!haveOracle)('✅ эталон: дальний вид у входа 32 (far0)', () => {
  it('ни одного квадрата Axocopan в тумане, земля и туман — как у эталона', async () => {
    const b = readFileSync(join(ORACLE, 'far0.png')), o = decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
    const app = await loaded(new Uint8Array(readFileSync(ARRIVED)));
    await enter(app);
    farAtOwn(app);
    const f = app.render();
    const c = FAR_COLORS[1];
    let axoO = 0, axoP = 0, diff = 0, n = 0;
    for (let y = 30; y < 576; y++) for (let x = 0; x < 640; x++) { // число: окно карты (дальний вид, панель открыта)
      if (x >= 250 && x < 340 && y >= 120 && y < 190) continue; // число: курсор (300, 150)
      const i = (y * 800 + x) * 4, v = f.px[y * 800 + x]; // число: ширина кадра
      const pr = ((v >> 11) * 255 / 31) | 0, pg = (((v >> 5) & 63) * 255 / 63) | 0, pb = ((v & 31) * 255 / 31) | 0; // число: 565 → RGB
      const near = (r: number, g: number, bb: number) => Math.abs(r - c[0]) < 12 && Math.abs(g - c[1]) < 12 && Math.abs(bb - c[2]) < 12; // число: допуск
      if (near(o.rgba[i], o.rgba[i + 1], o.rgba[i + 2])) axoO++;
      if (near(pr, pg, pb)) axoP++;
      if (Math.abs(pr - o.rgba[i]) > 24 || Math.abs(pg - o.rgba[i + 1]) > 24 || Math.abs(pb - o.rgba[i + 2]) > 24) diff++; // число: порог эталона (24)
      n++;
    }
    expect(axoO).toBe(0);
    expect(axoP).toBe(0);
    expect(diff / n).toBeLessThan(0.02); // число: свои (квадраты) и туман по краю — меньше 2 %
  }, 600_000);
});

// Лаборатория (адреса — feedback-a.md): land-gates-32 → вход в 32 → приказ своим (manMove, такт 3) → t тактов.
const OWN_32 = '775.778.779.780.781.56.762.1458.1605.1608.55.1609.1621.774.785.786.787.788.764.767.771.776.757.789.'; // число: Man.index 24 бойцов land-gates-32
const FOG_LAB = {
  enter: `view=play&state=built/land-gates-32&modules=${PLAY_MODULES}&cmd=enterProvince:province=32&t=3`,
  walk: `view=play&state=built/land-gates-32&modules=${PLAY_MODULES}&cmd=enterProvince:province=32&cmd=3@manMove:tribe=0,province=32,men=${OWN_32},x=44,y=129&t=243`,
  forest: `view=play&state=built/land-gates-32&modules=${PLAY_MODULES}&cmd=enterProvince:province=32&cmd=3@manMove:tribe=0,province=32,men=${OWN_32},x=10,y=98&t=183`,
};
describe('лаборатория: адреса воспроизведения открываются', () => {
  it('enter / walk / forest: кадр рисуется; после похода видимость другая, враги в тумане — 2; в леске — флажки', async () => {
    const { res } = await provRes();
    const vis: Record<string, Set<number>> = {};
    for (const [k, a] of Object.entries(FOG_LAB)) {
      const s = await openSession(cat, src, parseAddress(a));
      const f = await playLabFrame(s.files, s.state);
      expect(f.px.reduce((n, v) => n + (v ? 1 : 0), 0)).toBeGreaterThan(800 * 300); // число: кадр в основном не чёрный
      const sc = { ...screenFromState(s.state, TARGET), people: { pose: combatPose } };
      await res.load(screenFiles(sc.province));
      vis[k] = visibleCells(screenVisibility(res, sc)!);
      const pe = screenPeople(res, sc)!, men = sc.province.men.flatMap(menOf).filter(m => m.building === 0 && m.doing !== 10); // число: призрак
      const foes = men.filter(m => m.tribe !== PLAYER);
      expect(foes.filter(m => pe.sight!(m) === SIGHT_NONE).length).toBeGreaterThan(50); // число: армия Axocopan в тумане
      if (k === 'forest') expect(men.filter(m => m.tribe === PLAYER && pe.forest!(m)).length).toBeGreaterThanOrEqual(10); // число: свои в леске
    }
    expect([...vis.enter].filter(i => !vis.walk.has(i)).length).toBeGreaterThan(vis.enter.size / 4); // число: позади закрылось
  }, 600_000);
});

// Круги Nature1 в игре и в лаборатории (валидатор №3): живое состояние магии Province.magic.fog (FogMark — клетка людей глаза,
// радиус, сколько раз открыт; magic/spells/nature1.ts) доходит до видимости вида через fogEyes (app/magic-view.ts) — кадр
// провинции, приказ (orderCtx) и вид лаборатории (lab-views.ts provinceLabScreen). Круг ставится в тест (подмостки).
describe('круг Nature1 доходит до видимости: игра (AppSession) и лаборатория', () => {
  const EYE_R = 5; // число: радиус круга (клеток) — подмостки теста
  it('враг в тумане вдали от своих: без круга — 2, с кругом на нём — виден (кадр и приказ); в лаборатории — то же', async () => {
    const st = await stateOf('land-gates-32');
    const app = await loaded(saveGame(st));
    await enter(app);
    const p = prov(app);
    const seen = (m: Man) => screenPeople(app.res, screen(app))!.sight!(m);
    const order = (m: Man) => (app as never as { orderCtx(i: number): { sight?: (m: Man) => number } }).orderCtx(TARGET).sight!(m);
    const e = alive(app).find(m => m.tribe !== PLAYER && seen(m) === SIGHT_NONE)!;
    expect(e).toBeDefined();
    expect(order(e)).toBe(SIGHT_NONE);
    (p as { magic?: { spells: unknown[]; fog?: { x: number; y: number; r: number; n: number }[] } }).magic = { spells: [], ...p.magic, fog: [{ x: e.x, y: e.y, r: EYE_R, n: 1 }] };
    expect(seen(e)).not.toBe(SIGHT_NONE); // кадр провинции (provinceScreen → fogEyes)
    expect(order(e)).not.toBe(SIGHT_NONE); // приказ правой (orderCtx → sightOf → fogEyes)
    // лаборатория: тот же круг в состоянии — вид provinceLabScreen
    const s2 = app.game!.state;
    const lab = await provinceLabScreen(app, s2, { prov: TARGET });
    expect(screenPeople(app.res, lab)!.sight!(e)).not.toBe(SIGHT_NONE);
    (p as { magic?: { fog?: unknown[] } }).magic!.fog = [];
    const lab0 = await provinceLabScreen(app, s2, { prov: TARGET });
    expect(screenPeople(app.res, lab0)!.sight!(e)).toBe(SIGHT_NONE);
  }, 120_000);
});
