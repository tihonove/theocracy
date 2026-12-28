// Пирамиды (src/magic/pyramid.ts): приток маны cPyramidBuilding::Tick 0x81b9ba0, жертва Pyramid_StartSacrifice 0x81b9e40,
// церемония Pyramid_CanCeremony 0x81ba0d0 / DoCeremony 0x81ba2f0 — stages/4-balance/out/balance/mana.md §2, §3, §5.
// Числа «Что проверить в эталоне» (mana.md) — таблицами; сверены с эталоном ✅: приток m-inflow, жертва m-sacrifice, церемония
// m-ceremony (stages/9-magic/out/records/mana.json; тест по срезу — magic-oracle-mana.test.ts).
import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES, SECONDS_PER_DAY, resolveModules, stepInPlace, type GameState, type Command } from '../src/core/index.ts';
import {
  PYRAMID_TYPES, canCeremony, canSacrifice, doCeremony, highPriestCandidate, jewelsMissing, manaPeriod, originalMagic,
  pyramidKind, pyramidTick, pyramidsPass, sacrificePeriod, startSacrifice, SPHERE,
} from '../src/magic/index.ts';
import { originalEconomy } from '../src/economy/index.ts';
import { addPyramid, ctxOf, hall, hallIndex, manInside, selap, start, withParams, MOON, NATURE, SOUL, STARS, SUN } from './lib/magic.ts';

const P = selap();
const DAY = SECONDS_PER_DAY;
const mana = (s: GameState) => s.save.game.tribes[s.save.game.playerTribe].mana.slice();

describe('mana.md §2 — пирамиды: сфера (vslot49), High (vslot45), период (vslot67)', () => {
  it('10 пирамид: a Soul, b Nature, c Sun, d Moon, e Stars; «2» — High', () => {
    const got = PYRAMID_TYPES.map(t => [BUILDING_TYPES[t], pyramidKind(t)!.sphere, pyramidKind(t)!.high]);
    expect(got).toEqual([
      ['PyramidA1', SOUL, false], ['Pyrama2', SOUL, true], ['Pyramb1', NATURE, false], ['Pyramb2', NATURE, true],
      ['Pyramc2', SUN, true], ['Pyramc1', SUN, false], ['Pyramd2', MOON, true], ['Pyramd1', MOON, false],
      ['Pyrame1', STARS, false], ['Pyrame2', STARS, true],
    ]);
    expect(pyramidKind(BUILDING_TYPES.indexOf('Farm1'))).toBeNull();
  });
  it('период +1 маны: малая SMALLPYRAMID_DAYS_TO_ONE_MANA = 2 суток, High BIGPYRAMID… = 1; жертва SACRIFICE_MINUTES 480 → 8 ч', () => {
    expect([P.SMALLPYRAMID_DAYS_TO_ONE_MANA, P.BIGPYRAMID_DAYS_TO_ONE_MANA, P.SACRIFICE_MINUTES]).toEqual([2, 1, 480]);
    expect(manaPeriod({ sphere: SUN, high: false }, P)).toBe(2 * DAY);
    expect(manaPeriod({ sphere: SUN, high: true }, P)).toBe(DAY);
    expect(sacrificePeriod(P)).toBe(8 * 3600);
  });
});

