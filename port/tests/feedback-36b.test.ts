// Этап 36, замечание человека 16 (stages/36-feedback-6/out/feedback-b.md): «пошли толпой в одну точку, сразу вышел из
// провинции — стоят в одной клетке, как один юнит; потом при отправке из него выходят». Тем же кодом страницы игры
// (AppSession, ввод — события мыши и клавиш), как играет человек, и против записей эталона (по клетке и подклетке каждого):
//   1. выход (cMan::ChangeToEmuMode 0x80965a0) переносит идущего в клетку цели — у оригинала тоже все в одной клетке, если цель
//      одна (щелчок внутри рамки выделенных, FUN_081c0fb0) ✅ b36-inside-esc — так и должно быть;
//   2. групповой приказ: клетка цели непроходима (байт клетки с флагами, DAT_084c9320) — смещение 0, в клетку щелчка
//      (FUN_081c0fb0) ✅ b34-march-esc 41 из 41 (до правки — 30: 11 без пути стояли);
//   3. БАГ ПОРТА: при входе (cProvince FUN_081ca040 → FUN_081cd500) оригинал ставит командиров и одиночек по очереди: клетка
//      занята — ближайшая свободная (FUN_08151160); порт считал всех «уже стоящими» — стоявшие в одной клетке так и стояли
//      ✅ b36-march-reenter, b36-inside-reenter, b36-small-reenter, b36-march0-reenter, place-s3-built R (этап 7).
// Записи эталона — work/0-oracle/runs/b34-march-esc, b36-* (сценарии stages/34-feedback-4/src/oracle/, stages/36-feedback-6/src/
// oracle-b/; манифест — stages/36-feedback-6/out/manifest-oracle-b.sha256); нет записи — сверка с ней пропускается.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppSession } from '../src/app/session.ts';
import { groupTargets, ordersAt, type OrderCtx } from '../src/app/combat-orders.ts';
import { menOf, placeVoidMen, readSave, type Command, type GameState, type Man, type Province, type ProvinceTerrain, type SaveData } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { provinceTerrain } from '../src/app/terrain.ts';
import { manCellToMapCell, manCellUnder, mapWindow, sceneMap, screenFiles, screenFromState, type Grid } from '../src/view/province/index.ts';
import type { TextButton } from '../src/view/index.ts';
import { workDir } from './lib/data.ts';
import { loadSave, provRes } from './lib/province-frames.ts';
import { stage7File } from './lib/newgame-oracle.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession } from '../src/lab/session.ts';
import { playLabFrame } from '../src/app/playthrough-lab.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { FB36_CELL, FB36_MARCH, FB36B_STATES } from '../states/built/feedback-36b.ts';

