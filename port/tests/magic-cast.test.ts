// Таблица 33 заклинаний и жизнь заклинания (src/magic/spells.ts, cast.ts): номер/сфера/цена/дальность —
// stages/4-balance/out/balance/spells.md «Таблица»; цена и опыт в конце концентрации — mana.md §4 (Spell_Finish 0x8157ce0).
// Классы заклинаний — следующий кусок; здесь каркас проверяется подменным классом.
import { describe, expect, it } from 'vitest';
import { PARAM_INFO, type Command, type GameState, type Province } from '../src/core/index.ts';
import {
  PHASE, SPELLS, SPELL_CLASSES, SPELL_COUNT, canAfford, knowsSpell, magicOf, originalMagic, spellCost, spellFinish, spellInfo,
  spellRange, spellsFrame, castCommand, type SpellClass, type SpellClasses,
} from '../src/magic/index.ts';
import { addPyramid, ctxOf, hall, hallIndex, manInside, priest, selap, start, withParams, MOON, SUN, STARS, type TestCtx } from './lib/magic.ts';

const P = selap();

describe('spells.md «Таблица» — 33 заклинания: номер, класс, сфера, цена *_MannaCost, дальность *_Range', () => {
  it('номер = сфера·6 + индекс + 1; 31…33 — Vampire1, Vampire2, ChPriest (сфера 5)', () => {
    expect(SPELLS).toHaveLength(SPELL_COUNT);
    SPELLS.forEach((sp, k) => expect(sp.no).toBe(k + 1));
    expect(SPELLS.slice(0, 30).every(sp => sp.no === sp.sphere * 6 + sp.index)).toBe(true);
    expect(SPELLS.slice(30).map(sp => [sp.cls, sp.sphere])).toEqual([['cSpell_Vampire1', 5], ['cSpell_Vampire2', 5], ['cSpell_ChPriest', 5]]);
    expect([spellInfo(7)!.cls, spellInfo(13)!.cls, spellInfo(30)!.name]).toEqual(['cSpell_Moon1', 'cSpell_Stars1', 'Souls of Betrayal']);
    expect([spellInfo(0), spellInfo(34), spellInfo(1.5)]).toEqual([null, null, null]);
  });
  it('все ключи цены и дальности есть в модуле параметров', () => {
    for (const sp of SPELLS) for (const k of [sp.costKey, sp.panelCostKey, sp.rangeKey]) if (k) expect(PARAM_INFO[k], k).toBeDefined();
  });
  // цена и дальность (effective selap) — столбцы «мана», «дальн.» таблицы spells.md 📖
  it.each([
    [1, 30, 20], [2, 30, 1], [3, 300, 12], [4, 300, 2], [5, 160, 20], [6, 500, 16],
    [7, 25, 16], [8, 25, 1], [9, 300, 15], [10, 300, 2], [11, 150, 2], [12, 500, 1],
    [13, 60, 20], [14, 50, 1], [15, 150, 20], [16, 300, 10], [17, 300, 20], [18, 500, 1],
    [19, 5, 18000], [20, 20, 2], [21, 300, 20], [22, 300, 18], [23, 400, 20], [24, 600, 1],
    [25, 25, 14], [26, 30, 1], [27, 300, 15], [28, 250, 2], [29, 180, 18000], [30, 600, 18],
  ])('№%i: цена %i, дальность %i', (no, cost, range) => {
    const sp = spellInfo(no)!;
    expect([spellCost(sp, P), spellRange(sp, P, 0)]).toEqual([cost, range]);
  });
  it('вампиры и иезуит: цена в объекте 0 (конструктор не пишет +0x3a0 ❓), дальность — 3·обзор − 3 (cSpell::vslot6)', () => {
    for (const no of [31, 32, 33]) expect([spellCost(spellInfo(no)!, P), spellRange(spellInfo(no)!, P, 8)]).toEqual([0, 21]);
    expect(P[spellInfo(31)!.panelCostKey!]).toBe(10);
  });
  it('групповые: Sun4, Moon4, Moon5, Stars4, Soul4', () => {
    expect(SPELLS.filter(sp => sp.group).map(sp => sp.cls)).toEqual(['cSpell_Sun4', 'cSpell_Moon4', 'cSpell_Moon5', 'cSpell_Stars4', 'cSpell_Soul4']);
  });
  it('реестр классов пока пуст (заполняет кусок «33 заклинания»)', () => {
    expect(Object.keys(SPELL_CLASSES)).toEqual([]);
  });
});

