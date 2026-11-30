// Этап 39, реализатор В (stages/39-province-enter/out/feedback-c.md), п. 12: остаток cMan::ChangeToEmuMode 0x80965a0 при
// выходе из провинции — разбор по коду, юнит-тесты правил (поле без карты игры, tests/lib/move.ts). Сверка с записями
// эталона — tests/feedback-39c-oracle.test.ts.
//   а) раб (каста 0x19) — man vslot 0xfc = cMan_Slave::vslot61 0x8251e20: команда носильщика сброшена, картинка груза +0xb1 := 0;
//   б) mode 3 «подобрать предмет», status < 2 — перенос в клетку цели (как mode 0) и подбор: FUN_080a8120 + cProvince::vslot53;
//   в) вход в постройку вне реального режима (cProvince::vslot35) — с проверкой мест cBuilding::vslot7 (menInside < room);
//   г) мест у палатки 500 и дорожного камня 50000 — числа конструкторов (cBld_Tent 0x827af40, cBld_RoadStone).
import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES, paramsFromSelap, SELAP_PATH, type Building } from '../src/core/index.ts';
import { gridFor, liveOf, manDie, MODE, moveCtx, STATUS } from '../src/combat/index.ts';
import { roomOf } from '../src/economy/index.ts';
import { BLD, field, frame, put, setCell, withEconomy, type Field } from './lib/move.ts';
import { ctxOf } from './lib/economy.ts';
import { gameFile } from './lib/data.ts';

const prov = (f: Field) => f.s.save.game.realm.provinces.items[f.province];
const cOf = (f: Field) => moveCtx(f.s, f.province, gridFor(f.s, f.province, f.world.terrain)!, { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} });
const leave = (f: Field) => frame(f, [{ type: 'leaveProvince' }]);
const T = (n: string) => BUILDING_TYPES.indexOf(n);
function building(f: Field, index: number, type: number, x: number, y: number): Building {
  const b = { type, index, tribe: 0, x, y, w: 1, h: 1, stage: 2, unkC: 0, unk19: 0, stock: [0, 0, 0, 0, 0, 0, 0], needLeft: [0, 0, 0, 0, 0, 0, 0],
    assignedMen: new Array(42).fill(0), capacity: 0, constructTicksLeft: 0, constructResource: 7, menInside: 0, workers: [], underConstruction: 0, unkB9: 0 } as unknown as Building; // число: поля постройки
  prov(f).buildings.push(b);
  setCell(f, x, y, BLD);
  return b;
}
/** Предмет на земле: владелец умирает с ним (cMitemObj, племя 9). */
function drop(f: Field, type: number, x: number, y: number) {
  const owner = put(f, 'Slave', x, y, 0);
  owner.items = [{ type, flag: 0, handle: 1 }];
  owner.cur[0] = 0; manDie(cOf(f), owner);
  return prov(f).men[9].singles.find(o => o.caste === 5 && o.mitem?.item?.type === type)!; // число: cMitemObj
}
const AXE = 15; // число: Axe of Nature (тип предмета)
// поле больше рамки «малой карты» ReplaceToSmallMap ([0x14, W − 0x14) × [0x28, H − 0x28) клеток карты): иначе выход убивает
const BIG_W = 120, BIG_H = 160; // число: клеток карты
const IX = 130, IY = 190, MX = 150, MY = 200; // число: клетки людей предмета и мечника (внутри рамки)

describe('п. 12а: раб при выходе — cMan_Slave::vslot61 (картинка груза 0)', () => {
  it('у раба +0xb1 := 0, у не-раба картинка остаётся; у мёртвого — не трогается', () => {
    const f = field(BIG_W, BIG_H);
    const sl = put(f, 'Slave', MX, MY), sw = put(f, 'Swordsman', MX + 4, MY), dead = put(f, 'Slave', MX + 8, MY);
    frame(f);
    sl.unkB1 = 2; sw.unkB1 = 2; dead.unkB1 = 2; dead.cur[0] = 0; // число: картинка «камень»
    leave(f);
    expect([sl.unkB1, sw.unkB1, dead.unkB1]).toEqual([0, 2, 2]); // число: до правки — 2 у раба
  });
});

