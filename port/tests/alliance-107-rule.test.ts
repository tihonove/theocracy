// Этап 107, замечание 76: правило войны союзника-«красных» и зерно ГСЧ — без файлов игры (CI). Мир — собранный здесь: провинции
// в линию, дороги между соседними. EmpireAI_CalculateDiplomacy 0x8052ae0, FindNeighbourTribes 0x8052da0; зерно — Load Game
// 0x8144a0a (RandomServer = {0, 0x2a}). Разбор — stages/107-alliance-random/out/research.md §1, §2.
import { describe, expect, it } from 'vitest';
import { freshRuntime, newGameRng, rngInit, rngNext, type GameState } from '../src/core/index.ts';
import { diplomacy, type AiEnv } from '../src/ai/index.ts';
import { MODES } from '../src/app/web-mode.ts';

const ME = 4, ENEMY = 5, SPAIN = 6, NEUTRAL = 7, TRIBES = 8; // число: Iztahuacan, Teotitlan, испанцы, нейтралы
const REL = { unknown: 0, war: 1, neutral: 3, allied: 5 } as const; // число: cTribe::RelationName 0x815a600
const TODAY = 100_000, YEAR = 365; // число: сегодня (своё), сутки года
const FOUR_YEARS = 4 * YEAR; // число: порог CalculateDiplomacy
const WAR_ALL = 0, EXPANSION = 2, PEACE = 1; // число: diplomacyType tribe%d.dsc

const FROM = 6; // число: первый номер линии — 6…10 не миссионные (MISSION_PROVINCES 0x8053b70: 2, 5, 11…)

/** line — владельцы провинций FROM, FROM + 1, … в линию (дороги между соседними); связь ME с каждым: отношение и сутки с его последней смены. */
function world(line: number[], rel: Record<number, [relation: number, age: number]>, seed?: number): AiEnv & { declared(): number[] } {
  const owners = [...new Array<number>(FROM).fill(3), ...line]; // число: прочие — у незнакомого племени 3, без дорог
  const tribes = Array.from({ length: TRIBES }, () => ({ relation: new Array<number>(TRIBES).fill(REL.unknown), modification: new Array<number>(TRIBES).fill(0) }));
  for (const [k, [r, age]] of Object.entries(rel)) {
    tribes[+k]!.relation[ME] = tribes[ME]!.relation[+k] = r;
    tribes[+k]!.modification[ME] = tribes[ME]!.modification[+k] = TODAY - age;
  }
  const s = { save: { game: { playerTribe: 0, scenarioId: 0, tribes, realm: { day: TODAY,
    provinces: { items: owners.map(owner => ({ owner })) }, crosses: { items: owners.map((_, province) => ({ province })) },
    roads: { items: line.slice(1).map((_, i) => ({ fields: [FROM + i, 0, FROM + i + 1], points: { values: [1] } })) } } } } } as unknown as GameState;
  const out: AiEnv['out'] = [];
  return { s, ai: { tribe: ME, provListTribe: ME, provinces: owners.map(() => ({})) } as unknown as AiEnv['ai'], d: { diplomacyType: EXPANSION } as AiEnv['d'], ctx: { rng: rngInit(seed) } as AiEnv['ctx'], out,
    declared: () => out.map(c => (c as unknown as { other: number }).other) };
}
const run = (w: ReturnType<typeof world>) => { diplomacy(w); return { war: w.declared(), rnd: w.ctx.rng.count }; };
const TEN: [number, number] = [REL.allied, 10 * YEAR]; // союз 10 лет
const seeds = Array.from({ length: 200 }, (_, i) => i * 317 + 1); // число: разные зёрна

describe('война союзника (CalculateDiplomacy 0x8052ae0, тип 2)', () => {
  it('сосед только игрок-союзник — война ему при любом зерне (вероятность 1), одно число ГСЧ', () => {
    for (const k of [undefined, ...seeds]) expect(run(world([ME, 0], { 0: TEN }, k))).toEqual({ war: [0], rnd: 1 });
  });
  it('есть сосед-враг — войны нет, ГСЧ не тронут; тот же враг без общей границы не мешает', () => {
    expect(run(world([0, ME, ENEMY], { 0: TEN, [ENEMY]: [REL.war, 1] }))).toEqual({ war: [], rnd: 0 });
    expect(run(world([ME, 0, ENEMY], { 0: TEN, [ENEMY]: [REL.war, 1] }))).toEqual({ war: [0], rnd: 1 });
  });
  it('соседи-нейтралы (7) или испанцы (6) тоже занимают', () => {
    for (const o of [NEUTRAL, SPAIN]) expect(run(world([0, ME, o], { 0: TEN })), String(o)).toEqual({ war: [], rnd: 0 });
  });
  it('с последней смены отношений — больше 4 лет, не раньше', () => {
    expect(run(world([ME, 0], { 0: [REL.allied, FOUR_YEARS] })).war).toEqual([]);
    expect(run(world([ME, 0], { 0: [REL.allied, FOUR_YEARS + 1] })).war).toEqual([0]);
  });
  it('союз ничем не лучше нейтралитета; незнакомый сосед — не цель и не помеха', () => {
    expect(run(world([ME, 0], { 0: [REL.neutral, 10 * YEAR] })).war).toEqual([0]);
    expect(run(world([1, ME, 0], { 0: TEN, 1: [REL.unknown, 0] })).war).toEqual([0]);
  });
  it('целей несколько — ГСЧ выбирает, кому: ровно одному, каждому достаётся', () => {
    const got = seeds.map(k => run(world([0, ME, 1, ME, 2], { 0: TEN, 1: [REL.neutral, 10 * YEAR], 2: [REL.neutral, 10 * YEAR] }, k)));
    expect(got.every(g => g.war.length === 1 && g.rnd === 1)).toBe(true);
    expect([...new Set(got.map(g => g.war[0]))].sort()).toEqual([0, 1, 2]);
  });
  it('сосед под замком миссии (провинция 11) не в счёт — ни враг, ни цель', () => {
    expect(run(world([0, ME, 0, 0, ME, ENEMY], { 0: TEN, [ENEMY]: [REL.war, 1] }))).toEqual({ war: [0], rnd: 1 }); // число: шестая в линии — 11
  });
  it('тип 1 «мир» (Axocopan, Huatepec) не объявляет никогда', () => {
    const w = world([ME, 0], { 0: TEN }); w.d = { diplomacyType: PEACE } as AiEnv['d'];
    expect(run(w)).toEqual({ war: [], rnd: 0 });
  });
});

