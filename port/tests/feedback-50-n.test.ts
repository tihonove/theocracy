// Этап 50, реализатор Н, п. 16 (stages/50-province-enter-2/out/feedback-16.md): слоты людей постройки с дырами — каждое место
// входа (AddMan 0x81b40d0: первая дыра) и выхода (FUN_081b4220/4250: слот := 0) и каждый читатель «сколько внутри» (по занятым).
// Юнит-тесты по одному на место (регрессия: откат к push/splice/length краснеет). Записи эталона — feedback-50-n16 (plus3t).
import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES, insideCountOf, type Building, type Man } from '../src/core/index.ts';
import { animLength, animOf, battleOps, emuModeAll, enterBuilding, gridFor, leaveBuilding, liveOf, moveCtx, stepToward, CMD, MODE, STATUS } from '../src/combat/index.ts';
import { economyCommand, goToWork as ecoGoToWork, leaveBuildingClosed, leaveBuildingOpen, originalEconomy, putInBuilding, roomOf, sendToCell, stopOrder } from '../src/economy/index.ts';
import { dieInBuilding, leaveBuilding as magicLeave } from '../src/magic/index.ts';
import { mapCellCenter } from '../src/economy/work.ts';
import { placeVoidMen, resolveModules, STEP_WAIT, subcellBits } from '../src/core/index.ts';
import { tooManyToBuilding } from '../src/app/warnings.ts';
import { insideCount as soundInside } from '../src/sound/buildings.ts';
import { insideCount as panelInside } from '../src/view/panels/province/bld-common.ts';
import { ctxOf } from './lib/economy.ts';
import { field, frame, put, setCell, withEconomy, BLD, GRASS, type Field } from './lib/move.ts';

const T = (n: string) => BUILDING_TYPES.indexOf(n);
const prov = (f: Field) => f.s.save.game.realm.provinces.items[f.province];
function building(f: Field, workers: number[], type = T('Hut'), x = 20, y = 20): Building {
  const b = { type, index: 900, tribe: 0, x, y, w: 1, h: 1, stage: 2, unkC: 0, unk19: 0, stock: [0, 0, 0, 0, 0, 0, 0], needLeft: [0, 0, 0, 0, 0, 0, 0],
    assignedMen: new Array(42).fill(0), capacity: 0, constructTicksLeft: 0, constructResource: 7, menInside: workers.filter(i => i).length,
    workers, underConstruction: 0, unkB9: 0 } as unknown as Building; // число: поля постройки, номер 900
  prov(f).buildings.push(b);
  setCell(f, x, y, BLD);
  return b;
}
/** Трое в постройке: слоты [a, b, c]. */
function three(f: Field): { b: Building; men: Man[] } {
  const men = [put(f, 'Slave', 10, 10), put(f, 'Slave', 12, 10), put(f, 'Slave', 14, 10)]; // число: клетки
  const b = building(f, men.map(m => m.index));
  for (const m of men) m.building = b.index;
  return { b, men };
}
const cOf = (f: Field) => { const g = gridFor(f.s, f.province, f.world.terrain)!; return moveCtx(f.s, f.province, g, { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} } as never); };

describe('п. 16: выход оставляет дыру — на каждом месте выхода', () => {
  it('экономика, закрытая провинция (leaveBuildingClosed, vslot36 вне реального режима)', () => {
    const f = field(); const { b, men } = three(f);
    leaveBuildingClosed(prov(f), men[0]);
    expect([b.workers, b.menInside]).toEqual([[0, men[1].index, men[2].index], 2]);
  });
  it('бой: выход по приказу (orders.ts leaveBuilding)', () => {
    const f = field(); const { b, men } = three(f);
    leaveBuilding(cOf(f), men[1]);
    expect(b.workers).toEqual([men[0].index, 0, men[2].index]);
  });
  it('боевой ИИ: BattleOps.leaveBuilding', () => {
    const f = field(); const { b, men } = three(f);
    battleOps(f.s, f.province, { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} } as never)!.leaveBuilding(men[0]);
    expect(b.workers).toEqual([0, men[1].index, men[2].index]);
  });
  it('выход из провинции: «выйти» внутри (ChangeToEmuMode → vslot36)', () => {
    const f = field(); const { b, men } = three(f);
    cOf(f); liveOf(men[0]).mv.userCmd = { cmd: CMD.leave, flag: true };
    emuModeAll(f.s, f.province, { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} } as never);
    expect(b.workers).toEqual([0, men[1].index, men[2].index]);
  });
});

