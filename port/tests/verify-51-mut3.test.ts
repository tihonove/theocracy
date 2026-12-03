// Этап 51, заход 2: тесты-убийцы дыры валидатора №1 V16 (stages/51-verify-tails-2/out/validation.md) и мутаций прохода по проводке
// (out/mutations.md, «Заход 2»). Ожидания — по коду оригинала (📖), не эталон: сцены найдены перебором мутант-против-порта.
import { describe, expect, it } from 'vitest';
import {
  FOG_BUILDING_VISION, countFog, fogCell, fogNow, fogSync, liveFogNew, manToCell, maskFromFlags, newGame, type Building, type FogCount, type LiveFog,
  type Man, type SpellBody,
} from '../src/core/index.ts';
import { FOOTPRINTS, originalEconomy } from '../src/economy/index.ts';
import { withPeople } from '../src/economy/runs.ts';
import { gridFor, moveCtx, originalCombat } from '../src/combat/index.ts';
import { jaguarUnseen } from '../src/combat/jaguar.ts';
import { fogInput } from '../src/combat/fog.ts';
import { M, mctx as slot } from '../src/missions/index.ts';
import { m3Unseen } from '../src/missions/descr/m03.ts';
import { combatFiles } from '../src/app/combat-view.ts';
import { WALL_DESTRUCT } from '../src/app/wall-view.ts';
import { field, put, type Field } from './lib/move.ts';
import { ctxOf as econCtx, selap } from './lib/economy.ts';
import { mctx } from './lib/missions.ts';
import { gameFile } from './lib/data.ts';
import { provRes } from './lib/province-frames.ts';
import { sceneMap, screenFiles, screenFromState, screenVisibility } from '../src/view/province/index.ts';

/** Поле 30×30 клеток, чужие Store1 (тип 1, 3×2, племя 3), один свой одиночка с радиусом `R`; путь — клетки людей по кадрам. */
function walk(blds: [number, number][], R: number, path: [number, number][]): { lit: number[][]; lf: LiveFog } {
  const man = { index: 1, x: path[0][0], y: path[0][1], tribe: 0, building: 0, cur: [1, 1, 1, 1], doing: 0, visionBase: 4, caste: 1 };
  const p = { buildings: blds.map(([x, y], k) => ({ index: 100 + k, type: 1, tribe: 3, x, y, w: 3, h: 2 })), men: [{ groups: [], singles: [man] }] }; // число: Store1, племя 3
  const tribes = Array.from({ length: 11 }, () => ({ relation: new Array<number>(11).fill(0) })); // число: 11 племён
  const inp = { province: p, grid: { w: 30, h: 30 }, tribes, playerTribe: 0, buildingVision: FOG_BUILDING_VISION, // число: сетка 30×30
    mask: (b: Building) => FOOTPRINTS[b.type].mask, radius: () => R } as unknown as FogCount;
  let lf = liveFogNew(inp, 1);
  const lit = [[...lf.lit]];
  path.slice(1).forEach(([x, y], k) => { man.x = x; man.y = y; lf = fogSync(lf, inp, k + 2); lit.push([...lf.lit]); });
  return { lit, lf };
}

