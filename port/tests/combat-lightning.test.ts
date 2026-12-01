// Молния cLightningUFO (этап 23): Spears of Lightning (предмет 27) и телепорт — stages/23-mechanics/out/lightning.md.
// Каждая проверка — со ссылкой на функцию оригинала; числа — из кода (📖) и файла анимации light.sp0 (lightning.gen.ts, ✅ файл).
import { describe, expect, it } from 'vitest';
import { type GameEvent, type MagicItem } from '../src/core/index.ts';
import {
  addLightning, cellPx, equipItem, fighterFor, gridFor, isDragonUfo, isLightningUfo, isMissile, isSpellUfo, itemsDealt, itemWorld,
  launch, lightningStep, LIGHTNING_FILE, LIGHTNING_FRAMES, LIGHTNING_RECTS, liveOf, moveCtx, newLightning, provLive, takeMeleeHit,
  teleportMode, teleportOrder, ufoFrame, ATT, HIT_MELEE, HIT_MISSILE, HIT_SPELL, MODE, type LightningUfo, type MoveCtx, type Ufo,
} from '../src/combat/index.ts';
import { lightningFiles, lightningSprite } from '../src/app/lightning-view.ts';
import { ufoSprites } from '../src/app/magic-view.ts';
import { combatFiles } from '../src/app/combat-view.ts';
import { field, frame, put, type Field } from './lib/move.ts';
import { ctxOf } from './lib/economy.ts';
import { envOf, man, world } from './lib/combat.ts';

const SL = 27; // число: тип предмета Spears of Lightning (cMI_Spears_of_Lightning ctor 0x81fe680: +8 = 0x1b)
const ctx = (f: Field) => ({ ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} });
function cOf(f: Field): MoveCtx {
  const g = gridFor(f.s, f.province, f.world.terrain)!;
  return moveCtx(f.s, f.province, g, ctx(f));
}
const lightnings = (c: MoveCtx): LightningUfo[] => (provLive(c.p).ufos ?? []).filter(isLightningUfo);
/** Дать предмет и надеть (как подобрать: cMagicItem::vslot1). */
function give(c: MoveCtx, m: ReturnType<typeof put>, type: number): MagicItem {
  const it: MagicItem = { type, flag: 0, handle: 0 };
  m.items.push(it);
  equipItem(fighterFor(c, m), it, c.env);
  return it;
}

describe('cLightningUFO: ctor 0x820dd80, vslot2 0x820e260 (кадры — light.sp0 ✅ файл)', () => {
  it('light.sp0: 18 кадров, рамки от точки привязки (FUN_0820e3a0 → @0x865f2c0, +0x38 и +0x40)', () => {
    expect(LIGHTNING_FRAMES).toBe(18); // число: кадров в файле
    expect(LIGHTNING_RECTS[0]).toEqual([-2, -4, 6, 7]); // число: рамка кадра 0
    expect(LIGHTNING_RECTS[7]).toEqual([-35, -30, 71, 60]); // число: самый большой кадр
    expect(LIGHTNING_FILE).toBe('data/spell/light.sp0');
  });
  it('ctor: точка — точка клетки людей (u − v)·16, (u + v)·10, u = ⌊y/2⌋ + x, v = ⌊(y+1)/2⌋ − x − 1; кадр 0', () => {
    const T: [number, number, number, number][] = [ // число: клетка → пиксель (по формуле ctor)
      [10, 20, 336, 190], [10, 21, 320, 200], [0, 0, 16, -10], [0, 1, 0, 0], [53, 141, 1696, 1400], [7, -1, 224, -20],
    ];
    for (const [x, y, px, py] of T) {
      expect(newLightning(x, y), `${x},${y}`).toEqual({ lightning: 0, x: px, y: py });
      expect(cellPx(x, y)).toEqual([px, py]);
    }
  });
  it('vslot2: кадр < 17 → +1 и остаться; кадр 17 → удалить — 18 шагов жизни (кадры 0…17 на виде)', () => {
    const u = newLightning(5, 5); // число: клетка
    const seen: number[] = [];
    let steps = 0;
    for (;;) { seen.push(u.lightning); steps++; if (lightningStep(u)) break; }
    expect(steps).toBe(18); // число: шагов до удаления
    expect(seen).toEqual(Array.from({ length: 18 }, (_, i) => i)); // число: кадры 0…17
    expect(u.lightning).toBe(17); // число: последний кадр — не трогается при удалении
  });
  it('vslot2: сравнение беззнаковое — «отрицательный» кадр (u32 ≥ 2³¹) сразу удаляется', () => {
    expect(lightningStep({ lightning: -1, x: 0, y: 0 })).toBe(true);
  });
  it('виды ufoList различаются: молния — не снаряд, не дракон, не заклинание', () => {
    const u: Ufo = newLightning(1, 1);
    expect([isLightningUfo(u), isMissile(u), isDragonUfo(u), isSpellUfo(u)]).toEqual([true, false, false, false]);
    const arrow = { kind: 0, shooter: 1, target: 2, caste: 6, tx: 0, ty: 0, bx: 0, by: 0, sx: 0, sy: 0, dx: 0, dy: 0, len: 1, done: 0, speed: 1, att: 0, first: false } as Ufo; // число: стрела
    expect([isLightningUfo(arrow), isMissile(arrow)]).toEqual([false, true]);
  });
});

