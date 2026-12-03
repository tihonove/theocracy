// Этап 51: тесты-убийцы мутаций аудита (stages/51-verify-tails-2/out/mutations.md) — правки port/src кусков Р, Т, К, Э,
// мутанты которых пережили тесты кусков. Ожидания — по коду оригинала и контрактам швов (core/seams.ts), не по порту.
import { describe, expect, it } from 'vitest';
import {
  BUILDING_TYPES, FOG_BUILDING_VISION, STUBS, countFog, fogKey, fogSync, hostilesAtEntry, liveFogNew, manToCell, menOf, newGame, sameSide,
  type Building, type FogCount, type SimContext,
} from '../src/core/index.ts';
import {
  MAN_H, MAN_W, VIEW_NEAR, cellCenter, ghostFiles, gfxOf, manRect, mapWindow, sceneMap, screenFiles, screenFromState, screenVisibility,
} from '../src/view/province/index.ts';
import { mapHelp, type HelpScreen } from '../src/app/hover-help.ts';
import { provRes } from './lib/province-frames.ts';
import { gameFile } from './lib/data.ts';
import { FOOTPRINTS } from '../src/economy/index.ts';
import { originalCombat, provLive } from '../src/combat/index.ts';
import { FOREST, field, frame, put, setCell, withEconomy } from './lib/move.ts';
import { ctxOf, selap } from './lib/economy.ts';

const f40 = (): number => selap().VRADIUS_PERCENT_IN_FOREST;

describe('FUN_081d7e40: нет вопроса к списку миссий — как пустой список (seams: allDone «нет — true») 📖', () => {
  it('при входе: провинция 0x2b, свои без врагов, модуль миссий без allDone (заглушка) — не «враг»', () => {
    const f = field();
    put(f, 'Swordsman', 60, 60, 0);
    const items = f.s.save.game.realm.provinces.items;
    items[0x2b] = items[f.province]; // число: 0x2b
    expect(hostilesAtEntry(f.s, 0x2b, STUBS.missions())).toBe(false); // число: 0x2b
    expect(hostilesAtEntry(f.s, 0x2b, {})).toBe(false); // число: 0x2b
    expect(hostilesAtEntry(f.s, 0x2b)).toBe(false); // число: 0x2b
  });
});

describe('модуль боя: шлюз миссий без keepsBattle / allDone — «не держит», «все решены» (MissionGate, этап 51) 📖', () => {
  const run = (prov: number) => {
    const f = field();
    put(f, 'Swordsman', 60, 60, 0);
    const items = f.s.save.game.realm.provinces.items;
    items[prov] = items[f.province];
    f.s.screen = { kind: 'province', province: prov, accUs: 0, frames: 1 };
    const combat = originalCombat({ autoBattle: () => true, surrender: () => true });
    combat.provinceFrame(f.s, prov, { ...ctxOf(f.s, f.params), terrain: (i: number) => (i === prov ? f.t : null), dispatch: () => {} } as never);
    return provLive(items[prov]).battle?.hostiles;
  };
  it('свои без врагов: бой не начинается ни в обычной провинции, ни в 0x2b', () => {
    expect(run(0x2b)).toBe(false); // число: 0x2b
    expect(run(0x2a)).toBe(false); // число: соседняя провинция
  });
});