// Вариант А (слово человека 2026-12-28): отступление веб-режима, research.md §5. Порог — параметр ALLIED_JOIN_YEARS: здесь он свой, чтобы
// видно было, что число берётся из параметров.
describe('правило веб-режима cedingAllyKeepsPeace: союзник, отдающий провинции, игроку войну не объявляет', () => {
  const JOIN = 7, T = JOIN * YEAR; // число: порог передач в этом мире, лет (не 10 игры)
  const OLD: [number, number] = [REL.allied, T];
  /** Тот же мир с порогом JOIN; on — правило включено. */
  const w = (line: number[], rel: Record<number, [number, number]>, on: boolean, seed?: number, type = EXPANSION) => {
    const x = world(line, rel, seed);
    x.ctx = { ...x.ctx, params: { ALLIED_JOIN_YEARS: JOIN }, ...(on ? { rules: { cedingAllyKeepsPeace: true } } : {}) } as AiEnv['ctx'];
    x.d = { diplomacyType: type } as AiEnv['d'];
    return x;
  };
  it('сосед только игрок — войны нет при любом зерне, ГСЧ не тронут; без правила — война', () => {
    for (const k of seeds) expect(run(w([ME, 0], { 0: OLD }, true, k))).toEqual({ war: [], rnd: 0 });
    expect(run(w([ME, 0], { 0: OLD }, false))).toEqual({ war: [0], rnd: 1 });
  });
  it('есть другой подходящий — война ему, одно число ГСЧ; из нескольких — любому, кроме игрока', () => {
    const N: [number, number] = [REL.neutral, 10 * YEAR];
    for (const k of seeds) expect(run(w([0, ME, 1], { 0: OLD, 1: N }, true, k))).toEqual({ war: [1], rnd: 1 });
    const got = seeds.map(k => run(w([0, ME, 1, ME, 2], { 0: OLD, 1: N, 2: N }, true, k)).war);
    expect([...new Set(got.map(g => g.join()))].sort()).toEqual(['1', '2']);
  });
  it('действует с порога передач: союз на сутки младше — как без правила; ровно порог — уже действует', () => {
    for (const on of [true, false]) expect(run(w([ME, 0], { 0: [REL.allied, T - 1] }, on))).toEqual({ war: [0], rnd: 1 });
    expect(run(w([ME, 0], { 0: [REL.allied, T] }, true)).war).toEqual([]);
  });
  it('только союзник: нейтралитет того же возраста — как без правила; чужой союз не в счёт', () => {
    expect(run(w([ME, 0], { 0: [REL.neutral, T] }, true)).war).toEqual([0]);
    expect(run(w([ME, 1], { 0: OLD, 1: OLD }, true)).war).toEqual([1]);
  });
  it('тип 0 «война всем» (Yaxuna): игрок пропущен, остальным — как прежде', () => {
    const rel = { 0: OLD, 1: [REL.neutral, 10 * YEAR] as [number, number] };
    expect(run(w([0, ME, 1], rel, true, undefined, WAR_ALL))).toEqual({ war: [1], rnd: 0 });
    expect(run(w([0, ME, 1], rel, false, undefined, WAR_ALL))).toEqual({ war: [0, 1], rnd: 0 });
  });
  it('включает его только веб-режим', () => {
    expect(MODES.web.rules).toEqual({ cedingAllyKeepsPeace: true });
    expect(MODES.classic.rules).toEqual({});
  });
});

describe('зерно ГСЧ при загрузке (0x8144a0a)', () => {
  it('состояние вне сохранения: ГСЧ {0, 0x2a}, каждый раз новое — прежняя партия на него не влияет', () => {
    const a = freshRuntime();
    expect(a.rng).toEqual(newGameRng());
    expect(a.rng.main).toEqual({ count: 0, x: 0x2a });
    for (let i = 0; i < 1000; i++) rngNext(a.rng.main); // число: прежняя партия тратит числа
    expect(freshRuntime().rng.main).toEqual({ count: 0, x: 0x2a });
  });
});
