// Швы и заглушки (критерий 12): интерфейсы модулей, заглушки, набор модулей строкой (адрес лаборатории).
import { describe, expect, it } from 'vitest';
import {
  ASPECTS, ASPECT_STAGE, SIM_ASPECTS, STUBS, defaultParams, describeModules, formatModuleSpec, loadGame,
  parseModuleSpec, resolveModules, stepInPlace, type AiModule, type Command, type ModuleRegistry,
  BUILDING_TYPES, provinceStock, RESOURCE_NAMES, type EconomyModule, type GameState,
} from '../src/core/index.ts';
import { gameFile } from './lib/data.ts';

describe('заглушки', () => {
  it('есть у каждого шва: экономика, бой, магия, Realm, ИИ, миссии, звук, часы', () => {
    expect([...ASPECTS]).toEqual(['economy', 'combat', 'magic', 'realm', 'ai', 'missions', 'sound', 'clock']);
    for (const a of ASPECTS) { expect(STUBS[a]().impl).toMatch(/stub|mute|stopped/); expect(ASPECT_STAGE[a]).toBeTruthy(); }
  });
  it('ничего не делают: ИИ без команд, миссии без исхода, часы стоят, звук немой', () => {
    const m = resolveModules();
    const s = loadGame(gameFile('data/campaign/init.dat'));
    const before = JSON.stringify(s);
    const ctx = { params: defaultParams(), rng: s.rng.main, emit: () => {}, dispatch: () => {} };
    m.economy.provincesPass(s, ctx);
    m.combat.provinceFrame(s, 0, ctx);
    m.magic.provinceFrame(s, 0, ctx);
    m.realm.unitsAdvance(s, 3, ctx);
    m.realm.day(s, ctx);
    m.missions.day(s, ctx);
    m.missions.afterDays(s, ctx);
    expect(m.missions.check(s, ctx)).toBeNull();
    expect(m.ai.think({ tribe: 1, state: s, memory: null }, ctx)).toEqual([]);
    m.sound.play([{ type: 'paused' }], s);
    expect(m.clock.nowUs()).toBe(0);
    expect(JSON.stringify(s)).toBe(before);
  });
  it('на заглушках партия идёт: только календарь (10 суток за 10 с)', () => {
    const s = loadGame(gameFile('data/campaign/init.dat'));
    const m = resolveModules();
    stepInPlace(s, { dtUs: 0, commands: [{ type: 'resume' }] }, m, defaultParams());
    for (let i = 0; i < 10; i++) stepInPlace(s, { dtUs: 1_000_000 }, m, defaultParams());
    expect(s.save.game.realm.day).toBe(518068); // ✅ эталон: 10 суток за 10 с (verified.md п. 3)
  });
});

