// Этап 41, критерий 3 (аудит мутаций, stages/41-verify-tails/out/mutations.md): регрессии на правки этапа, которые прежние тесты
// не ловили. Каждый блок — одна или несколько мутаций (номер M… — строка таблицы). Источники правил — в комментариях кода
// и part-файлах кусков (part-d-wall.md — правки карты, part-v-refs-magic.md — ягуар и vslot31).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { countFog, PROVINCE_FRAME_US, stepInPlace, manIndexAllocator, manToCell, createManObject, type GameEvent, createRunner, editMap, FOG_BUILDING_VISION, maskFromFlags, type Building, type SpellBody, loadGame, mapEditsOf, menOf, patchMapArrays, resolveModules, rngInit, type GameState, type Man, type MapCellEdit, type Province, type ProvinceTerrain } from '../src/core/index.ts';
import { originalSound } from '../src/sound/index.ts';
import { ITEM, M, descrOf, liveMission, mctx as slot, originalMissions } from '../src/missions/index.ts';
import { wallUfoFrame } from '../src/missions/descr/m11.ts';
import { m3Unseen } from '../src/missions/descr/m03.ts';
import { C_JAGUAR, jaguarFollow, setMaster } from '../src/combat/jaguar.ts';
import { menOfFrame } from '../src/combat/grid.ts';
import { MODE, STATUS, liveOf } from '../src/combat/live.ts';
import { CMD } from '../src/combat/orders.ts';
import type { MoveCtx } from '../src/combat/move.ts';
import { spellBody } from '../src/combat/frame.ts';
import { mapHelp, type HelpScreen } from '../src/app/hover-help.ts';
import { provincePointerOf } from '../src/app/panels/cursors.ts';
import { AppSession } from '../src/app/session.ts';
import { spellButton, spellOrderAt, type SpellSelection } from '../src/app/magic-orders.ts';
import { magicSelection } from '../src/app/magic-lab.ts';
import { combatLabOpts } from '../src/app/combat-lab.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession } from '../src/lab/session.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import { cellCenter, mapWindow, PASSABLE, sceneMap, screenFiles, screenFromState, WIN_PANEL, worldToScreen, type Pt } from '../src/view/province/index.ts';
import { selapParams } from './lib/economy-oracle.ts';
import { field, frame, put } from './lib/move.ts';
import { ctxOf } from './lib/economy.ts';
import { gameFile } from './lib/data.ts';
import { newGame } from './lib/port-saves.ts';
import { mctx, selap, start } from './lib/missions.ts';

const P = selapParams();

// ─── ягуар: FollowMaster cMan_Jaguar::vslot52 0x823f5c0 (combat/jaguar.ts) — M39, M40, M42, M46; обход cManList::Do — M29 ───
const TRIBES = 11, WILD = 8; // число: племён; дикие (Man_SetTribe(this, 8))
const PRIEST = 23, SWORDSMAN = 26; // число: касты жреца Природы и мечника (castes.gen)
const man = (caste: number, tribe: number, index: number, x: number, y: number): Man => {
  const m = createManObject(caste, tribe, index, [100, 100, 100, 100], P, rngInit()); // число: качество
  m.x = x; m.y = y; m.cur[0] = Math.max(1, m.cur[0]);
  return m;
};
/** Малый кадр боя (как tests/verify-41v-jaguar.test.ts world) + hooks (Man_GoToWork) и магия провинции (круги Nature1). */
function world(men: Man[]): { c: MoveCtx; p: Province; died: Man[] } {
  const lists = Array.from({ length: TRIBES }, () => ({ groups: [] as { leader: Man; members: Man[] }[], singles: [] as Man[] }));
  for (const m of men) lists[m.tribe].singles.push(m);
  const p = { men: lists, buildings: [] } as unknown as Province;
  const W = 120, H = 200; // число: карта 120×200 клеток карты
  const tribes = Array.from({ length: TRIBES }, (_, t) => ({ relation: Array.from({ length: TRIBES }, (_, k) => (k === t ? 0 : 3)) })); // число: 3 — война
  const died: Man[] = [];
  const c = {
    s: { save: { game: { tribes, scenarioId: 0 } } } as unknown as GameState, p, province: 25, params: P, hooks: {},
    g: { W, H, map: new Uint8Array(W * H + H), byIndex: new Map(men.map(m => [m.index, m])) },
    env: { playerTribe: 0, die: (f: { man: Man }) => { died.push(f.man); } },
    leaderOf: () => null,
  } as unknown as MoveCtx;
  return { c, p, died };
}