describe('cMI_Spears_of_Lightning::vslot4 0x81fe700 (ModifyDamageDealt): молния в клетке цели, урон тот же', () => {
  it('любой вид удара (0 ближний, 1 снаряд, 2 заклинание): молния в клетке цели (+0xeb/+0xed), d возвращается как был', () => {
    const env = envOf(), o = man(env, 'Spearman'), t = man(env, 'Swordsman', 1);
    t.man.x = 33; t.man.y = 47; // число: клетка цели
    const it: MagicItem = { type: SL, flag: 0, handle: 0 };
    o.man.items.push(it); o.rt.items.push({ counter: 0, toggle: 0 });
    equipItem(o, it, env);
    const at: [number, number][] = [];
    const w = { ...world(), lightning: (x: number, y: number) => { at.push([x, y]); } };
    expect([itemsDealt(o, t, HIT_MELEE, 28, env, w), itemsDealt(o, t, HIT_MISSILE, 41, env, w), itemsDealt(o, t, HIT_SPELL, 7, env, w)]).toEqual([28, 41, 7]); // число: d
    expect(at).toEqual([[33, 47], [33, 47], [33, 47]]); // число: клетка цели ×3
  });
  it('не надет (cMagicItem +2 = 0) — vslot4 не зовётся, молнии нет; без мира — урон тот же, молнии нет', () => {
    const env = envOf(), o = man(env, 'Spearman'), t = man(env, 'Swordsman', 1);
    const at: [number, number][] = [];
    const w = { ...world(), lightning: (x: number, y: number) => { at.push([x, y]); } };
    const it: MagicItem = { type: SL, flag: 0, handle: 0 };
    o.man.items.push(it);
    expect(itemsDealt(o, t, HIT_MELEE, 28, env, w)).toBe(28); // число: d
    expect(at).toEqual([]);
    it.flag = 1;
    expect(itemsDealt(o, t, HIT_MELEE, 28, env)).toBe(28); // число: d
  });
});

