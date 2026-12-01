// Этап 44: разовая материализация армии-числа оригинала в людей для племён своего ИИ (stages/43-ai2-design/out/design.md
// §2.3) — функциями оригинала через делегата; признак «материализовано» выводится из мира (§2.6). И `runs` экономики при
// ai=own (§2.8): провинции игрока и своих племён, кроме запертых миссией; при ai=original — как было.
import { describe, expect, it } from 'vitest';
import {
  describeModules, menOf, newGame, resolveModules, saveGame, stepInPlace,
  type AiModule, type Command, type GameEvent, type GameState, type SimContext,
} from '../../src/core/index.ts';
import { AI2_ENV, ownRuns, PLAY_MODULES, REGISTRY } from '../../src/registry.ts';
import { economyRuns, isMaterialized, liveMen, materialize, neverLocked, ownAi, ownProvinces } from '../../src/ai2/index.ts';
import { playerOnly } from '../../src/economy/index.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { soakWorld } from '../playthrough/lib/soak-world.ts';
import { gameFile } from '../lib/data.ts';

const files = diskFiles();
const OWN = [1, 2, 3, 4, 5]; // число: племена своего ИИ в Prophecy (игрок — 0)
const start = (): GameState => newGame(gameFile('data/campaign/init.dat'));
const spec = (ai: string) => PLAY_MODULES.replace('ai=original', `ai=${ai}`);
const run = (s: GameState, mods: ReturnType<typeof resolveModules>, sw: Awaited<ReturnType<typeof soakWorld>>, commands: Command[]) =>
  stepInPlace(s, { dtUs: 0, commands }, mods, sw.params, sw.world);

describe('признак «материализовано» — из мира', () => {
  it('init.dat: память на шаге 0 с мусором в армиях — нет; шаг 0 и армии 0 — да; памяти нет — да; армия ≠ 0 или шаг ≠ 0 — нет', () => {
    const s = start();
    for (const t of OWN) expect(isMaterialized(s, t), `племя ${t}`).toBe(false);
    const ai = s.save.game.empireAI[1]!;
    ai.provinces.forEach(p => { p.army = 0; p.armyRemainder = 0; });
    expect(isMaterialized(s, 1)).toBe(true);
    ai.provinces[3].armyRemainder = 1; // число: любая запись
    expect(isMaterialized(s, 1)).toBe(false);
    ai.provinces[3].armyRemainder = 0; ai.state = 1;
    expect(isMaterialized(s, 1)).toBe(false);
    expect(isMaterialized(s, 99)).toBe(true); // число: племени нет — нечего материализовать
  });
});