describe('V16: шаг глаза не в соседнюю клетку карты — снятие (vslot33), затем постановка (vslot32), не дельта FUN_08075140 📖', () => {
  // FUN_08075270 (cProvince::Step) ведёт круг дельтой только для соседней клетки (FUN_080781d0 — 8 направлений); иначе (перенос,
  // прыжок на 2 клетки) — FUN_080759b0(старая, −1), затем FUN_080759b0(новая, +1). Круги радиуса 2 на 2 клетки друг от друга
  // пересекаются: дельта не трогает общие клетки, и счётчик постройки рядом (кольцо засветки FUN_081b6310) не падает до 0;
  // снятие и постановка — падает и снова растёт, засветка двух чужих Store1 вплотную гаснет (гистерезис кольца).
  it('туда и обратно через клетку, R = 2, две чужие Store1 у (3,9) и (3,11): обратный прыжок (3,11) → (5,11) гасит обе', () => {
    const path: [number, number][] = [[15, 35], [9, 35], [15, 35]]; // число: клетки людей сцены перебора
    expect(path.map(([x, y]) => manToCell(x, y))).toEqual([{ x: 5, y: 11 }, { x: 3, y: 11 }, { x: 5, y: 11 }]); // число: клетки карты — через одну
    expect(walk([[3, 9], [3, 11]], 2, path).lit.map(l => l.join(''))).toEqual(['11', '11', '00']); // число: засветка по кадрам (дельта дала бы 11)
  });
  it('та же сцена дальше: вниз на 2 строки, обратно — засветка по кадрам', () => {
    const path: [number, number][] = [[15, 35], [9, 35], [15, 35], [9, 41], [12, 35], [15, 32]]; // число: путь сцены перебора
    expect(walk([[3, 9], [3, 11]], 2, path).lit.map(l => l.join(''))).toEqual(['11', '11', '00', '01', '11', '00']); // число: засветка по кадрам
  });
  it('радиус 3, Store1 у (17,9) и (19,11): прыжок (17,10) → (15,12) (не сосед) гасит обе', () => {
    const path: [number, number][] = [[55, 35], [52, 29], [46, 35]]; // число: клетки людей сцены перебора
    expect(path.map(([x, y]) => manToCell(x, y))).toEqual([{ x: 18, y: 12 }, { x: 17, y: 10 }, { x: 15, y: 12 }]);
    expect(walk([[17, 9], [19, 11]], 3, path).lit.map(l => l.join(''))).toEqual(['11', '11', '00']); // число: засветка (дельта дала бы 10)
  });
});

// ---------------------------------------------------------------- маска следа постройки (+0x5c) — шов экономики до читателей тумана
// Поле lib/move.ts — трава без флага постройки 0x40: маска по флагам карты (maskFromFlags) пуста, маска экономики (FOOTPRINTS) —
// след Store1. Свой видит клетку следа чужой Store1 — кольцо вокруг следа светится (FUN_081b6310: клетки кольца — по маске
// ringMask(+0x5c)); с пустой маской постройка клеток не занимает и кольца нет. Клетка «видна только кольцом» — различает,
// дошла ли маска шва до читателя.
const STORE1 = 1; // число: тип Store1 (3×2)
const mask = (b: { type: number }): readonly number[] => FOOTPRINTS[b.type].mask;
/** Клетка людей (x, y), чья клетка карты — (cx, cy) (manToCell). */
function manAtCell(cx: number, cy: number): { x: number; y: number } {
  for (let y = Math.max(0, cy * 3 - 6); y < cy * 3 + 6; y++) for (let x = Math.max(0, cx * 3 - 6); x < cx * 3 + 6; x++) { // число: клетка карты — 3×3 людей
    const c = manToCell(x, y);
    if (c.x === cx && c.y === cy) return { x, y };
  }
  throw new Error(`нет клетки людей для (${cx},${cy})`);
}
/** Поле 30×30, чужая Store1 в (10, 12), свой с обзором 2 в клетке (10, 10) — круг задевает верх следа. */
function ringScene(): { f: Field; own: Man; at: { x: number; y: number }; cell: number } {
  const f = field(30, 30); // число: поле 30×30
  const p = f.s.save.game.realm.provinces.items[f.province], g = f.s.save.game;
  p.buildings = [{ ...({} as Building), index: 100, type: STORE1, tribe: 3, x: 10, y: 12, w: 3, h: 2 }]; // число: чужая Store1, племя 3
  const o = manAtCell(10, 10), own = put(f, 'Swordsman', o.x, o.y, g.playerTribe); // число: клетка над следом
  own.visionBase = 2; // число: обзор
  const inp = (m: (b: Building) => readonly number[]) => fogInput(f.s, p, f.t, f.params, g.playerTribe, m);
  const lit = countFog(inp(mask)), dark = countFog(inp(b => maskFromFlags(f.t.flags, { w: 30, h: 30 }, b))); // число: сетка поля
  expect(lit.litBuilding[0], 'кольцо светится').toBe(1);
  let cell = -1;
  for (let i = 0; i < lit.count.length && cell < 0; i++) if (lit.count[i] && !dark.count[i]) cell = i;
  expect(cell, 'есть клетка, видная только кольцом').toBeGreaterThanOrEqual(0);
  const cy = Math.floor(cell / (30 + 0.5)); // число: строка — по fogCell (W·y + x + y>>1)
  let at: { x: number; y: number } | null = null;
  for (let y = cy - 1; y <= cy + 1 && !at; y++) for (let x = 0; x <= 30 && !at; x++) if (y >= 0 && fogCell({ w: 30, h: 30 }, x, y) === cell) at = manAtCell(x, y); // число: сетка поля
  return { f, own, at: at!, cell };
}