describe('кадр боя: молния в ufoList (prov.vslot +0x9c — в хвост)', () => {
  it('Man_TakeMeleeHit 0x8097860: удар владельца — молния в клетке жертвы; урон = удар без предмета с тем же ATT', () => {
    const f = field();
    const a = put(f, 'Spearman', 60, 60, 0), v = put(f, 'Swordsman', 61, 60, 1);
    const c = cOf(f);
    give(c, a, SL);
    const hp0 = v.cur[0];
    takeMeleeHit(c, v, a);
    const d = hp0 - v.cur[0];
    expect(lightnings(c)).toEqual([newLightning(61, 60)]); // число: клетка жертвы
    // тот же удар без предмета, характеристики те же
    const f2 = field();
    const a2 = put(f2, 'Spearman', 60, 60, 0), v2 = put(f2, 'Swordsman', 61, 60, 1);
    const c2 = cOf(f2);
    Object.assign(a2, { cur: [...a.cur], max: [...a.max], bonus: [...a.bonus] }); // те же характеристики, предмета нет
    expect(a2.cur[ATT]).toBe(a.cur[ATT]);
    takeMeleeHit(c2, v2, a2);
    expect(v2.max[0] - v2.cur[0]).toBe(d);
    expect(lightnings(c2)).toEqual([]);
  });
  it('бросок (ctor cMissile 0x814c190): vslot4 при ВЫЛЕТЕ — молния в клетке цели в ufoList ДО копья; снимок ATT тот же', () => {
    const f = field();
    const a = put(f, 'Spearman', 50, 60, 0), t = put(f, 'Swordsman', 55, 60, 1);
    const c = cOf(f);
    give(c, a, SL);
    launch(c, a, t);
    const list = provLive(c.p).ufos!;
    expect(list.map(u => (isLightningUfo(u) ? 'L' : isMissile(u) ? 'M' : '?'))).toEqual(['L', 'M']);
    expect(list[0]).toEqual(newLightning(55, 60)); // число: клетка цели при вылете
    const m = list[1];
    expect(isMissile(m) && m.att).toBe(a.cur[ATT]); // предмет не меняет снимок ATT (+0x49)
  });
  it('шаг 11: молния шагает в своём порядке среди снарядов и удаляется на 18-м шаге', () => {
    const f = field();
    const c = cOf(f);
    addLightning(c, 3, 4); // число: клетка
    for (let i = 1; i < LIGHTNING_FRAMES; i++) { ufoFrame(c); expect(lightnings(c).map(u => u.lightning)).toEqual([i]); }
    ufoFrame(c);
    expect(lightnings(c)).toEqual([]);
  });
  it('мир предметов кадра (itemWorld) кладёт молнию в ufoList провинции', () => {
    const f = field();
    const c = cOf(f);
    itemWorld(c).lightning!(7, 9); // число: клетка
    expect(provLive(c.p).ufos).toEqual([newLightning(7, 9)]);
  });
  it('бой в кадрах: копейщик с Spears of Lightning — та же последовательность ударов и ГСЧ, что без предмета с тем же ATT; молния на каждый удар', () => {
    const run = (item: boolean) => {
      const f = field();
      const a = put(f, 'Spearman', 60, 60, 0), v = put(f, 'Swordsman', 64, 60, 1);
      const c = cOf(f);
      give(c, a, SL);
      if (!item) a.items.length = 0; // характеристики с предметом, сам предмет снят без Unequip — ATT тот же, vslot4 нет
      let born = 0;
      for (let i = 0; i < 400 && v.cur[0] > 0; i++) { // число: предел кадров
        frame(f);
        const ls = (f.s.save.game.realm.provinces.items[f.province].combat?.ufos ?? []).filter(isLightningUfo);
        born += ls.filter(u => u.lightning === 1).length; // число: родилась в шаге 9 этого кадра и шагнула в шаге 11
      }
      const hits = f.events.filter((e): e is Extract<GameEvent, { type: 'manHit' }> => e.type === 'manHit').map(e => [e.attacker === a.index ? 'a' : 'v', e.kind, e.damage]);
      const dropped = f.events.filter(e => e.type === 'itemDropped').length;
      return { hits, rng: f.s.rng.main.count, born, v, dropped, left: f.events.some(e => e.type === 'leftProvince') };
    };
    const w = run(true), wo = run(false);
    expect(w.hits).toEqual(wo.hits);
    // Бой кончается капитуляцией и выходом из провинции (FUN_081c9da0). Поле 40 × 40 клеток карты: рамка «малой карты»
    // ReplaceToSmallMap FUN_081c98d0 ([0x14, W − 0x14) × [0x28, H − 0x28)) пуста — оба «Couldn't find place … he's dead»
    // (Man_Die), и у копейщика падает предмет: cMitemObj — 2 Rnd (✅ rndshim этапа 17, находка 1: «4 = 2 предмета × 2»).
    // Этап 39: до правки выхода никто не умирал, и ГСЧ сходился «в лоб». Молния ГСЧ не тратит — разница ровно в падении предмета.
    expect([w.left, wo.left, w.v.cur[0], wo.v.cur[0]]).toEqual([true, true, 0, 0]);
    expect([w.dropped, wo.dropped]).toEqual([1, 0]); // число: один предмет у копейщика, без предмета — нечему падать
    expect(w.rng).toBe(wo.rng + 2 * w.dropped); // число: 2 Rnd на cMitemObj (направление ⌊8·Rnd⌋, сытость)
    const own = w.hits.filter(h => h[0] === 'a').length;
    expect(own).toBeGreaterThan(0);
    expect(w.born).toBeGreaterThanOrEqual(own); // молния на каждый свой удар (бросок — при вылете, долетел ли — неважно)
    expect(wo.born).toBe(0);
  });
});

describe('телепорт (FUN_080a9bb0, cMan::Process mode 9): молния на старой и на новой клетке', () => {
  it('приказ — молния в клетке человека; перенос удался — ещё одна в новой клетке', () => {
    const f = field();
    const m = put(f, 'Swordsman', 20, 20, 0);
    const c = cOf(f);
    teleportOrder(c, m, 40, 40); // число: цель
    expect(liveOf(m).rt.mode).toBe(MODE.teleport);
    expect(lightnings(c)).toEqual([newLightning(20, 20)]); // число: старая клетка
    teleportMode(c, m);
    expect([m.x, m.y]).not.toEqual([20, 20]);
    expect(lightnings(c)).toEqual([newLightning(20, 20), newLightning(m.x, m.y)]); // число: старая клетка
  });
  it('места нет («Teleport is unsuccessful») — второй молнии нет', () => {
    const f = field();
    const m = put(f, 'Swordsman', 20, 20, 0);
    const c = cOf(f);
    teleportOrder(c, m, -500, -500); // число: вне карты
    teleportMode(c, m);
    expect([m.x, m.y]).toEqual([20, 20]); // число: остался
    expect(lightnings(c)).toHaveLength(1);
  });
});

describe('вид (cLightningUFO::vslot3 0x820de60)', () => {
  it('спрайт: кадр +0xc light.sp0 в точке +0x10/+0x14; в ufoSprites — в порядке ufoList; файл — в файлах боя', () => {
    const u = newLightning(10, 20); // число: клетка
    u.lightning = 7; // число: кадр
    expect(lightningSprite(u)).toEqual({ file: 'data/spell/light.sp0', frame: 7, x: 336, y: 190, mode: 'add' }); // число: cellPx(10, 20)
    const f = field();
    const p = f.s.save.game.realm.provinces.items[f.province];
    p.combat = { queue: [], ufos: [u] };
    expect(ufoSprites(p).filter(s => s.file === LIGHTNING_FILE)).toEqual([lightningSprite(u)]);
    expect(lightningFiles()).toEqual([LIGHTNING_FILE]);
    expect(combatFiles(p)).toContain(LIGHTNING_FILE);
  });
});
