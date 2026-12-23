// Исправления этапа 28 по сверке поздней игры (stages/28-verify-late/out/scenarios.md «Исправления»), тест — ссылка на источник.
import { describe, expect, it } from 'vitest';
import { birthStep } from '../src/economy/formulas.ts';
import { selap } from './lib/realm.ts';

describe('Province_EatHealBirth 0x81db7e0 (cProvince.c): накопитель рождений — u32', () => {
  const P = selap();
  it('uVar9 = local_a0 * uVar9 + birthAccumulator — переполнение 2^32 после прыжка `date` на 10 лет (сцены m4, m6, m10 ✅)', () => {
    const sec = 3650 * 86400; // число: 10 лет в секундах (DAY_SECONDS · сутки)
    const n = 20; // число: взрослых (≤ MAX_EFFECTIVE_FUCKER)
    const unit = P.FUCK_PER_BIRTH * 86400; // число: DAY_SECONDS
    const wrapped = (Math.imul(n, sec) >>> 0);
    const r = birthStep(0, n, sec, 0, P);
    expect(r.births).toBe(Math.floor(wrapped / unit));
    expect(r.acc).toBe(wrapped % unit);
    expect(n * sec).toBeGreaterThan(2 ** 32); // число: без переполнения рождений было бы больше
    expect(r.births).toBeLessThan(Math.floor((n * sec) / unit));
  });
  it('без переполнения — как раньше: сутки, 6 взрослых', () => {
    const r = birthStep(0, 6, 86400, 0, P); // число: сутки, 6 взрослых
    expect(r).toEqual({ acc: 6 * 86400, births: 0 }); // число: 6 чел.·суток < FUCK_PER_BIRTH
  });
});

// Province_ChangeOwner(prov, new, 1) 0x81d6570 → Province_TransferTribe(prov, t, new, 1) 0x81d6340: каждый живой человек
// прежних племён понижается «до упора» (FUN_081bf000 → Man_CloneAsCaste 0x81bed40, 2 Rnd конструктора) ✅ сцена m10f
// (М10: 38 → Iztahuacan, все 67 — рабы, ГСЧ +104 побитово). Исполняет Realm (realm/province.ts transferTribeChain).
import { resolveModules, stepInPlace, menOf, type GameState } from '../src/core/index.ts';
import { REGISTRY } from '../src/registry.ts';
import { DEMOTE } from '../src/combat/capture.ts';
import { FIGHTER } from '../src/economy/men.ts';
import { DEMOTE_CASTE, FIGHTER_CASTES } from '../src/realm/province.ts';
import { start } from './lib/economy.ts';

describe('Province_ChangeOwner с флагом 1 — понижение до рабов в закрытой провинции (TransferTribe 0x81d6340)', () => {
  const P = selap();
  const HOME = 25, TO = 4, SLAVE = 25, NO = 42; // число: провинция игрока, Iztahuacan, каста раба, «нельзя»
  const mods = resolveModules('realm=original', REGISTRY);
  const living = (s: GameState) => menOf(s.save.game.realm.provinces.items[HOME].men[TO]).filter(m => m.cur[0] > 0 && m.doing !== 10); // число: призрак
  const run = (chain: boolean) => {
    const s = start();
    const before = menOf(s.save.game.realm.provinces.items[HOME].men[0]).filter(m => m.cur[0] > 0).map(m => ({ ...m }));
    const r0 = s.rng.main.count;
    stepInPlace(s, { dtUs: 0, commands: [{ type: 'provinceChangeOwner', province: HOME, tribe: TO, chain }] }, mods, P);
    return { s, before, rngUsed: s.rng.main.count - r0 };
  };
  it('таблицы — копии модулей боя (DEMOTE) и экономики (FIGHTER)', () => {
    expect(DEMOTE_CASTE).toEqual(DEMOTE);
    expect([...FIGHTER_CASTES].sort((a, b) => a - b)).toEqual([...FIGHTER].sort((a, b) => a - b));
  });
  it('с флагом: все живые — рабы нового племени (кроме тех, кого понижать некуда), номера сохранены; 2 Rnd на шаг понижения', () => {
    const { s, before, rngUsed } = run(true);
    expect(s.save.game.realm.provinces.items[HOME].owner).toBe(TO);
    const after = living(s);
    expect(after.length).toBe(before.length);
    // шаги понижения: по таблице до '*' (Comm1 — сначала каста подчинённых heroId) — 2 Rnd на шаг
    const steps = (m: { caste: number; isHighPriest?: number; heroId?: number }): number => {
      let n = 0, c = m.caste;
      for (;;) {
        const d = DEMOTE[c];
        const next = d === undefined ? NO : d === null ? (n === 0 ? m.heroId ?? NO : NO) : typeof d === 'number' ? d : d[m.isHighPriest ? 1 : 0];
        if (next === NO) return n;
        n++; c = next;
      }
    };
    expect(rngUsed).toBe(2 * before.reduce((a, m) => a + steps(m), 0)); // число: 2 Rnd конструктора cMan::cMan на клон
    for (const m of after) expect(DEMOTE[m.caste] === NO || m.caste === SLAVE, `каста ${m.caste}`).toBe(true);
    expect(new Set(after.map(m => m.index))).toEqual(new Set(before.map(m => m.index)));
  });
  it('без флага — касты прежние, ГСЧ не тратится (захват ИИ, М9: Province_ChangeOwner(prov, игрок, 0))', () => {
    const { s, before, rngUsed } = run(false);
    expect(rngUsed).toBe(0);
    expect(living(s).map(m => m.caste).sort()).toEqual(before.map(m => m.caste).sort());
  });
});