describe('материализация (design.md §2.3)', () => {
  it('ровно функции оригинала: шаг 0 → SpawnArmy + PlaceWorkers по своим незапертым провинциям → память: шаг 0, армии 0', async () => {
    const a = start(), b = start();
    const sw = await soakWorld(files, () => a);
    const own = resolveModules(spec('own'), REGISTRY), orig = resolveModules(PLAY_MODULES, REGISTRY);
    const ev: GameEvent[] = [];
    for (const t of OWN) ev.push(...run(a, own, sw, [{ type: 'ai2Materialize', tribe: t }]));
    // то же руками: команды оригинального ИИ в том же порядке, затем обнуление памяти
    for (const t of OWN) {
      const cmds: Command[] = [{ type: 'aiEmpireStep', tribe: t }];
      run(b, orig, sw, cmds);
      const provs = ownProvinces(b, t, AI2_ENV.locked);
      run(b, orig, sw, provs.flatMap(province => [{ type: 'aiSpawnArmy', tribe: t, province }, { type: 'aiPlaceWorkers', tribe: t, province }] as Command[]));
      const ai = b.save.game.empireAI[t]!;
      ai.state = 0; ai.provinces.forEach(p => { p.army = 0; p.armyRemainder = 0; });
    }
    expect(saveGame(a)).toEqual(saveGame(b));
    const mat = ev.filter(e => e.type === 'ai2Materialized') as Extract<GameEvent, { type: 'ai2Materialized' }>[];
    expect(mat.map(e => e.tribe)).toEqual(OWN);
    for (const e of mat) {
      expect(e.step0).toBe(true);
      expect(e.men, `племя ${e.tribe}`).toBeGreaterThan(100); // число: сотни людей на племя (F «Σармий» С1)
      expect(isMaterialized(a, e.tribe)).toBe(true);
      expect(e.provinces).toEqual(ownProvinces(a, e.tribe, AI2_ENV.locked));
    }
    // запертые миссией провинции своих племён — без людей своего ИИ из числа
    const P = a.save.game.realm.provinces.items;
    const locked = P.flatMap((p, i) => (OWN.includes(p.owner) && AI2_ENV.locked(a, i) ? [i] : []));
    for (const i of locked) expect(liveMen(a, i, P[i].owner), `провинция ${i}`).toBe(liveMen(start(), i, P[i].owner));
    // повторная команда — ничего
    const again = saveGame(a);
    expect(run(a, own, sw, [{ type: 'ai2Materialize', tribe: 1 }]).some(e => e.type === 'ai2Materialized')).toBe(false);
    expect(saveGame(a)).toEqual(again);
  });
  it('think своего племени: не материализовано — только ai2Materialize (правила не спрашиваются); потом — правила', () => {
    const s = start(), asked: number[] = [];
    const m = ownAi({ impl: 'x', think: () => [] }, o => { asked.push(o.tribe); return []; });
    const ctx = { params: {}, rng: { count: 0, x: 0 }, emit: () => {}, dispatch: () => {} } as unknown as SimContext;
    expect(m.think({ tribe: 2, state: s, memory: s.save.game.empireAI[2] }, ctx)).toEqual([{ type: 'ai2Materialize', tribe: 2 }]);
    expect(asked).toEqual([]);
    const ai = s.save.game.empireAI[2]!; ai.provinces.forEach(p => { p.army = 0; p.armyRemainder = 0; });
    expect(m.think({ tribe: 2, state: s, memory: ai }, ctx)).toEqual([]);
    expect(asked).toEqual([2]);
  });
  it('команда: чужому (6, 7, игроку) — не исполнена; делегата без command — ничего не ломает', () => {
    const s = start(), calls: string[] = [];
    const d: AiModule = { impl: 'spy', think: () => [], command: (_s, c) => { calls.push(c.type); return true; } };
    const ctx = { params: {}, rng: { count: 0, x: 0 }, emit: () => {}, dispatch: () => {} } as unknown as SimContext;
    const m = ownAi(d);
    for (const t of [0, 6, 7]) expect(m.command!(s, { type: 'ai2Materialize', tribe: t }, ctx), `племя ${t}`).toBe(false);
    expect(calls).toEqual([]);
    expect(m.command!(s, { type: 'ai2Materialize', tribe: 3 }, ctx)).toBe(true); // число: своё племя
    expect(calls[0]).toBe('aiEmpireStep'); // шаг 0 — делегату
    expect(isMaterialized(s, 3)).toBe(true);
    const s2 = start();
    materialize(s2, 4, { impl: 'x', think: () => [] }, neverLocked, ctx); // делегат без command: людей нет, память обнулена
    expect(isMaterialized(s2, 4)).toBe(true);
    materialize(s2, 99, d, neverLocked, ctx); // число: памяти нет — ничего
    // сохранение партии оригинала: автомат не на шаге 0, у армий остатки — шаг 0 не делается, остатки тоже обнуляются
    const s3 = start(), ai3 = s3.save.game.empireAI[5]!; // число: Teotitlan
    ai3.state = 2; ai3.provinces.forEach(p => { p.army = 10; p.armyRemainder = 7; }); // число: шаг «поход», армии, остатки
    calls.length = 0;
    const ev: GameEvent[] = [];
    materialize(s3, 5, d, neverLocked, { ...ctx, emit: e => { ev.push(e); } }); // число: то же племя
    expect(calls.includes('aiEmpireStep')).toBe(false);
    expect(calls.filter(c => c === 'aiSpawnArmy').length).toBe(ownProvinces(s3, 5, neverLocked).length); // число: то же
    expect(ev).toEqual([expect.objectContaining({ type: 'ai2Materialized', tribe: 5, step0: false })]); // число: то же
    expect(isMaterialized(s3, 5)).toBe(true); // число: то же
  });
  it('в такте: первые сутки ai=own — материализация всех своих племён; при ai=original — ничего этого нет', async () => {
    const s = start(), o = start();
    const sw = await soakWorld(files, () => s);
    const own = resolveModules(spec('own'), REGISTRY), orig = resolveModules(PLAY_MODULES, REGISTRY);
    own.economy.loaded?.(s, sw.params); orig.economy.loaded?.(o, sw.params);
    s.timer.locks = 0; o.timer.locks = 0;
    const ev = stepInPlace(s, { dtUs: s.save.game.realm.msPerDay * 1000 }, own, sw.params, sw.world); // число: мс → мкс
    const ev0 = stepInPlace(o, { dtUs: o.save.game.realm.msPerDay * 1000 }, orig, sw.params, sw.world); // число: мс → мкс
    expect(ev.filter(e => e.type === 'ai2Materialized').map(e => (e as { tribe: number }).tribe)).toEqual(OWN);
    expect(ev0.some(e => e.type === 'ai2Materialized')).toBe(false);
    const people = (st: GameState, t: number) => st.save.game.realm.provinces.items.reduce((a, p) => a + (p.men[t] ? menOf(p.men[t]).length : 0), 0);
    for (const t of OWN) expect(people(s, t), `племя ${t}`).toBeGreaterThan(people(o, t));
  });
});