describe('живой туман: радиус глаза — Man_UpdateVision 0x8093cd0 (min(обзор, CAP_VISION), в лесу ·40/100, не меньше 1) 📖', () => {
  /** Клетка людей (x, y), чья клетка карты — (cx, cy) (manToCell). */
  const manAtCell = (cx: number, cy: number): { x: number; y: number } => {
    for (let y = cy * 3 - 6; y < cy * 3 + 6; y++) for (let x = cx * 3 - 6; x < cx * 3 + 6; x++) { // число: клетка карты — 3×3 людей
      if (x < 0 || y < 0) continue;
      const c = manToCell(x, y);
      if (c.x === cx && c.y === cy) return { x, y };
    }
    throw new Error(`нет клетки людей для (${cx},${cy})`);
  };
  const eye = (vision: number, cx: number, cy: number, forest = true) => {
    const f = field();
    if (forest) setCell(f, cx, cy, FOREST);
    const at = manAtCell(cx, cy), m = put(f, 'Swordsman', at.x, at.y, 0);
    m.visionBase = vision;
    originalCombat().fogFrame!(f.s, f.province, { ...ctxOf(f.s, f.params), terrain: f.world.terrain } as never);
    return f.s.save.game.realm.provinces.items[f.province].fogLive!.men[m.index][2];
  };
  it('в лесу: trunc(обзор·40/100), не меньше 1; вне леса — обзор', () => {
    expect(f40()).toBe(40); // число: selap VRADIUS_PERCENT_IN_FOREST
    expect(eye(9, 10, 10)).toBe(3); // число: trunc(9·0.4 = 3.6) = 3 (не 4)
    expect(eye(2, 10, 10)).toBe(1); // число: trunc(0.8) = 0 → 1
    expect(eye(9, 10, 10, false)).toBe(9); // число: вне леса
    expect(eye(30, 10, 10, false)).toBe(20); // число: CAP_VISION
  });
  it('лес в последней клетке нечётной строки (x = w — у нечётных строк на клетку больше) — тоже лес', () => {
    expect(eye(9, 40, 11)).toBe(3); // число: поле 40 клеток, строка 11 нечётная
  });
  it('круги Nature1 провинции ведутся живым туманом (Nature1_RevealFog)', () => {
    const f = field();
    const p = f.s.save.game.realm.provinces.items[f.province];
    const e = { x: 60, y: 60, r: 5, n: 1 }; // число: круг Nature1 посреди поля
    (p as { magic?: unknown }).magic = { ...(p.magic ?? {}), fog: [e] };
    originalCombat().fogFrame!(f.s, f.province, { ...ctxOf(f.s, f.params), terrain: f.world.terrain } as never);
    expect(p.fogLive!.eyes).toEqual([e]);
    expect(p.fogLive!.count.some(c => c > 0)).toBe(true);
  });
});

describe('живой туман: люди — в порядке кадра cManList::Do (командиры, одиночки, подчинённые — menOfFrame) 📖', () => {
  it('засветка трёх чужих построек вплотную зависит от порядка — fogFrame ведёт порядок кадра', () => {
    const f = field(30, 30); // число: поле 30×30 клеток
    const p = f.s.save.game.realm.provinces.items[f.province], g = f.s.save.game;
    const [L, Mm, S] = [0, 1, 2].map(() => put(f, 'Swordsman', 0, 0, 0));
    for (const m of [L, Mm, S]) m.visionBase = 1;
    p.men[0] = { groups: [{ leader: L, members: [Mm] } as never], singles: [S] };
    const FOE = 3; // число: чужое племя
    p.buildings = [16, 12, 10].map((y, k) => ({ ...p.buildings[0], index: 100 + k, type: 1, tribe: FOE, x: 10, y, w: 3, h: 2 }) as Building); // число: три Store1 (тип 1) столбиком
    expect(sameSide(g.tribes, g.playerTribe, FOE)).toBe(false);
    // путь (сцена найдена перебором): [L.x, L.y, M.x, M.y, S.x, S.y] по кадрам
    const traj = [[42, 62, 30, 42, 38, 42], [42, 68, 30, 48, 35, 48], [45, 74, 33, 42, 32, 48], [48, 80, 33, 48, 35, 42]];
    const mask = (b: Building) => FOOTPRINTS[b.type].mask;
    const ctx = { ...ctxOf(f.s, f.params), terrain: f.world.terrain, buildingMask: mask } as never;
    const inp: FogCount = { province: p, grid: { w: 30, h: 30 }, tribes: g.tribes, playerTribe: g.playerTribe, buildingVision: FOG_BUILDING_VISION, mask, radius: () => 1 };
    let frameOrd: ReturnType<typeof liveFogNew> | undefined, listOrd: ReturnType<typeof liveFogNew> | undefined;
    traj.forEach((t, k) => {
      [L.x, L.y, Mm.x, Mm.y, S.x, S.y] = t;
      f.s.screen = { kind: 'province', province: f.province, accUs: 0, frames: k + 1 };
      originalCombat().fogFrame!(f.s, f.province, ctx);
      frameOrd = fogSync(frameOrd, inp, k + 1, [L, S, Mm]);
      listOrd = fogSync(listOrd, inp, k + 1, [L, Mm, S]);
    });
    expect(frameOrd!.lit, 'порядок меняет засветку').not.toEqual(listOrd!.lit);
    expect(p.fogLive!.lit).toEqual(frameOrd!.lit);
  });
});