describe('mana.md §2 — cPyramidBuilding::Tick 0x81b9ba0: +1 мана раз в период, племени игрока', () => {
  // «Что проверить в эталоне» п. 2 (✅ m-inflow: малая +1 за 2 суток, High +1 в сутки): малая за 20 суток → +10, High → +20
  it.each([
    ['Pyramc1', SUN, 20, 10], ['Pyramc2', SUN, 20, 20], ['Pyramd1', MOON, 1, 0], ['Pyramd1', MOON, 3, 1], ['Pyrame2', STARS, 365, 365],
    ['PyramidA1', SOUL, 365, 182],
  ])('%s: %i суток по одной → +%i', (name, sphere, days, gain) => {
    const s = start(), p = hall(s), b = addPyramid(p, name as string);
    for (let d = 0; d < (days as number); d++) pyramidTick(s, b, DAY, P);
    expect(mana(s)[sphere as number]).toBe(gain);
  });
  it('остаток часов маны копится (manaClock %= T): малая — 1,5 суток → 0, ещё 0,5 → +1, часы 0', () => {
    const s = start(), p = hall(s), b = addPyramid(p, 'Pyramc1');
    pyramidTick(s, b, DAY + DAY / 2, P);
    expect([mana(s)[SUN], b.pyramid!.tail[2]]).toEqual([0, DAY + DAY / 2]);
    pyramidTick(s, b, DAY / 2, P);
    expect([mana(s)[SUN], b.pyramid!.tail[2]]).toEqual([1, 0]);
  });
  it('мана идёт племени ИГРОКА, чья бы пирамида ни была 📖', () => {
    const s = start(), p = hall(s), b = addPyramid(p, 'Pyramc2', 3);
    pyramidTick(s, b, DAY, P);
    expect(mana(s)[SUN]).toBe(1);
    expect(s.save.game.tribes[3].mana[SUN]).toBe(0);
  });
  it('потолок MAX_MANA', () => {
    const s = start(), p = hall(s), b = addPyramid(p, 'Pyramc2');
    s.save.game.tribes[0].mana[SUN] = P.MAX_MANA;
    pyramidTick(s, b, 5 * DAY, P);
    expect(mana(s)[SUN]).toBe(P.MAX_MANA);
  });
  it('не пирамида — ничего', () => {
    const s = start(), p = hall(s), b = p.buildings[0];
    pyramidTick(s, b, 10 * DAY, P);
    expect(mana(s)).toEqual([0, 0, 0, 0, 0]);
  });
});