describe('spells.md — кто знает заклинание: жрец 1…4 своей сферы, верховный 1…6; вампиры и иезуит — своё', () => {
  it('жрец Луны: 7…10 да, 11, 12 нет, Солнце нет; верховный — 7…12', () => {
    const s = start(), p = hall(s), m = priest(s, p, MOON);
    expect([7, 10, 11, 12, 1].map(no => knowsSpell(m, spellInfo(no)!))).toEqual([true, true, false, false, false]);
    m.isHighPriest = 1;
    expect([11, 12].map(no => knowsSpell(m, spellInfo(no)!))).toEqual([true, true]);
  });
  it('вампир → 31, король вампиров → 32, иезуит → 33; раб — ничего', () => {
    const s = start(), p = hall(s), b = addPyramid(p, 'Pyramc1');
    const v = manInside(s, p, b, 'Vampire'), bv = manInside(s, p, b, 'BigVampire'), ch = manInside(s, p, b, 'ChPriest'), sl = manInside(s, p, b, 'Slave');
    expect([knowsSpell(v, spellInfo(31)!), knowsSpell(v, spellInfo(32)!), knowsSpell(bv, spellInfo(32)!), knowsSpell(ch, spellInfo(33)!)]).toEqual([true, false, true, true]);
    expect([knowsSpell(sl, spellInfo(1)!), knowsSpell(sl, spellInfo(31)!)]).toEqual([false, false]);
  });
});

/** Подменный класс: концентрация `conc` кадров, действие `act` кадров; журнал вызовов. */
function fake(conc = 3, act = 2): { cls: SpellClass; log: string[] } {
  const log: string[] = [];
  return {
    log,
    cls: {
      concFrames: () => conc,
      begin: sp => { log.push(`begin ${sp.no}`); },
      tick: sp => { log.push(`tick ${sp.frame}`); return sp.frame >= act; },
      cancel: sp => { log.push(`cancel ${sp.no}`); },
    },
  };
}

