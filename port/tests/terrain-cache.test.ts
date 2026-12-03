// Этап 52, кусок 3 (критерий 3, жёсткое условие «картинка не меняется»): кэш земли провинции (src/view/province/terrain-cache.ts)
// даёт те же пиксели, что прежний paintTerrain «с нуля». Две сессии в ногу (тот же ввод, те же dt): у одной кэш выключен, у
// другой включён; после каждого такта render() обеих — кадры равны попиксельно. Сценарии: плавная прокрутка стрелками и краем
// (веб), классическая (кадр провинции), упор в границы, ближний/дальний вид, карта (F3), смена вида, боковая панель (окно
// 640 ↔ 800), выход в Realm и вход, Load из меню, идущая вода и туман (люди ходят), два состояния: p25 и t40-team-lonely.
// Пиксели, которые земля не покрывает (клетки построек, прозрачные места), в кадре остаются от прошлого кадра — у обеих сессий
// история кадров одна, поэтому и это сравнивается.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AppSession, slotPath } from '../src/app/session.ts';
import { editMap, loadGame, saveGame } from '../src/core/index.ts';
import { WALL_DOWN } from '../src/missions/descr/m11.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readBattleDescs, readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { createFrame, Resources } from '../src/view/index.ts';
import { FAR, FOG_MASKS, fogFiles, NEAR, paintTerrain, paintTerrainCached, sceneMap, screenFiles, screenFromState, screenVisibility, TERRAIN_CACHE, TERRAIN_CACHE_STATS,
  waterTables, type ProvinceMap, type Visibility } from '../src/view/province/index.ts';
import { gameFile } from './lib/data.ts';

const files = diskFiles();
const DT = 16667; // число: кадр 60 Гц, мкс
const ESC = 1, ENTER = 0x48, UP = 0x32, RIGHT = 0x33, DOWN = 0x34, LEFT = 0x35, F1 = 0x26, F2 = 0x27, F3 = 0x28, SPACE = 0x51; // число: eKeyCode
const OWN_25 = { x: 421, y: 352 }; // число: провинция 25 на карте Realm
type Pt = { x: number; y: number };
const center = (r: { x: number; y: number; w: number; h: number }): Pt => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
};

/** Две сессии в ногу: a — без кэша (с нуля), b — с кэшем. Каждый шаг — такт обеих и сравнение кадров. */
class Pair {
  steps = 0;
  readonly a: AppSession; readonly b: AppSession;
  constructor(a: AppSession, b: AppSession) { this.a = a; this.b = b; }
  check(): void {
    TERRAIN_CACHE.on = false; const fa = this.a.render().px;
    TERRAIN_CACHE.on = true; const fb = this.b.render().px;
    expect(this.b.shell.prov?.view ?? null).toEqual(this.a.shell.prov?.view ?? null);
    const ba = Buffer.from(fa.buffer, fa.byteOffset, fa.byteLength), bb = Buffer.from(fb.buffer, fb.byteOffset, fb.byteLength);
    if (!ba.equals(bb)) {
      let i = 0; while (fa[i] === fb[i]) i++;
      throw new Error(`шаг ${this.steps}: кадр с кэшем другой — первый пиксель (${i % 800}, ${Math.floor(i / 800)}), экран ${this.a.shell.screen}, камера ${JSON.stringify(this.a.shell.prov?.view)}, вид ${this.a.shell.prov?.viewId}`);
    }
  }
  tick(n = 1, dt = DT): void { for (let k = 0; k < n; k++) { this.a.tick(dt); this.b.tick(dt); this.steps++; this.check(); } }
  input(e: Parameters<AppSession['input']>[0]): void { this.a.input(e); this.b.input(e); this.tick(); }
  move(x: number, y: number): void { this.input({ kind: 'move', x, y }); }
  click(p: Pt, button = 0): void { this.move(p.x, p.y); this.input({ kind: 'down', ...p, button, qualifier: 0 }); this.input({ kind: 'up', ...p, button, qualifier: 0 }); }
  down(code: number): void { this.input({ kind: 'key', code, qualifier: 0 }); }
  up(code: number): void { this.input({ kind: 'keyup', code }); }
  key(code: number): void { this.down(code); this.up(code); }
  async settle(): Promise<void> { await Promise.all([this.a.settled(), this.b.settled()]); this.tick(); }
}