describe('mana.md §3 — Pyramid_StartSacrifice 0x81b9e40 и выдача жертв в Tick', () => {
  // «Что проверить в эталоне» п. 3 (✅ m-sacrifice): 10 рабов гибнут сразу; за первые сутки +70 (2 жертвы — mana.md ждал 105,
  // но сравнение строгое, SACRIFICE_STRICT), за 4 суток — 350
  it('10 рабов: сразу умирают; очередь — каста 25, 10 × 35; сутки → +70 (period < clock: 2 жертвы, ✅ m-sacrifice); 4 суток → 350', () => {
    const s = start(), p = hall(s), b = addPyramid(p, 'Pyramd1');
    for (let i = 0; i < 10; i++) manInside(s, p, b, 'Slave');
    expect(canSacrifice(p, b)).toBe(true);
    expect(startSacrifice(p, b)).toBe(10);
    expect([b.workers.length, b.menInside, b.assignedMen[25], b.pyramid!.unk230, b.pyramid!.tail[1]]).toEqual([0, 0, 0, 1, 25]);
    expect([b.pyramid!.victimsLeft[25], b.pyramid!.manaPerVictim[25]]).toEqual([10, 35]);
    expect(canSacrifice(p, b)).toBe(false);
    pyramidTick(s, b, DAY, P);
    // малая Moon за сутки ещё не дала +1 (период 2 суток); жертвы: clock 86400: выдача при 86400 и 57600, при 28800 —
    // нет (28800 < 28800 ложно) → 2 выдачи = 70, остаток часов 28800 (SACRIFICE_STRICT, ✅ m-sacrifice)
    expect(mana(s)[MOON]).toBe(70);
    pyramidTick(s, b, 3 * DAY, P);
    expect(mana(s)[MOON]).toBe(350 + 2);
    expect([b.pyramid!.unk230, b.pyramid!.tail[1], b.pyramid!.victimsLeft[25], b.pyramid!.manaPerVictim[25]]).toEqual([0, 42, 0, 0]);
  });
  it('выдача — строго «period < clock»: ровно 8 ч не выдаёт, 8 ч + 1 с — выдаёт', () => {
    const s = start(), p = hall(s), b = addPyramid(p, 'Pyramc2');
    manInside(s, p, b, 'Slave');
    startSacrifice(p, b);
    pyramidTick(s, b, 8 * 3600, P);
    expect(mana(s)[SUN]).toBe(0);
    pyramidTick(s, b, 1, P);
    expect(mana(s)[SUN]).toBe(35);
  });
  it('рабы на обучении (School_SlavesNeeded = min(count, назначено)) не гибнут; прочие — гибнут, даже жрец 📖', () => {
    const s = start(), p = hall(s), b = addPyramid(p, 'Pyramc1');
    b.school!.educateCount = 2;
    const keep = [manInside(s, p, b, 'Slave'), manInside(s, p, b, 'Slave')];
    const priestIn = manInside(s, p, b, 'JudasPriest', { xp: 1000, assign: false });
    manInside(s, p, b, 'Slave');
    expect(startSacrifice(p, b)).toBe(2);
    expect(b.workers).toEqual(keep.map(m => m.index));
    expect(priestIn.cur[0]).toBe(0);
    // средняя мана на голову по кастам: жрец 450, раб 35
    expect([b.pyramid!.victimsLeft[0], b.pyramid!.manaPerVictim[0], b.pyramid!.victimsLeft[25], b.pyramid!.manaPerVictim[25]]).toEqual([1, 450, 1, 35]);
    expect(b.pyramid!.tail[1]).toBe(0);
    pyramidTick(s, b, DAY, P);
    expect(mana(s)[SUN]).toBe(450 + 35);
  });
  it('educateCount урезается до назначенных рабов (запись School_SlavesNeeded)', () => {
    const s = start(), p = hall(s), b = addPyramid(p, 'Pyramc1');
    b.school!.educateCount = 5;
    manInside(s, p, b, 'Slave');
    expect(canSacrifice(p, b)).toBe(false);
    expect(b.school!.educateCount).toBe(1);
  });
  it('вторая жертва при идущей: среднее × число → сумма, затем снова среднее (целое деление)', () => {
    const s = start(), p = hall(s), b = addPyramid(p, 'Pyramc1');
    manInside(s, p, b, 'Swordsman', { xp: 0 }); // 60
    startSacrifice(p, b);
    manInside(s, p, b, 'Swordsman', { xp: 1000 }); // 90
    startSacrifice(p, b);
    expect([b.pyramid!.victimsLeft[26], b.pyramid!.manaPerVictim[26]]).toEqual([2, 75]);
    manInside(s, p, b, 'Swordsman', { xp: 50 }); // 62
    startSacrifice(p, b);
    expect([b.pyramid!.victimsLeft[26], b.pyramid!.manaPerVictim[26]]).toEqual([3, 70]); // (150 + 62) / 3 = 70,67 → 70
  });
  it('несколько каст: выдаются по возрастанию касты', () => {
    const s = start(), p = hall(s), b = addPyramid(p, 'Pyramc2');
    manInside(s, p, b, 'Swordsman'); // 26: 60
    manInside(s, p, b, 'Slave'); // 25: 35
    startSacrifice(p, b);
    pyramidTick(s, b, 8 * 3600 + 1, P);
    expect(mana(s)[SUN]).toBe(35);
    pyramidTick(s, b, 8 * 3600, P);
    expect(mana(s)[SUN]).toBe(95);
    expect(b.pyramid!.unk230).toBe(0);
  });
  it('без полей пирамиды — 0 жертв, нельзя', () => {
    const s = start(), p = hall(s), b = addPyramid(p, 'Pyramc2');
    delete b.pyramid;
    expect(startSacrifice(p, b)).toBe(0);
    expect(canSacrifice(p, b)).toBe(false);
  });
});