// Man_Die в закрытой провинции (голод, Province_EatHealBirth 0x81db7e0 → Man_AddHP 0x80988c0 → Man_Die): предметы падают —
// FUN_080974d0 (сначала 2-й, потом 1-й) → FUN_080a83b0 + cProvince::vslot52 0x81d0150: cMitemObj (каста 5, племя 9, 2 Rnd
// конструктора) ✅ сцена famine (1420/19/04: два объекта племени 9 в 25, ГСЧ +4; дальше 828 суток побитово).
describe('голод: предметы умершего падают cMitemObj (Man_Die, FUN_080974d0)', () => {
  it('человек с 2 предметами умер от голода — в провинции 2 объекта племени 9 (2-й предмет первым), ГСЧ +4 сверх обычного', () => {
    const P = selap();
    const mods = resolveModules('economy=original', REGISTRY);
    const prep = (items: boolean) => {
      const s = start();
      const p = s.save.game.realm.provinces.items[25]; // число: провинция игрока
      const m = p.men[0].singles.find(x => x.cur[0] > 0)!;
      m.food = 0; m.cur[0] = 1; // голод: HP −= STARVINGHPPERDAY — смерть в эти сутки
      if (items) m.items = [{ type: 15, flag: 0, handle: 0 }, { type: 9, flag: 0, handle: 0 }]; // число: Axe of Nature, Immortal Shield
      const r0 = s.rng.main.count;
      const d = s.save.game.realm.day;
      for (let k = 0; k < 10 && s.save.game.realm.day === d; k++) { s.timer.locks = 0; stepInPlace(s, { dtUs: s.save.game.realm.msPerDay * 1000 }, mods, P); } // число: предел тактов; мс → мкс
      return { s, p, m, used: s.rng.main.count - r0 };
    };
    const a = prep(true), b = prep(false);
    expect(a.m.cur[0]).toBe(0);
    const objs = menOf(a.p.men[9]);
    expect(objs.map(o => [o.caste, o.mitem?.item?.type])).toEqual([[5, 9], [5, 15]]); // число: cMitemObj; 2-й предмет первым
    expect(a.m.items).toEqual([]);
    expect(menOf(b.p.men[9]).length).toBe(0);
    expect(a.used - b.used).toBe(4); // число: 2 × 2 Rnd конструктора cMan::cMan
  });
});

// Province_ChangeOwner(prov, 6, …) 0x81d6570: к испанцам — каждое здание bld vslot +0xf4 (cBuilding::vslot59 0x81b8600):
// стройка заново, стадия 3, запасы 0 ✅ сцена lose-spain (после бегства запасы 25 — 0).
describe('к испанцам — здания в развалины (cBuilding::vslot59)', () => {
  it('provinceChangeOwner → 6: underConstruction 1, стадия 3, запасы 0; к другому племени — без изменений', () => {
    const P = selap(), mods = resolveModules('realm=original', REGISTRY);
    for (const [to, ruin] of [[6, true], [4, false]] as const) { // число: испанцы, Iztahuacan
      const s = start();
      const p = s.save.game.realm.provinces.items[25]; // число: провинция игрока
      const before = p.buildings.map(b => b.stock.reduce((a, v) => a + v, 0)).reduce((a, v) => a + v, 0);
      stepInPlace(s, { dtUs: 0, commands: [{ type: 'provinceChangeOwner', province: 25, tribe: to }] }, mods, P); // число: провинция
      const after = p.buildings.map(b => b.stock.reduce((a, v) => a + v, 0)).reduce((a, v) => a + v, 0);
      // этап 92: типы с пустым vslot59 (core/ruin.ts — Quarry, шахты, палатки…) не трогаются ✅ lose-spain (Quarry 25 — стадия 0)
      if (ruin) { expect(after).toBe(0); expect(p.buildings.filter(b => !ruinsNothing(b.type)).every(b => b.underConstruction === 1 && b.stage === 3)).toBe(true); } // число: стадия развалин
      else expect(after).toBe(before);
    }
  });
});