describe('шов SimContext.buildingMask доходит до читателей тумана: fogFrame, moveCtx → ягуар, М3 (этап 51) 📖', () => {
  it('fogFrame ведёт живой туман маской экономики (ctx.buildingMask), а не флагами карты', () => {
    const { f, cell } = ringScene();
    const p = f.s.save.game.realm.provinces.items[f.province];
    originalCombat().fogFrame!(f.s, f.province, { ...econCtx(f.s, f.params), terrain: f.world.terrain, buildingMask: mask } as never);
    expect(p.fogLive!.lit).toEqual([1]);
    expect(p.fogLive!.count[cell]).toBeGreaterThan(0);
  });
  it('ягуар (FollowMaster): moveCtx передаёт шов, jaguarUnseen читает им — дикий в клетке кольца виден (не Man_Die)', () => {
    const { f, at } = ringScene();
    const j = put(f, 'Swordsman', at.x, at.y, 8); // число: племя диких (ягуар — тот же Man_IsVisibleToPlayer)
    const ctx = { ...econCtx(f.s, f.params), terrain: f.world.terrain, buildingMask: mask, dispatch: () => {}, emit: () => {} } as never;
    originalCombat().fogFrame!(f.s, f.province, ctx); // живой туман этого кадра
    const c = moveCtx(f.s, f.province, gridFor(f.s, f.province, f.world.terrain)!, ctx);
    expect(c.buildingMask).toBe(mask);
    expect(jaguarUnseen(c, j)).toBe(false);
  });
  it('М3 Finish: m3Unseen считает маской шва (ctx.buildingMask) — враг в клетке кольца виден', () => {
    const s = newGame(gameFile('data/campaign/init.dat'));
    const PROV = 28, W = 30, H = 30; // число: провинция М3; поле 30×30
    const p = s.save.game.realm.provinces.items[PROV];
    p.men = p.men.map(() => ({ groups: [], singles: [] }));
    p.buildings = [{ ...({} as Building), index: 100, type: STORE1, tribe: 3, x: 10, y: 12, w: 3, h: 2 }]; // число: чужая Store1
    s.screen = { kind: 'province', province: PROV, accUs: 0, frames: 0 };
    const t = { w: W, h: H, flags: new Uint8Array(W * H + H).fill(2) }; // число: трава, без флага постройки
    const sc = ringScene(); // та же геометрия
    const own = { ...sc.own, index: 900 }, foe = { ...sc.own, index: 901, tribe: 5, x: sc.at.x, y: sc.at.y }; // число: номера, племя вора
    p.men[0].singles.push(own as Man); p.men[5].singles.push(foe as Man);
    const body = { vision: () => 2, hide: () => ({ hideTime: 0, revealTime: 0 }) } as unknown as SpellBody; // число: обзор
    const unseen = m3Unseen(slot(s, { ...mctx(s, selap()), spellBody: () => body, terrain: () => t, buildingMask: mask } as never, M.scroll));
    expect(unseen(foe as Man)).toBe(false);
  });
  it('экономика с людьми ИИ (withPeople) тоже отдаёт шов маски', () => {
    const e = originalEconomy({ runs: withPeople, impl: 'withPeople' });
    expect(e.buildingMask?.(STORE1)).toEqual(FOOTPRINTS[STORE1].mask);
  });
});

describe('вид: картинка cWallDestruct грузится с файлами боя (обрушение стены М11 посреди визита)', () => {
  it('combatFiles любой провинции — с walldestruct.sp0', () => {
    const f = field();
    expect(combatFiles(f.s.save.game.realm.provinces.items[f.province])).toContain(WALL_DESTRUCT);
  });
});

