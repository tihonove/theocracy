// Экономика в кадре открытой провинции (work.ts, frame.ts): носильщики Building_DispatchCarriers 0x81b6d70, походы работников
// (cWorker::vslot52 0x80b3000, cMan_Slave::vslot52 0x8250a90), шаг cMan::Process 0x80a0c60. Время Realm в провинции
// заперто — выработка и стройка стоят (✅ time.md этапа 1, 📖 код); путь — жадный шов moveToward ❓ (этап 8).
import { describe, expect, it } from 'vitest';
import { type GameState, type ProvinceTerrain } from '../src/core/index.ts';
import {
  assignWorkers, C, enterProvinceEconomy, findNearestSources, framesPerStep, greedyToward, manToMapCell, mapCellCenter,
  provinceFrame, R, recount, setMoveToward, speedOf, governorRun, sendToCell,
} from '../src/economy/index.ts';
import { consoleMan, ctxOf, first, hall, hallIndex, selap, start } from './lib/economy.ts';

const P = selap();
function hutWith8(): { s: GameState; i: number } {
  const s = start(), i = hallIndex(s);
  assignWorkers(hall(s), first(hall(s), 'Hut'), C.Slave, 8, P);
  enterProvinceEconomy(s, i, ctxOf(s));
  return { s, i };
}
const frames = (s: GameState, i: number, n: number, ctx = ctxOf(s)) => { for (let k = 0; k < n; k++) provinceFrame(s, i, ctx); };

describe('шаг человека (cMan::Process)', () => {
  it('кадров на шаг: ⌈(100·E − 50)/((E·k·speed) >> 3)⌉ — раб (скорость 100): 8 прямо, 4 по диагонали; скорость 0 — никогда', () => {
    expect([framesPerStep(100, 2), framesPerStep(100, 1), framesPerStep(95, 2)]).toEqual([8, 4, 8]); // 95: (8·95) >> 3 = 95, ⌈750/95⌉ = 8
    expect(framesPerStep(0, 0)).toBe(Infinity);
  });
  it('скорость касты — байт +0x34 таблицы каст (раб 100, строитель 95, земледелец 105); лес — SPEED_PERCENT_IN_FOREST', () => {
    const s = start(), p = hall(s), ctx = ctxOf(s);
    const sl = p.men[0].singles.find(m => m.caste === C.Slave)!;
    expect(speedOf(sl, 0, ctx)).toBe(100);
    expect(speedOf({ ...sl, caste: C.Builder }, 0, ctx)).toBe(95);
    const t: ProvinceTerrain = { w: 400, h: 400, flags: new Uint8Array(400 * 401).fill(3), tiles: new Uint16Array(400 * 401) }; // число: лес
    expect(speedOf(sl, 0, { ...ctx, terrain: () => t })).toBe(P.SPEED_PERCENT_IN_FOREST);
    t.flags.fill(6); expect(speedOf(sl, 0, { ...ctx, terrain: () => t })).toBe(P.SPEED_PERCENT_IN_SWAMP); // число: болото
    t.flags.fill(7); expect(speedOf(sl, 0, { ...ctx, terrain: () => t })).toBe(P.SPEED_PERCENT_IN_DESERT); // число: пустыня
  });
  it('клетка людей ↔ клетка карты (DAT_0865a420): центр клетки (X, Y) — (3X + (~Y & 1), 3Y)', () => {
    for (const [X, Y] of [[10, 10], [11, 7], [0, 1]]) expect(manToMapCell(mapCellCenter(X, Y).x, mapCellCenter(X, Y).y)).toEqual({ x: X, y: Y });
  });
  it('жадный шаг: к цели восточнее — направление 2; на месте — −1', () => {
    expect(greedyToward({ x: 10, y: 10 }, { x: 20, y: 10 })).toBe(2);
    expect(greedyToward({ x: 10, y: 10 }, { x: 10, y: 10 })).toBe(-1);
  });
});

