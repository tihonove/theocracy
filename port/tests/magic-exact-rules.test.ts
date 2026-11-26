// Этап 27, критерий 1: правила, найденные строгой сверкой заклинаний с эталоном (tests/magic-exact.test.ts), — юнит-тесты со
// ссылками на код оригинала. Позиция групповых (FUN_08155070) — tests/magic-sun.test.ts «Sun4 … фазы 2/3».
//  • выделение: колдун, выделенный один в своём племени (posFlags +0xf8 бит 0x80, SelectedMen.count == 1), в охране цель сам
//    не ищет — cMan::Process 0x80a4a38…0x80a4a6e → 0x80a519e (✅ записи sun2/sun3/sun5);
//  • Man_BlindWander 0x80a7fa0: ослеплённый (blindTimer ≠ 0) после Man_ProcessUserCommand, если таймер кратен 10 или mode ≠ 0 —
//    MoveTo(x + trunc(5·Rnd − 2), y + trunc(5·Rnd − 2), 1) (✅ запись sun5);
//  • FUN_080a9960 MoveTo: уже идёт (mode 0) в ту же клетку — ничего; иначе путь и цель стёрты, из очереди, findRouteCounter 0.
import { describe, expect, it } from 'vitest';
import { rndScaled, type GameEvent, type Man } from '../src/core/index.ts';
import { MODE, SELECTED, selectedCount } from '../src/combat/index.ts';
import { blindWander, moveTo } from '../src/combat/orders.ts';
import { arena, frame, make, priestAt, put, rig, SUN, type Field } from './lib/magic.ts';
import { vecLen } from '../src/magic/index.ts';

const ofType = <T extends GameEvent['type']>(ev: readonly GameEvent[], t: T) => ev.filter((e): e is Extract<GameEvent, { type: T }> => e.type === t);
function foe(f: Field, x: number, y: number): Man {
  const m = put(f, 'Swordsman', x, y, 1, 6);
  m.magicRes = [33, 33, 33, 33, 33];
  return m;
}
const sel = (f: Field, men: number[]) => frame(f, [{ type: 'manSelect', tribe: 0, province: f.province, men }]);

describe('выделение и охрана колдуна (0x80a4a38: posFlags & 0x80, FUN_081c03d0(SelectedMen, племя) == 1)', () => {
  function guardRun(select: (f: Field, pr: Man, other: Man) => void): number {
    const f = arena(); f.s.save.game.tribes[0].mana = [1000, 1000, 1000, 1000, 1000];
    const pr = priestAt(f, SUN, 60, 60), other = put(f, 'Swordsman', 50, 50, 0);
    const t = foe(f, 64, 60);
    frame(f); t.combat!.rt.stunTimer = 30000;
    select(f, pr, other);
    for (let i = 0; i < 300; i++) frame(f);
    return ofType(f.events, 'spellStarted').length;
  }
  it('manSelect ставит/снимает бит 0x80 (+0xf8) у людей племени; selectedCount — по биту', () => {
    const f = arena();
    const a = put(f, 'Swordsman', 10, 10, 0), b = put(f, 'Swordsman', 12, 10, 0);
    sel(f, [a.index, b.index]);
    expect([a.unkF8 & SELECTED, b.unkF8 & SELECTED, selectedCount(f.s.save.game.realm.provinces.items[f.province], 0)]).toEqual([SELECTED, SELECTED, 2]);
    sel(f, [b.index]);
    expect([a.unkF8 & SELECTED, b.unkF8 & SELECTED]).toEqual([0, SELECTED]);
  });
  it('выделенный один — охраной не колдует; не выделен или выделен не один — колдует', () => {
    expect(guardRun(() => {})).toBeGreaterThan(0);
    expect(guardRun((f, pr) => sel(f, [pr.index]))).toBe(0);
    expect(guardRun((f, pr, o) => sel(f, [pr.index, o.index]))).toBeGreaterThan(0);
  });
  it('смерть снимает выделение (FUN_080974d0 → prov vslot 0xc4)', () => {
    const f = arena();
    const a = put(f, 'Swordsman', 10, 10, 0);
    sel(f, [a.index]);
    rig(f).body.die(a); // Man_Die → FUN_080974d0
    expect(a.unkF8 & SELECTED).toBe(0);
  });
});