describe('M39 / M40 / M42 / M46: дикий ягуар (ветка «хозяина нет» FollowMaster)', () => {
  it('M39: ягуар игрока, хозяин мёртв — Man_SetTribe(8) + Man_GoToWork (status 0xd), сразу проверка «не видит» — Man_Die', () => {
    // ягуар шёл (status walk); GoToWork ставит stand — та же ветка доходит до проверки Man_IsVisibleToPlayer (своих рядом нет)
    const pr = man(PRIEST, 0, 280, 10, 10), j = man(C_JAGUAR, 0, 281, 100, 100); // число: жрец далеко, ягуар в (100, 100)
    const { c, p, died } = world([pr, j]);
    setMaster(j, pr);
    pr.cur[0] = 0;
    Object.assign(liveOf(j).rt, { mode: MODE.move, status: STATUS.walk });
    jaguarFollow(c, j);
    expect(j.tribe).toBe(WILD);
    expect(p.men[WILD].singles).toContain(j);
    expect(liveOf(j).rt.status).toBe(STATUS.stand);
    expect(died).toEqual([j]);
  });
  it('M40: дикий в постройке — «выйти» (FUN_080a8b60(this, 1): userCmd 5, флаг 1), не «охранять здесь»', () => {
    const j = man(C_JAGUAR, WILD, 281, 100, 100);
    j.building = 7; // число: номер постройки
    const { c, died } = world([j]);
    jaguarFollow(c, j);
    expect(liveOf(j).mv.userCmd).toEqual({ cmd: CMD.leave, flag: true });
    expect(died).toEqual([]);
  });
  it('M42: дикий не стоит (status ≠ 0xd) — Man_Die нет, даже если игрок его не видит', () => {
    const j = man(C_JAGUAR, WILD, 281, 100, 100);
    const { c, died } = world([j]);
    Object.assign(liveOf(j).rt, { mode: MODE.guard, status: STATUS.walk });
    jaguarFollow(c, j);
    expect(died).toEqual([]);
    liveOf(j).rt.status = STATUS.stand;
    jaguarFollow(c, j);
    expect(died).toEqual([j]);
  });
  it('M46: клетку ягуара открыл круг Nature1 (FogEye) — игрок видит, Man_Die нет', () => {
    const j = man(C_JAGUAR, WILD, 281, 100, 100);
    const { c, p, died } = world([j]);
    Object.assign(liveOf(j).rt, { mode: MODE.guard, status: STATUS.stand });
    (p as unknown as { magic: { fog: { x: number; y: number; r: number; n: number }[] } }).magic = { fog: [{ x: 100, y: 100, r: P.Nature1_VRADIUS, n: 1 }] };
    jaguarFollow(c, j);
    expect(died).toEqual([]);
  });
});

describe('M29: обход cManList::Do — ушли и текущий, и следующий', () => {
  it('обход не выдаёт пустых узлов (следующего в списке нет — конец списка) ❓ у оригинала — указатель следующего узла', () => {
    const a = man(C_JAGUAR, 0, 1, 1, 1), b = man(C_JAGUAR, 0, 2, 2, 1), d = man(C_JAGUAR, 0, 3, 3, 1);
    const { p } = world([a, b, d]);
    const seen: (number | undefined)[] = [];
    for (const { man: m } of menOfFrame(p)) {
      seen.push(m?.index);
      if (m === a && a.tribe === 0) { p.men[0].singles.splice(0, 2); a.tribe = b.tribe = WILD; p.men[WILD].singles.push(a, b); } // число: ушли оба
    }
    expect(seen.every(x => typeof x === 'number')).toBe(true);
    expect(seen).toEqual([1, 1, 2]);
  });
});