describe('приказ cast и кадр заклинания (cast.ts) — mana.md §4, spells.md «Как устроено»', () => {
  const setup = (mana = 100) => {
    const s = start(), p = hall(s), i = hallIndex(s);
    s.save.game.tribes[0].mana[MOON] = mana;
    const m = priest(s, p, MOON);
    return { s, p, i, m };
  };
  const cast = (s: GameState, c: Partial<Extract<Command, { type: 'cast' }>>, classes: SpellClasses, ctx: TestCtx = ctxOf(s)) => {
    castCommand(s, { type: 'cast', tribe: 0, spell: 7, ...c }, ctx, classes);
    return ctx;
  };
  const frames = (s: GameState, i: number, n: number, classes: SpellClasses, ctx: TestCtx = ctxOf(s)) => {
    for (let k = 0; k < n; k++) spellsFrame(s, i, ctx, classes);
    return ctx;
  };

  // «Что проверить в эталоне» п. 1 (📖): mannaking 100 moon, Anger of the Moon → кувшин Moon 75, XP +8
  it('Anger of the Moon (№7, 25 маны): концентрация 3 кадра → −25 маны, опыт +8, действие 2 кадра, конец', () => {
    const { s, p, i, m } = setup();
    const f = fake(), classes = { 7: f.cls };
    const ctx = cast(s, { province: i, caster: m.index, target: 0 }, classes);
    expect(ctx.events).toEqual([{ type: 'spellStarted', province: i, spell: 7, caster: m.index, tribe: 0 }]);
    expect(magicOf(p).spells[0]).toMatchObject({ no: 7, sphere: MOON, cost: 25, phase: PHASE.conc, frame: 0, x: -1, y: -1 });
    const e = frames(s, i, 2, classes);
    expect([e.events, s.save.game.tribes[0].mana[MOON]]).toEqual([[], 100]);
    frames(s, i, 1, classes, e);
    expect(e.events).toEqual([{ type: 'spellCast', province: i, spell: 7, caster: m.index, tribe: 0, cost: 25, xp: 8 }]);
    expect([s.save.game.tribes[0].mana[MOON], m.xp, magicOf(p).spells[0].phase]).toEqual([75, 8, PHASE.act]);
    frames(s, i, 2, classes, e);
    expect(e.events.at(-1)).toEqual({ type: 'spellEnded', province: i, spell: 7, caster: m.index, tribe: 0 });
    expect(f.log).toEqual(['begin 7', 'tick 1', 'tick 2']);
    expect(magicOf(p).spells).toEqual([]);
  });
  it('маны не стало к концу концентрации — отмена (vslot10), ничего не списано, опыта нет', () => {
    const { s, p, i, m } = setup(30);
    const f = fake(), classes = { 7: f.cls };
    cast(s, { province: i, caster: m.index }, classes);
    s.save.game.tribes[0].mana[MOON] = 20;
    const e = frames(s, i, 3, classes);
    expect(e.events).toEqual([{ type: 'spellCancelled', province: i, spell: 7, caster: m.index, tribe: 0, reason: 'mana' }]);
    expect([s.save.game.tribes[0].mana[MOON], m.xp, f.log, magicOf(p).spells.length]).toEqual([20, 0, ['cancel 7'], 0]);
  });
  it('жрец погиб в концентрации — отмена', () => {
    const { s, i, m } = setup();
    const f = fake(), classes = { 7: f.cls };
    cast(s, { province: i, caster: m.index }, classes);
    m.cur[0] = 0;
    expect(frames(s, i, 1, classes).events[0]).toMatchObject({ type: 'spellCancelled', reason: 'caster' });
  });
  it('приказ: не хватает маны / не знает / нет класса / нет жреца / чужой жрец / уже колдует / нет провинции / номер', () => {
    const { s, i, m } = setup(24);
    const classes = { 7: fake().cls, 11: fake().cls };
    const why = (c: Partial<Extract<Command, { type: 'cast' }>>, cl: SpellClasses = classes) => {
      const ev = cast(s, c, cl).events[0];
      return ev.type === 'unhandled' ? ev.reason : ev.type;
    };
    expect(why({ province: i, caster: m.index })).toBe('магия: не хватает маны');
    s.save.game.tribes[0].mana[MOON] = 1000;
    expect(why({ province: i, caster: m.index, spell: 11 })).toBe('магия: Shroud of the Moon не знает');
    expect(why({ province: i, caster: m.index, spell: 8 })).toBe('магия: Shield of the Sky (cSpell_Moon2) ещё не реализовано');
    expect(why({ province: i })).toBe('магия: нет заклинателя');
    expect(why({ province: i, caster: m.index, tribe: 1 })).toBe('магия: нет заклинателя');
    expect(why({ province: 9999, caster: m.index })).toBe('магия: нет провинции');
    expect(why({ province: i, caster: m.index, spell: 40 })).toBe('магия: нет заклинания 40 (1…33)');
    expect(why({ caster: m.index })).toBe('магия: нет провинции'); // экран Realm, провинция не указана
    s.screen = { kind: 'province', province: i, accUs: 0, frames: 0 };
    expect(why({ caster: m.index })).toBe('spellStarted');
    expect(why({ caster: m.index })).toBe('магия: жрец уже колдует');
  });
  it('вампир: цена 0 — Spell_Finish ничего не списывает и опыта не даёт', () => {
    const s = start(), p = hall(s), i = hallIndex(s), b = addPyramid(p, 'Pyramc1');
    const v = manInside(s, p, b, 'Vampire');
    v.tribe = 0;
    const classes = { 31: fake(1, 1).cls };
    cast(s, { province: i, caster: v.index, spell: 31 }, classes);
    const e = frames(s, i, 1, classes);
    expect(e.events[0]).toMatchObject({ type: 'spellCast', cost: 0, xp: 0 });
  });
  it('Spell_Finish: жрец мёртв, но мана есть — списано, опыта нет; жреца нет — отмена', () => {
    const { s, p, m } = setup();
    const sp = { no: 7, sphere: MOON, tribe: 0, caster: m.index, target: 0, x: -1, y: -1, cost: 25, phase: PHASE.conc, frame: 0, data: {} };
    m.doing = 2;
    expect(spellFinish(s, p, sp, P)).toBe(0);
    expect([s.save.game.tribes[0].mana[MOON], m.xp]).toEqual([75, 0]);
    expect(spellFinish(s, p, { ...sp, caster: 65000 }, P)).toBeNull();
  });
  it('canAfford (cSpell::TotalCost): ≤ мана сферы жреца; сфера 5 — всегда; племени нет — нет', () => {
    const { s, m } = setup(25);
    expect([canAfford(s, m, 25), canAfford(s, m, 26)]).toEqual([true, false]);
    m.sphere = 5;
    expect(canAfford(s, m, 1000)).toBe(true);
    m.tribe = 77;
    expect(canAfford(s, m, 0)).toBe(false);
  });
  it('модуль: команда cast через шов, кадр провинции без заклинаний — ничего; изменённый процент опыта', () => {
    const { s, p, i, m } = setup();
    const f = fake(1, 1), mod = originalMagic({ 7: f.cls });
    const ctx = ctxOf(s, withParams({ MANA_TO_EXPERIENCE_PERCENT: 100 }));
    expect(mod.command!(s, { type: 'cast', tribe: 0, province: i, spell: 7, caster: m.index }, ctx)).toBe(true);
    mod.provinceFrame(s, i, ctx);
    expect(ctx.events.at(-1)).toMatchObject({ type: 'spellCast', xp: 25 });
    mod.provinceFrame(s, i, ctx);
    mod.provinceFrame(s, i, ctx);
    mod.provincesPass!(s, 1, ctx);
    expect(magicOf(p).spells).toEqual([]);
    expect(originalMagic().impl).toBe('original');
  });
  it('заклинание без класса в списке (реестр сменился) — убирается', () => {
    const { s, p, i, m } = setup();
    cast(s, { province: i, caster: m.index }, { 7: fake().cls });
    frames(s, i, 1, {});
    expect(magicOf(p).spells).toEqual([]);
    const q: Province = s.save.game.realm.provinces.items[i];
    expect(q.magic).toBeDefined();
  });
  it('Stars-жрец не знает Moon; таблица целей', () => {
    const s = start(), p = hall(s);
    expect(knowsSpell(priest(s, p, STARS), spellInfo(7)!)).toBe(false);
    expect([1, 2, 3, 4, 12, 19].map(no => spellInfo(no)!.target)).toEqual(['enemy', 'self', 'area', 'friend', 'icon', 'point']);
    expect(knowsSpell(priest(s, p, SUN), spellInfo(1)!)).toBe(true);
  });
});
