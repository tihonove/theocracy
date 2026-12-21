// Этап 85, замечание 56, часть 3: снять / надеть предмет щелчком по слоту окна Character Info — команда ядра itemToggle, исполнитель —
// модуль боя (combat/pickup.ts toggleItem, equipSlot; диспетчер — combat/orders.ts). Источник — cVOCharPanel::Notify 0x80cb0d0
// (сообщение 3: надет — item vtable +0x10; не надет — FUN_080a81f0) 📖 ✅ K07 (маска снята: Defense 71 → 56), K10 (надета снова),
// K12 (щит снят), K17 («another magic item of this type»), H2 (копьё мечнику-герою — «cannot use»); stages/85-char-info/out/research.md §3.
// Поле — tests/lib/move.ts (новая партия, своя провинция открыта, людей нет), параметры — selap.txt игры.
import { describe, expect, it } from 'vitest';
import { CASTES, saveGame, type Command, type Man } from '../src/core/index.ts';
import { field, frame, put, type Field } from './lib/move.ts';

const SW_HERO = CASTES[0x21]!, SP_HERO = CASTES[0x22]!; // число: касты Swordsman_Hero, Spearman_Hero
const MDL = 5, MP = 6, SI = 9, SPEAR = 27; // число: предметы Desert Lion Mask, Mask of Protection, Immortal Shield, копьё (сеансы B, C)
const HP = 0, DEF = 3; // число: индексы характеристик
const toggle = (f: Field, m: Man, slot: number, tribe = 0): Command => ({ type: 'itemToggle', tribe, province: f.province, man: m.index, slot });
const hero = (f: Field, caste: string, items: number[], tribe = 0): Man => {
  const m = put(f, caste, 20, 20, tribe); // число: клетка людей посреди поля
  m.items = items.map(type => ({ type, flag: 0, handle: 0 }));
  return m;
};
const unhandled = (f: Field) => f.events.filter(e => e.type === 'unhandled').map(e => (e as unknown as { reason: string }).reason);
const warnings = (f: Field) => f.events.filter(e => e.type === 'itemWarning').map(e => (e as unknown as { warning: string }).warning);