// ─── SpellBody.hide модуля боя (М3 Finish — засада) — M22 ───
describe('M22: SpellBody.hide модуля боя — живые hideTime +0xe0 / revealTime +0xe4', () => {
  it('тело боя отдаёт поля человека (не нули)', () => {
    const f = field();
    const m = put(f, 'Swordsman', 20, 20); // число: клетка
    frame(f);
    const body = spellBody(f.s, f.province, { ...ctxOf(f.s, f.params), terrain: f.world.terrain })!;
    Object.assign(liveOf(m).rt, { hideTime: 3, revealTime: 7 }); // число: значения для примера
    expect(body.hide!(m)).toEqual({ hideTime: 3, revealTime: 7 });
  });
});

// ─── правки карты (стена М11) в вводе: подсказка, курсор, сессия — M01, M02, M03 ───
const BIRTH_TILE = 0x2aa; // число: тайл Circle of Birth (0x80bf450)
const BIRTH_TEXT = 'Circle of Birth - Here you find your newborn and your newly educated people';
const GRASS = 2; // число: байт [0] — проходимая клетка (как FUN_08215c30 у пролома: тип 2)

/** Непроходимая клетка карты (не постройка) провинции 25 вдали от людей; точка экрана над её центром и камера. */
async function rockCell(res: AppSession['res'], p: Province, panel: boolean): Promise<{ cell: Pt; view: Pt; pt: Pt }> {
  const pm = sceneMap(res, p), win = mapWindow(panel);
  const men = p.men.flatMap(l => menOf(l));
  for (let y = 20; y < pm.grid.h - 20; y++) for (let x = 10; x < pm.grid.w - 10; x++) { // число: поля от края
    const b = pm.flags[pm.grid.w * y + x + (y >> 1)];
    if (PASSABLE[b] || b & 0x40) continue; // число: 0x40 — клетка постройки
    if (men.some(m => Math.abs(m.x - 3 * x) < 12 && Math.abs(m.y - 3 * y) < 24)) continue; // число: людей рядом нет
    const c = cellCenter(x, y), view = { x: c.x - (win.w >> 1), y: c.y - (win.h >> 1) };
    return { cell: { x, y }, view, pt: worldToScreen(c, view, win) };
  }
  throw new Error('нет непроходимой клетки');
}

describe('M01 / M03: подсказка и курсор читают карту с правками (ProvinceScreen.mapEdits)', () => {
  it('M01 mapHelp: клетка, ставшая тайлом рождения правкой, — «Circle of Birth»; без правки — нет', async () => {
    const app = await AppSession.open(diskFiles());
    const st = loadGame(gameFile('data/campaign/init.dat')), sc = screenFromState(st, 25); // число: провинция 25
    await app.res.load(screenFiles(sc.province));
    const { cell, view, pt } = await rockCell(app.res, sc.province, sc.panel);
    const s: HelpScreen = { province: { ...sc.province, men: [] }, view, viewId: sc.viewId, panel: sc.panel, people: sc.people, mana: sc.top.mana };
    expect(mapHelp(app.res, s, pt).text).not.toBe(BIRTH_TEXT);
    const edits: MapCellEdit[] = [{ ...cell, type: GRASS, tile: BIRTH_TILE }];
    expect(mapHelp(app.res, { ...s, mapEdits: edits }, pt).text).toBe(BIRTH_TEXT);
  }, 120_000);
  it('M03 provincePointerOf: непроходимая клетка — «no»; та же после правки в тип 2 (пролом) — «move2»', async () => {
    const app = await AppSession.open(diskFiles());
    const st = loadGame(gameFile('data/campaign/init.dat'));
    const sc0 = screenFromState(st, 25); // число: провинция 25
    await app.res.load(screenFiles(sc0.province));
    const { cell, view, pt } = await rockCell(app.res, sc0.province, sc0.panel);
    const own = sc0.province.men[0].singles.concat(sc0.province.men[0].groups.map(g => g.leader)).find(m => m.caste === SWORDSMAN) ?? sc0.province.men[0].singles[0];
    const pick = (sc: typeof sc0) => provincePointerOf(app.res, { screen: { ...sc, view }, pointer: pt, selected: [own.index], mouse: 0, drag: null, state: st });
    expect(pick(sc0)).toBe('no');
    editMap(st, 25, [{ ...cell, type: GRASS, tile: 0 }]); // число: провинция 25
    expect(pick(screenFromState(st, 25))).toBe('move2'); // число: провинция 25
  }, 120_000);
});