const files = diskFiles();
type Pt = { x: number; y: number };
const KEY_ESC = 1, KEY_ENTER = 0x48; // число: eKeyCode Escape, Return (KeyTableConvert)
const FRAME = 83_334; // число: кадр провинции, мкс
const HOME = 25; // число: Halls of Freedom
const VOID = 0xffff; // число: места нет
const MARCH: [Pt, Pt] = [{ x: 25, y: 185 }, { x: 310, y: 375 }]; // число: рамка march.txt эталона
const SMALL: [Pt, Pt] = [{ x: 180, y: 270 }, { x: 240, y: 320 }]; // число: рамка small-reenter.txt (7 человек)
const FAR_CLICK = { x: 450, y: 470 }, INSIDE_CLICK = { x: 200, y: 300 }; // число: правые щелчки сценариев эталона
const HOME_ON_REALM = { x: 421, y: 352 }; // число: 25 на карте Realm (play.txt эталона)
const CLICK_CELL = { x: 125, y: 241 }; // число: клетка людей под (450, 470) ✅ b34-march-esc
const ARROWS_UL = [0x32, 0x35]; // число: eKeyCode стрелки вверх и влево (KeyTableConvert)
const SCROLL_FRAMES = 60; // число: кадров прокрутки до упора (камера встаёт на 43-м)
const EDGE_VIEW = { x: 1536, y: 960 }; // число: камера 25 в верхнем левом упоре (BoundCoord1, с рамкой — клетка·16)
const EDGE_CLICK = { x: 405, y: 135 }; // число: правый щелчок у верхнего края мира (8 целей строя — в клетках рамки)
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
const prov = (app: AppSession): Province => app.game!.state.save.game.realm.provinces.items[HOME];
const allMen = (p: Province): Man[] => p.men.flatMap(l => (l ? menOf(l) : []));
const at = (m: Man) => `${m.x},${m.y},${m.unkF8 & 0xf}`; // число: подклетка — младшие 4 бита +0xf8
/** Клетки, где на карте стоят больше одного живого человека племени 0. */
function stacked(p: Province): string[] {
  const n = new Map<string, number>();
  for (const m of allMen(p)) if (m.tribe === 0 && m.x !== VOID && m.building === 0 && m.cur[0] > 0) n.set(`${m.x},${m.y}`, (n.get(`${m.x},${m.y}`) ?? 0) + 1);
  return [...n].filter(([, k]) => k > 1).map(([c, k]) => `${c}×${k}`);
}
function oracleSave(id: string): SaveData | null {
  const f = join(workDir(), '0-oracle/runs', id, 'save/save00.tsg');
  return existsSync(f) ? readSave(new Uint8Array(readFileSync(f))) : null;
}
/** Сколько людей `ids` стоят в той же клетке и подклетке, что в записи эталона (нет записи — null). */
function sameAsOracle(p: Province, ids: readonly number[], id: string): number | null {
  const o = oracleSave(id);
  if (!o) return null;
  const om = new Map(allMen(o.game.realm.provinces.items[HOME]).map(m => [m.index, m]));
  return allMen(p).filter(m => ids.includes(m.index) && om.has(m.index) && at(m) === at(om.get(m.index)!)).length;
}
async function inProvince(): Promise<AppSession> {
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
  click(app, center(app.lay.menu.buttons.find((b: TextButton) => b.id === 'single')!.rect));
  key(app, KEY_ENTER); // Ok заставки
  await app.settled(); app.tick(0);
  return app;
}
/** Рамка, правый щелчок, `frames` кадров, Escape (как сценарии эталона). Выделенные — номера. */
async function orderAndLeave(rect: [Pt, Pt], target: Pt, frames: number): Promise<{ app: AppSession; sel: number[] }> {
  const app = await inProvince();
  drag(app, rect[0], rect[1]);
  const sel = [...app.shell.prov!.selectedMen];
  click(app, target, 2);
  for (let k = 0; k < frames; k++) app.tick(FRAME);
  key(app, KEY_ESC); await app.settled(); app.tick(0);
  expect(app.shell.screen).toBe('realm');
  return { app, sel };
}
/** Снова в 25: правый щелчок по ней на карте Realm. */
async function reenter(app: AppSession) {
  click(app, HOME_ON_REALM, 2); await app.settled(); app.tick(0);
  expect(app.shell.screen).toBe('game');
  expect(app.shell.province).toBe(HOME);
}