describe('живой туман: круги Nature1 сверяются по x, y, r, n — круг на том же месте списка, но в другой строке, переносится 📖', () => {
  const inp = (eyes: { x: number; y: number; r: number; n: number }[]) => ({ province: { buildings: [], men: [] }, grid: { w: 40, h: 40 }, // число: сетка 40×40
    tribes: [], playerTribe: 0, buildingVision: FOG_BUILDING_VISION, mask: () => [], radius: () => 1, eyes }) as unknown as FogCount;
  it('Nature1 (60,60) → (60,90): счётчики = сумме кругов нового места', () => {
    const a = [{ x: 60, y: 60, r: 5, n: 1 }], b = [{ x: 60, y: 90, r: 5, n: 1 }]; // число: круг Nature1, тот же x
    const lf = fogSync(liveFogNew(inp(a), 1), inp(b), 2);
    expect(lf.count).toEqual(Array.from(countFog(inp(b)).count));
  });
});

describe('fogNow: живой туман того же кадра о других постройках (base) — счёт с нуля, не он 📖', () => {
  it('постройка сменила хозяина после сверки кадра — fogNow = liveFogNew', () => {
    const { f } = ringScene();
    const p = f.s.save.game.realm.provinces.items[f.province], g = f.s.save.game;
    const inp = fogInput(f.s, p, f.t, f.params, g.playerTribe, mask);
    const lf = liveFogNew(inp, 5); // число: кадр 5
    p.buildings[0] = { ...p.buildings[0], tribe: g.playerTribe }; // своя: свой обзор, кольца нет
    const now = fogInput(f.s, p, f.t, f.params, g.playerTribe, mask);
    expect(Array.from(fogNow(lf, now, 5).count)).toEqual(Array.from(liveFogNew(now, 5).count)); // число: тот же кадр
    expect(Array.from(fogNow(lf, now, 5).count)).not.toEqual(lf.count);
  });
});

describe('живой туман: перенос со сменой радиуса — снятие и постановка прежним, затем Man_UpdateVision (vslot33, vslot32) 📖', () => {
  it('прыжок на 2 клетки и обзор 3 → 5 (вошёл в лес и т. п.): счётчики = кругу нового места новым радиусом', () => {
    const man = { index: 1, x: 60, y: 60, tribe: 0, building: 0, cur: [1, 1, 1, 1], doing: 0, visionBase: 4, caste: 1 }; // число: клетка людей
    let R = 3; // число: обзор до прыжка
    const inp = { province: { buildings: [], men: [{ groups: [], singles: [man] }] }, grid: { w: 40, h: 40 }, tribes: [{ relation: [0] }], playerTribe: 0, // число: сетка 40×40
      buildingVision: FOG_BUILDING_VISION, mask: () => [], radius: () => R } as unknown as FogCount;
    const lf = liveFogNew(inp, 1);
    man.x = 66; R = 5; // число: на 2 клетки карты вправо, обзор 5
    expect(manToCell(66, 60).x - manToCell(60, 60).x).toBe(2); // число: не сосед
    expect(fogSync(lf, inp, 2).count).toEqual(Array.from(countFog(inp).count));
  });
});

describe('вид (screenVisibility): кэш живого тумана — того же объекта; новый объект с тем же кадром и ключом (вход заново) — заново 📖', () => {
  it('провинция 25: Province.fogLive заменён (кадр 1, ключ тот же, засветка другая) — вид берёт новый', async () => {
    const PROV = 25; // число: провинция игрока новой партии
    const s = newGame(gameFile('data/campaign/init.dat'));
    const p = s.save.game.realm.provinces.items[PROV];
    const { res } = await provRes();
    await res.load(screenFiles(p));
    const inp: FogCount = { province: p, grid: sceneMap(res, p).grid, tribes: s.save.game.tribes, playerTribe: s.save.game.playerTribe,
      buildingVision: FOG_BUILDING_VISION, mask: b => FOOTPRINTS[b.type].mask, radius: m => Math.min(m.visionBase, 20) }; // число: CAP_VISION
    p.fogLive = liveFogNew(inp, 1);
    const a = screenVisibility(res, screenFromState(s, PROV))!.litBuilding[0];
    const b = liveFogNew(inp, 1); b.lit[0] = 1 - a; p.fogLive = b; // число: тот же кадр 1
    expect(screenVisibility(res, screenFromState(s, PROV))!.litBuilding[0]).toBe(1 - a);
  });
});