describe('M02: AppSession.hoverHelp передаёт правки карты открытой провинции', () => {
  it('новая партия, провинция 25: правка клетки под курсором в тайл рождения — в полосе «Circle of Birth»', async () => {
    const app = await AppSession.open(diskFiles(), {}, {}, memoryStore());
    await newGame(app);
    const st = app.game!.state, c = app.shell.prov!;
    const p = st.save.game.realm.provinces.items[25]; // число: провинция 25
    const { cell, view, pt } = await rockCell(app.res, p, c.panel);
    c.view = view; c.viewId = 0;
    app.input({ kind: 'move', ...pt });
    expect(app.hoverHelp()?.text).not.toBe(BIRTH_TEXT);
    editMap(st, 25, [{ ...cell, type: GRASS, tile: BIRTH_TILE }]); // число: провинция 25
    expect(app.hoverHelp()?.text).toBe(BIRTH_TEXT);
  }, 120_000);
});

// ─── vslot31 жреца Природы после приказа (cMan_JudasPriest4::vslot31 0x824f7c0: spellNo := 0xff) — M10, M11 ───
describe('M10 / M11: после приказа заклинания у жреца Природы выбора нет (−1) — и кнопкой, и правой кнопкой', () => {
  const src: StateSource = {
    files: diskFiles(),
    async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
    human: () => null,
  };
  const cat = buildCatalog(readOracleDescs());
  const PROV = 25; // число: провинция состояний магии
  it('magic-nature: кнопка 2 Ring of Love (без цели) — приказ и −1; кнопка 1 Winged Eye → правая по земле — приказ и −1', async () => {
    const s = await openSession(cat, src, parseAddress(`view=magic&state=built/magic-nature&modules=combat=original,magic=original&cmd=enterProvince:province=${PROV}&t=1`));
    const app = await AppSession.open(s.files), p = s.state.save.game.realm.provinces.items[PROV];
    await app.res.load(screenFiles(p));
    const ctx = { res: app.res, province: p, index: PROV, playerTribe: 0, grid: sceneMap(app.res, p).grid };
    const sel = magicSelection(s.state, PROV), sp: SpellSelection = new Map();
    expect(sel).toHaveLength(1);
    const ring = spellButton(ctx, sel, 1, sp); // число: кнопка 2 — Ring of Love (Nature2)
    expect(ring).toHaveLength(1);
    expect(sp.get(sel[0]!)).toBe(-1); // число: spellNo 0xff
    spellButton(ctx, sel, 0, sp); // Winged Eye — в клетку: только выбор
    expect(sp.get(sel[0]!)).toBe(0);
    const o = await combatLabOpts(s.files, s.state, PROV, sel), cam = { x: o.x!, y: o.y! };
    const cmds = spellOrderAt(ctx, sel, { x: 40, y: 60 }, cam, WIN_PANEL, sp); // число: точка экрана — земля (как magic-lab.test.ts)
    expect(cmds).toHaveLength(1);
    expect(sp.get(sel[0]!)).toBe(-1); // число: spellNo 0xff
  }, 120_000);
});


// ─── правки карты: жизнь списка (core/mapedit.ts), карта звука (runner.ts) и ключ кэша фона (sound/index.ts) — M48, M49, M51, M57, M80 ───
const E1: MapCellEdit = { x: 0x28, y: 0x60, type: 2, tile: 0x19e }; // число: клетка пролома М11 (FUN_08215c30)
describe('M48 / M49 / M51: editMap и patchMapArrays', () => {
  it('M48: правки другой провинции — сброс (карта открытой провинции одна)', () => {
    const s = start();
    editMap(s, 2, [E1]); // число: провинция М11
    editMap(s, 25, [{ x: 1, y: 2, type: 3, tile: 4 }]); // число: провинция 25, клетка для примера
    expect(s.mapEdits).toEqual({ province: 25, cells: [{ x: 1, y: 2, type: 3, tile: 4 }] }); // число: те же
    expect(mapEditsOf(s, 2)).toEqual([]); // число: провинция М11
  });
  it('M49: повторная запись в ту же клетку — поверх (одна запись, последняя)', () => {
    const s = start();
    editMap(s, 2, [E1]); // число: провинция М11
    editMap(s, 2, [{ ...E1, tile: 0x7f }]); // число: провинция М11, тайл стены
    expect(mapEditsOf(s, 2)).toEqual([{ ...E1, tile: 0x7f }]); // число: те же
  });
  it('M51: клетка вне сетки (x ≥ W + (y & 1), y ≥ H, отрицательные) не пишется', () => {
    const W = 4, H = 4, n = W * H + (H >> 1); // число: малая карта 4×4
    const f = new Uint8Array(n), t = new Uint16Array(n);
    const out = patchMapArrays(W, H, f, t, [{ x: W, y: 0, type: 9, tile: 9 }, { x: 0, y: H, type: 9, tile: 9 }, { x: -1, y: 1, type: 9, tile: 9 }]); // число: за краем
    expect([...out.flags]).toEqual([...f]);
    expect([...out.tiles]).toEqual([...t]);
    const ok = patchMapArrays(W, H, f, t, [{ x: W, y: 1, type: 9, tile: 9 }]); // число: нечётная строка — W + 1 клеток
    expect(ok.flags[W * 1 + W + 0]).toBe(9); // число: индекс W·y + x + (y >> 1)
  });
});