describe('групповой приказ (FUN_081c0fb0): клетка цели непроходима — в клетку щелчка', () => {
  const grid: Grid = { w: 60, h: 120 }; // число: сетка карты для примера
  const man = (index: number, x: number, y: number) => ({ index, x, y }) as Man;
  const men = [man(1, 30, 60), man(2, 36, 60), man(3, 33, 66)]; // число: трое рядом (клетки людей)
  const cell = { x: 90, y: 180 }; // число: клетка щелчка вне рамки выделенных
  const terrain = (block?: Pt): ProvinceTerrain => {
    const flags = new Uint8Array(grid.w * grid.h + (grid.h >> 1)).fill(1); // число: тип 1 — проходима (DAT_084c9320)
    if (block) flags[grid.w * block.y + block.x + (block.y >> 1)] = 0x41; // число: 0x40 — постройка (FUN_081b2c30)
    return { w: grid.w, h: grid.h, flags, tiles: new Uint16Array(flags.length) };
  };
  it('все проходимы — каждому своя клетка со смещением; непроходима клетка одного — он в клетку щелчка, другие как были', () => {
    const free = groupTargets(men, cell, grid, terrain());
    expect(groupTargets(men, cell, grid)).toEqual(free); // без карты — как с проходимой
    expect(new Set([...free.values()].map(p => `${p.x},${p.y}`)).size).toBe(3); // число: три разные клетки
    const t1 = free.get(1)!;
    const blocked = groupTargets(men, cell, grid, terrain(manCellToMapCell(t1.x, t1.y)));
    expect(blocked.get(1)).toEqual(cell);
    expect(blocked.get(2)).toEqual(free.get(2));
    expect(blocked.get(3)).toEqual(free.get(3));
  });

  it('рамка march, правый щелчок (450, 470), 0,5 с, Escape: перенесены все 41, 11 — в клетке щелчка ✅ b34-march-esc 41 из 41', async () => {
    const { app, sel } = await orderAndLeave(MARCH, FAR_CLICK, 6); // число: 6 кадров ≈ 0,5 с
    expect(sel.length).toBe(41); // число: в рамке march
    const mine = allMen(prov(app)).filter(m => sel.includes(m.index));
    expect(mine.every(m => m.voidPosReason === 3)).toBe(true); // число: +0xfc = 3 — перенесены ChangeToEmuMode
    expect(mine.filter(m => m.x === CLICK_CELL.x && m.y === CLICK_CELL.y).length).toBe(11); // число: до правки — 0 (стояли на месте)
    const same = sameAsOracle(prov(app), sel, 'b34-march-esc');
    if (same !== null) expect(same).toBe(41); // число: до правки — 30
  }, 120_000);

  it('рамка края мира (edgeFramed — при входе без боя): цель строя в клетке рамки непроходима — в клетку щелчка', async () => {
    const app = await inProvince();
    drag(app, MARCH[0], MARCH[1]);
    const sel = [...app.shell.prov!.selectedMen];
    for (const code of ARROWS_UL) app.input({ kind: 'key', code, qualifier: 0 });
    for (let k = 0; k < SCROLL_FRAMES; k++) app.tick(FRAME); // стрелки вверх и влево — камера в верхний левый угол (BoundCoord)
    for (const code of ARROWS_UL) app.input({ kind: 'keyup', code });
    app.tick(0);
    const c = app.shell.prov!, p = prov(app), win = mapWindow(c.panel, c.slide?.off);
    expect(app.game!.state.edgeFramed).toBe(true);
    expect(c.view).toEqual(EDGE_VIEW);
    const cell = manCellUnder(EDGE_CLICK, c.view, win);
    const ctx = (framed: boolean): OrderCtx => ({ res: app.res, province: p, index: HOME, playerTribe: 0, grid: sceneMap(app.res, p).grid, terrain: provinceTerrain(app.res, p, framed) });
    const to = (cs: Command[]) => new Map(cs.map(q => { const m = q as Extract<Command, { type: 'manMove' }>; return [m.men[0], `${m.x},${m.y}`]; }));
    const framed = to(ordersAt(ctx(true), sel, EDGE_CLICK, c.view, win)), plain = to(ordersAt(ctx(false), sel, EDGE_CLICK, c.view, win));
    const onFrame = [...framed.keys()].filter(i => framed.get(i) !== plain.get(i)); // цель строя — в клетке рамки
    expect(onFrame.length).toBe(8); // число: у этой точки 8 из 41
    expect(onFrame.every(i => framed.get(i) === `${cell.x},${cell.y}`)).toBe(true);
    click(app, EDGE_CLICK, 2);
    for (let k = 0; k < 6; k++) app.tick(FRAME); // число: 6 кадров ≈ 0,5 с
    key(app, KEY_ESC); await app.settled(); app.tick(0); // выход переносит идущих в клетку цели (ChangeToEmuMode)
    const pos = new Map(allMen(prov(app)).map(m => [m.index, `${m.x},${m.y}`]));
    // этап 39: клетка щелчка — вне рамки «малой карты» (клетка карты y < 0x28), и после ChangeToEmuMode ReplaceToSmallMap
    // (FUN_081c98d0) переносит всех восьмерых в одну клетку рамки (73, 120) — ушедшие в emu с матрицы сняты ✅ init → Y.tsg
    expect(cell.y).toBeLessThan(0x28 * 3); // число: строка 0x28 клеток карты = 120 клеток людей
    expect(onFrame.map(i => pos.get(i))).toEqual(onFrame.map(() => '73,120')); // число: клетка (24, 40) рамки
    expect(onFrame.filter(i => pos.get(i) === plain.get(i))).toEqual([]);
  }, 120_000);
});

