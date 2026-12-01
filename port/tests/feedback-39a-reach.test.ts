// Этап 39, реализатор А: FUN_0814fd20 со своей матрицей расстановки — BattleOps.menReach (combat/tactics-ops.ts, waveWindow с
// isFree, combat/route.ts windowGraph) и связка в ядре (core/step.ts → placeVoidMen → PlaceInferior FUN_081cdb20): нет точного
// пути от командира к клетке строя — подчинённый встаёт у командира (FUN_08151160 от его клетки) 📖 cProvince.c 0x81cdb20.
import { describe, expect, it } from 'vitest';
import {
  menOf, paramsFromSelap, resolveModules, rngInit, SELAP_PATH, stepInPlace, type BattleOps, type GameState, type Man, type ProvinceTerrain, type SimContext,
} from '../src/core/index.ts';
import { battleOps, originalCombat, step } from '../src/combat/index.ts';
import { originalEconomy } from '../src/economy/index.ts';
import { provinceTerrain } from '../src/app/terrain.ts';
import { screenFiles, screenFromState } from '../src/view/province/index.ts';
import { loadSave, provRes } from './lib/province-frames.ts';
import { gameFile } from './lib/data.ts';

const HOME = 25; // число: Halls of Freedom
const params = paramsFromSelap(gameFile(SELAP_PATH));
async function terrainOf(s: GameState): Promise<ProvinceTerrain> {
  const { res } = await provRes();
  await res.load(screenFiles(screenFromState(s, HOME).province));
  return provinceTerrain(res, s.save.game.realm.provinces.items[HOME]);
}
const ctxOf = (t: ProvinceTerrain): SimContext => ({ params, rng: rngInit(), terrain: () => t, emit: () => {} } as unknown as SimContext);
const ring = (c: { x: number; y: number }) => Array.from({ length: 8 }, (_, d) => step(c.x, c.y, d)); // число: 8 соседей

describe('BattleOps.menReach (FUN_0814fd20, окно 96×96) — настоящий модуль боя', () => {
  it('путь есть / нет — по СВОЕЙ матрице вызывающего, а не по сетке боя', async () => {
    const s = loadSave('5-core/saves/s3-built/X.tsg'), t = await terrainOf(s);
    const ops = battleOps(s, HOME, ctxOf(t))!;
    const leader = s.save.game.realm.provinces.items[HOME].men[0].groups[0].leader;
    const from = { x: leader.x, y: leader.y };
    const cells = ops.freePlaces(from, 40, 1, true); // число: свободных клеток сетки боя вокруг командира
    const dist = (c: { x: number; y: number }) => Math.abs(c.x - from.x) + Math.abs(c.y - from.y);
    const to = cells.reduce((a, c) => (dist(c) > dist(a) ? c : a));
    expect(Math.abs(to.x - from.x) + Math.abs(to.y - from.y)).toBeGreaterThan(4); // число: не соседи
    const all = () => true;
    expect(ops.menReach!(from, to, all)).toBe(true); // своя матрица пуста — путь есть
    expect(ops.menReach!(from, to, () => false)).toBe(false); // всё занято — пути нет
    const wall = new Set(ring(to).map(c => `${c.x},${c.y}`));
    for (const c of ring(to)) expect(ops.freePlaces(c, 1, 1, true).length).toBeGreaterThan(0); // сетка боя у цели не пуста
    expect(ops.menReach!(from, to, (x, y) => !wall.has(`${x},${y}`))).toBe(false); // цель окружена людьми своей матрицы
    // сетка боя (занятость по нынешним местам людей) при этом не мешает: та же цель без стены — путь есть
    expect(ops.menReach!(from, to, (x, y) => all() && !(x === from.x && y === from.y))).toBe(true);
  }, 120_000);
});

