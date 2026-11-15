// Команды боевого ИИ (этап 17): cAITeam::CanJoin 0x80551c0 (типы 3, 4, 8 — конница, мушкетёры, смешанный) и
// cAITeam::SetupFormation 0x80554b0 — подмена типа, когда у формации командира нет позиции '0' (notes-battleai.md §6.2, §6.3);
// разрешение боевого ИИ обработчиком миссий (cMissionHandler::vslot5 0x8217cd0 перед SetupBattleAI 0x8060ec0, §1.1).
import { describe, expect, it } from 'vitest';
import type { AiModule, BattleOps, GameState, Man, SimContext } from '../src/core/index.ts';
import { canJoin, setupFormation, withTactics, type AiTeam } from '../src/ai/tactics/index.ts';

const COMM1 = 10, SWORD = 26, SPEAR = 1, HORSE = 17, MUSKET = 18, MAINKNIGHT = 36; // число: касты
const man = (index: number, caste: number): Man => ({ index, caste, x: 0, y: 0, cur: [10, 1, 1, 1], doing: 0, building: 0 } as unknown as Man); // число: поля
const at = (a: number, b: number) => a * 11 + b; // число: [a·11 + b]
/** 13 формаций: в `f` — заданные клетки, прочее 'O'. */
function formsWith(cells: Record<number, Record<number, string>>): string[] {
  return Array.from({ length: 13 }, (_, f) => { const s = [...'O'.repeat(121)]; for (const [k, ch] of Object.entries(cells[f] ?? {})) s[+k] = ch; return s.join(''); }); // число: 13 × 121
}
const team = (type: number, ...ms: Man[]): { t: AiTeam; man: (i: number) => Man | null } => {
  const by = new Map(ms.map(m => [m.index, m]));
  return { t: { type, timer: 0, men: ms.map(m => ({ man: m.index, flag: 2 })) }, man: i => by.get(i) ?? null }; // число: flag 2
};
const lead = { canLead: () => true } as Pick<BattleOps, 'canLead'>;

describe('CanJoin 0x80551c0 (§6.2): типы 3, 4 — «≤ ёмкости», тип 8 — «< ёмкости»; чужая каста — нет', () => {
  const forms = formsWith({ 3: { [at(0, 0)]: '1', [at(0, 1)]: '1' }, 4: { [at(0, 0)]: '1' }, 11: { [at(0, 0)]: '1', [at(0, 1)]: '1' }, 12: { [at(0, 0)]: '1' } }); // число: ёмкости 2, 1, 2, 1
  it('тип 3 (конница, формация 3): всадник при ≤ ёмкости; мечник — нет', () => {
    const { t, man: m } = team(3, man(1, MAINKNIGHT), man(2, HORSE), man(3, HORSE)); // число: 2 всадника = ёмкость 2
    expect(canJoin(t, man(9, HORSE), forms, m, lead)).toBe(true); // 2 ≤ 2
    expect(canJoin(t, man(9, SWORD), forms, m, lead)).toBe(false);
    const { t: t3, man: m3 } = team(3, man(1, MAINKNIGHT), man(2, HORSE), man(3, HORSE), man(4, HORSE)); // число: 3 > 2
    expect(canJoin(t3, man(9, HORSE), forms, m3, lead)).toBe(false);
  });
  it('тип 4 (мушкетёры, формация 4): мушкетёр при ≤ ёмкости', () => {
    const { t, man: m } = team(4, man(1, MUSKET)); // число: 1 ≤ 1
    expect(canJoin(t, man(9, MUSKET), forms, m, lead)).toBe(true);
    expect(canJoin(t, man(9, HORSE), forms, m, lead)).toBe(false);
  });
  it('тип 8 (конница + мушкетёры, формации 11, 12): строго меньше ёмкости; прочие — нет', () => {
    const { t, man: m } = team(8, man(1, HORSE), man(2, MUSKET)); // число: всадников 1 < 2, мушкетёров 1 = 1
    expect(canJoin(t, man(9, HORSE), forms, m, lead)).toBe(true);
    expect(canJoin(t, man(9, MUSKET), forms, m, lead)).toBe(false);
    expect(canJoin(t, man(9, SPEAR), forms, m, lead)).toBe(false);
  });
  it('командир не ведёт касту (CanLead) — нет', () => {
    const { t, man: m } = team(3, man(1, MAINKNIGHT));
    expect(canJoin(t, man(9, HORSE), forms, m, { canLead: () => false })).toBe(false);
  });
});