describe('выход и вход: в одной клетке после выхода (как у оригинала), при входе — расходятся (FUN_081ca040 → FUN_081cd500)', () => {
  it('щелчок внутри рамки (200, 300), 0,5 с, Escape: все 41 в клетке (117, 227) ✅ b36-inside-esc; вход — ни двух в клетке, 41 из 41 ✅ b36-inside-reenter', async () => {
    const { app, sel } = await orderAndLeave(MARCH, INSIDE_CLICK, 6); // число: 6 кадров ≈ 0,5 с
    const mine = allMen(prov(app)).filter(m => sel.includes(m.index));
    expect(mine.every(m => m.x === FB36_CELL.x && m.y === FB36_CELL.y)).toBe(true); // так и у оригинала
    expect(stacked(prov(app))).toEqual([`${FB36_CELL.x},${FB36_CELL.y}×41`]); // число: 41 в одной клетке
    const o = sameAsOracle(prov(app), sel, 'b36-inside-esc');
    if (o !== null) expect(o).toBe(41); // число: все — клетка и подклетка эталона
    await reenter(app);
    expect(stacked(prov(app))).toEqual([]); // до правки — ['117,227×41']
    const r = sameAsOracle(prov(app), sel, 'b36-inside-reenter');
    if (r !== null) expect(r).toBe(41); // число: до правки — 1 (первый остаётся в клетке)
  }, 120_000);

  it.each([
    ['b36-march-reenter', MARCH, FAR_CLICK, 6, 41], // число: 0,5 с; 41 человек
    ['b36-march0-reenter', MARCH, FAR_CLICK, 1, 41], // число: «сразу» — у эталона Escape через 0,25 с (кадр — 1)
    ['b36-small-reenter', SMALL, FAR_CLICK, 24, 7], // число: 2 с; 7 человек (< 11 — без растяжки рамки)
  ] as const)('%s: после входа ни двух в клетке, клетки и подклетки выделенных = эталону', async (id, rect, target, frames, n) => {
    const { app, sel } = await orderAndLeave([...rect] as [Pt, Pt], target, frames);
    expect(sel.length).toBe(n);
    await reenter(app);
    expect(stacked(prov(app))).toEqual([]); // до правки (b36-march-reenter): 11 в (125, 241) и три пары
    const r = sameAsOracle(prov(app), sel, id);
    if (r !== null) expect(r).toBe(n);
  }, 120_000);
});

