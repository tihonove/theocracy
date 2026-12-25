// Этап 101, замечание 61: «лучники подобрали артефакты после боя и не могут их скинуть». Причина — у команды dropItem (кнопка
// предмета панели одного, cVOMagicItemPanel::Notify 0x80d3030, сообщения 0xeb / 0xec) не было исполнителя в ядре: команда
// уходила в unhandled, предмет оставался. У оригинала Notify зовёт FUN_080a83b0(человек, слот) сразу: предмет снят (прибавки
// прочь), убран из слота (второй сдвигается в первый), на карте рядом — cMitemObj (каста 5, племя 9) с ним 📖
// (stages/101-artifact-drop/out/research.md). Исполнитель — combat/orders.ts → combat/drop.ts dropItem.
// Поле — tests/lib/move.ts (новая партия, своя провинция открыта), параметры — selap.txt игры.
import { describe, expect, it } from 'vitest';
import { loadGame, saveGame, type Command, type Man } from '../src/core/index.ts';
import { gridFor, manDie, moveCtx } from '../src/combat/index.ts';
import { field, frame, put, type Field } from './lib/move.ts';
import { ctxOf } from './lib/economy.ts';

const AXE = 15, SNAKE_BOW = 34, SHIELD = 9; // число: Axe of Nature, Snake Bow, Immortal Shield (типы предметов)
const ITEMS_TRIBE = 9, CASTE_MITEM = 5, GHOST = 10; // число: племя и каста cMitemObj, doing призрака
const prov = (f: Field) => f.s.save.game.realm.provinces.items[f.province]!;
const cOf = (f: Field) => moveCtx(f.s, f.province, gridFor(f.s, f.province, f.world.terrain)!, { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} });
const onGround = (f: Field) => (prov(f).men[ITEMS_TRIBE]?.singles ?? []).filter(o => o.caste === CASTE_MITEM && o.doing !== GHOST && o.mitem?.item);
const drop = (f: Field, m: Man, slot: number, tribe = 0): Command => ({ type: 'dropItem', tribe, province: f.province, man: m.index, slot });
const unhandled = (f: Field) => f.events.filter(e => e.type === 'unhandled').map(e => (e as unknown as { reason: string }).reason);

/** Бой: враг с предметами убит — предметы на земле (fight.ts manDie → dropItems). */
function loot(f: Field, types: number[], x: number, y: number): Man[] {
  const foe = put(f, 'Swordsman', x, y, 1);
  foe.items = types.map(type => ({ type, flag: 0, handle: 0 })); // ненадетый — владелец 0 (cMagicItem::vslot2) ✅ e101
  foe.cur[0] = 0; manDie(cOf(f), foe);
  return types.map(t => onGround(f).find(o => o.mitem!.item!.type === t)!);
}
/** Подобрать (правый щелчок по cMitemObj — manPickUp) и дождаться. */
function pick(f: Field, m: Man, o: Man): void {
  const n = m.items.length;
  frame(f, [{ type: 'manPickUp', tribe: 0, province: f.province, men: [m.index], item: o.index }]);
  for (let i = 0; i < 400 && m.items.length === n; i++) frame(f); // число: кадров на подход
  expect(m.items.length).toBe(n + 1);
}