async function open(id: string, mode: 'web' | 'classic'): Promise<AppSession> {
  if (id === 'p25') return AppSession.open(files, PLAY_MODULES, REGISTRY, undefined, undefined, { mode });
  const st = await buildCatalog(readOracleDescs()).find(e => e.id === id)!.load(src);
  const saves = memoryStore();
  await saves.putMany([[slotPath(0), saveGame(st)]]);
  return AppSession.open(files, PLAY_MODULES, REGISTRY, saves, undefined, { mode });
}

/** Меню → провинция 25: p25 — Prophecy → Ok; иначе Load → слот 0 → Realm → правый щелчок по 25. */
async function enter(p: Pair, id: string): Promise<void> {
  const app = p.a;
  if (id === 'p25') {
    p.click(center(app.lay.menu.buttons.find(b => b.id === 'single')!.rect)); await p.settle();
    p.key(ENTER); await p.settle();
  } else {
    p.click(center(app.lay.menu.buttons.find(b => b.id === 'load')!.rect)); await p.settle();
    p.click(center(app.lay.saveLoad.slots[0])); await p.settle();
    p.click(OWN_25, 2); await p.settle();
  }
  expect(app.shell.screen).toBe('game');
}

/** Прокрутка: стрелки (по диагонали и по осям), край, упор в границы — n тактов на отрезок. */
function scroll(p: Pair, n: number): void {
  p.move(400, 300);
  p.down(RIGHT); p.down(DOWN); p.tick(n); p.up(RIGHT); p.up(DOWN); p.tick(n >> 1);
  p.down(LEFT); p.tick(n >> 1); p.up(LEFT); p.down(UP); p.tick(n >> 1); p.up(UP); p.tick(n >> 2);
  p.move(799, 599); p.tick(n * 3); // число: угол экрана — до упора в границу
  p.move(0, 300); p.tick(n); p.move(400, 0); p.tick(n); p.move(0, 0); p.tick(n * 3); // число: края и угол — упор
  p.move(400, 300); p.tick(n >> 1);
}

describe('кэш земли провинции: те же пиксели, что без кэша (этап 52)', () => {
  for (const mode of ['web', 'classic'] as const) for (const id of ['p25', 'built/t40-team-lonely']) {
    it(`${id}, ${mode}: прокрутка, виды, панель, Realm и обратно, Load`, { timeout: 600_000 }, async () => {
      const p = new Pair(await open(id, mode), await open(id, mode));
      const s0 = { ...TERRAIN_CACHE_STATS };
      p.tick();
      await enter(p, id);
      const n = mode === 'web' ? 40 : 60; // число: тактов на отрезок (классика — камера раз в 5 тактов)
      p.tick(30); // вода и туман идут, камера стоит
      scroll(p, n);
      p.key(F2); p.tick(5); scroll(p, n >> 1); // дальний вид
      p.key(F3); p.tick(10); // карта провинции
      p.move(400, 300); p.key(F1); p.tick(5); scroll(p, n >> 1); // обратно в ближний
      p.key(SPACE); p.down(RIGHT); p.tick(n); p.up(RIGHT); p.tick(10); p.key(SPACE); p.tick(20); // боковая панель во время прокрутки
      p.key(ESC); await p.settle(); p.tick(5);
      expect(p.a.shell.screen).toBe('realm');
      p.click(OWN_25, 2); await p.settle(); p.tick(5); scroll(p, n >> 1); // вход снова
      if (id !== 'p25') { // Load той же партии (Realm → Exit → меню → Load): тот же файл карты, новый туман и камера
        p.key(ESC); await p.settle();
        p.click(center(p.a.lay.realm.find(b => b.id === 'exit')!.rect)); p.key(ENTER); await p.settle();
        expect(p.a.shell.screen).toBe('menu');
        p.click(center(p.a.lay.menu.buttons.find(b => b.id === 'load')!.rect)); await p.settle();
        p.click(center(p.a.lay.saveLoad.slots[0])); await p.settle();
        p.click(OWN_25, 2); await p.settle(); p.tick(5); scroll(p, n >> 1);
      }
      // кэш действительно работал всеми путями
      const d = Object.fromEntries(Object.entries(TERRAIN_CACHE_STATS).map(([k, v]) => [k, v - s0[k as keyof typeof s0]]));
      console.log(`${id} ${mode}: шагов ${p.steps}, кэш ${JSON.stringify(d)}`);
      expect(d.shifts).toBeGreaterThan(50);
      expect(d.cells).toBeGreaterThan(0);
      expect(d.rebuilds).toBeGreaterThan(2);
    });
  }
});

