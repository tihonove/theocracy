// Этап 39, реализатор В (stages/39-province-enter/out/feedback-c.md), п. 12: остаток cMan::ChangeToEmuMode 0x80965a0 при
// выходе из провинции — разбор по коду, юнит-тесты правил (поле без карты игры, tests/lib/move.ts). Сверка с записями
// эталона — tests/feedback-39c-oracle.test.ts.
//   а) раб (каста 0x19) — man vslot 0xfc = cMan_Slave::vslot61 0x8251e20: команда носильщика сброшена, картинка груза +0xb1 := 0;
//   б) mode 3 «подобрать предмет», status < 2 — перенос в клетку цели (как mode 0) и подбор: FUN_080a8120 + cProvince::vslot53;
//   в) вход в постройку вне реального режима (cProvince::vslot35) — с проверкой мест cBuilding::vslot7 (menInside < room);
//   г) мест у палатки 500 и дорожного камня 50000 — числа конструкторов (cBld_Tent 0x827af40, cBld_RoadStone).
import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES, paramsFromSelap, SELAP_PATH, subcellBits, type Building, type Man } from '../src/core/index.ts';
import { emuModeAll, gridFor, liveOf, manDie, MODE, moveCtx, STATUS, step } from '../src/combat/index.ts';
import { roomOf } from '../src/economy/index.ts';
import { setMaster } from '../src/combat/jaguar.ts';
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

/** Член отряда погонщика: из одиночек — в группу командира `d` (у ламы leader = погонщик, клавиша G). */
function toDriver(f: Field, m: Man, d: Man): void {
  const l = f.s.save.game.realm.provinces.items[f.province].men[m.tribe];
  l.singles.splice(l.singles.indexOf(m), 1);
  l.groups.find(g => g.leader === d)!.members.push(m);
}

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