describe('связка ядра (step.ts): вход в провинцию — PlaceInferior спрашивает menReach модуля боя', () => {
  async function enter(reach: boolean | null) {
    const s = loadSave('5-core/saves/s3-built/X.tsg'), t = await terrainOf(s), p = s.save.game.realm.provinces.items[HOME];
    const l = p.men[0], g = l.groups[0];
    const member = l.singles.find(m => !m.workBuilding && !m.building && m.caste !== 25)!; // число: не раб
    l.singles.splice(l.singles.indexOf(member), 1); g.members.push(member);
    const far = { x: 60, y: 300 }; // число: клетка строя далеко от командира (подставная GetFormPosOnMap)
    const asked: [number, number, number, number][] = [];
    const combat = () => {
      const c = originalCombat();
      return { ...c, battleOps: (st: GameState, pr: number, ctx: SimContext): BattleOps | null => {
        const o = c.battleOps!(st, pr, ctx);
        return o && { ...o, formPos: (m: Man) => (m === member ? far : o.formPos(m)),
          menReach: (a, b, f) => { asked.push([a.x, a.y, b.x, b.y]); return reach === null ? o.menReach!(a, b, f) : reach; } };
      } };
    };
    const mods = resolveModules({ combat: 'x', economy: 'original' }, { combat: { x: combat }, economy: { original: originalEconomy } });
    stepInPlace(s, { dtUs: 0, commands: [{ type: 'enterProvince', province: HOME }] }, mods, params, { terrain: () => t });
    return { member, leader: g.leader, asked, far };
  }
  it('нет пути — у командира; путь есть — у клетки строя; спрошен путь от командира к месту подчинённого', async () => {
    const no = await enter(false), yes = await enter(true), real = await enter(null);
    expect(no.asked.length).toBe(1); // число: один подчинённый
    expect(no.asked[0].slice(0, 2)).toEqual([no.leader.x, no.leader.y]);
    expect(Math.abs(no.member.x - no.leader.x) + Math.abs(no.member.y - no.leader.y)).toBeLessThan(8); // число: у командира
    expect(Math.abs(yes.member.x - yes.far.x) + Math.abs(yes.member.y - yes.far.y)).toBeLessThan(8); // число: у клетки строя
    // настоящий FUN_0814fd20: (60, 300) — вне окна 96×96 от командира → пути нет → у командира
    expect([real.member.x, real.member.y]).toEqual([no.member.x, no.member.y]);
  }, 120_000);
});

describe('ReplaceToSmallMap FUN_081c98d0 на своём поле', () => {
  it('вне рамки — в ближайшую клетку рамки (центр клетки карты), причина 3, rsFrom — новое место; начальная клетка непроходима — с колец FUN_081525c0', async () => {
    const { field, put, setCell } = await import('./lib/move.ts');
    const { gridFor, replaceToSmallMap, manToMapCell } = await import('../src/combat/index.ts');
    // итог волны (стек, нечётные +1, чётные +2) — 📖 по коду, эталоном не сверен: «сверху слева» (10, 100) → (20, 81), с
    // непроходимой начальной клеткой (старт — кольцо 1, (9, 100)) → (20, 79); справа (90, 100) → (79, 78)
    for (const [x, y, blocked, want] of [[30, 300, false, { x: 20, y: 81 }], [30, 300, true, { x: 20, y: 79 }], [270, 300, false, { x: 79, y: 78 }]] as const) { // число: клетки
      const f = field(100, 200); // число: клеток карты — рамка [20, 80) × [40, 160)
      const m = put(f, 'Swordsman', x, y);
      expect(manToMapCell(m.x, m.y).y).toBe(100); // число: строка карты 100 — вне рамки по x
      if (blocked) setCell(f, 10, 100, 0); // число: тип 0 — нельзя встать (DAT_084c9320)
      const g = gridFor(f.s, f.province, f.world.terrain)!;
      const mv = { rsFromX: -1, rsFromY: -1 };
      m.combat = { mv } as never;
      replaceToSmallMap(g, m, null);
      const c = manToMapCell(m.x, m.y);
      expect(c).toEqual(want);
      expect([m.x, m.y]).toEqual([c.x * 3 + (~c.y & 1), c.y * 3]); // число: центр клетки карты
      expect([m.voidPosReason, mv.rsFromX, mv.rsFromY]).toEqual([3, m.x, m.y]); // число: «стоит»
    }
  });
});