describe('расстановка при входе (FUN_081ca040 → FUN_081cd500): люди с местом встают по очереди', () => {
  const P = HOME;
  async function terrainOf(s: GameState): Promise<ProvinceTerrain> {
    const { res } = await provRes();
    await res.load(screenFiles(screenFromState(s, P).province));
    return provinceTerrain(res, s.save.game.realm.provinces.items[P]);
  }
  const s3 = () => loadSave('5-core/saves/s3-built/X.tsg');
  const p3 = (s: GameState) => s.save.game.realm.provinces.items[P];
  const byIdx = (s: GameState, i: number) => allMen(p3(s)).find(m => m.index === i)!;
  /** Одиночки племени 0 на карте без места работы (их ставит FUN_081cd500 в общем проходе). */
  const singlesOnMap = (s: GameState) => p3(s).men[0].singles.filter(m => m.x !== VOID && m.building === 0 && !m.workBuilding && m.cur[0] > 0);
  /** Одиночки-не рабы (раб — проход 0, встаёт раньше), которых расстановка s3-built не двигает (своя клетка, можно встать). */
  async function stable(s: GameState, t: ProvinceTerrain): Promise<Man[]> {
    const c = structuredClone(s);
    placeVoidMen(c.save, P, t);
    const still = new Set(singlesOnMap(c).filter(m => { const o = byIdx(s, m.index); return o.x === m.x && o.y === m.y; }).map(m => m.index));
    return singlesOnMap(s).filter(m => m.casteField !== 0x19 && still.has(m.index)); // число: 0x19 — раб
  }

  it('двое в одной клетке: первый по списку остаётся, второй — в ближайшую свободную (подклетка, +0xfc 3)', async () => {
    const s = s3(), t = await terrainOf(s);
    const [a, b] = await stable(s, t);
    b.x = a.x; b.y = a.y; b.unkF8 = a.unkF8;
    const was = { x: a.x, y: a.y };
    placeVoidMen(s.save, P, t);
    expect({ x: a.x, y: a.y }).toEqual(was);
    expect({ x: b.x, y: b.y }).not.toEqual(was);
    expect(b.voidPosReason).toBe(3); // число: «стоит»
    expect(stacked(p3(s))).toEqual([]);
  });

  it('человек в постройке (с местом в полях) клетку не занимает: стоящий в ней — на месте', async () => {
    const s = s3(), t = await terrainOf(s);
    const [a] = await stable(s, t);
    const inside = allMen(p3(s)).find(m => m.building !== 0 && m.tribe === 0)!;
    inside.workBuilding = inside.building; // работник в своей постройке (FUN_081ca040: встаёт позже — в постройку)
    inside.x = a.x; inside.y = a.y;
    const was = { x: a.x, y: a.y };
    placeVoidMen(s.save, P, t);
    expect({ x: a.x, y: a.y }).toEqual(was);
  });

  it('подчинённый отряда стоит раньше (у оригинала — позже, FUN_081cdb20 ❓): одиночка в его клетке уходит', async () => {
    const s = s3(), t = await terrainOf(s);
    const p = p3(s), g = p.men[0].groups[0]; // отряд s3-built (без подчинённых)
    const [member, other] = await stable(s, t);
    p.men[0].singles = p.men[0].singles.filter(m => m !== member);
    g.members.push(member);
    other.x = member.x; other.y = member.y;
    const was = { x: member.x, y: member.y };
    placeVoidMen(s.save, P, t);
    expect({ x: member.x, y: member.y }).toEqual(was);
    expect({ x: other.x, y: other.y }).not.toEqual(was);
  });

  it('работник на карте с местом работы в провинции стоит раньше (у оригинала — позже: в постройку, FUN_081b78e0 ❓): одиночка в его клетке уходит', async () => {
    const s = s3(), t = await terrainOf(s);
    const st = await stable(s, t), other = st[0], worker = st.find(m => m !== other && m.casteField === other.casteField)!; // тот же проход, одиночка раньше по списку
    worker.workBuilding = p3(s).buildings[0].index; // место работы — постройка этой провинции
    other.x = worker.x; other.y = worker.y;
    const was = { x: worker.x, y: worker.y };
    placeVoidMen(s.save, P, t);
    expect({ x: worker.x, y: worker.y }).toEqual(was);
    expect({ x: other.x, y: other.y }).not.toEqual(was);
  });

  it('племя, пропущенное расстановкой (бой: ИИ ставит cBattleAI::Init позже), клетку ещё не занимает', async () => {
    const s = s3(), t = await terrainOf(s);
    const AI = 3; // число: племя ИИ для примера
    const [a, foe] = await stable(s, t);
    const p = p3(s);
    p.men[0].singles = p.men[0].singles.filter(m => m !== foe);
    foe.tribe = AI; (p.men[AI] ??= { groups: [], singles: [] }).singles.push(foe);
    foe.x = a.x; foe.y = a.y;
    const was = { x: a.x, y: a.y };
    placeVoidMen(s.save, P, t, tr => tr === AI);
    expect({ x: a.x, y: a.y }).toEqual(was);
    expect({ x: foe.x, y: foe.y }).toEqual(was); // его не трогали
  });

  it('подчинённый и работник пропущенного племени клеток тоже не занимают: одиночки в их клетках — на месте', async () => {
    const s = s3(), t = await terrainOf(s);
    const AI = 3; // число: племя ИИ для примера
    const [a, b, leader, member, worker] = await stable(s, t);
    const p = p3(s), moved = [leader, member, worker];
    p.men[0].singles = p.men[0].singles.filter(m => !moved.includes(m));
    for (const m of moved) m.tribe = AI;
    p.men[AI] = { groups: [{ leader, members: [member] }], singles: [worker] };
    worker.workBuilding = p.buildings[0].index; // место работы — в этой провинции (иначе он и так не «стоит»)
    member.x = a.x; member.y = a.y;
    worker.x = b.x; worker.y = b.y;
    const wasA = { x: a.x, y: a.y }, wasB = { x: b.x, y: b.y };
    placeVoidMen(s.save, P, t, tr => tr === AI);
    expect({ x: a.x, y: a.y }).toEqual(wasA); // без пропуска при сборе «стоящих» — уходит
    expect({ x: b.x, y: b.y }).toEqual(wasB);
  });

  it('место работы в другой провинции — не «работник здесь»: встаёт по очереди, одиночка раньше по списку — на месте', async () => {
    const s = s3(), t = await terrainOf(s);
    const st = await stable(s, t), other = st[0], worker = st.find(m => m !== other && m.casteField === other.casteField)!; // тот же проход, одиночка раньше по списку
    const here = new Set(p3(s).buildings.map(b => b.index));
    const away = s.save.game.realm.provinces.items.flatMap((q, i) => (i === P ? [] : q.buildings)).find(b => !here.has(b.index))!;
    expect(away).toBeDefined();
    worker.workBuilding = away.index; // постройка другой провинции
    other.x = worker.x; other.y = worker.y;
    const was = { x: other.x, y: other.y };
    placeVoidMen(s.save, P, t);
    expect({ x: other.x, y: other.y }).toEqual(was); // с местом работы «где угодно» — работник стоит раньше, уходит одиночка
    expect({ x: worker.x, y: worker.y }).not.toEqual(was);
    expect(stacked(p3(s))).toEqual([]);
  });

  it('✅ place-s3-built R (этап 7: вход → выход → сохранение): все командиры и одиночки на карте вне построек — места эталона', async () => {
    const s = s3(), t = await terrainOf(s);
    placeVoidMen(s.save, P, t);
    const R = readSave(stage7File('place-s3-built', 'R.tsg'));
    const om = new Map(allMen(R.game.realm.provinces.items[P]).map(m => [m.index, m]));
    const l = p3(s).men[0], ids = new Set(singlesOnMap(s).concat(l.groups.map(g => g.leader)).map(m => m.index));
    const men = allMen(p3(s)).filter(m => ids.has(m.index) && om.get(m.index)?.building === 0);
    expect(men.length).toBeGreaterThan(80); // число: людей в сверке
    expect(men.filter(m => at(m) !== at(om.get(m.index)!)).map(m => `${m.index}:${at(m)}≠${at(om.get(m.index)!)}`)).toEqual([]); // до правки — 17 (11 в (125, 241) и пары)
    expect(byIdx(s, 788).x).toBe(129); // число: 788 — из пары (130, 235); клетка соседа в постройке не занята ✅ R (129, 234)
  });
});

