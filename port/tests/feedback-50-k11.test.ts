// Этап 50, реализатор К, п. 11 (stages/50-province-enter-2/out/feedback-11.md): вход в постройку в кадре один для всех —
// TryStep → cProvince::vslot35 0x81d2b70 (провинция реальная, враги и постройка-выход vslot34 — отказ; затем cBuilding::vslot7
// AddMan, menInside < room) → отказ — Man_GoToWork. У боя так было с этапа 39; здесь — отказ «враги + выход» в кадре
// (move.ts enterBuilding), боевой ИИ (Asylums, tactics-ops enterBuilding) и экономика (economy/work.ts enterBuilding) 📖.
// Запись эталона этого случая снять не удалось (feedback-11.md, «Попытки съёмки»).
import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES, CASTES, type Building, type Man } from '../src/core/index.ts';
import { battleOps, enterBuilding, gridFor, isExitBuilding, moveCtx, provLive } from '../src/combat/index.ts';
import { addMan } from '../src/economy/index.ts';
import { ctxOf } from './lib/economy.ts';
import { field, frame, put, setCell, BLD, withEconomy, type Field } from './lib/move.ts';

const T = (n: string) => BUILDING_TYPES.indexOf(n);
const C = (n: string) => CASTES.indexOf(n);
const prov = (f: Field) => f.s.save.game.realm.provinces.items[f.province];
function building(f: Field, index: number, type: number, x: number, y: number, tribe = 0): Building {
  const b = { type, index, tribe, x, y, w: 1, h: 1, stage: 2, unkC: 0, unk19: 0, stock: [0, 0, 0, 0, 0, 0, 0], needLeft: [0, 0, 0, 0, 0, 0, 0],
    assignedMen: new Array(42).fill(0), capacity: 0, constructTicksLeft: 0, constructResource: 7, menInside: 0, workers: [], underConstruction: 0, unkB9: 0 } as unknown as Building; // число: поля постройки
  prov(f).buildings.push(b);
  setCell(f, x, y, BLD);
  return b;
}
const ctxFor = (f: Field) => {
  const g = gridFor(f.s, f.province, f.world.terrain)!;
  return { g, c: moveCtx(f.s, f.province, g, { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} } as never) };
};
const hostile = (f: Field, on: boolean) => { provLive(prov(f)).battle = { hostiles: on } as never; };

describe('этап 50 (К), п. 11: cProvince::vslot35 в кадре — постройка-выход при врагах, места у ИИ и экономики', () => {
  it('постройка-выход (vslot34): палатка и дорожные камни', () => {
    expect(['Tent', 'RoadStone_N', 'RoadStone_S', 'RoadStone_W', 'RoadStone_E', 'Hut'].map(n => isExitBuilding({ type: T(n) } as Building))).toEqual([true, true, true, true, true, false]);
  });
  it('TryStep → vslot35: при врагах в палатку/камень не входит (0), без врагов — входит; хижину врагов не смотрит', () => {
    const f = field(40, 40); // число: клеток карты
    const tent = building(f, 900, T('Tent'), 10, 10), stone = building(f, 901, T('RoadStone_N'), 12, 10), hut = building(f, 902, T('Hut'), 14, 10); // число: постройки
    const men = [0, 1, 2, 3].map(k => put(f, 'Slave', 50 + 2 * k, 50)); // число: клетки людей
    hostile(f, true);
    const { c } = ctxFor(f);
    expect([enterBuilding(c, men[0], tent), enterBuilding(c, men[1], stone), enterBuilding(c, men[2], hut)]).toEqual([false, false, true]);
    hostile(f, false);
    expect(enterBuilding(c, men[3], tent)).toBe(true);
    expect([men[0].building, men[1].building, men[2].building, men[3].building]).toEqual([0, 0, hut.index, tent.index]);
  });
  it('боевой ИИ (Asylums, BattleOps.enterBuilding = vslot35): мест нет — false, человек снаружи; есть — входит', () => {
    const f = withEconomy(field(40, 40)); // число: клеток карты
    const hut = building(f, 900, T('Hut'), 10, 10); // число: хижина, 8 мест
    hut.menInside = 8; // число: полна
    const sl = put(f, 'Slave', 50, 50); // число: клетка людей
    const ctx = { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {}, addMan: (_s: never, _p: number, b: Building, m: Man) => addMan(b, m, ctxOf(f.s, f.params)) };
    const ops = battleOps(f.s, f.province, ctx as never)!;
    expect([ops.enterBuilding(sl, hut), sl.building]).toEqual([false, 0]);
    hut.menInside = 7; // число: одно место
    expect([ops.enterBuilding(sl, hut), sl.building, hut.menInside]).toEqual([true, hut.index, 8]);
  });
  it('экономика: работник дошёл до полной постройки работы — не входит (vslot7), стоит у следа и снова идёт к ней', () => {
    const f = withEconomy(field(60, 60)); // число: клеток карты
    const hut = building(f, 900, T('Hut'), 20, 20); // число: хижина
    hut.menInside = 8; // число: полна (8 мест)
    const wc = put(f, 'Woodc', 64, 70); // число: клетка людей рядом
    wc.workBuilding = hut.index; hut.assignedMen[C('Woodc')] = 1;
    let near = false;
    for (let i = 0; i < 400; i++) { frame(f); if (wc.building) break; if (Math.abs(wc.x - 61) < 6 && Math.abs(wc.y - 60) < 8) near = true; } // число: кадров; клетка следа ≈ (61, 60)
    expect(wc.building).toBe(0); // до этапа 50 — входил (menInside 9)
    expect(hut.menInside).toBe(8); // число: мест 8
    expect(near).toBe(true);
    // отказ — Man_GoToWork: FUN_0809bf60(this, 0) — doing 0 (стоявший с другим действием — тоже)
    wc.doing = 3; // число: переминается
    for (let i = 0; i < 30 && wc.doing !== 0; i++) frame(f); // число: кадров — следующая попытка войти
    expect([wc.doing, wc.building]).toEqual([0, 0]);
    hut.menInside = 7; // число: место освободилось
    for (let i = 0; i < 100 && !wc.building; i++) frame(f); // число: кадров
    expect([wc.building, hut.menInside]).toEqual([hut.index, 8]); // число: вошёл
  });
});
