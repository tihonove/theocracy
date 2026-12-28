// Таблица 33 заклинаний и жизнь заклинания (src/magic/spells.ts, cast.ts): номер/сфера/цена/дальность —
// stages/4-balance/out/balance/spells.md «Таблица»; цена и опыт в конце концентрации — mana.md §4 (Spell_Finish 0x8157ce0).
// Классы заклинаний — следующий кусок; здесь каркас проверяется подменным классом.
import { describe, expect, it } from 'vitest';
import { PARAM_INFO, type Command, type GameEvent, type Man } from '../src/core/index.ts';
import {
  AIM, SPELLS, SPELL_CLASSES, SPELL_COUNT, addSpellStat, aimOf, buttonOf, castCommand, knowsSpell, leaveProvinceSpells, magicOf, originalMagic,
  spellCaster, spellCost, spellInfo, spellOfButton, spellRange, type SpellClass,
} from '../src/magic/index.ts';
import { DOING, MAN_ANIMS, MODE, fightOf, isSpellUfo, provLive } from '../src/combat/index.ts';
import {
  addPyramid, arena, ctxOf, frame, hall, hallIndex, manInside, priest, priestAt, put, selap, start, MOON, NATURE, SUN, STARS, type Field,
} from './lib/magic.ts';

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
  it('реестр классов: все 33 (куски Г1–Г3)', () => {
    expect(Object.keys(SPELL_CLASSES).map(Number)).toEqual(Array.from({ length: 33 }, (_, i) => i + 1));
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


describe('кнопки жреца (vslot29, vslot32) — mechanics.md §2.2', () => {
  it('касты → заклинания; у жреца Природы кнопки 4 и 5 переставлены (4 → Nature5 №23, 5 → Nature4 №22)', () => {
    expect([0, 1, 2, 3, 4, 5].map(b => spellOfButton(23, b))).toEqual([19, 20, 21, 23, 22, 24]);
    expect([spellOfButton(0, 5), spellOfButton(21, 0), spellOfButton(38, 3), spellOfButton(27, 0), spellOfButton(1, 0), spellOfButton(0, 6)]).toEqual([6, 7, 31, 33, 0, 0]);
    expect([buttonOf(23, 22), buttonOf(24, 30), buttonOf(1, 1)]).toEqual([4, 5, -1]);
  });
  it('тип цели: Sun1 враг, Sun2 без цели, Sun3 точка, Sun4 свой, Moon6 без цели, Nature1 точка', () => {
    expect([1, 2, 3, 4, 12, 19, 33, 99].map(aimOf)).toEqual([AIM.enemy, AIM.none, AIM.point, AIM.friend, AIM.none, AIM.point, AIM.enemy, AIM.none]);
  });
});

const hits = (ev: readonly GameEvent[]) => ev.filter(e => e.type === 'manHit' && e.kind === 'spell');
const ofType = <T extends GameEvent['type']>(ev: readonly GameEvent[], t: T) => ev.filter((e): e is Extract<GameEvent, { type: T }> => e.type === t);
/** Враг, который стоит (оглушён), с запасом HP и сопротивлением 33 (как всадник эталона). */
function foe(f: Field, x: number, y: number): Man {
  const m = put(f, 'Swordsman', x, y, 1, 6);
  m.magicRes = [33, 33, 33, 33, 33];
  return m;
}
const freeze = (m: Man) => { m.combat!.rt.stunTimer = 30000; };
/** Кадры до события; −1 — не дождались. */
function until(f: Field, pred: () => boolean, max = 500, each?: () => void): number {
  for (let i = 1; i <= max; i++) { frame(f); each?.(); if (pred()) return i; }
  return -1;
}

describe('жрец-заклинатель (combat/cast.ts + шов SpellCaster) — mechanics.md §2.3–2.7', () => {
  it('приказ Moon1: в дальности — сразу в ufoList и doing 7; списание на событии 8 (кадр 78 анимации → 79 кадров) — мана −25, опыт +8; spellNo := 0', () => {
    const f = arena(); f.s.save.game.tribes[0].mana[MOON] = 100;
    const pr = priestAt(f, MOON, 60, 60), t = foe(f, 64, 60);
    frame(f); freeze(t);
    fightOf(pr).spellNo = 3;
    frame(f, [{ type: 'cast', tribe: 0, province: f.province, spell: 7, caster: pr.index, target: t.index }]);
    expect([pr.combat!.rt.mode, pr.doing, fightOf(pr).spellNo]).toEqual([MODE.cast, 7, 0]); // SPELLNO_RESET
    expect(provLive(f.s.save.game.realm.provinces.items[f.province]).ufos!.some(isSpellUfo)).toBe(true);
    const k = until(f, () => ofType(f.events, 'spellCast').length > 0);
    expect(k).toBe(79);
    expect([f.s.save.game.tribes[0].mana[MOON], pr.xp]).toEqual([75, 8]);
    until(f, () => pr.combat!.rt.mode !== MODE.cast);
    expect(pr.combat!.rt.mode).not.toBe(MODE.cast);
  });
  // ошибка CONC_DEAD (original-bugs.md, mechanics.md §1.5): StartConc 0x81575f0 зовёт только событие 4 кадра анимации, а его
  // нет ни в одной анимации — искр нет, Spell_CheckCasterHurt 0x8157a00 (ST < 3 → отмена, иначе ST −3 за кадр) не работает.
  // ✅ концентрация = событие 8 + 1 (50/79/72/79/56 — magic-oracle*.test.ts).
  it('ошибка CONC_DEAD: события 4 нет ни в одной анимации; жрец с ST 2 не срывается и ST не тратит — списание на кадре 79', () => {
    const ev4 = MAN_ANIMS.flatMap((byShape, caste) => (byShape ?? []).flatMap(byDoing =>
      Object.entries(byDoing).flatMap(([doing, a]) => a.events.filter(([, e]) => e & 4).map(() => [caste, Number(doing)]))));
    expect(ev4).toEqual([]);
    const f = arena(); f.s.save.game.tribes[0].mana[MOON] = 100;
    const pr = priestAt(f, MOON, 60, 60), t = foe(f, 64, 60);
    frame(f); freeze(t);
    pr.cur[1] = 2; // ST < 3
    frame(f, [{ type: 'cast', tribe: 0, province: f.province, spell: 7, caster: pr.index, target: t.index }]);
    const st: number[] = [];
    expect(until(f, () => ofType(f.events, 'spellCast').length > 0, 500, () => st.push(pr.cur[1]))).toBe(79);
    expect(ofType(f.events, 'spellCancelled')).toEqual([]);
    expect(Math.min(...st)).toBeGreaterThanOrEqual(2); // ST −3 за кадр не было
    expect(f.s.save.game.tribes[0].mana[MOON]).toBe(75);
  });
  it('цель дальше Moon1_Range — жрец идёт к ней и колдует, когда дошёл', () => {
    const f = arena(); f.s.save.game.tribes[0].mana[MOON] = 100;
    const pr = priestAt(f, MOON, 30, 60), t = foe(f, 30 + 30, 60);
    frame(f); freeze(t);
    frame(f, [{ type: 'cast', tribe: 0, province: f.province, spell: 7, caster: pr.index, target: t.index }]);
    const x0 = pr.x;
    expect(until(f, () => ofType(f.events, 'spellStarted').length > 0, 800)).toBeGreaterThan(0);
    expect(pr.x).toBeGreaterThan(x0);
  });
  it('маны не стало к событию 8 — отмена (vslot10): мана не списана, опыта нет, объект удалён', () => {
    const f = arena(); f.s.save.game.tribes[0].mana[MOON] = 100;
    const pr = priestAt(f, MOON, 60, 60), t = foe(f, 64, 60);
    frame(f); freeze(t);
    frame(f, [{ type: 'cast', tribe: 0, province: f.province, spell: 7, caster: pr.index, target: t.index }]);
    f.s.save.game.tribes[0].mana[MOON] = 20;
    until(f, () => ofType(f.events, 'spellEnded').length > 0);
    expect(ofType(f.events, 'spellCancelled')[0]).toMatchObject({ reason: 'mana' });
    expect([f.s.save.game.tribes[0].mana[MOON], pr.xp, hits(f.events).length]).toEqual([20, 0, 0]);
    expect(magicOf(f.s.save.game.realm.provinces.items[f.province]).spells).toEqual([]);
  });
  it('жрец погиб во время анимации — FUN_080a6cc0: объект в ufoList отменён, удалён на следующем шаге', () => {
    const f = arena(); f.s.save.game.tribes[0].mana[MOON] = 100;
    const pr = priestAt(f, MOON, 60, 60), t = foe(f, 64, 60);
    frame(f); freeze(t);
    frame(f, [{ type: 'cast', tribe: 0, province: f.province, spell: 7, caster: pr.index, target: t.index }]);
    frame(f);
    const ctx = { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} };
    f.mods.combat.spellBody!(f.s, f.province, { ...ctx, spells: spellCaster(ctx, SPELL_CLASSES) })!.die(pr); // Man_Die
    expect(until(f, () => ofType(f.events, 'spellEnded').length > 0, 50)).toBe(1); // удалён на следующем Process
    expect(ofType(ctx.events, 'spellCancelled')[0]).toMatchObject({ reason: 'caster' });
    expect(f.s.save.game.tribes[0].mana[MOON]).toBe(100);
  });
  it('охрана: жрец сам бьёт заклинанием 1-й кнопки; ритм вставок ✅ эталон — Солнце 85, Луна 108 кадров (анимация + 24 + 1)', () => {
    for (const [sph, gap] of [[SUN, 85], [MOON, 108]] as const) {
      const f = arena(); f.s.save.game.tribes[0].mana = [1000, 1000, 1000, 1000, 1000];
      const pr = priestAt(f, sph, 60, 60), t = foe(f, 64, 60);
      frame(f); freeze(t);
      const at: number[] = [];
      for (let i = 0; i < 400; i++) { const n = f.events.length; frame(f); if (f.events.slice(n).some(e => e.type === 'spellStarted')) at.push(i); if (t.cur[0] < 50) t.cur[0] = 200; }
      expect(at.length).toBeGreaterThan(3);
      expect([at[2] - at[1], at[3] - at[2]]).toEqual([gap, gap]); // устойчивый ритм (первый каст — из простоя, раньше)
      expect(pr.combat!.rt.mode).toBe(MODE.guard);
    }
  });
  it('охрана без маны — не нападает (заклинание удалено, стрелок снят); жрец Природы сам не колдует', () => {
    const f = arena();
    const pr = priestAt(f, SUN, 60, 60), nat = priestAt(f, NATURE, 60, 64), t = foe(f, 64, 62);
    frame(f); freeze(t);
    f.s.save.game.tribes[0].mana[NATURE] = 1000;
    for (let i = 0; i < 100; i++) frame(f);
    expect(ofType(f.events, 'spellStarted')).toEqual([]);
    expect(ofType(f.events, 'spellEnded').length).toBeGreaterThan(0); // SPELLSTAT_PHANTOM: созданные и удалённые объекты
    expect(fightOf(nat).spell ?? 0).toBe(0);
    void pr;
  });
  it('выход из провинции: деструкторы — Moon2 снимает щит, Moon6 убивает воинов; список пуст', () => {
    // этап 39: поле 60 × 60 клеток карты — рамка «малой карты» пуста, и при выходе ReplaceToSmallMap (FUN_081c98d0) убивал бы всех
    // (Man_Die) до деструкторов; поле — как у провинций игры (рамка [0x14, W − 0x14) × [0x28, H − 0x28) не пуста)
    const f = arena(undefined, 100, 200); f.s.save.game.tribes[0].mana = [1000, 1000, 1000, 1000, 1000]; // число: клеток карты
    const pr = priestAt(f, MOON, 60, 60, { high: true }), p2 = priestAt(f, MOON, 70, 70, { high: true });
    frame(f);
    frame(f, [{ type: 'cast', tribe: 0, province: f.province, spell: 8, caster: pr.index }, { type: 'cast', tribe: 0, province: f.province, spell: 12, caster: p2.index }]);
    until(f, () => pr.meleeRes === P.Moon2_ShieldPercent && ofType(f.events, 'spellCast').length === 2, 200);
    for (let i = 0; i < 30; i++) frame(f);
    const p = f.s.save.game.realm.provinces.items[f.province];
    const stones = p.men[0].singles.filter(m => m.caste === 4);
    expect(stones.length).toBe(P.Moon6_Warriors);
    frame(f, [{ type: 'leaveProvince' }]);
    expect([pr.meleeRes, magicOf(p).spells.length, stones.every(m => m.cur[0] === 0)]).toEqual([0, 0, true]);
  });
  it('команда cast: отказы и приказ жрецу через тело', () => {
    const f = arena(); f.s.save.game.tribes[0].mana[MOON] = 100;
    const pr = priestAt(f, MOON, 60, 60);
    const why = (c: Partial<Extract<Command, { type: 'cast' }>>) => {
      const n = f.events.length;
      frame(f, [{ type: 'cast', tribe: 0, spell: 7, province: f.province, ...c } as Command]);
      const e = f.events.slice(n).find(x => x.type === 'unhandled');
      return e && e.type === 'unhandled' ? e.reason : 'ok';
    };
    expect(why({ caster: pr.index, spell: 11 })).toBe('magic: Shroud of the Moon: the caster does not know this spell');
    expect(why({})).toBe('magic: no caster');
    expect(why({ caster: pr.index, tribe: 1 })).toBe('magic: no caster');
    expect(why({ caster: pr.index, province: 9999 })).toBe('magic: no such province');
    expect(why({ caster: pr.index, spell: 40 })).toBe('magic: no spell 40 (1…33)');
    expect(why({ caster: pr.index })).toBe('magic: Anger of the Moon: a target man is needed');
    expect(why({ caster: pr.index, spell: 9 })).toBe('magic: White Wind: a target cell x, y is needed');
    expect(why({ caster: pr.index, spell: 9, x: 62, y: 60 })).toBe('ok');
    expect(why({ caster: pr.index, spell: 8 })).toBe('ok');
    const s = start(), i = hallIndex(s), m = priest(s, hall(s), MOON);
    const ctx = ctxOf(s);
    castCommand(s, { type: 'cast', tribe: 0, spell: 7, province: i, caster: m.index, target: m.index }, ctx);
    expect(ctx.events[0]).toMatchObject({ type: 'unhandled', reason: 'magic: no battle (men bodies) in the province' });
  });
});

describe('объект cSpell (magic/cast.ts) — mechanics.md §1', () => {
  it('cSpellStat: stat[племя][номер] += {1, урон} (u32 LE, 11 × 34 × 8 байт ❓ раскладка)', () => {
    const s = start();
    s.save.game.realm.spellStat = new Array(0xbb0).fill(0);
    addSpellStat(s, 1, 7, 300); addSpellStat(s, 1, 7, 0x1000000); addSpellStat(s, 11, 7, 1);
    const o = (34 + 7) * 8, b = s.save.game.realm.spellStat;
    expect(b.slice(o, o + 8)).toEqual([2, 0, 0, 0, 0x2c, 1, 0, 1]);
  });
  it('нет класса / не колдун — create null; дальность: *_Range или 3·обзор − 3; модуль: шов и выход', () => {
    const f = arena(); const pr = priestAt(f, STARS, 60, 60);
    const v = put(f, 'Vampire', 62, 60, 0), sl = put(f, 'Slave', 63, 60, 0);
    frame(f);
    const ctx = { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} };
    const sc = spellCaster(ctx, SPELL_CLASSES);
    const body = { ...({} as Parameters<typeof sc.create>[6]) };
    expect(spellCaster(ctx, {}).create(f.s, f.province, pr, 0, { man: 0, x: 0, y: 0 }, 'spell', body)).toBeNull(); // нет класса
    expect(sc.create(f.s, f.province, sl, 0, { man: 0, x: 0, y: 0 }, 'spell', body)).toBeNull();
    const fake: SpellClass = { sprite: null, aim: 'none', tick: () => true };
    const sc2 = spellCaster(ctx, { 31: fake });
    const realBody = f.mods.combat.spellBody!(f.s, f.province, ctx)!;
    const r = sc2.create(f.s, f.province, v, 0, { man: 0, x: 0, y: 0 }, 'spell', realBody)!;
    expect(r.enough).toBe(true); // сфера 5 — без проверки маны
    expect(sc2.range(f.s, f.province, r.id, realBody)).toBe(realBody.vision(v) * 3 - 3);
    expect([sc2.range(f.s, f.province, 999, realBody), sc2.process(f.s, f.province, 999, realBody)]).toEqual([0, true]);
    sc2.release(f.s, f.province, r.id, realBody); // не в ufoList — удалить
    expect(magicOf(f.s.save.game.realm.provinces.items[f.province]).spells).toEqual([]);
    const mod = originalMagic();
    expect([mod.impl, typeof mod.caster, typeof mod.provinceLeave]).toEqual(['original', 'function', 'function']);
    mod.provinceFrame(f.s, f.province, ctx);
    leaveProvinceSpells(f.s, 9999, ctx, SPELL_CLASSES);
    void DOING;
  });
});