describe('живой туман: засветка по кольцу у края и при переносе (сцены найдены перебором против мутантов аудита) 📖', () => {
  // Ожидания — порядок событий по коду оригинала (не эталон): перенос (не сосед) — снятие vslot33, затем постановка vslot32;
  // дельта FUN_08075140 — только при обоих кругах внутри FUN_080750e0 (x + r + 1 < W). Три чужие Store1, трое своих одиночек.
  const run = (blds: [number, number][], R: number[], traj: number[][]) => {
    const men = R.map((_, i) => ({ index: i + 1, x: traj[0][2 * i], y: traj[0][2 * i + 1], tribe: 0, building: 0, cur: [1, 1, 1, 1], doing: 0, visionBase: 4, caste: 1 }));
    const p = { buildings: blds.map(([x, y], k) => ({ index: 100 + k, type: 1, tribe: 3, x, y, w: 3, h: 2 })), men: [{ groups: [], singles: men }] }; // число: Store1, племя 3
    const tribes = Array.from({ length: 11 }, () => ({ relation: new Array<number>(11).fill(0) })); // число: 11 племён
    const inp = { province: p, grid: { w: 30, h: 30 }, tribes, playerTribe: 0, buildingVision: FOG_BUILDING_VISION, // число: сетка 30×30
      mask: (b: Building) => FOOTPRINTS[b.type].mask, radius: (m: { index: number }) => R[m.index - 1] } as unknown as FogCount;
    let lf = liveFogNew(inp, 1);
    traj.slice(1).forEach((t, k) => { men.forEach((m, i) => { m.x = t[2 * i]; m.y = t[2 * i + 1]; }); lf = fogSync(lf, inp, k + 2); });
    return lf.lit;
  };
  it('шаг у правого края (FUN_080750e0: запас x + r + 1 < W) — снятие и постановка, не дельта', () => {
    expect(run([[25, 8], [23, 6], [9, 20]], [2, 4, 5], [[39, 60, 75, 36, 3, 12], [36, 60, 75, 42, 6, 18], [36, 54, 72, 42, 9, 12]])).toEqual([0, 0, 0]); // число: сцена перебора
  });
  it('перенос (не соседняя клетка): сначала снятие, потом постановка', () => {
    expect(run([[3, 19], [23, 16], [3, 15]], [5, 1, 1], [[3, 42, 63, 12, 27, 6], [3, 60, 15, 48, 3, 36], [75, 66, 3, 66, 63, 30], [15, 6, 75, 72, 39, 48], [15, 66, 75, 54, 63, 12]])).toEqual([1, 0, 0]); // число: сцена перебора
  });
});