describe('кадр открытой провинции', () => {
  it('N кадров открытой провинции = 0 секунд Emulate: запасы, выработка, стройка не меняются (сутки закрытой — меняют)', () => {
    const { s, i } = hutWith8();
    const p = hall(s), hut = first(p, 'Hut');
    const before = JSON.stringify([recount(s.save.game, p, P).total, p.buildings.map(b => [b.progress, b.stock, b.needLeft, b.constructTicksLeft])]);
    frames(s, i, 1200); // число: 100 с при 12 кадрах/с
    expect(JSON.stringify([recount(s.save.game, p, P).total, p.buildings.map(b => [b.progress, b.stock, b.needLeft, b.constructTicksLeft])])).toBe(before);
    expect(hut.progress).toBe(0);
  });
  it('работники идут к лесопилке (видно: x, y меняются, doing = 1), входят; половина рабов (WOOD_TRANSPORT_PERCENT) носит дерево на склад и обратно', () => {
    const { s, i } = hutWith8();
    const p = hall(s), hut = first(p, 'Hut');
    const men = p.men[0].singles.filter(m => m.workBuilding === hut.index);
    const start0 = men.map(m => [m.x, m.y]);
    frames(s, i, 9);
    expect(men.every((m, k) => m.x !== start0[k][0] || m.y !== start0[k][1])).toBe(true);
    expect(men.some(m => m.doing === 1)).toBe(true);
    frames(s, i, 700);
    const inside = men.filter(m => m.building === hut.index);
    expect(inside.length).toBe(8 - Math.trunc((8 * P.WOOD_TRANSPORT_PERCENT) / 100));
    const carriers = men.filter(m => m.building === 0);
    expect(carriers.every(m => m.work?.cmd?.target === hut.work!.store && m.work.cmd.res1 === R.wood)).toBe(true);
    expect(carriers.some(m => m.unkB1 === 1)).toBe(true); // картинка «несёт дерево» (FUN_082509d0)
    let back = false;
    for (let k = 0; k < 2000 && !back; k++) { frames(s, i, 1); back = carriers.some(m => m.work?.cmd?.stage === 1); }
    expect(back).toBe(true); // дошли до склада, не вошли — обратно с пустыми руками
    expect(carriers.every(m => m.building !== hut.work!.store)).toBe(true);
  });
  it('источники здания (FindNearestSources): склад с местом, источник ресурса; стройка просит материал у источника', () => {
    const s = start(), p = hall(s);
    const hut = first(p, 'Hut');
    const w = findNearestSources(p, hut);
    expect(w.store).not.toBe(0);
    expect(w.sources[R.wood]).not.toBe(0);
    const site = { ...structuredClone(hut), index: 9999, underConstruction: 1, stock: [0, 0, 0, 0, 0, 0, 0], needLeft: [0, 0, 100, 0, 0, 0, 0], work: undefined }; // число: хэндл, запас, нужно
    p.buildings.push(site);
    for (let k = 0; k < 4; k++) consoleMan(s, p, 'Slave');
    assignWorkers(p, site, C.Slave, 4, P);
    for (const m of p.men[0].singles.filter(x => x.workBuilding === site.index)) { m.building = site.index; m.x = 10; m.y = 10; site.workers.push(m.index); site.menInside++; }
    const i = hallIndex(s);
    frames(s, i, 1);
    const carriers = p.men[0].singles.filter(m => m.workBuilding === site.index && m.work?.cmd);
    expect(carriers.length).toBe(4 - Math.trunc((4 * P.BUILD_TRANSPORT_PERCENT) / 100));
    expect(carriers[0].work!.cmd!.res2).toBe(R.wood);
  });
  it('шов moveToward (−1 — дошёл): первые 4 входят, следующие — сразу носильщики, не входя (DispatchCarriersFor 0x81b7110)', () => {
    const { s, i } = hutWith8();
    setMoveToward(() => -1);
    try {
      frames(s, i, 1);
      const hut = first(hall(s), 'Hut');
      const men = hall(s).men[0].singles.filter(m => m.workBuilding === hut.index);
      expect(men.map(m => (m.building === hut.index ? 'in' : m.work?.cmd ? 'carry' : '?'))).toEqual(['in', 'in', 'in', 'in', 'carry', 'carry', 'carry', 'carry']);
    } finally { setMoveToward(greedyToward); }
  });
  it('наместник в открытой провинции: «скучающие» идут к особой клетке карты (тайл 0x2aa)', () => {
    const s = start(), p = hall(s), i = hallIndex(s);
    consoleMan(s, p, 'Governor').workBuilding = undefined;
    p.governorOn = 1;
    const t: ProvinceTerrain = { w: 100, h: 100, flags: new Uint8Array(100 * 101).fill(1), tiles: new Uint16Array(100 * 101) }; // число: карта 100×100
    t.tiles[100 * 50 + 40 + 25] = 0x2aa; // число: особая клетка (40, 50)
    s.screen = { kind: 'province', province: i, accUs: 0, frames: 0 };
    const ctx = { ...ctxOf(s), terrain: () => t };
    governorRun(s, i, ctx);
    const idle = p.men[0].singles.filter(m => m.caste === C.Slave && !m.workBuilding);
    expect(idle.length).toBe(12);
    expect(idle.every(m => m.work?.goal && 'x' in m.work.goal && m.work.goal.x === 121 && m.work.goal.y === 150)).toBe(true); // число: 3·40 + (~50 & 1), 3·50
    sendToCell(s, i, idle[0], { x: 1, y: 1 });
    expect(idle[0].work!.goal).toEqual({ x: 1, y: 1 });
  });
});