describe('набор модулей строкой', () => {
  it('разбор и обратная запись', () => {
    const sp = parseModuleSpec(' ai=original , economy=stub,,clock=manual');
    expect(sp).toEqual({ ai: 'original', economy: 'stub', clock: 'manual' });
    expect(formatModuleSpec(sp)).toBe('economy=stub,ai=original,clock=manual');
    expect(parseModuleSpec('')).toEqual({});
  });
  it('ошибки: не тот вид, нет аспекта, нет реализации', () => {
    expect(() => parseModuleSpec('ai')).toThrow(/aspect=implementation/);
    expect(() => parseModuleSpec('graphics=x')).toThrow(/no aspect/);
    expect(() => resolveModules('ai=original')).toThrow(/has no implementation “original” \(available: stub\)/);
  });
  it('по умолчанию — заглушки; реестр приложения добавляет настоящие', () => {
    expect(formatModuleSpec(describeModules(resolveModules())))
      .toBe('economy=stub,combat=stub,magic=stub,realm=stub,ai=stub,missions=stub,sound=mute,clock=stopped');
    const greedy: AiModule = { impl: 'greedy', think: o => [{ type: 'train', tribe: o.tribe, province: 0, caste: 1, count: 1 }] };
    const reg: ModuleRegistry = { ai: { greedy: () => greedy } };
    const m = resolveModules('ai=greedy,sound=stub,clock=manual', reg);
    expect(describeModules(m)).toMatchObject({ ai: 'greedy', sound: 'mute', clock: 'manual', economy: 'stub' });
    expect(resolveModules({ ai: 'greedy' }, reg).ai).toBe(greedy);
  });
  it('ИИ, который сам ведёт хозяйство: отдаёт команды игрока (стройка, работы, обучение, поход, дипломатия, магия)', () => {
    const cmds = (t: number): Command[] => [
      { type: 'build', tribe: t, province: 3, building: 5, x: 10, y: 12 },
      { type: 'setJob', tribe: t, province: 3, job: 2, value: 40 },
      { type: 'train', tribe: t, province: 3, caste: 4, count: 5 },
      { type: 'march', tribe: t, from: 3, to: 4, count: 20 },
      { type: 'diplomacy', tribe: t, other: 0, action: 'war' },
      { type: 'cast', tribe: t, spell: 7, province: 4 },
      { type: 'trade', tribe: t, province: 3, resource: 2, amount: 100 },
      { type: 'demolish', tribe: t, province: 3, building: 1 },
    ];
    const seen: string[] = [];
    const m = resolveModules();
    m.ai = { impl: 'manager', think: o => (o.tribe === 2 ? cmds(o.tribe) : []) };
    m.economy = { ...m.economy, command: (_s, c) => { seen.push(c.type); return 'tribe' in c && c.tribe === 2; } };
    const s = loadGame(gameFile('data/campaign/init.dat'));
    s.save.game.playerTribe = 0;
    s.timer.locks = 0;
    const ev = stepInPlace(s, { dtUs: 1_000_000 }, m, defaultParams());
    expect(seen).toEqual(cmds(2).map(c => c.type));
    expect(ev.filter(e => e.type === 'unhandled')).toEqual([]);
    expect(SIM_ASPECTS.length).toBe(6);
  });

  it('игрушечный ИИ-хозяин через шов: смотрит свои провинции и запасы, строит и ставит работы; экономика исполняет — ИИ видит последствия', () => {
    // Числа здесь — игрушечные (цена постройки, работа): правила игры не моделируются, проверяется только шов.
    const WOOD = RESOURCE_NAMES.indexOf('wood'), HUT = BUILDING_TYPES.indexOf('Hut'), COST = 200, DAYS = 10;
    const s = loadGame(gameFile('data/campaign/init.dat'));
    s.save.game.playerTribe = 0;
    const provs = s.save.game.realm.provinces.items;
    const tribe = provs.find(p => p.owner !== 0 && provinceStock(p)[WOOD] >= COST)!.owner;
    const mine = (st: Readonly<GameState>) => st.save.game.realm.provinces.items
      .map((p, i) => ({ p, i })).filter(x => x.p.owner === tribe);
    const wood = (st: Readonly<GameState>) => mine(st).reduce((a, x) => a + provinceStock(x.p)[WOOD], 0);
    const wood0 = wood(s);
    const seenWood: number[] = [];
    const ai: AiModule = {
      impl: 'toy-manager',
      think(o) {
        if (o.tribe !== tribe) return [];
        seenWood.push(wood(o.state));
        const home = mine(o.state).find(x => provinceStock(x.p)[WOOD] >= COST);
        if (!home) return [];
        return [
          { type: 'build', tribe: o.tribe, province: home.i, building: HUT, x: 1, y: 1 },
          { type: 'setJob', tribe: o.tribe, province: home.i, job: 0, value: 1 },
        ];
      },
    };
    const done: string[] = [];
    const economy: EconomyModule = {
      impl: 'toy-economy', provincesPass: () => {},
      command(st, c) {
        if (c.type === 'setJob') { done.push(`setJob ${c.province}`); return true; }
        if (c.type !== 'build') return false;
        let need = COST; // списать дерево со складов провинции
        for (const b of st.save.game.realm.provinces.items[c.province].buildings) {
          const t = Math.min(need, b.stock[WOOD]); b.stock[WOOD] -= t; need -= t;
        }
        done.push(`build ${c.province}`);
        return true;
      },
    };
    const m = { ...resolveModules(), ai, economy };
    const ev = [...stepInPlace(s, { dtUs: 0, commands: [{ type: 'resume' }] }, m, defaultParams())];
    for (let d = 0; d < DAYS; d++) ev.push(...stepInPlace(s, { dtUs: 1_000_000 }, m, defaultParams()));
    const builds = Math.min(DAYS, Math.floor(wood0 / COST)); // примерно: дерево по провинциям не делится — проверяем ≤ и > 0
    expect(done.filter(x => x.startsWith('build')).length).toBeGreaterThan(0);
    expect(done.filter(x => x.startsWith('build')).length).toBeLessThanOrEqual(builds);
    expect(wood(s)).toBe(wood0 - COST * done.filter(x => x.startsWith('build')).length);
    expect(seenWood.length).toBe(DAYS); // ИИ думал раз в сутки
    expect(seenWood[1]).toBe(seenWood[0] - COST); // и видел результат своей вчерашней команды
    expect(ev.filter(e => e.type === 'unhandled')).toEqual([]);
  });
});