describe('п. 12б: mode 3 «подобрать» при выходе — перенос и подбор', () => {
  it('мечник шёл к предмету: в клетке предмета, предмет взят и надет, cMitemObj — призрак, +0xfc 3', () => {
    const f = field(BIG_W, BIG_H);
    const o = drop(f, AXE, IX, IY);
    const sw = put(f, 'Swordsman', MX, MY);
    frame(f, [{ type: 'manPickUp', tribe: 0, province: f.province, men: [sw.index], item: o.index }]);
    frame(f);
    expect(liveOf(sw).rt.mode).toBe(MODE.pickUp);
    expect(liveOf(sw).rt.status).toBeLessThan(STATUS.walkBld);
    leave(f);
    expect([sw.x, sw.y, sw.voidPosReason]).toEqual([o.x, o.y, 3]); // число: клетка предмета, «стоит»; до правки — на месте
    expect(sw.items.map(x => [x.type, x.flag])).toEqual([[AXE, 1]]); // надет
    expect(sw.bonus[0]).toBe(f.params.AN_HP);
    expect(o.doing).toBe(10); // число: призрак (Man_Vaporize)
    expect(o.mitem!.item).toBeNull();
    expect(f.events.some(e => e.type === 'itemPicked')).toBe(true);
  });
  it('раб (не боец, vslot2 = 0), лама и ягуар (каста 0x1c и 2) — переносятся, но не берут; предмет лежит', () => {
    for (const caste of ['Slave', 'Lama', 'Jaguar']) {
      const f = field(BIG_W, BIG_H);
      const o = drop(f, AXE, IX, IY);
      const m = put(f, caste, MX, MY);
      frame(f, [{ type: 'manPickUp', tribe: 0, province: f.province, men: [m.index], item: o.index }]);
      frame(f);
      leave(f);
      expect([m.x, m.y, m.items.length, o.doing === 10]).toEqual([o.x, o.y, 0, false]); // число: клетка предмета
    }
  });
  it('мест нет (2 предмета) — перенос есть, предмет не взят (FUN_080a8120 → 0, vslot53 не зовётся)', () => {
    const f = field(BIG_W, BIG_H);
    const o = drop(f, AXE, IX, IY);
    const sw = put(f, 'Swordsman', MX, MY);
    sw.items = [{ type: 34, flag: 0, handle: 2 }, { type: 9, flag: 0, handle: 3 }]; // число: Snake Bow, Immortal Shield
    frame(f, [{ type: 'manPickUp', tribe: 0, province: f.province, men: [sw.index], item: o.index }]);
    frame(f);
    leave(f);
    expect([sw.x, sw.y, sw.items.length, o.doing === 10]).toEqual([o.x, o.y, 2, false]); // число: клетка предмета, 2 предмета
  });
});

describe('п. 12в: вход в постройку при выходе — места cBuilding::vslot7', () => {
  const run = (eco: boolean) => {
    const f = eco ? withEconomy(field(BIG_W, BIG_H)) : field(BIG_W, BIG_H);
    const hut = building(f, 900, T('Hut'), 40, 60);
    const men = Array.from({ length: 10 }, (_, k) => put(f, 'Swordsman', MX + 2 * (k % 5), MY + 2 * Math.trunc(k / 5))); // число: 10 мечников сеткой
    frame(f, [{ type: 'manToBuilding', tribe: 0, province: f.province, men: men.map(m => m.index), building: hut.index }]);
    frame(f);
    leave(f);
    return { hut, inside: men.filter(m => m.building === hut.index).map(m => m.index), first: men.slice(0, 8).map(m => m.index) }; // число: Hut — 8 мест
  };
  it('с экономикой: в хижину (8 мест) — первые 8 по порядку обхода, двое остаются на месте; menInside 8', () => {
    const r = run(true);
    expect(r.inside).toEqual(r.first); // до правки — все 10
    expect([r.hut.menInside, r.hut.workers.length]).toEqual([8, 8]); // число: HUT_ROOM_FOR_PEOPLE
  });
  it('без модуля экономики (заглушка) — мест не считает, как до этапа 39', () => {
    expect(run(false).inside.length).toBe(10); // число: все
  });
});

describe('вместимость при входе в кадре (реальный режим): TryStep → vslot35 → vslot7, мест нет — Man_GoToWork', () => {
  it('10 мечников дошли до хижины (8 мест): внутри 8, двое — в простое у следа (Rest)', () => {
    const f = withEconomy(field(BIG_W, BIG_H));
    const hut = building(f, 900, T('Hut'), 48, 64); // число: клетка карты хижины рядом с мечниками
    const men = Array.from({ length: 10 }, (_, k) => put(f, 'Swordsman', MX + 2 * (k % 5), MY + 2 * Math.trunc(k / 5))); // число: 10 мечников сеткой
    frame(f, [{ type: 'manToBuilding', tribe: 0, province: f.province, men: men.map(m => m.index), building: hut.index }]);
    for (let i = 0; i < 600 && men.some(m => m.building === 0 && liveOf(m).rt.mode === MODE.toBuilding); i++) frame(f); // число: предел кадров
    const inside = men.filter(m => m.building === hut.index);
    expect([inside.length, hut.menInside]).toEqual([8, 8]); // число: HUT_ROOM_FOR_PEOPLE; до правки — 10
    const out = men.filter(m => m.building === 0);
    expect(out.map(m => liveOf(m).rt.mode)).toEqual([MODE.rest, MODE.rest]); // Man_GoToWork
  });
});

describe('п. 12г: места палатки и дорожного камня — числа конструкторов', () => {
  it('Tent 500, RoadStone_* 50000, Hut — HUT_ROOM_FOR_PEOPLE (8)', () => {
    const p = paramsFromSelap(gameFile(SELAP_PATH));
    expect(['Tent', 'RoadStone_N', 'RoadStone_S', 'RoadStone_W', 'RoadStone_E', 'Hut'].map(n => roomOf(T(n), p))).toEqual([500, 50000, 50000, 50000, 50000, p.HUT_ROOM_FOR_PEOPLE]); // число: cBld_Tent 500, cBld_RoadStone 50000
  });
});