describe('п. 16: расстановка при входе (FUN_081ca040) без шва экономики — выселенный оставляет дыру', () => {
  it('работники этой постройки остаются на своих слотах, чужой выселен — его слот пуст', () => {
    const f = field(); const { b, men } = three(f);
    men[0].workBuilding = 0; men[1].workBuilding = b.index; men[2].workBuilding = b.index;
    placeVoidMen(f.s.save, f.province, f.t);
    expect(b.workers).toEqual([0, men[1].index, men[2].index]);
  });
});

describe('п. 16: вход — в первую дыру — на каждом месте входа', () => {
  it('экономика: Man_InitInBuilding (putInBuilding)', () => {
    const f = field(); const { b, men } = three(f);
    b.workers = [0, men[1].index, men[2].index];
    const x = put(f, 'Slave', 16, 10); // число: клетка
    putInBuilding(b, x);
    expect(b.workers).toEqual([x.index, men[1].index, men[2].index]);
  });
  it('бой без шва экономики: vslot35 (move.ts enterBuilding)', () => {
    const f = field(); const { b, men } = three(f);
    b.workers = [men[0].index, 0, men[2].index];
    const x = put(f, 'Swordsman', 16, 10); // число: клетка
    expect(enterBuilding(cOf(f), x, b)).toBe(true);
    expect(b.workers).toEqual([men[0].index, x.index, men[2].index]);
  });
});

describe('п. 16: «сколько внутри» — по занятым слотам', () => {
  it('ядро, звук, панель постройки', () => {
    const b = { workers: [0, 5, 0, 7] }; // число: двое
    expect([insideCountOf(b), soundInside(b as never), panelInside(b as never)]).toEqual([2, 2, 2]);
  });
  it('warning_manytobld (FUN_081c0d60): мест — по занятым', () => {
    const f = field();
    const room = roomOf(T('Hut'), f.params);
    const inside = put(f, 'Slave', 10, 10);
    const b = building(f, [0, inside.index]); // число: внутри один, слот 0 — дыра
    inside.building = b.index;
    const sent = Array.from({ length: room - 1 }, (_, k) => put(f, 'Swordsman', 10 + 2 * k, 14)); // число: клетки
    expect(tooManyToBuilding(prov(f), b, sent, f.params)).toBe(false); // 1 + (room − 1) = room
    expect(tooManyToBuilding(prov(f), b, [...sent, put(f, 'Swordsman', 50, 50)], f.params)).toBe(true); // число: клетка
  });
});

describe('п. 16: магия — выход и смерть в постройке оставляют дыру', () => {
  it('magic leaveBuilding (vslot36 вне реального режима) и dieInBuilding', () => {
    const f = field(); const { b, men } = three(f);
    magicLeave(b, men[0]);
    expect(b.workers).toEqual([0, men[1].index, men[2].index]);
    dieInBuilding(prov(f), b, men[1]);
    expect(b.workers).toEqual([0, 0, men[2].index]);
  });
  it('экономика, открытая провинция: leaveBuildingOpen', () => {
    const f = withEconomy(field()); const { b, men } = three(f);
    const ctx = { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} } as never;
    expect(leaveBuildingOpen(f.s, f.province, prov(f), men[0], ctx)).toBe(true);
    expect(b.workers).toEqual([0, men[1].index, men[2].index]);
  });
  it('выход из провинции без шва экономики: вход в постройку цели (enterEmu) — в первую дыру', () => {
    const f = field(); const { b, men } = three(f);
    b.workers = [men[0].index, 0, men[2].index]; men[1].building = 0;
    const x = put(f, 'Swordsman', 46, 34); // число: у следа (клетка карты 15, 12)
    b.x = 15; b.y = 10; setCell(f, 15, 10, BLD);
    cOf(f);
    const rt = liveOf(x).rt, mv = liveOf(x).mv;
    rt.mode = MODE.toBuilding; rt.status = STATUS.walkBld; mv.destBuilding = b.index;
    emuModeAll(f.s, f.province, { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} } as never);
    expect(b.workers).toEqual([men[0].index, x.index, men[2].index]);
  });
});