describe('кэш земли напрямую: смена карты, масштаба, окна, тумана, воды, «тёмной» земли (этап 52)', () => {
  it('последовательность вызовов в один кадр = paintTerrain в другой (кадры начинают с одного шума)', async () => {
    const res = new Resources(files), init = loadGame(gameFile('data/campaign/init.dat'));
    const s25 = screenFromState(init, 25), s0 = screenFromState(init, 0); // число: провинции 25 и 0 — разные карты
    await res.load([...screenFiles(s25.province), ...screenFiles(s0.province)]);
    const m25 = sceneMap(res, s25.province), m0 = sceneMap(res, s0.province);
    expect(m0).not.toBe(m25);
    const v25 = screenVisibility(res, s25)!, tables = waterTables(res);
    // туман с другой стороны: все клетки видимы — другая палитра и края
    const lit: Visibility = { ...v25, count: v25.count.map(() => 1), sides: v25.sides.map(() => 0) };
    const a = createFrame(), b = createFrame();
    for (let i = 0; i < a.px.length; i++) a.px[i] = b.px[i] = (i * 2654435761) >>> 16; // число: шум (Кнут) — «прошлый кадр»
    const win = { x: 0, y: 30, w: 800, h: 546 }, panel = { x: 0, y: 30, w: 640, h: 546 }; // число: окно карты без панели / с панелью
    type Call = { map: ProvinceMap; view: { x: number; y: number }; win: typeof win; far?: boolean; dark?: boolean; vis?: Visibility; step?: number };
    const calls: Call[] = [];
    let v = { x: 1600, y: 900 };
    for (let k = 0; k < 16; k++) { v = { x: v.x + 7, y: v.y + 3 }; calls.push({ map: m25, view: v, win, vis: v25, step: k }); } // вода по шагам
    calls.push({ map: m25, view: v, win, vis: lit, step: 3 }, { map: m25, view: { x: v.x - 40, y: v.y - 20 }, win, vis: v25, step: 3 });
    calls.push({ map: m25, view: v, win, dark: true }, { map: m25, view: v, win });
    calls.push({ map: m0, view: v, win, vis: v25 }, { map: m0, view: { x: v.x + 900, y: v.y }, win }); // другая карта; прыжок > окна
    calls.push({ map: m25, view: v, win: panel, vis: v25 }, { map: m25, view: { x: v.x + 13, y: v.y - 5 }, win: panel, vis: v25 });
    calls.push({ map: m25, view: { x: 300, y: 200 }, win, far: true, vis: v25 }, { map: m25, view: { x: 290, y: 205 }, win, far: true, vis: lit });
    calls.push({ map: m25, view: { x: 300, y: 200 }, win, vis: v25, step: 5 });
    const odd = { x: 0, y: 30, w: 642, h: 546 }; // число: окно посреди выезда панели — ширина не кратна 4
    calls.push({ map: m25, view: s25.view, win: odd, vis: v25 }, { map: m25, view: { x: s25.view.x + 9, y: s25.view.y - 4 }, win: odd, vis: v25 }); // камера входа — постройки, дыры в земле
    const s0Stats = { ...TERRAIN_CACHE_STATS };
    for (const [n, c] of calls.entries()) {
      const sc = c.far ? FAR : NEAR, water = c.step === undefined ? undefined : { tables, step: c.step };
      paintTerrain(a, res, c.map, c.view, c.win, sc, c.dark, c.vis, water);
      paintTerrainCached(b, res, c.map, c.view, c.win, sc, c.dark, c.vis, water);
      let i = 0; while (i < a.px.length && a.px[i] === b.px[i]) i++;
      expect(i, `вызов ${n}: первый другой пиксель (${i % 800}, ${Math.floor(i / 800)})`).toBe(a.px.length);
    }
    expect(TERRAIN_CACHE_STATS.rebuilds - s0Stats.rebuilds).toBeGreaterThanOrEqual(5); // первый, карта, окно, масштаб ×2
    expect(TERRAIN_CACHE_STATS.cells - s0Stats.cells).toBeGreaterThan(0);
  });
});