describe('связка ядра (step.ts): prov.vslot35 в конце FUN_081ca040 — AddMan модуля экономики', () => {
  it('командир-работник (vslot 0xf4) вне постройки входит в постройку работы при входе в провинцию', async () => {
    const s = loadSave('5-core/saves/s3-built/X.tsg'), t = await terrainOf(s), p = s.save.game.realm.provinces.items[HOME];
    const leader = p.men[0].groups[0].leader;
    leader.workBuilding = 629; // число: лесопилка (правка поля — командир-работник)
    const mods = resolveModules({ combat: 'original', economy: 'original' }, { combat: { original: originalCombat }, economy: { original: originalEconomy } });
    stepInPlace(s, { dtUs: 0, commands: [{ type: 'enterProvince', province: HOME }] }, mods, params, { terrain: () => t });
    expect(leader.building).toBe(629); // число: лесопилка
    expect(p.buildings.find(b => b.index === 629)!.workers).toContain(leader.index); // число: лесопилка
  }, 120_000);
});

describe('экономика withPeople (реестр модулей, адрес лаборатории): те же швы входа — takeWorker и addMan', () => {
  const WITH_PEOPLE = 'economy=withPeople,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
  it('s3-built: вход → 110 кадров → выход — все люди 25 = записи place-s3-built R (как с economy=original) ✅', async () => {
    const { REGISTRY } = await import('../src/registry.ts');
    const { readSave, menOf: men, PROVINCE_FRAME_US } = await import('../src/core/index.ts');
    const { stage7File } = await import('./lib/newgame-oracle.ts');
    const s = loadSave('5-core/saves/s3-built/X.tsg'), t = await terrainOf(s);
    const mods = resolveModules(WITH_PEOPLE, REGISTRY);
    const world = { terrain: (i: number) => (i === HOME ? t : null) };
    stepInPlace(s, { dtUs: 0, commands: [{ type: 'enterProvince', province: HOME }] }, mods, params, world);
    for (let k = 0; k < 110; k++) stepInPlace(s, { dtUs: PROVINCE_FRAME_US, commands: [] }, mods, params, world); // число: кадров (≈ 3,5 с)
    stepInPlace(s, { dtUs: 0, commands: [{ type: 'leaveProvince' }] }, mods, params, world);
    const R = readSave(stage7File('place-s3-built', 'R.tsg'));
    const at = (m: Man) => (m.building ? `b${m.building}` : `${m.x},${m.y},${m.unkF8 & 0xf}`); // число: подклетка
    const om = new Map(R.game.realm.provinces.items[HOME].men.flatMap(l => (l ? men(l) : [])).map(m => [m.index, at(m)]));
    const mine = s.save.game.realm.provinces.items[HOME].men.flatMap(l => (l ? men(l) : []));
    expect(mine.length).toBe(112); // число: людей 25
    expect(mine.filter(m => om.get(m.index) !== at(m)).map(m => `${m.index}:${at(m)}≠${om.get(m.index)}`)).toEqual([]);
  }, 180_000);
  it('командир-работник при входе — в постройку работы (prov.vslot35 → AddMan экономики withPeople)', async () => {
    const { REGISTRY } = await import('../src/registry.ts');
    const s = loadSave('5-core/saves/s3-built/X.tsg'), t = await terrainOf(s), p = s.save.game.realm.provinces.items[HOME];
    const leader = p.men[0].groups[0].leader;
    leader.workBuilding = 629; // число: лесопилка (правка поля)
    stepInPlace(s, { dtUs: 0, commands: [{ type: 'enterProvince', province: HOME }] }, resolveModules(WITH_PEOPLE, REGISTRY), params, { terrain: () => t });
    expect(leader.building).toBe(629); // число: лесопилка
  }, 120_000);
});