describe('M57: звук получает карту открытой провинции с правками (runner.ts SoundFrame.terrain)', () => {
  it('terrain звука = файл карты + GameState.mapEdits', () => {
    const s = start(), W = 0x30, H = 0x70, n = W * H + (H >> 1); // число: карта, накрывающая клетку пролома
    const file: ProvinceTerrain = { w: W, h: H, flags: new Uint8Array(n).fill(5), tiles: new Uint16Array(n).fill(0x7f) }; // число: стена
    const mods = resolveModules({});
    let got: ProvinceTerrain | null = null;
    mods.sound = { ...mods.sound, frame: (_s, _d, f) => { got = f.terrain(2); } }; // число: провинция М11
    editMap(s, 2, [E1]); // число: провинция М11
    createRunner(s, mods, selap(), undefined, { terrain: i => (i === 2 ? file : null) }).stepBy(0); // число: провинция М11
    const i = W * E1.y + E1.x + (E1.y >> 1);
    expect(got!.tiles[i]).toBe(0x19e); // число: проход
    expect(got!.flags[i]).toBe(2); // число: тип 2
  });
});

describe('V27: шов SimContext.terrain (step.ts) кладёт правки только на карту их провинции', () => {
  // Вердикт валидатора, заход 1 (V27): правки карты — карта открытой провинции (core/mapedit.ts, FUN_08215c30 — стена М11,
  // part-d-wall.md); у оригинала карта другой провинции — её собственный файл .map 📖. Потребитель карты чужой провинции в том же
  // такте — ИИ (ai/toy.ts: ctx.terrain(i) провинции ИИ). Подмена `mapEditsOf(s, p)` → `s.mapEdits?.cells ?? []` — красная.
  it('визит в 2 со стеной: terrain(2) — с правкой, terrain(7) — файл без правок', () => {
    const s = start(), W = 0x30, H = 0x70, n = W * H + (H >> 1); // число: карта, накрывающая клетку пролома
    const file = (): ProvinceTerrain => ({ w: W, h: H, flags: new Uint8Array(n).fill(5), tiles: new Uint16Array(n).fill(0x7f) }); // число: стена
    s.screen = { kind: 'province', province: 2, accUs: 0, frames: 0 }; // число: провинция М11
    editMap(s, 2, [E1]); // число: провинция М11
    const mods = resolveModules({});
    let own: ProvinceTerrain | null = null, other: ProvinceTerrain | null = null;
    mods.combat = { ...mods.combat, provinceFrame: (_s, _p, ctx) => { own = ctx.terrain!(2); other = ctx.terrain!(7); } }; // число: М11 и провинция без правок
    stepInPlace(s, { dtUs: PROVINCE_FRAME_US }, mods, selap(), { terrain: () => file() });
    const i = W * E1.y + E1.x + (E1.y >> 1);
    expect([own!.tiles[i], own!.flags[i]]).toEqual([0x19e, 2]); // число: проход, тип 2
    expect([other!.tiles[i], other!.flags[i]]).toEqual([0x7f, 5]); // число: исходная стена файла
  });
});