describe('п. 12а: раб без живого состояния и без карты (X31, W17)', () => {
  it('ChangeToEmuMode зовёт man vslot 0xfc у раба до приказов (cMan.c 1302…1307) — картинка 0 и без карты, и без живого состояния', () => {
    const f = field(BIG_W, BIG_H);
    const sl = put(f, 'Slave', MX, MY);
    sl.unkB1 = 2; // число: картинка «камень»
    expect(sl.combat).toBeUndefined(); // живого состояния нет (кадров не было)
    emuModeAll(f.s, f.province); // без SimContext — без карты
    expect(sl.unkB1).toBe(0);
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
      // ягуар без хозяина дичает (FollowMaster 0x823f5c0, этап 41) — у ягуара игрока хозяин есть (жрец Nature6), рядом
      if (caste === 'Jaguar') setMaster(m, put(f, 'Swordsman', MX + 2, MY)); // число: соседняя клетка
      // лама без командира приказ не держит (cMan_Lama::vslot52 0x8240240 → Man_GoToWork, этап 66, замечание 34) — в отряд погонщика
      if (caste === 'Lama') toDriver(f, m, put(f, 'LamaDriver', MX + 2, MY)); // число: соседняя клетка
      frame(f, [{ type: 'manPickUp', tribe: 0, province: f.province, men: [m.index], item: o.index }]);
      frame(f);
      leave(f);
      expect([m.x, m.y, m.items.length, o.doing === 10]).toEqual([o.x, o.y, 0, false]); // число: клетка предмета
    }
  });
  it('MoJaguar (каста 29, боец; соседняя с ламой 28) — берёт: запрет только для ламы и ягуара', () => {
    const f = field(BIG_W, BIG_H);
    const o = drop(f, AXE, IX, IY);
    const mj = put(f, 'MoJaguar', MX, MY);
    frame(f, [{ type: 'manPickUp', tribe: 0, province: f.province, men: [mj.index], item: o.index }]);
    frame(f);
    leave(f);
    expect([mj.x, mj.y, mj.items.map(x => x.type)]).toEqual([o.x, o.y, [AXE]]);
  });
  it('подобранный предмет снят с матрицы людей сразу (prov.vslot53 → Man_Vaporize → prov.vslot33): человек племени 1, обходимый позже, встаёт в его клетку', () => {
    // Порядок у оригинала: FUN_081c9da0 (cProvince.c 19629…) — по племенам с 0: каждому ChangeToEmuMode 0x80965a0, затем
    // ReplaceToSmallMap FUN_081c98d0. Подобравший (племя 0, mode 3) → FUN_080a8120 и prov.vslot53 0x81d0370 → Man_Vaporize
    // (cMan.c 2595: вне постройки, на карте — prov vtbl+0x8c = cProvince::vslot33 0x81d1ea0 пишет в клетку матрицы пусто) —
    // cMitemObj (племя 9) уходит с матрицы до обхода племени 1. Поле 41 × 81 клеток карты: рамка малой карты
    // [0x14, W − 0x14) × [0x28, H − 0x28) — одна клетка (20, 40), её центр (61, 120) — клетка предмета; 8 соседних клеток
    // людей заняты другими предметами (племя 9 — их обойдут позже). Раб племени 1 вне рамки — ReplaceToSmallMap: FUN_081c9700 годится
    // только центр (соседи заняты) → встаёт в (61, 120). Без снятия предмета с матрицы — места нет, Man_Die.
    const f = field(41, 81); // число: клеток карты — рамка из одной клетки
    const C = { x: 61, y: 120 }; // число: центр клетки рамки (3·20 + (~40 & 1), 3·40)
    const o = drop(f, AXE, C.x, C.y);
    o.x = C.x; o.y = C.y;
    const sw = put(f, 'Swordsman', C.x, C.y + 12); // число: ниже, вне соседей
    // 8 соседей заняты другими лежащими предметами (cMitemObj, племя 9 — их обойдут после племени 1)
    const walls = Array.from({ length: 8 }, (_, d) => { // число: 8 соседей
      const q = step(C.x, C.y, d), had = new Set(prov(f).men[9].singles);
      drop(f, AXE, q.x, q.y);
      const w = prov(f).men[9].singles.find(x => !had.has(x))!; // новый cMitemObj (drop находит первый с этим предметом)
      w.x = q.x; w.y = q.y;
      return w;
    });
    const out = put(f, 'Slave', C.x, C.y + 40, 1); // число: вне рамки (клетка карты y ≈ 53)
    frame(f, [{ type: 'manPickUp', tribe: 0, province: f.province, men: [sw.index], item: o.index }]);
    expect(liveOf(sw).rt.mode).toBe(MODE.pickUp);
    leave(f);
    expect([sw.x, sw.y, sw.items.length, o.doing]).toEqual([C.x, C.y, 1, 10]); // число: подобрал, предмет — призрак
    expect(walls.every(w => w.doing !== 10 && w.x !== 0xffff)).toBe(true); // число: лежат (не призраки)
    expect([out.x, out.y, out.cur[0] > 0]).toEqual([C.x, C.y, true]); // без removeFromGrid предмета — Man_Die
  });
  it('в клетке цели пустой cMitemObj (предмет уже взят) — перенос есть, подбора нет', () => {
    const f = field(BIG_W, BIG_H);
    const o = drop(f, AXE, IX, IY);
    const sw = put(f, 'Swordsman', MX, MY);
    frame(f, [{ type: 'manPickUp', tribe: 0, province: f.province, men: [sw.index], item: o.index }]);
    frame(f);
    o.mitem!.item = null; // предмет забрал другой (vtbl+0xa4 = 0)
    leave(f);
    expect([sw.x, sw.y, sw.items.length]).toEqual([o.x, o.y, 0]);
    expect(f.events.some(e => e.type === 'itemPicked')).toBe(false);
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
  it('без модуля экономики (заглушка) — мест не считает, как до этапа 39: все 10 внутри и в списке людей постройки', () => {
    const r = run(false);
    expect([r.inside.length, r.hut.workers.length, r.hut.menInside]).toEqual([10, 10, 10]); // число: все
  });
  it('подчинённый за командиром в постройку (ветка «командир уже внутри»): полная — не входит, есть место — входит', () => {
    for (const [inside, expectIn] of [[7, false], [6, true]] as const) { // число: занято мест до командира
      const f = withEconomy(field(BIG_W, BIG_H));
      const hut = building(f, 900, T('Hut'), 40, 60);
      const lead = put(f, 'Comm1', MX, MY), mem = put(f, 'Swordsman', MX + 2, MY); // число: соседняя клетка
      const l = prov(f).men[0];
      l.singles.splice(l.singles.indexOf(lead), 1); l.singles.splice(l.singles.indexOf(mem), 1);
      l.groups.push({ leader: lead, members: [mem] } as never);
      frame(f);
      const fill = Array.from({ length: inside }, (_, k) => put(f, 'Swordsman', MX + 10 + 2 * k, MY + 10)); // число: в стороне
      for (const m of [...fill, lead]) { m.building = hut.index; hut.workers.push(m.index); hut.menInside++; }
      leave(f);
      expect(mem.building === hut.index).toBe(expectIn); // число: Hut — 8 мест
      expect(hut.menInside).toBe(expectIn ? 8 : 8); // число: полная — 8 (7 + командир), иначе 6 + командир + подчинённый
    }
  });
});

describe('п. 12: перенос в клетку цели при выходе (mode 0 и mode 3) — условия и поля', () => {
  it('подклетка — младшие 4 бита +0xf8, старшие сохраняются; +0xfc 3; +0x100 := 0', () => {
    for (const cmd of ['manMove', 'manPickUp'] as const) {
      const f = field(BIG_W, BIG_H);
      const o = drop(f, AXE, IX, IY);
      const sw = put(f, 'Swordsman', MX, MY);
      frame(f, [cmd === 'manMove' ? { type: 'manMove', tribe: 0, province: f.province, men: [sw.index], x: o.x, y: o.y } : { type: 'manPickUp', tribe: 0, province: f.province, men: [sw.index], item: o.index }]);
      frame(f);
      sw.unkF8 = 0xa0 | 0xf; sw.unk100 = 77; sw.voidPosReason = 0; // число: старшие биты, мусорная подклетка, +0x100, +0xfc
      leave(f);
      expect([sw.x, sw.y]).toEqual([o.x, o.y]);
      expect([sw.unkF8 & 0xf0, sw.unkF8 & 0xf, sw.unk100, sw.voidPosReason]).toEqual([0xa0, subcellBits(o.x, o.y), 0, 3]); // число: биты +0xf8, «стоит»
    }
  });
  it('пути к цели нет (клетка цели обнесена следами построек) — не переносится, предмет не взят', () => {
    for (const cmd of ['manMove', 'manPickUp'] as const) {
      const f = field(BIG_W, BIG_H);
      const o = drop(f, AXE, IX, IY);
      const sw = put(f, 'Swordsman', MX, MY);
      frame(f, [cmd === 'manMove' ? { type: 'manMove', tribe: 0, province: f.province, men: [sw.index], x: o.x, y: o.y } : { type: 'manPickUp', tribe: 0, province: f.province, men: [sw.index], item: o.index }]);
      frame(f);
      const X = Math.trunc(o.x / 3), Y = Math.trunc(o.y / 3); // число: клетка карты предмета ≈ (x / 3, y / 3)
      for (let dy = -4; dy <= 4; dy++) for (let dx = -3; dx <= 3; dx++) if (Math.abs(dx) >= 2 || Math.abs(dy) >= 3) setCell(f, X + dx, Y + dy, BLD); // число: кольцо следов вокруг
      const at = [sw.x, sw.y];
      leave(f);
      expect([sw.x, sw.y, sw.items.length]).toEqual([...at, 0]);
    }
  });
  it('цель вне ромба людей (destX за картой) — не переносится', () => {
    const f = field(BIG_W, BIG_H);
    const sw = put(f, 'Swordsman', MX, MY);
    frame(f, [{ type: 'manMove', tribe: 0, province: f.province, men: [sw.index], x: MX - 20, y: MY }]); // число: точка левее
    frame(f);
    liveOf(sw).mv.destX = -1; // число: вне ромба (x < 0), но клетка карты (0, y) — путь до неё есть (без проверки ромба — перенос в x = −1)
    leave(f);
    const at = [sw.x, sw.y];
    expect(at).not.toEqual([-1, MY]);
    expect(sw.x).toBeGreaterThan(MX - 30); // число: остался, где шёл (без проверки ромба — перенос в x = −1, затем ReplaceToSmallMap к рамке, x ≈ 60)
  });
  it('status ≥ 2 (mode 0, «шёл в постройку» — status 2) — не переносится; mode 3 status 2 — тоже', () => {
    for (const cmd of ['manMove', 'manPickUp'] as const) {
      const f = field(BIG_W, BIG_H);
      const o = drop(f, AXE, IX, IY);
      const sw = put(f, 'Swordsman', MX, MY);
      frame(f, [cmd === 'manMove' ? { type: 'manMove', tribe: 0, province: f.province, men: [sw.index], x: o.x, y: o.y } : { type: 'manPickUp', tribe: 0, province: f.province, men: [sw.index], item: o.index }]);
      frame(f);
      liveOf(sw).rt.status = STATUS.walkBld;
      const at = [sw.x, sw.y];
      leave(f);
      expect([sw.x, sw.y]).toEqual(at);
    }
  });
});

describe('п. 12а: команда носильщика сброшена при выходе только у живого раба (economy/frame.ts)', () => {
  it('живой раб — команда null; мёртвый — как была; не раб с командой — как была', () => {
    const f = withEconomy(field(BIG_W, BIG_H));
    const a = put(f, 'Slave', MX, MY), d = put(f, 'Slave', MX + 4, MY), w = put(f, 'Swordsman', MX + 8, MY);
    frame(f);
    const cmd = () => ({ target: 1, res1: 2, res2: 7, stage: 0 }); // число: команда носильщика
    for (const m of [a, d, w]) m.work = { cmd: cmd(), goal: null, stepAcc: 0, frame: 8, speed: 0, leave: false }; // число: длина шага E
    d.cur[0] = 0;
    leave(f);
    expect([a.work!.cmd, d.work!.cmd, w.work!.cmd]).toEqual([null, cmd(), cmd()]);
  });
});

describe('вместимость при входе в кадре (реальный режим): TryStep → vslot35 → vslot7, мест нет — Man_GoToWork', () => {
  // этап 50 (п. 10): чужие для постройки (мечники) в ней не остаются — FUN_081b4140, выходят через кадр после шага ✅ c/hut-wait;
  // поэтому вместимость проверяют лесорубы этой хижины (cBld_Hut::vslot11: лесоруб с местом работы = она — остаётся)
  it('10 лесорубов хижины дошли до неё (8 мест): внутри 8, двое — снаружи (простой и снова к хижине)', () => {
    const f = withEconomy(field(BIG_W, BIG_H));
    const hut = building(f, 900, T('Hut'), 48, 64); // число: клетка карты хижины рядом с лесорубами
    const men = Array.from({ length: 10 }, (_, k) => put(f, 'Woodc', MX + 2 * (k % 5), MY + 2 * Math.trunc(k / 5))); // число: 10 лесорубов сеткой
    for (const m of men) m.workBuilding = hut.index;
    frame(f, [{ type: 'manToBuilding', tribe: 0, province: f.province, men: men.map(m => m.index), building: hut.index }]);
    for (let i = 0; i < 600 && men.some(m => m.building === 0 && liveOf(m).rt.mode === MODE.toBuilding); i++) frame(f); // число: предел кадров
    const inside = men.filter(m => m.building === hut.index);
    expect([inside.length, hut.menInside]).toEqual([8, 8]); // число: HUT_ROOM_FOR_PEOPLE; до правки — 10
    const out = men.filter(m => m.building === 0);
    // двое не вошли: Man_GoToWork — и, раз хижина — их место работы, простой работника снова ведёт их к ней (mode 1: экономика
    // через шов stepToward) и снова отказ — внутри так и 8 (этап 50, п. 11: вход экономики тоже через AddMan; до правки — 9)
    expect(out.length).toBe(2); // число: 10 − 8
    expect(inside.filter(m => liveOf(m).rt.mode === MODE.rest)).toEqual([]); // вошедшим — не GoToWork
  });
  it('без модуля экономики: в кадре входят все 10 и все — в списке людей постройки', () => {
    const f = field(BIG_W, BIG_H);
    const hut = building(f, 900, T('Hut'), 48, 64); // число: клетка карты хижины рядом с лесорубами
    const men = Array.from({ length: 10 }, (_, k) => put(f, 'Woodc', MX + 2 * (k % 5), MY + 2 * Math.trunc(k / 5))); // число: 10 лесорубов сеткой
    for (const m of men) m.workBuilding = hut.index; // этап 50: свои для хижины — остаются (см. выше)
    frame(f, [{ type: 'manToBuilding', tribe: 0, province: f.province, men: men.map(m => m.index), building: hut.index }]);
    for (let i = 0; i < 600 && men.some(m => m.building === 0 && liveOf(m).rt.mode === MODE.toBuilding); i++) frame(f); // число: предел кадров
    expect([men.filter(m => m.building === hut.index).length, hut.workers.length, hut.menInside]).toEqual([10, 10, 10]); // число: все
  });
});

describe('п. 12г: места палатки и дорожного камня — числа конструкторов', () => {
  it('Tent 500, RoadStone_* 50000, Hut — HUT_ROOM_FOR_PEOPLE (8)', () => {
    const p = paramsFromSelap(gameFile(SELAP_PATH));
    expect(['Tent', 'RoadStone_N', 'RoadStone_S', 'RoadStone_W', 'RoadStone_E', 'Hut'].map(n => roomOf(T(n), p))).toEqual([500, 50000, 50000, 50000, 50000, p.HUT_ROOM_FOR_PEOPLE]); // число: cBld_Tent 500, cBld_RoadStone 50000
  });
});