describe('SetupFormation 0x80554b0 (§6.3): у формации командира нет «0» — подмена типа по ёмкостям', () => {
  function run(type: number, cells: Record<number, Record<number, string>>) {
    const forms = formsWith(cells);
    const l = man(1, COMM1);
    const { t, man: m } = team(type, l);
    const placed: [number, number, number][] = [];
    const ops = {
      inferiors: () => [], removeFromTeam: () => {}, canLead: () => true, addInferior: () => true, placeMan: () => 0,
      setPlace: (_l: Man, x: Man, a: number, b: number) => { placed.push([x.index, a, b]); },
    } as unknown as BattleOps;
    setupFormation(t, forms, m, ops);
    return { type: t.type, placed };
  }
  const L = (a: number, b: number) => ({ [at(a, b)]: '0' }); // командир
  const cap = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [at(10, i), '1'])); // ёмкость n
  it('тип 0: формация 5 есть, cap5 ≥ cap7 → тип 5; cap5 < cap7 → тип 6; формации 5 нет, есть 7 → тип 6', () => {
    expect(run(0, { 5: { ...L(2, 3), ...cap(3) }, 7: { ...L(4, 4), ...cap(2) } })).toEqual({ type: 5, placed: [[1, 2, 3]] }); // число: командир в «0» формации 5
    expect(run(0, { 5: { ...L(2, 3), ...cap(1) }, 7: { ...L(4, 4), ...cap(2) } })).toEqual({ type: 6, placed: [[1, 4, 4]] }); // число: формация 7 — тип 6
    expect(run(0, { 7: { ...L(4, 4), ...cap(2) } })).toEqual({ type: 6, placed: [[1, 4, 4]] }); // число: тип 6
  });
  it('тип 1: cap6 есть → cap9 > cap6 ? 7 : 5; формации 6 нет, есть 9 → 7', () => {
    expect(run(1, { 5: L(1, 1), 6: cap(2), 9: { ...L(3, 3), ...cap(3) } })).toEqual({ type: 7, placed: [[1, 3, 3]] }); // число: 3 > 2 — тип 7 (формация 9)
    expect(run(1, { 5: L(1, 1), 6: cap(2), 9: cap(2) })).toEqual({ type: 5, placed: [[1, 1, 1]] }); // число: 2 = 2 — тип 5 (формация 5)
    expect(run(1, { 9: { ...L(3, 3), ...cap(1) } })).toEqual({ type: 7, placed: [[1, 3, 3]] }); // число: тип 7
  });
  it('тип 2: cap8 есть → cap10 > cap8 ? 7 : 6; формации 8 нет, есть 10 → 7', () => {
    expect(run(2, { 7: L(5, 5), 8: cap(2), 9: L(6, 6), 10: cap(1) })).toEqual({ type: 6, placed: [[1, 5, 5]] }); // число: 1 < 2 — тип 6 (формация 7)
    expect(run(2, { 8: cap(1), 9: L(6, 6), 10: cap(2) })).toEqual({ type: 7, placed: [[1, 6, 6]] }); // число: 2 > 1 — тип 7 (формация 9)
    expect(run(2, { 9: L(6, 6), 10: cap(1) })).toEqual({ type: 7, placed: [[1, 6, 6]] }); // число: тип 7
  });
  it('подменить нечем — Fatal «No position for leader»', () => {
    expect(() => run(3, {})).toThrow(/No position for leader/); // число: тип 3 без «0» в формации 3
    expect(() => run(0, {})).toThrow(/No position for leader \(formtype:0\)/);
  });
});

describe('withTactics: обработчик миссий (vslot5 0x8217cd0) решает, звать ли SetupBattleAI 0x8060ec0 (§1.1)', () => {
  const s = {} as GameState;
  const attempt = (allowed?: (s: GameState, p: number) => boolean) => {
    let asked = 0;
    const ctx = { battleOps: () => { asked++; return null; } } as unknown as SimContext; // нет карты — SetupBattleAI вернёт «нет»
    const ai = allowed ? withTactics({} as AiModule, allowed) : withTactics({} as AiModule);
    return { made: ai.battleSetup!(s, 31, ctx), asked }; // число: провинция
  };
  it('по умолчанию — разрешено (SetupBattleAI вызван); запрет — SetupBattleAI не зовётся; провинция передаётся обработчику', () => {
    expect(attempt()).toEqual({ made: false, asked: 1 });
    expect(attempt(() => false)).toEqual({ made: false, asked: 0 });
    const seen: number[] = [];
    attempt((_s, p) => { seen.push(p); return true; });
    expect(seen).toEqual([31]); // число: провинция
  });
});