// Клетка предмета миссии (TwoRings::Start 0x821c5e0): prov vslot +0x1c(точка, 0xf) = cProvince::vslot5 0x81d0400 — квадратные
// кольца (верх слева направо, левый столбец сверху вниз, низ справа налево, правый столбец снизу вверх), затем prov vslot +0xd8 =
// cProvince::vslot52 0x81d0150 — волна FUN_08151160 от найденной клетки, сама она в ответ не входит ✅ сцена m8 (эталон кладёт
// половины кольца на (141,200), (197,352) при точках файла (143,202), (199,354); раньше порт — (143,201), (199,353)).
import { ringFreeCell, ruinsNothing, searchFreeFrom, type ProvinceTerrain, type SaveData } from '../src/core/index.ts';

describe('cProvince::vslot5 0x81d0400 и vslot52 0x81d0150 — клетка предмета миссии', () => {
  const W = 20, H = 20; // число: карта 20×20 клеток, вся проходима (тип 1)
  const t: ProvinceTerrain = { w: W, h: H, flags: new Uint8Array(W * H + H).fill(1), tiles: new Uint16Array(W * H + H) };
  const man = (x: number, y: number) => ({ x, y, cur: [1], doing: 0 });
  const save = (at: [number, number][]) =>
    ({ game: { realm: { provinces: { items: [{ men: [{ groups: [], singles: at.map(([x, y]) => man(x, y)) }] }] } } } }) as unknown as SaveData;
  it('кольцо 0 — сама точка, если свободна', () => {
    expect(ringFreeCell(save([]), 0, t, 10, 20, 0xf)).toEqual({ x: 10, y: 20 }); // число: точка, предел 0xf
  });
  it('кольцо 1: обход начинается с верхнего левого угла (x−1, y−1)', () => {
    expect(ringFreeCell(save([[10, 20]]), 0, t, 10, 20, 0xf)).toEqual({ x: 9, y: 19 }); // число: точка занята
    // верхняя строка занята целиком — левый столбец сверху вниз: (9, 19) занята → (9, 20)
    expect(ringFreeCell(save([[10, 20], [9, 19], [10, 19], [11, 19]]), 0, t, 10, 20, 0xf)).toEqual({ x: 9, y: 20 }); // число: клетки
  });
  it('предел: r = 0 … пока 2r < предела; дальше — null (VOID_POS)', () => {
    expect(ringFreeCell(save([[10, 20]]), 0, t, 10, 20, 1)).toBeNull(); // число: предел 1 — только кольцо 0
  });
  it('vslot52: волна от (142,201) (нечётная строка) — первая свободная по направлению 7 = (141,200), не сама клетка (М8 ✅)', () => {
    expect(searchFreeFrom(save([]), 0, t, 8, 21)).toEqual({ x: 7, y: 20 }); // число: нечётная строка — направление 7 = (−1, −1)
    expect(searchFreeFrom(save([]), 0, t, 8, 20)).toEqual({ x: 8, y: 19 }); // число: чётная строка — направление 7 = (0, −1)
  });
});

// Кнопка времени при осаде (cVOTime::Notify 0x81af5a0 → FUN_081f93f0 / FUN_081f9470): пока счётчик осад Realm +0x5c0 ≠ 0
// (FUN_081fcb40), cVOTime::vslot2 0x81af620 отвечает «занято» — кнопка не действует ✅ сцена spain-closed (6 нажатий паузы после
// высадки — время стоит). Раньше `resume` порта снимал все запирания (FUN_081f9470), в том числе осаду.
describe('кнопка паузы не снимает осаду (cVOTime::vslot2 0x81af620)', () => {
  const P = selap(), mods = resolveModules('realm=original', REGISTRY);
  const go = (s: GameState, type: 'pause' | 'resume') => stepInPlace(s, { dtUs: 0, commands: [{ type }] }, mods, P);
  it('осада: resume отклонён, запирание осады на месте; без осады — как раньше', () => {
    const s = start();
    s.timer.locks = 1; s.save.game.realm.unk5c0 = 1; // осада заперла время (FUN_081fcb00)
    expect(go(s, 'resume').some(e => e.type === 'unhandled')).toBe(true);
    expect(s.timer.locks).toBe(1);
    s.save.game.realm.unk5c0 = 0; // вход и выход игрока сняли осаду (FUN_081fcb20)
    go(s, 'resume');
    expect(s.timer.locks).toBe(0);
  });
});