describe('mana.md §5 — церемония верховного жреца: CanCeremony 0x81ba0d0, FindHighPriestCandidate 0x81ba150, DoCeremony 0x81ba2f0', () => {
  const setup = (name = 'Pyramc2', xp = 1000, sphere = SUN, jewels = 450) => {
    const s = start(), p = hall(s), b = addPyramid(p, name);
    s.save.game.tribes[0].jewel = jewels;
    const m = manInside(s, p, b, ['JudasPriest', 'JudasPriest2', 'JudasPriest3', 'JudasPriest4', 'JudasPriest5'][sphere], { xp, sphere, assign: false });
    return { s, p, b, m };
  };
  it('EGY_DB_FOPAP_ARA 200, HIGHPRIEST_MINXP 1000', () => {
    expect([P.EGY_DB_FOPAP_ARA, P.HIGHPRIEST_MINXP]).toEqual([200, 1000]);
  });
  // «Что проверить в эталоне» п. 4 (✅ m-ceremony): XP ≥ 1000, High, ≥ 200 → доступна; после −200, вторая той же сферы
  // недоступна. Выход жреца из здания — по коду (LeaveBuilding); в записи жрец остался ❓ — magic-oracle-mana.test.ts
  it('можно: High, жрец сферы с xp 1000, 450 драгоценностей → −200, верховный, флаг сферы, вышел из здания; вторая — нельзя', () => {
    const { s, p, b, m } = setup();
    expect(canCeremony(s, p, b, P)).toBe(m);
    expect(doCeremony(s, p, b, P)).toBe(m);
    expect([s.save.game.tribes[0].jewel, m.isHighPriest, m.poisonImmune, s.save.game.tribes[0].hasHighPriest[SUN], m.building]).toEqual([250, 1, 1, 1, 0]);
    const m2 = manInside(s, p, b, 'JudasPriest', { xp: 1000, sphere: SUN, assign: false });
    expect(highPriestCandidate(p, b, P)).toBe(m2);
    expect(canCeremony(s, p, b, P)).toBeNull();
    expect(doCeremony(s, p, b, P)).toBeNull();
  });
  it.each([
    ['малая пирамида', 'Pyramc1', 1000, SUN, 450],
    ['опыт 999', 'Pyramc2', 999, SUN, 450],
    ['199 драгоценностей', 'Pyramc2', 1000, SUN, 199],
    ['жрец чужой сферы', 'Pyramd2', 1000, SUN, 450],
  ])('нельзя: %s', (_, name, xp, sphere, jewels) => {
    const { s, p, b } = setup(name as string, xp as number, sphere as number, jewels as number);
    expect(canCeremony(s, p, b, P)).toBeNull();
  });
  it('JewelsMissing: 200 − казна, не меньше 0', () => {
    const { s, p } = setup('Pyramc2', 1000, SUN, 150);
    expect(jewelsMissing(s, p, P)).toBe(50);
    s.save.game.tribes[0].jewel = 300;
    expect(jewelsMissing(s, p, P)).toBe(0);
  });
  it('раб внутри — не кандидат; кандидат — первый подходящий', () => {
    const { s, p, b, m } = setup();
    b.workers.unshift(manInside(s, p, b, 'Slave').index);
    expect(highPriestCandidate(p, b, P)).toBe(m);
    expect(highPriestCandidate(p, p.buildings[0], P)).toBeNull();
  });
});

describe('mana.md §2 — проход провинций (шов MagicModule.provincesPass, до экономики)', () => {
  it('pyramidsPass: только провинции игрока, готовые и не снесённые; Δt = (сегодня − lastEmulateDay)·86400 без ограничения сутками кадра (этап 20, Р-2: ✅ c6 этапа 13)', () => {
    const s = start(), p = hall(s), day = s.save.game.realm.day;
    const ok = addPyramid(p, 'Pyramc2'), build = addPyramid(p, 'Pyramd2'), gone = addPyramid(p, 'Pyrame2');
    build.underConstruction = 1; gone.unkB9 = 1;
    const other = s.save.game.realm.provinces.items.find(x => x.owner !== 0)!;
    addPyramid(other, 'Pyrama2', other.owner);
    p.lastEmulateDay = day - 3;
    other.lastEmulateDay = day - 3;
    pyramidsPass(s, 3, P);
    expect(mana(s)).toEqual([3, 0, 0, 0, 0]);
    expect(ok.pyramid!.tail[2]).toBe(0);
    pyramidsPass(s, 1, P); // экономика не сдвинула дату (заглушка) — Δt снова 3 суток: сутки кадра не ограничивают (Province_Emulate)
    expect(mana(s)[SUN]).toBe(6);
    p.lastEmulateDay = day;
    pyramidsPass(s, 1, P);
    p.lastEmulateDay = 0;
    pyramidsPass(s, 1, P);
    expect(mana(s)[SUN]).toBe(6);
    p.lastEmulateDay = day - 361; // число: прыжок консолью date (c6 этапа 13: 361 сутки) — приток за весь прыжок одним проходом
    pyramidsPass(s, 1, P);
    expect(mana(s)[SUN]).toBe(6 + 361); // High Sun — +1 в сутки
  });
  it('такт ядра: Realm, 7 суток по одной с экономикой — High Sun +7, малая Moon +3 (остаток часов — сутки)', () => {
    const s = start(), p = hall(s);
    expect(p.lastEmulateDay).toBe(s.save.game.realm.day); // новая партия: дата эмуляции — сегодня
    const sun = addPyramid(p, 'Pyramc2'), moon = addPyramid(p, 'Pyramd1');
    const mods = resolveModules('economy=original,magic=original', { economy: { original: originalEconomy }, magic: { original: () => originalMagic() } });
    s.timer.locks = 0;
    for (let d = 0; d < 7; d++) stepInPlace(s, { dtUs: s.save.game.realm.msPerDay * 1000 }, mods, P);
    expect([mana(s)[SUN], mana(s)[MOON], sun.pyramid!.tail[2], moon.pyramid!.tail[2]]).toEqual([7, 3, 0, DAY]);
    expect(p.lastEmulateDay).toBe(s.save.game.realm.day);
  });
});