describe('itemToggle: щелчок по слоту окна Character Info (cVOCharPanel::Notify 0x80cb0d0, сообщение 3)', () => {
  it('не надет — надеть (прибавки класса: маска DEF + MDL_DEF); надет — снять (прибавки прочь); числа меняются сразу в этом такте', () => {
    const f = field();
    const m = hero(f, SW_HERO, [MDL, SI]);
    const def0 = m.max[DEF], bonus0 = [...m.bonus];
    frame(f, [toggle(f, m, 0)]);
    expect(m.items.map(i => i.flag)).toEqual([1, 0]);
    expect(m.bonus[DEF]).toBe(bonus0[DEF]! + f.params.MDL_DEF);
    expect(m.max[DEF]).toBe(def0 + f.params.MDL_DEF); // ✅ K02/K07: 71 = 56 + MDL_DEF 15
    frame(f, [toggle(f, m, 0)]);
    expect(m.items.map(i => i.flag)).toEqual([0, 0]);
    expect([m.bonus, m.max[DEF]]).toEqual([bonus0, def0]);
    frame(f, [toggle(f, m, 1)]); // щит: HP + SI_HP (предел HP касты)
    expect(m.items.map(i => i.flag)).toEqual([0, 1]);
    expect(m.bonus[HP]).toBe(bonus0[HP]! + f.params.SI_HP);
    expect([unhandled(f), warnings(f)]).toEqual([[], []]);
  });

  it('класс не по касте — «notallowed», не надет, прибавок нет (✅ H2: копьё герою-мечнику)', () => {
    const f = field();
    const m = hero(f, SW_HERO, [SPEAR]);
    const before = JSON.stringify([m.bonus, m.cur, m.max]);
    frame(f, [toggle(f, m, 0)]);
    expect(warnings(f)).toEqual(['notAllowed']);
    expect(m.items[0]!.flag).toBe(0);
    expect(JSON.stringify([m.bonus, m.cur, m.max])).toBe(before);
  });

  it('надет другой предмет того же класса — «mitemonetype», не надет (✅ K17: вторая маска героя 2)', () => {
    const f = field();
    const m = hero(f, SP_HERO, [MDL, MP]);
    frame(f, [toggle(f, m, 0)]);
    const bonus = [...m.bonus];
    frame(f, [toggle(f, m, 1)]);
    expect(warnings(f)).toEqual(['oneType']);
    expect(m.items.map(i => i.flag)).toEqual([1, 0]);
    expect(m.bonus).toEqual(bonus);
    frame(f, [toggle(f, m, 0), toggle(f, m, 1)]); // маску сняли — вторую можно
    expect(m.items.map(i => i.flag)).toEqual([0, 1]);
  });

  it('предупреждение — только игроку (cWarningMsg): у чужого племени молча', () => {
    const f = field();
    const m = hero(f, SW_HERO, [SPEAR], 1);
    frame(f, [toggle(f, m, 0, 1)]);
    expect([warnings(f), m.items[0]!.flag]).toEqual([[], 0]);
  });

  it('пустой слот, чужой номер, призрак, провинция не открыта — ничего не меняется (unhandled с причиной)', () => {
    const f = field();
    const m = hero(f, SW_HERO, [MDL]);
    const foe = hero(f, SW_HERO, [MDL], 1);
    frame(f, [toggle(f, m, 1)]); // слота 1 нет (Notify: слот 1 — при itemCount ≥ 2)
    frame(f, [toggle(f, foe, 0)]); // человек чужого племени по номеру своего — не найден
    frame(f, [{ type: 'itemToggle', tribe: 0, province: f.province, man: 9999, slot: 0 }]); // число: номера нет
    const ghost = hero(f, SW_HERO, [MDL]);
    ghost.doing = 10; // число: призрак (cVOCharPanel::Process — окно закрыто)
    frame(f, [toggle(f, ghost, 0)]);
    frame(f, [{ ...toggle(f, m, 0), province: f.province + 1 } as Command]);
    expect(unhandled(f)).toEqual([
      'бой: нет предмета в слоте 1', `бой: нет человека ${foe.index}`, 'бой: нет человека 9999', `бой: нет человека ${ghost.index}`, 'бой: провинция не открыта']);
    expect([m.items[0]!.flag, foe.items[0]!.flag, ghost.items[0]!.flag]).toEqual([0, 0, 0]);
  });

  it('тот же ввод — то же состояние: две партии, одни команды — сохранения байт в байт; без щелчков — как без окна', () => {
    const run = (cmds: (f: Field, m: Man) => Command[][]) => {
      const f = field();
      const m = hero(f, SW_HERO, [MDL, SI]);
      for (const c of cmds(f, m)) frame(f, c);
      return Buffer.from(saveGame(f.s));
    };
    const clicks = (f: Field, m: Man) => [[toggle(f, m, 0)], [], [toggle(f, m, 1), toggle(f, m, 0)], []];
    expect(run(clicks).equals(run(clicks))).toBe(true);
    const idle = (_f: Field, _m: Man) => [[], [], [], []];
    expect(run(clicks).equals(run(idle))).toBe(false);
    expect(run(idle).equals(run(idle))).toBe(true);
  });

  it('подбор (FUN_080a8120) идёт через ту же проверку: взял — надет, класс не по касте — несёт ненадетым', async () => {
    const { takeItem } = await import('../src/combat/pickup.ts');
    const { gridFor, moveCtx } = await import('../src/combat/index.ts');
    const { ctxOf } = await import('./lib/economy.ts');
    const f = field();
    const m = hero(f, SW_HERO, []);
    const c = moveCtx(f.s, f.province, gridFor(f.s, f.province, f.world.terrain)!, { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} });
    expect(takeItem(c, m, { type: MDL, flag: 0, handle: 0 })).toBe(true);
    expect(takeItem(c, m, { type: SPEAR, flag: 0, handle: 0 })).toBe(true);
    expect(m.items.map(i => [i.type, i.flag])).toEqual([[MDL, 1], [SPEAR, 0]]);
    expect(takeItem(c, m, { type: SI, flag: 0, handle: 0 })).toBe(false); // мест нет
  });
});