describe('живой туман у края карты: шаг круга (FUN_08075270) — дельта только при обоих кругах внутри (FUN_080750e0) 📖', () => {
  it('глаз идёт вдоль краёв поля: счётчики после каждого шага = сумме кругов по местам', () => {
    const f = field();
    const p = f.s.save.game.realm.provinces.items[f.province], g = f.s.save.game;
    const m = put(f, 'Swordsman', 0, 0, 0);
    const inp = { province: p, grid: { w: f.t.w, h: f.t.h }, tribes: g.tribes, playerTribe: g.playerTribe, buildingVision: FOG_BUILDING_VISION,
      mask: () => [] as number[], radius: () => 6 }; // число: радиус 6
    let lf = liveFogNew(inp, 1), k = 1;
    const bad: string[] = [];
    // по клеткам людей: вдоль верхнего края вправо, вниз по правому, влево по нижнему, вверх по левому — с заходом внутрь
    const path: [number, number][] = [];
    for (let x = 3; x < 117; x += 3) path.push([x, 9 + (x % 18)]); // число: ширина 40 клеток ·3
    for (let y = 9; y < 230; y += 3) path.push([114 + ((y / 3) % 5), y]); // число: высота 40 строк = 240 людей
    for (let x = 114; x > 3; x -= 3) path.push([x, 228 - (x % 21)]);
    for (let y = 228; y > 9; y -= 3) path.push([3 + ((y / 3) % 7), y]);
    for (const [x, y] of path) {
      m.x = x; m.y = y;
      lf = fogSync(lf, inp, ++k);
      if (JSON.stringify(lf.count) !== JSON.stringify(Array.from(countFog(inp).count))) bad.push(`(${x},${y})`);
    }
    expect(bad.slice(0, 5)).toEqual([]);
  });
});

describe('живой туман провинции 25: ключи и круги Nature1 📖', () => {
  const PROV = 25; // число: провинция игрока новой партии
  async function setup() {
    const s = newGame(gameFile('data/campaign/init.dat'));
    const p = s.save.game.realm.provinces.items[PROV];
    const { res } = await provRes();
    await res.load(screenFiles(p));
    const grid = sceneMap(res, p).grid;
    const inp: FogCount = { province: p, grid, tribes: s.save.game.tribes, playerTribe: s.save.game.playerTribe, buildingVision: FOG_BUILDING_VISION,
      mask: b => FOOTPRINTS[b.type].mask, radius: m => Math.min(m.visionBase, 20) }; // число: CAP_VISION
    const own = p.men.flatMap(l => [...menOf(l)]).filter(m => m.building === 0 && sameSide(inp.tribes, inp.playerTribe, m.tribe));
    return { s, p, inp, own, res };
  }
  it('после шага ключ живого тумана — текущий: вид берёт живой (а не счёт с нуля)', async () => {
    const { s, p, inp, own, res } = await setup();
    p.fogLive = liveFogNew(inp, 1);
    own[0].x += 3; // число: шаг на клетку карты
    p.fogLive = fogSync(p.fogLive, inp, 2);
    expect(p.fogLive.key).toBe(fogKey(inp));
    p.fogLive.lit[0] = 1 - p.fogLive.lit[0]; // живой «помнит» иначе
    expect(screenVisibility(res, screenFromState(s, PROV))!.litBuilding[0]).toBe(p.fogLive.lit[0]);
  });
  it('вид: живой туман ведётся на месте — новый кадр с тем же ключом не берётся из кэша; туман чужой сетки не берётся', async () => {
    const { s, p, inp, res } = await setup();
    p.fogLive = liveFogNew(inp, 1);
    const a = screenVisibility(res, screenFromState(s, PROV))!.litBuilding[0];
    p.fogLive.lit[0] = 1 - a; p.fogLive.frame = 2; // число: следующий кадр, ключ тот же (fogSync меняет объект на месте)
    expect(screenVisibility(res, screenFromState(s, PROV))!.litBuilding[0]).toBe(1 - a);
    const g = { w: inp.grid.w - 1, h: inp.grid.h }; // сетка на клетку уже — ключ тот же, длина счётчиков другая
    p.fogLive = { ...liveFogNew({ ...inp, grid: g }, 3), key: fogKey(inp) };
    p.fogLive.lit[0] = 1 - countFog(inp).litBuilding[0];
    expect(screenVisibility(res, screenFromState(s, PROV))!.litBuilding[0]).toBe(countFog(inp).litBuilding[0]);
  });
  it('союз с хозяином чужой постройки — постройка ставит свой обзор (FUN_081b0880): счёт заново', async () => {
    const { s, p, inp } = await setup();
    const t = 3; // число: чужое племя
    p.buildings[0].tribe = t;
    const lf = liveFogNew(inp, 1);
    s.save.game.tribes[inp.playerTribe].relation[t] = 5; // число: Tribe_IsAllied — отношение 5
    const lf2 = fogSync(lf, inp, 2);
    expect(lf2.count).toEqual(Array.from(countFog(inp).count));
  });
  it('круг Nature1, поставленный с нуля, на следующем кадре не ставится второй раз', async () => {
    const { inp, own } = await setup();
    const e = { x: own[0].x + 30, y: own[0].y + 60, r: 6, n: 1 }; // число: круг вдали от своих
    const lf = fogSync(liveFogNew({ ...inp, eyes: [e] }, 1), { ...inp, eyes: [e] }, 2);
    expect(lf.count).toEqual(Array.from(countFog({ ...inp, eyes: [e] }).count));
  });
});