describe('Man_BlindWander 0x80a7fa0 и MoveTo FUN_080a9960', () => {
  it('ослеплённый: таймер кратен 10 или mode ≠ 0 — MoveTo(x + trunc(5·Rnd − 2), y + trunc(5·Rnd − 2)), 2 Rnd; иначе ничего', () => {
    const f = arena(), r = rig(f);
    const m = put(f, 'Swordsman', 30, 30, 1);
    frame(f);
    const rt = m.combat!.rt;
    rt.blindTimer = 0; let c0 = r.c.rng.count;
    blindWander(r.c, m);
    expect([r.c.rng.count - c0, rt.mode]).toEqual([0, MODE.rest]); // не ослеплён
    rt.blindTimer = 7; rt.mode = MODE.move; c0 = r.c.rng.count;
    blindWander(r.c, m);
    expect(r.c.rng.count - c0).toBe(0); // в пути (mode 0), таймер не кратен 10 — ничего
    rt.mode = MODE.rest; const copy = { ...r.c.rng };
    blindWander(r.c, m); // mode ≠ 0 — шаг
    const dx = rndScaled(copy, 5, -2), dy = rndScaled(copy, 5, -2);
    expect([r.c.rng.count - c0, rt.mode, rt.status, m.combat!.mv.destX, m.combat!.mv.destY]).toEqual([2, MODE.move, 1, 30 + dx, 30 + dy]);
    rt.blindTimer = 20; rt.mode = MODE.move; c0 = r.c.rng.count;
    blindWander(r.c, m); // кратен 10 — шаг и в пути
    expect(r.c.rng.count - c0).toBe(2);
  });
  it('MoveTo: уже в пути (mode 0) в ту же клетку — ничего; в другую — путь стёрт, из очереди, findRouteCounter 0, status 1', () => {
    const f = arena(), r = rig(f);
    const m = put(f, 'Swordsman', 20, 20, 0);
    frame(f);
    moveTo(r.c, m, 30, 20, true);
    const mv = m.combat!.mv, rt = m.combat!.rt;
    rt.status = 0; mv.findRouteCounter = 7; // как будто путь найден и идёт
    moveTo(r.c, m, 30, 20, true);
    expect([rt.status, mv.findRouteCounter]).toEqual([0, 7]);
    mv.route = [[1, 1]] as never; mv.routeLen = 1;
    moveTo(r.c, m, 10, 20, true);
    expect([rt.mode, rt.status, mv.destX, mv.destY, mv.route, mv.findRouteCounter]).toEqual([MODE.move, 1, 10, 20, null, 0]);
    rt.stunTimer = 5;
    moveTo(r.c, m, 40, 20, true);
    expect(mv.destX).toBe(10); // оглушённому — ничего
  });
});

describe('√ в полёте заклинаний — к нулю (fistpl/fistpll при RC = 11; Ghidra пишет ROUND)', () => {
  it('FUN_08157ee0: ⌊√(dx² + dy²)⌋, 0 → 1', () => {
    expect([vecLen(368, 30), vecLen(3, 4), vecLen(1, 1), vecLen(0, 0)]).toEqual([369, 5, 1, 1]); // √136324 = 369,2; √2 = 1,41
    expect(vecLen(10, 10)).toBe(14); // √200 = 14,14 (к ближайшему тоже 14), √(15² + 15²) = 21,2
    expect(vecLen(2, 3)).toBe(3); // √13 = 3,61 — к ближайшему было бы 4
  });
  it('Spell_SetFlightDistance 0x8157530 (Sun3): жрец (118,240), точка (130,243) — цель 4112/2415 (✅ запись sun3; с округлением было бы 4108)', () => {
    const f = arena(), r = rig(f); f.s.save.game.tribes[0].mana = [1000, 1000, 1000, 1000, 1000];
    const pr = priestAt(f, SUN, 118, 240);
    const sp = make(f, r, pr, 3, { x: 130, y: 243 })!;
    expect([sp.startX, sp.startY, sp.dirX, sp.dirY, sp.targetX, sp.targetY]).toEqual([3792, 2390, 320, 25, 4112, 2415]);
  });
});