describe('кэш земли: правка карты посреди визита (стена М11, d41/d-wall) — те же пиксели (этап 52)', () => {
  it('стена рушится (editMap WALL_DOWN), камера над проломом, прокрутка стрелками', { timeout: 300_000 }, async () => {
    const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
    const one = async () => {
      const st = await buildCatalog(readOracleDescs(), [], readBattleDescs()).find(e => e.id === 'd41/d-wall')!.load(src);
      const saves = memoryStore(); await saves.putMany([[slotPath(0), saveGame(st)]]);
      return AppSession.open(files, ALL, REGISTRY, saves);
    };
    const p = new Pair(await one(), await one());
    p.click({ x: 43, y: 291 }); await p.settle(); p.click({ x: 400, y: 156 }); await p.settle(); // число: Load, слот 1
    p.click({ x: 196, y: 139 }, 2); await p.settle(); // число: город 2 на карте Realm
    for (let k = 0; k < 10; k++) { p.click({ x: 463, y: 537 }); await p.settle(); } // число: Ok окон миссии
    expect(p.a.shell.screen).toBe('game');
    const v = { x: 0x28 * 96 - 300, y: 0x60 * 30 - 250 }; // число: клетка стены (0x28, 0x60) в окне
    for (const app of [p.a, p.b]) app.shell = { ...app.shell, prov: { ...app.shell.prov!, view: v } };
    p.tick(3);
    const s0 = TERRAIN_CACHE_STATS.rebuilds;
    for (const app of [p.a, p.b]) editMap(app.game!.state, app.shell.province!, WALL_DOWN);
    p.tick(3);
    expect(TERRAIN_CACHE_STATS.rebuilds).toBeGreaterThan(s0); // новая карта — буфер с нуля
    for (const code of [LEFT, UP, RIGHT, DOWN]) { p.down(code); p.tick(30); p.up(code); p.tick(10); }
  });
});