describe('п. 13: шов animLength, приказ заново, «стоп», TryStep в след цели, вход шагом, подклетка', () => {
  it('animLength — длина анимации касты по doing (стояние раба — 21, ходьба — 7)', () => {
    const f = field(); const m = put(f, 'Slave', 10, 10);
    expect([animLength(m, 0), animLength(m, 1)]).toEqual([animOf(m, 0)!.n, animOf(m, 1)!.n]);
    expect(animLength(m, 0)).toBe(21); // число: строк .idx стояния раба (shape 0)
  });
  it('ворота: конец анимации стояния открывает логику; SetDoing(0) сбрасывает кадр (кончилась / длина сменилась)', () => {
    const f = withEconomy(field());
    const ms = Array.from({ length: 4 }, (_, k) => put(f, 'Slave', 10 + 2 * k, 10)); // число: четверо подряд
    const m = ms.find(x => (x.index & 3) === 0)!; // число: номер ≡ 0 (mod 4) — по маске ворота в кадре 4
    m.workBuilding = 0;
    let len = 3; // число: длина стояния — 3 кадра
    const ctx = { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {}, animLength: () => len } as never;
    const eco = originalEconomy();
    const seq: number[] = [];
    for (let k = 0; k < 6; k++) { eco.provinceFrame!(f.s, f.province, ctx); seq.push(m.work!.frame); } // число: кадры
    expect(seq).toEqual([1, 2, 0, 1, 2, 0]); // число: кадр 3 — конец анимации → логика → SetDoing(0) — кадр 0
    len = 5; // число: длина сменилась (другая картинка груза)
    eco.provinceFrame!(f.s, f.province, ctx); // кадр 1: по маске (номер + 1) & 3 ≠ 0 — логики нет
    eco.provinceFrame!(f.s, f.province, ctx); // кадр 2
    eco.provinceFrame!(f.s, f.province, ctx); // кадр 3 ≥ 3 (старая длина): логика, длина 5 ≠ 3 — сброс
    expect([m.work!.frame, m.work!.end]).toEqual([0, 5]); // число: кадр, длина
  });
  it('SetDoing(0): длина стояния сменилась до конца анимации — кадр сбрасывается', () => {
    const f = withEconomy(field());
    const ms = Array.from({ length: 4 }, (_, k) => put(f, 'Slave', 10 + 2 * k, 10)); // число: четверо подряд
    const m = ms.find(x => (x.index & 3) === 0)!; // число: по маске ворота в кадре 4
    m.workBuilding = 0;
    let len = 21; // число: длина стояния раба
    const ctx = { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {}, animLength: () => len } as never;
    const eco = originalEconomy();
    for (let k = 0; k < 3; k++) eco.provinceFrame!(f.s, f.province, ctx); // число: кадры 1…3 — логики нет
    len = 8; // число: другая картинка груза — другая длина
    eco.provinceFrame!(f.s, f.province, ctx); // кадр 4: (номер + 4) & 3 = 0 — логика; 4 < 21, но длина сменилась
    expect([m.work!.frame, m.work!.end]).toEqual([0, 8]); // число: кадр, длина
  });
  it('«стоп» (Man_CmdStop, «+»): открывает ворота один раз; команда — только новому назначенному', () => {
    const f = withEconomy(field());
    const m = put(f, 'Slave', 10, 10); m.workBuilding = 0;
    const ctx = { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} } as never;
    stopOrder(m);
    originalEconomy().provinceFrame!(f.s, f.province, ctx);
    expect(m.work!.stop).toBe(false);
    const s = withEconomy(field());
    const hut = building(s, [], T('Hut'));
    const [a, c] = [put(s, 'Slave', 10, 10), put(s, 'Slave', 12, 10)]; // число: клетки
    a.workBuilding = 0; c.workBuilding = 0;
    const sctx = { ...ctxOf(s.s, s.params), terrain: s.world.terrain, dispatch: () => {} } as never;
    economyCommand(s.s, { type: 'assignWorkers', tribe: 0, province: s.province, building: hut.index, caste: 25, count: 1 } as never, sctx); // число: Slave
    const first = [a, c].find(x => x.workBuilding === hut.index)!;
    economyCommand(s.s, { type: 'assignWorkers', tribe: 0, province: s.province, building: hut.index, caste: 25, count: 2, stop: true } as never, sctx); // число: Slave
    const second = [a, c].find(x => x !== first)!;
    expect([first.work?.stop ?? false, second.work?.stop]).toEqual([false, true]);
  });
  it('приказ заново: Man_GoToWork экономики (наместник) и та же цель — путь запрашивается снова (status 3)', () => {
    const f = withEconomy(field(60, 60)); // число: клеток карты
    const hut = building(f, [], T('Hut'), 40, 20);
    const m = put(f, 'Woodc', 30, 60); m.workBuilding = hut.index; // число: далеко от хижины
    for (let k = 0; k < 12 && liveOf(m).rt.status !== STATUS.walkBld; k++) frame(f); // число: кадры
    expect([liveOf(m).rt.mode, liveOf(m).rt.status]).toEqual([MODE.toBuilding, STATUS.walkBld]);
    ecoGoToWork(f.s, f.province, m);
    let st3 = false;
    for (let k = 0; k < 8 && !st3; k++) { frame(f); st3 = liveOf(m).rt.status === STATUS.needRouteBld; } // число: кадры (ворота ≤ 4)
    expect(st3).toBe(true); // до этапа 50 — путь прежний, status 2
    const p2 = withEconomy(field(60, 60)); // число: клеток карты
    const w = put(p2, 'Woodc', 30, 60); w.workBuilding = 0; // число: клетка
    sendToCell(p2.s, p2.province, w, { x: 30, y: 80 }); // число: клетка цели
    for (let k = 0; k < 12 && liveOf(w).rt.status !== STATUS.walk; k++) frame(p2); // число: кадры
    sendToCell(p2.s, p2.province, w, { x: 30, y: 80 }); // та же клетка — снова приказ (FUN_080a85d0)
    frame(p2);
    expect(liveOf(w).rt.status).toBe(STATUS.needRoute);
  });
  function atFootprint(passable: boolean) {
    const f = withEconomy(field());
    const b = building(f, [], T('Hut'), 15, 10);
    if (passable) setCell(f, 15, 10, GRASS);
    const C = mapCellCenter(15, 10); // число: клетка карты хижины
    const m = put(f, 'Woodc', C.x, C.y + 4, 0, 0); // число: на 2 шага ниже, лицом вверх (dir 0)
    const g = gridFor(f.s, f.province, f.world.terrain)!; void g;
    const ctx = { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} } as never;
    const lv = liveOf(m);
    lv.rt.mode = MODE.toBuilding; lv.rt.status = STATUS.walkBld; lv.mv.destBuilding = b.index; lv.mv.goalKey = `b${b.index}`;
    lv.mv.route = [0 ^ 4]; lv.mv.routeLen = 1; lv.mv.routePos = 0; lv.mv.rsDir = 8; lv.mv.blockWait = 5; // число: шаг dir 0 (путь хранит dir ^ 4), упор 5
    return { f, b, m, ctx, lv };
  }
  it('TryStep в след цели: вошёл — шаг (упор 0); свободная клетка следа — не касание', () => {
    const a = atFootprint(false);
    let called = 0;
    expect(stepToward(a.f.s, a.f.province, a.m, { building: a.b.index }, a.ctx, () => { called++; return true; })).toBe(STEP_WAIT);
    expect([called, a.lv.mv.blockWait]).toEqual([1, 0]); // число: arrive один раз; TryStep 1 — unk_164 := 0
    const p = atFootprint(true);
    called = 0;
    expect(stepToward(p.f.s, p.f.province, p.m, { building: p.b.index }, p.ctx, () => { called++; return true; })).toBe(0); // число: шаг dir 0
    expect(called).toBe(0);
  });
  it('вход экономики — шаг: внутри доигрывает анимацию ходьбы (doing 1), потом стоит; без модуля боя — так же', () => {
    for (const greedy of [false, true]) {
      const f = withEconomy(field());
      if (greedy) f.mods = resolveModules({ economy: 'original' }, { economy: { original: originalEconomy } });
      const b = building(f, [], T('Hut'), 15, 10);
      const C = mapCellCenter(15, 10); // число: клетка карты хижины
      const m = put(f, 'Woodc', C.x, C.y + 4, 0, 0); m.workBuilding = b.index; // число: у следа, лицом к нему
      let k = 0;
      for (; k < 40 && !m.building; k++) frame(f); // число: кадры
      expect(m.building, `greedy ${greedy}`).toBe(b.index);
      expect(m.doing).toBe(1); // TryStep 1 → SetDoing(1): анимация ходьбы внутри (до этапа 50 — 0)
      for (k = 0; k < 20 && m.doing === 1; k++) frame(f); // число: кадры
      expect(m.doing).toBe(0); // скорость посчитана — анимация кончилась
    }
  });
  it('шаг экономики — подклетка +0xf8 по новой клетке (cProvince::Step)', () => {
    const f = withEconomy(field(60, 60)); // число: клеток карты
    const b = building(f, [], T('Hut'), 40, 20);
    const m = put(f, 'Woodc', 31, 61); m.workBuilding = b.index; m.unkF8 = 0; // число: клетка
    const x0 = m.x, y0 = m.y;
    for (let k = 0; k < 20 && m.x === x0 && m.y === y0; k++) frame(f); // число: кадры
    expect(m.x !== x0 || m.y !== y0).toBe(true);
    expect(m.unkF8 & 0xf).toBe(subcellBits(m.x, m.y)); // число: младшие 4 бита — подклетка
  });
});