describe('runs экономики при ai=own (design.md §2.8)', () => {
  it('провинции игрока и своих племён, кроме запертых миссией; нейтралы, испанцы — нет', () => {
    const s = start(), P = s.save.game.realm.provinces.items;
    const idx = (pred: (o: number, i: number) => boolean) => P.flatMap((p, i) => (pred(p.owner, i) ? [i] : []));
    const player = idx(o => o === 0), mine = idx((o, i) => OWN.includes(o) && !AI2_ENV.locked(s, i));
    const locked = idx((o, i) => OWN.includes(o) && AI2_ENV.locked(s, i)), other = idx(o => o >= 6); // число: 6, 7 — испанцы, нейтралы
    expect(mine.length).toBeGreaterThan(20); // число: ~28 провинций племён 1…5 минус запертые
    expect(other.length).toBeGreaterThan(0);
    for (const i of [...player, ...mine]) expect(ownRuns(s, P[i]), `провинция ${i}`).toBe(true);
    for (const i of [...locked, ...other]) expect(ownRuns(s, P[i]), `провинция ${i}`).toBe(false);
    for (const i of [...mine, ...locked, ...other]) expect(playerOnly(s, P[i]), `провинция ${i}`).toBe(false);
    expect(economyRuns(s, 999, neverLocked)).toBe(false); // число: нет провинции
    expect(economyRuns(s, player[0], () => true)).toBe(true); // провинция игрока — всегда
  });
  it('сборка: ai=own + economy=original — экономика с ownRuns (impl тот же); ai=original — экономика оригинала как была', () => {
    const own = resolveModules(spec('own'), REGISTRY), orig = resolveModules(PLAY_MODULES, REGISTRY);
    expect(describeModules(own)).toEqual({ ...describeModules(orig), ai: 'own' });
    expect(own.economy.provincesPass).not.toBe(orig.economy.provincesPass);
    expect(resolveModules(PLAY_MODULES, REGISTRY).economy.provincesPass).toBe(orig.economy.provincesPass); // оригинал — та же функция
    expect(resolveModules(spec('own').replace('economy=original', 'economy=stub'), REGISTRY).economy.impl).toBe('stub'); // без экономики — не трогаем
  });
  it('в такте: при ai=own своя провинция ест и рождает (событие born, сытость убывает), при ai=original — заморожена', async () => {
    const s = start(), o = start();
    const sw = await soakWorld(files, () => s);
    const own = resolveModules(spec('own'), REGISTRY), orig = resolveModules(PLAY_MODULES, REGISTRY);
    own.economy.loaded?.(s, sw.params); orig.economy.loaded?.(o, sw.params);
    s.timer.locks = 0; o.timer.locks = 0;
    const evs: GameEvent[] = [], evo: GameEvent[] = [];
    for (let d = 0; d < 60; d++) { // число: суток
      evs.push(...stepInPlace(s, { dtUs: s.save.game.realm.msPerDay * 1000 }, own, sw.params, sw.world)); // число: мс → мкс
      evo.push(...stepInPlace(o, { dtUs: o.save.game.realm.msPerDay * 1000 }, orig, sw.params, sw.world)); // число: мс → мкс
    }
    const ownerOf = (st: GameState, i: number) => st.save.game.realm.provinces.items[i].owner;
    expect(evs.some(e => e.type === 'born' && OWN.includes(ownerOf(s, e.province)))).toBe(true);
    expect(evo.some(e => e.type === 'born' && OWN.includes(ownerOf(o, e.province)))).toBe(false);
    // экономика ведёт свои провинции: lastEatDay каждой незапертой — сегодня, а у запертых тоже (оригинал двигает день и
    // замороженным), но еда в них не тратится
    const P = s.save.game.realm.provinces.items, P0 = start().save.game.realm.provinces.items;
    const food = (p: (typeof P)[number]) => p.buildings.reduce((a, b) => a + b.stock[0] + b.stock[1], 0); // число: corn, meat
    const mine = P.flatMap((p, i) => (OWN.includes(p.owner) && !AI2_ENV.locked(s, i) ? [i] : []));
    expect(mine.some(i => food(P[i]) < food(P0[i]))).toBe(true);
    for (const i of P.flatMap((p, k) => (p.owner === 7 ? [k] : []))) expect(food(P[i]), `нейтралы ${i}`).toBe(food(P0[i])); // число: нейтралы заморожены
  }, 60_000);
});