// Этап 52, кр. 7 (мутации T1, T5, T8 валидатора и свой проход): каждое условие сверки кэша — свой случай «кэш == с нуля».
describe('кэш земли напрямую: каждое условие сверки (этап 52, кр. 7)', () => {
  type Win = { x: number; y: number; w: number; h: number };
  type Call = { view: Pt; win?: Win; far?: boolean; dark?: boolean; vis?: Visibility; water?: { tables: ReturnType<typeof waterTables>; step: number } };
  const WIN: Win = { x: 0, y: 30, w: 800, h: 546 }; // число: окно карты без панели
  let res: Resources, map: ProvinceMap, vis: Visibility, visB: Visibility, tables: ReturnType<typeof waterTables>, entry: Pt;
  /** Камеры: edgeAt — в окне окаймлённые клетки (смена формы маски видна), waterAt — в окне вода (шаг воды виден). */
  let edgeAt: Pt, waterAt: Pt;
  const shot = (v: Pt, x?: Visibility, water?: Call['water']) => { const f = createFrame(); paintTerrain(f, res, map, v, WIN, NEAR, false, x, water); return Buffer.from(f.px.buffer); };
  const find = (differs: (v: Pt) => boolean): Pt => {
    for (let y = 0; y < 2400; y += 300) for (let x = 0; x < 3600; x += 400) if (differs({ x, y })) return { x, y }; // число: перебор камер по карте
    throw new Error('нет такой камеры');
  };
  const setup = async () => {
    if (res) return;
    res = new Resources(files);
    const s25 = screenFromState(loadGame(gameFile('data/campaign/init.dat')), 25); // число: провинция 25
    await res.load(screenFiles(s25.province));
    map = sceneMap(res, s25.province); vis = screenVisibility(res, s25)!; tables = waterTables(res); entry = s25.view;
    const keys = Object.keys(FOG_MASKS.near).map(Number);
    const rot = (x: number) => { const k = keys.indexOf(x); return k < 0 ? x : keys[(k + 1) % keys.length]; };
    visB = { ...vis, sides: vis.sides.map(rot) }; // у каждой окаймлённой клетки — другая маска
    edgeAt = find(v => !shot(v, vis).equals(shot(v, visB)));
    waterAt = find(v => !shot(v, vis, { tables, step: 0 }).equals(shot(v, vis, { tables, step: 3 }))); // число: шаг воды
  };
  /** Вызовы подряд в два кадра с одним шумом: paintTerrain (с нуля) и paintTerrainCached — после каждого кадры равны. */
  const same = (calls: Call[], m = map) => {
    const a = createFrame(), b = createFrame();
    for (let i = 0; i < a.px.length; i++) a.px[i] = b.px[i] = (i * 2654435761) >>> 16; // число: шум (Кнут)
    for (const [n, c] of calls.entries()) {
      const sc = c.far ? FAR : NEAR, win = c.win ?? WIN;
      paintTerrain(a, res, m, c.view, win, sc, c.dark, c.vis, c.water);
      paintTerrainCached(b, res, m, c.view, win, sc, c.dark, c.vis, c.water);
      let i = 0; while (i < a.px.length && a.px[i] === b.px[i]) i++;
      expect(i, `вызов ${n}: первый другой пиксель (${i % 800}, ${Math.floor(i / 800)})`).toBe(a.px.length);
    }
  };

  it('маска края сменила форму у уже окаймлённой клетки (A → B → A)', async () => {
    await setup();
    const before = { ...TERRAIN_CACHE_STATS };
    same([{ view: edgeAt, vis }, { view: edgeAt, vis: visB }, { view: edgeAt, vis }]);
    expect(TERRAIN_CACHE_STATS.cells - before.cells).toBeGreaterThan(0);
  });
  it('та же видимость новым объектом — сверка есть, перерисованных клеток нет (подписи клеток записаны)', async () => {
    await setup();
    const a = createFrame();
    paintTerrainCached(a, res, map, edgeAt, WIN, NEAR, false, vis, { tables, step: 2 }); // число: шаг воды
    const before = { ...TERRAIN_CACHE_STATS };
    paintTerrainCached(a, res, map, edgeAt, WIN, NEAR, false, { ...vis }, { tables, step: 2 }); // число: то же
    expect(TERRAIN_CACHE_STATS.cells - before.cells).toBe(0);
  });
  it('маски тумана загрузились после первого кадра (те же видимость и камера)', async () => {
    await setup();
    const r = new Resources(files), fog = new Set(fogFiles());
    const s25 = screenFromState(loadGame(gameFile('data/campaign/init.dat')), 25); // число: провинция 25
    await r.load(screenFiles(s25.province).filter(p => !fog.has(p)));
    expect(fogFiles().some(p => r.has(p))).toBe(false);
    const m = sceneMap(r, s25.province), a = createFrame(), b = createFrame();
    for (const step of [0, 1]) { // число: до и после загрузки масок
      if (step) await r.load(fogFiles());
      paintTerrain(a, r, m, edgeAt, WIN, NEAR, false, vis); paintTerrainCached(b, r, m, edgeAt, WIN, NEAR, false, vis);
      expect(Buffer.from(a.px.buffer).equals(Buffer.from(b.px.buffer)), `шаг ${step}`).toBe(true);
    }
  });
  it('окно сдвинулось по x, по y, сменило высоту — при той же камере', async () => {
    await setup();
    same([{ view: entry, vis, win: { x: 0, y: 30, w: 640, h: 546 } }, { view: entry, vis, win: { x: 8, y: 30, w: 640, h: 546 } }, // число: окно с панелью; сдвиг 8
      { view: entry, vis, win: { x: 8, y: 40, w: 640, h: 546 } }, { view: entry, vis, win: { x: 8, y: 40, w: 640, h: 500 } }, // число: сдвиг 10; высота
      { view: { x: entry.x + 8, y: entry.y + 6 }, vis, win: { x: 8, y: 40, w: 640, h: 500 } }]); // число: и камера сдвинулась (под старой высотой — другие пиксели)
  });
  it('окно не целиком в кадре — прежний paintTerrain (каждая сторона)', async () => {
    await setup();
    for (const win of [{ x: -8, y: 30, w: 640, h: 546 }, { x: 0, y: -10, w: 640, h: 546 }, { x: 0, y: 30, w: -4, h: 546 }, { x: 0, y: 30, w: 640, h: -4 },
      { x: 200, y: 30, w: 640, h: 546 }, { x: 0, y: 100, w: 640, h: 546 }]) // число: за левым, верхним краем; пустое; за правым, нижним
      same([{ view: entry, vis, win }, { view: { x: entry.x + 8, y: entry.y + 4 }, vis, win }]); // число: сдвиг камеры
  });
  it('дальний вид с переданной водой (вода только в ближнем)', async () => {
    await setup();
    const far = { x: Math.round(waterAt.x * FAR.cw / NEAR.cw), y: Math.round(waterAt.y * FAR.ch / NEAR.ch) }; // та же точка карты в дальнем виде
    same([{ view: far, far: true, vis }, { view: far, far: true, vis, water: { tables, step: 3 } }, { view: far, far: true, vis, water: { tables, step: 5 } }]); // число: шаги воды
  });
  it('сдвиг камеры на ширину / высоту окна − 1 — сдвиг буфера, на ширину / высоту — перерисовка окна (пиксели те же)', async () => {
    await setup();
    const w = WIN.w, h = WIN.h;
    let v = { ...entry };
    const seq: [number, number, 'shifts' | 'jumps'][] = [[w - 1, 0, 'shifts'], [-w, 0, 'jumps'], [0, h - 1, 'shifts'], [0, -h, 'jumps'], [w, h - 1, 'jumps'], [1 - w, 1 - h, 'shifts']]; // число: ±1 у границы «прыжка»
    const a = createFrame(), b = createFrame();
    paintTerrain(a, res, map, v, WIN, NEAR, false, vis); paintTerrainCached(b, res, map, v, WIN, NEAR, false, vis);
    for (const [dx, dy, kind] of seq) {
      v = { x: v.x + dx, y: v.y + dy };
      const s0 = { ...TERRAIN_CACHE_STATS };
      paintTerrain(a, res, map, v, WIN, NEAR, false, vis); paintTerrainCached(b, res, map, v, WIN, NEAR, false, vis);
      expect(TERRAIN_CACHE_STATS[kind] - s0[kind], `${dx}, ${dy}`).toBe(1);
      expect(Buffer.from(a.px.buffer).equals(Buffer.from(b.px.buffer)), `${dx}, ${dy}`).toBe(true);
    }
  });
  it('клетки с флагом «не рисовать» (0x40) — пропущены, как у paintTerrain', async () => {
    await setup();
    const m2: ProvinceMap = { ...map, flags: map.flags.map((f, i) => (i % 5 ? f : f | 0x40)) }; // число: каждая пятая клетка; флаг FUN_08075f40
    same([{ view: entry, vis }, { view: { x: entry.x + 30, y: entry.y + 20 }, vis }], m2); // число: сдвиг камеры
  });
  it('«тёмная» земля с туманом — без масок края и палитры тумана', async () => {
    await setup();
    same([{ view: edgeAt, vis }, { view: edgeAt, vis, dark: true }, { view: edgeAt, vis }]);
  });
  it('шаг воды и другие таблицы воды при том же шаге', async () => {
    await setup();
    const t2 = { group: tables!.group, offs: tables!.offs.map(o => Int16Array.from(o).reverse()) };
    same([{ view: waterAt, vis, water: { tables, step: 3 } }, { view: waterAt, vis, water: { tables, step: 4 } }, { view: waterAt, vis, water: { tables: t2, step: 4 } }]); // число: шаги воды
  });
});