describe('команды пирамиды (sacrifice, ceremony) через модуль', () => {
  const run = (s: GameState, c: Command) => { const ctx = ctxOf(s); const ok = originalMagic().command!(s, c, ctx); return { ok, ev: ctx.events }; };
  it('sacrifice: жертвы и событие; повтор без людей — unhandled', () => {
    const s = start(), p = hall(s), i = hallIndex(s), b = addPyramid(p, 'Pyramc2');
    manInside(s, p, b, 'Slave'); manInside(s, p, b, 'Slave');
    expect(run(s, { type: 'sacrifice', tribe: 0, province: i, building: b.index }).ev).toEqual([{ type: 'sacrificeStarted', province: i, building: b.index, victims: 2 }]);
    expect(run(s, { type: 'sacrifice', tribe: 0, province: i, building: b.index }).ev[0]).toMatchObject({ type: 'unhandled' });
  });
  it('ceremony: верховный жрец и событие; нельзя — unhandled', () => {
    const s = start(), p = hall(s), i = hallIndex(s), b = addPyramid(p, 'Pyramc2');
    const m = manInside(s, p, b, 'JudasPriest', { xp: 1000, sphere: SUN, assign: false });
    expect(run(s, { type: 'ceremony', tribe: 0, province: i, building: b.index }).ev).toEqual([{ type: 'highPriest', province: i, building: b.index, man: m.index, sphere: SUN }]);
    expect(run(s, { type: 'ceremony', tribe: 0, province: i, building: b.index }).ev[0]).toMatchObject({ type: 'unhandled', reason: 'magic: the ceremony is not available' });
  });
  it('нет пирамиды / чужое племя / стройка / не команда магии', () => {
    const s = start(), p = hall(s), i = hallIndex(s), b = addPyramid(p, 'Pyramc2');
    expect(run(s, { type: 'sacrifice', tribe: 0, province: i, building: 9999 }).ev[0]).toMatchObject({ reason: 'magic: no pyramid' });
    expect(run(s, { type: 'sacrifice', tribe: 2, province: i, building: b.index }).ev[0]).toMatchObject({ reason: 'magic: no pyramid' });
    expect(run(s, { type: 'ceremony', tribe: 0, province: 9999, building: b.index }).ev[0]).toMatchObject({ reason: 'magic: no pyramid' });
    b.underConstruction = 1;
    expect(run(s, { type: 'ceremony', tribe: 0, province: i, building: b.index }).ev[0]).toMatchObject({ reason: 'magic: the pyramid is still being built' });
    expect(run(s, { type: 'pause' }).ok).toBe(false);
  });
  it('High-пирамида Soul: по изменённому selap (BIGPYRAMID_DAYS_TO_ONE_MANA 3) — +1 раз в 3 суток', () => {
    const s = start(), p = hall(s), b = addPyramid(p, 'Pyrama2');
    const P3 = withParams({ BIGPYRAMID_DAYS_TO_ONE_MANA: 3 });
    for (let d = 0; d < 9; d++) pyramidTick(s, b, DAY, P3);
    expect(mana(s)[SPHERE.soul]).toBe(3);
  });
});