describe('M80: фон по местности (FUN_081d5310) — карта перечитывается, когда появились правки', () => {
  it('кэш карты звука по ключу «провинция, рамка, правки»: правка стены — новый запрос terrain', () => {
    const s = start(), snd = originalSound();
    s.screen = { kind: 'province', province: 2, accUs: 0, frames: 1 }; // число: провинция М11, кадр
    let calls = 0;
    const f = { listener: { view: 0, x: 0, y: 0, w: 800, h: 546 }, terrain: () => { calls++; return null; } }; // число: вид 0, окно
    snd.frame!(s, 0, f);
    s.screen.frames = 2; snd.frame!(s, 0, f); // число: кадр
    expect(calls).toBe(1);
    editMap(s, 2, [E1]); // число: провинция М11
    s.screen.frames = 3; snd.frame!(s, 0, f); // число: кадр
    expect(calls).toBe(2);
  });
});

// ─── М3 Finish (0x82195c0): «не видит» — туман ядра с кругами Nature1 и следами построек (m03.ts m3Unseen) — M66, M68 ───
describe('M66 / M68: m3Unseen — круги Nature1 (eyes) и маска следа постройки по флагам карты', () => {
  const PROV = 28, W = 40, H = 60, R = 3; // число: провинция М3; карта 40×60; обзор своих
  function setup() {
    const s = start();
    s.screen = { kind: 'province', province: PROV, accUs: 0, frames: 0 };
    const p = s.save.game.realm.provinces.items[PROV];
    p.men = p.men.map(() => ({ groups: [], singles: [] }));
    p.buildings = [];
    const t: ProvinceTerrain = { w: W, h: H, flags: new Uint8Array(W * H + H / 2), tiles: new Uint16Array(W * H + H / 2) };
    const body = { vision: () => R, hide: () => ({ hideTime: 0, revealTime: 0 }) } as unknown as SpellBody;
    const unseen = () => m3Unseen(slot(s, { ...mctx(s, selap()), spellBody: () => body, terrain: () => t } as never, M.scroll));
    const mk = (tribe: number, x: number, y: number) => { const m = man(SWORDSMAN, tribe, 900 + p.men.flat().length + x * 1000 + y, x, y); p.men[tribe].singles.push(m); return m; };
    return { s, p, t, unseen, mk };
  }
  it('M66: враг вдали от своих, но в круге Nature1 — видим (не гибнет); без круга — невидим', () => {
    const { p, unseen, mk } = setup();
    mk(0, 30, 60); // число: свой
    const foe = mk(5, 90, 150); // число: враг далеко
    expect(unseen()(foe)).toBe(true);
    (p as unknown as { magic: { fog: { x: number; y: number; r: number; n: number }[] } }).magic = { fog: [{ x: 90, y: 150, r: P.Nature1_VRADIUS, n: 1 }] }; // число: круг на враге
    expect(unseen()(foe)).toBe(false);
  });
  it('M68: свой видит клетку следа чужой постройки — кольцо вокруг следа светится (FUN_081b6310): враг в кольце видим', () => {
    const { s, p, t, unseen, mk } = setup();
    const b = { index: 1, type: 0, tribe: 5, x: 15, y: 30, w: 3, h: 3 } as unknown as Building; // число: постройка племени 5, след 3×3
    p.buildings = [b];
    let row = { x: b.x, y: b.y }; // след: клетки (строки «влево-вниз», столбцы «вправо-вниз») := 0x40
    for (let r = 0; r < b.h; r++) {
      let q = row;
      for (let c = 0; c < b.w; c++) { t.flags[W * q.y + q.x + (q.y >> 1)] = 0x40; q = { x: q.x + (q.y & 1 ? 0 : 1), y: q.y + 1 }; } // число: флаг постройки
      row = { x: row.x - (row.y & 1 ? 1 : 0), y: row.y + 1 };
    }
    mk(0, 45, 81); // число: свой в клетке карты (15, 27) — круг задевает верх следа (15, 30)
    const grid = { w: W, h: H }, g = s.save.game;
    const fog = (mask: (x: Building) => readonly number[]) => countFog({ province: p, grid, tribes: g.tribes, playerTribe: 0, mask, buildingVision: FOG_BUILDING_VISION, radius: () => R });
    const lit = fog(x => maskFromFlags(t.flags, grid, x)), dark = fog(() => []);
    expect(lit.litBuilding[0]).toBe(1);
    let at: { x: number; y: number } | null = null; // клетка людей: видна с маской следа, не видна без неё
    for (let y = 0; y < 3 * H && !at; y++) for (let x = 0; x < 3 * W; x++) { // число: клеток людей — 3 на клетку карты
      const c = manToCell(x, y), i = W * c.y + c.x + (c.y >> 1);
      if (lit.count[i] && !dark.count[i] && !(t.flags[i] & 0x40)) { at = { x, y }; break; } // число: флаг постройки
    }
    expect(at).not.toBeNull();
    const foe = mk(5, at!.x, at!.y);
    expect(unseen()(foe)).toBe(false);
  });
});