describe('подсказка карты (cVOProvinceMap::GetHelpText 0x80bf450) — человек +0x40e44, только видимый (ближний вид) 📖', () => {
  it('человек в тумане (Man_IsVisibleToPlayer = 2) — подсказка клетки, как без людей; виден — подсказка человека', async () => {
    const s = newGame(gameFile('data/campaign/init.dat'));
    const p = s.save.game.realm.provinces.items[25]; // число: провинция игрока новой партии
    const { res } = await provRes();
    await res.load(screenFiles(p));
    const m = p.men.flatMap(l => [...menOf(l)]).find(x => x.building === 0 && x.cur[0] > 0)!;
    const r = manRect(m, cellCenter(m.x, m.y, MAN_W, MAN_H)), w = { x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) };
    const win = mapWindow(false), view = { x: w.x - 200, y: w.y - 150 }; // число: камера — человек внутри окна
    const pt = { x: w.x - view.x + win.x, y: w.y - view.y + win.y };
    const hs = (sight: number, prov = p) => ({ province: prov, view, viewId: VIEW_NEAR, panel: false, people: { sight: () => sight }, mana: [] }) as HelpScreen;
    const empty = { ...p, men: p.men.map(l => ({ groups: [], singles: [] })) } as typeof p;
    const none = mapHelp(res, hs(0, empty), pt);
    expect(mapHelp(res, hs(0), pt)).not.toEqual(none);
    expect(mapHelp(res, hs(2), pt)).toEqual(none);
  });
});

describe('призрак постройки стадии 2: файлы — набор +0x6c[стадия·2] и [стадия·2 + 1] (ближний и дальний) 📖', () => {
  it('ghostFiles(тип, 2) — картинки стадии 2 обоих видов (дальний призрак рисуется из загруженного)', () => {
    for (const name of ['Store1', 'Farm1', 'Barrack1']) {
      const t = BUILDING_TYPES.indexOf(name), g = gfxOf(t)!;
      expect(g.sets[0][5], `${name}: дальняя картинка стадии 2`).toBeTruthy();
      expect(ghostFiles(t, 2)).toEqual([g.sets[0][4], g.sets[0][5]]); // число: стадия 2 — [4], [5]
    }
  });
});

describe('шов SimContext.buildingMask: живой туман берёт след постройки +0x5c у экономики (FOOTPRINTS) 📖', () => {
  it('ядро отдаёт модулю боя (fogFrame) маску экономики по типу постройки', () => {
    const f = withEconomy(field());
    let got: SimContext['buildingMask'];
    f.mods = { ...f.mods, combat: { ...f.mods.combat, fogFrame: (_s, _p, ctx) => { got = ctx.buildingMask; } } };
    frame(f);
    expect(got, 'ctx.buildingMask есть').toBeTypeOf('function');
    for (const t of [0, 3, 6, 7]) expect(got!({ type: t } as Building)).toEqual(FOOTPRINTS[t].mask); // число: Farm1, Quarry, Armourer, Boathouse — маски с нулями
  });
});