describe('состояния воспроизведения (каталог, лаборатория)', () => {
  const src: StateSource = {
    files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
  };
  const cat = buildCatalog(readOracleDescs());
  it('в каталоге', () => { for (const b of FB36B_STATES) expect(BUILT_STATES).toContain(b); });
  it('fb36-stacked: 41 в (117, 227); адрес лаборатории со входом — ни двух в клетке, 41 из 41 ✅ b36-inside-reenter', async () => {
    const s0 = await cat.find(e => e.id === 'built/fb36-stacked')!.load(src);
    expect(stacked(s0.save.game.realm.provinces.items[HOME])).toEqual([`${FB36_CELL.x},${FB36_CELL.y}×41`]); // число: 41 в одной клетке
    const addr = `view=play&state=built/fb36-stacked&modules=${PLAY_MODULES}&cmd=enterProvince:province=${HOME}&t=1`;
    const s = await openSession(cat, src, parseAddress(addr));
    expect(s.state.screen.kind).toBe('province');
    expect(stacked(s.state.save.game.realm.provinces.items[HOME])).toEqual([]);
    const r = sameAsOracle(s.state.save.game.realm.provinces.items[HOME], FB36_MARCH, 'b36-inside-reenter');
    if (r !== null) expect(r).toBe(41); // число: все 41
    process.stderr.write(`\nадрес строки 16: ${addr}\n`);
  }, 120_000);
  it('fb36-stacked-pair: при входе 768 на месте, 1612 — рядом', async () => {
    const s = await openSession(cat, src, parseAddress(`view=play&state=built/fb36-stacked-pair&modules=${PLAY_MODULES}&cmd=enterProvince:province=${HOME}&t=1`));
    const p = s.state.save.game.realm.provinces.items[HOME], m = (i: number) => allMen(p).find(x => x.index === i)!;
    expect([m(768).x, m(768).y]).toEqual([FB36_CELL.x, FB36_CELL.y]); // число: командир отряда 768 — первый по списку
    expect([m(1612).x, m(1612).y]).not.toEqual([FB36_CELL.x, FB36_CELL.y]); // число: второй — в свободную клетку
    expect(stacked(p)).toEqual([]);
  }, 120_000);
  it.each(FB36B_STATES.map(b => b.id))('view=play&state=built/%s открывается (модули игры), кадр не пуст', async id => {
    const s = await openSession(cat, src, parseAddress(`view=play&state=built/${id}&modules=${PLAY_MODULES}&t=2`));
    const f = await playLabFrame(s.files, s.state);
    expect(f.px.reduce((a, v) => a + (v ? 1 : 0), 0)).toBeGreaterThan(800 * 300); // число: кадр в основном не чёрный
  }, 120_000);
});