// ─── М11: u32 [6] тайла — люди игрока НА КАРТЕ (Appear); cWallDestruct в ufoList открытой провинции — M72, M75, M79 ───
describe('M72: М11 Check — свой в постройке на тайле стены не считается (Appear — только люди на карте)', () => {
  const PROV = 2, CENTER = { x: 0x27 * 3 + (~99 & 1), y: 99 * 3 }; // число: провинция М11; центр клетки людей тайла (0x27, 99)
  function check(ownInBuilding: boolean): number {
    const s: GameState = start(), Pm = selap();
    s.screen = { kind: 'province', province: PROV, accUs: 0, frames: 0 };
    const p = s.save.game.realm.provinces.items[PROV];
    p.men = p.men.map(() => ({ groups: [], singles: [] }));
    const mk = (t: number, at: Pt): Man => {
      const m = createManObject(SWORDSMAN, t, manIndexAllocator(s.save)(), [100, 100, 100, 100], Pm, rngInit()); // число: качество
      m.x = at.x; m.y = at.y; p.men[t].singles.push(m); return m;
    };
    mk(5, CENTER).items = [{ type: ITEM.Symbol_of_Power, flag: 0, handle: 0 }] as never; // число: носитель — племя 5
    mk(0, { x: 30, y: 30 }); // число: свой далеко (иначе «нет людей»)
    const own = mk(0, { x: CENTER.x + 1, y: CENTER.y }); // число: свой в том же тайле
    if (ownInBuilding) own.building = 7; // число: номер постройки
    const sc = slot(s, mctx(s, Pm), M.theWall);
    sc.m.flags[2] = 1; // число: initialized
    sc.live.sub = { markedMen: [], marked: 0, wallDown: 0 };
    descrOf(M.theWall).check(sc);
    return liveMission(s, Pm, M.theWall).sub.wallDown as number;
  }
  it('свой на карте — стена рушится; тот же в постройке — стоит', () => {
    expect(check(false)).toBe(1);
    expect(check(true)).toBe(0);
  });
});

describe('M75 / M79: cWallDestruct живёт в ufoList открытой провинции', () => {
  it('M75: кадр другой провинции счётчик не двигает и стену не рушит', () => {
    const s = start(), Pm = selap(), ctx = mctx(s, Pm);
    s.save.game.realm.provinces.items[2].wallUfo = { x: 0xecf, y: 0xb21, counter: 10 }; // число: провинция М11, счётчик на срабатывании
    wallUfoFrame({ s, P: Pm, ctx }, 25); // число: другая провинция
    expect(s.save.game.realm.provinces.items[2].wallUfo).toEqual({ x: 0xecf, y: 0xb21, counter: 10 }); // число: те же
    expect(ctx.events.some((e: GameEvent) => e.type === 'wallDestroyed')).toBe(false);
  });
  it('M79: выход из провинции (cProvince::vslot2 — ufoList освобождается) — объекта нет', () => {
    const s = start(), Pm = selap(), ctx = mctx(s, Pm);
    s.screen = { kind: 'province', province: 2, accUs: 0, frames: 5 }; // число: провинция М11, кадр
    s.save.game.realm.provinces.items[2].wallUfo = { x: 0xecf, y: 0xb21, counter: 3 }; // число: провинция М11, счётчик
    originalMissions().provinceLeave!(s, 2, ctx); // число: провинция М11
    expect(s.save.game.realm.provinces.items[2].wallUfo ?? null).toBeNull();
  });
});