describe('замечание 61: бросить подобранный после боя предмет (dropItem → FUN_080a83b0)', () => {
  it('лучник подобрал лук (надет) и топор (несёт ненадетым) — оба бросаются кнопками панели; прибавки прочь, предметы снова на земле', () => {
    const f = field();
    const [bow, axe] = loot(f, [SNAKE_BOW, AXE], 40, 40);
    const ar = put(f, 'Archer', 50, 46, 0);
    const bonus0 = [...ar.bonus], max0 = [...ar.max];
    pick(f, ar, bow!); pick(f, ar, axe!);
    expect(ar.items.map(i => [i.type, i.flag])).toEqual([[SNAKE_BOW, 1], [AXE, 0]]); // топор лучнику — «notallowed»
    expect(ar.items.map(i => i.handle)).toEqual([ar.index, 0]); // владелец (cMagicItem +0) — у надетого номер человека ✅ e101
    expect(onGround(f)).toEqual([]);
    frame(f, [drop(f, ar, 0)]); // слот 0 — лук: снят, второй сдвинулся в слот 0
    expect(ar.items.map(i => i.type)).toEqual([AXE]);
    frame(f, [drop(f, ar, 0)]);
    expect(ar.items).toEqual([]);
    expect([ar.bonus, ar.max]).toEqual([bonus0, max0]);
    expect(onGround(f).map(o => [o.mitem!.item!.type, o.mitem!.item!.flag]).sort()).toEqual([[AXE, 0], [SNAKE_BOW, 0]]);
    expect(onGround(f).map(o => o.mitem!.item!.handle)).toEqual([0, 0]); // снятый — владелец 0 (cMagicItem::vslot2) ✅ e101
    expect(f.events.filter(e => e.type === 'itemDropped').length).toBe(2);
    expect(unhandled(f)).toEqual([]);
  });

  it('мечник: надетый топор (ATT, HP) бросается слотом 1, слот 0 остаётся; брошенное снова подбирается', () => {
    const f = field();
    const [shield, axe] = loot(f, [SHIELD, AXE], 40, 40);
    const sw = put(f, 'Swordsman', 50, 46, 0);
    pick(f, sw, shield!); pick(f, sw, axe!);
    const withAxe = [...sw.bonus];
    frame(f, [drop(f, sw, 1)]);
    expect(sw.items.map(i => [i.type, i.flag])).toEqual([[SHIELD, 1]]);
    expect(sw.bonus[2]! - withAxe[2]!).toBe(-f.params.AN_ATT); // число: ATT
    const o = onGround(f).find(x => x.mitem!.item!.type === AXE)!;
    pick(f, sw, o);
    expect(sw.items.map(i => [i.type, i.flag])).toEqual([[SHIELD, 1], [AXE, 1]]);
    expect(sw.bonus).toEqual(withAxe);
  });

  it('после сохранения и загрузки .tsg — тоже бросается', () => {
    const f = field();
    const [bow] = loot(f, [SNAKE_BOW], 40, 40);
    const ar = put(f, 'Archer', 50, 46, 0);
    pick(f, ar, bow!);
    const screen = f.s.screen;
    f.s = loadGame(saveGame(f.s));
    f.s.screen = screen; // сохранение — Realm; открыть провинцию снова — не предмет теста (поле tests/lib/move.ts без входа)
    const ar2 = prov(f).men[0]!.singles.find(m => m.index === ar.index)!;
    expect(ar2.items.map(i => i.type)).toEqual([SNAKE_BOW]);
    frame(f, [drop(f, ar2, 0)]);
    expect([ar2.items, unhandled(f)]).toEqual([[], []]);
    expect(onGround(f).map(o => o.mitem!.item!.type)).toEqual([SNAKE_BOW]);
  });

  it('пустой слот, чужой, призрак, номер не тот, провинция не открыта — ничего (unhandled с причиной)', () => {
    const f = field();
    const ar = put(f, 'Archer', 50, 46, 0);
    ar.items = [{ type: SNAKE_BOW, flag: 0, handle: 1 }];
    const foe = put(f, 'Archer', 60, 46, 1);
    foe.items = [{ type: SNAKE_BOW, flag: 0, handle: 2 }];
    const ghost = put(f, 'Archer', 70, 46, 0);
    ghost.items = [{ type: SNAKE_BOW, flag: 0, handle: 3 }]; ghost.doing = GHOST;
    frame(f, [drop(f, ar, 1)]);
    frame(f, [drop(f, foe, 0)]);
    frame(f, [drop(f, ghost, 0)]);
    frame(f, [{ type: 'dropItem', tribe: 0, province: f.province, man: 9999, slot: 0 }]); // число: номера нет
    frame(f, [{ ...drop(f, ar, 0), province: f.province + 1 } as Command]);
    expect(unhandled(f)).toEqual(['бой: нет предмета в слоте 1', `бой: нет человека ${foe.index}`, `бой: нет человека ${ghost.index}`, 'бой: нет человека 9999', 'бой: провинция не открыта']);
    expect([ar.items.length, foe.items.length, ghost.items.length, onGround(f)]).toEqual([1, 1, 1, []]);
  });

  it('тот же ввод — то же состояние (сохранения байт в байт)', () => {
    const run = () => {
      const f = field();
      const ar = put(f, 'Archer', 50, 46, 0);
      ar.items = [{ type: SNAKE_BOW, flag: 1, handle: 1 }, { type: AXE, flag: 0, handle: 2 }];
      frame(f, [drop(f, ar, 1)]); frame(f); frame(f, [drop(f, ar, 0)]); frame(f);
      return Buffer.from(saveGame(f.s));
    };
    expect(run().equals(run())).toBe(true);
  });
});
