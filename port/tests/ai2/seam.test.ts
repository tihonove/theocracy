// Этап 43, критерий 3 (каркас): свой ИИ `ai=own` — составная реализация шва AiModule в реестре; племена 0…5 — свой (пустой),
// 6, 7 — оригинальный ИИ державы делегатом; боевой ИИ — оригинальный; «числовые» вход/выход игрока и шов «армии числом» для
// своих племён не исполняются. Включение: адрес лаборатории (`modules=…,ai=own`) и переключатель новой партии (AppSession).
import { describe, expect, it } from 'vitest';
import {
  describeModules, menOf, newGame, resolveModules, stepInPlace, PROVINCE_FRAME_US, saveGame,
  type AiModule, type Command, type GameEvent, type GameState, type SimContext,
} from '../../src/core/index.ts';
import { PLAY_MODULES, REGISTRY } from '../../src/registry.ts';
import { dishonest, isOwnTribe, NUMBER_COMMANDS, OWN_TRIBES, ownAi, ownThink, PLAYER_COMMANDS } from '../../src/ai2/index.ts';
import { AppSession } from '../../src/app/session.ts';
import { aiJournal, aiTablesHtml } from '../../src/app/ai-lab.ts';
import { buildCatalog, type StateSource } from '../../src/lab/catalog.ts';
import { parseAddress } from '../../src/lab/address.ts';
import { moduleRows, openSession } from '../../src/lab/session.ts';
import { readOracleDescs } from '../../src/lab/node/work-plugin.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { soakWorld } from '../playthrough/lib/soak-world.ts';
import { gameFile } from '../lib/data.ts';
import { newGame as clickNewGame } from '../lib/port-saves.ts';

const files = diskFiles();
const start = (): GameState => newGame(gameFile('data/campaign/init.dat'));
/** Свои племена уже материализованы (этап 44, design.md §2.3): память автомата — шаг 0, армии 0. */
function done(s: GameState): GameState {
  for (const t of [1, 2, 3, 4, 5]) { const ai = s.save.game.empireAI[t]!; ai.state = 0; for (const p of ai.provinces) { p.army = 0; p.armyRemainder = 0; } } // число: племена своего ИИ
  return s;
}
const spec = (ai: string) => PLAY_MODULES.replace('ai=original', `ai=${ai}`);
const ctxOf = (events: GameEvent[] = []): SimContext => ({
  params: {} as SimContext['params'], rng: { count: 0, x: 0 }, emit: e => { events.push(e); }, dispatch: () => {},
});

/** Делегат-шпион: что у него спросили. */
function spy() {
  const calls: string[] = [];
  const d: AiModule = {
    impl: 'spy',
    think: o => { calls.push(`think ${o.tribe}`); return [{ type: 'aiEmpireStep', tribe: o.tribe } as Command]; },
    command: (_s, c) => { calls.push(`command ${c.type} ${(c as { tribe?: number }).tribe}`); return true; },
    provinceEnter: (_s, p) => { calls.push(`enter ${p}`); },
    provinceLeave: (_s, p, o) => { calls.push(`leave ${p} ${o}`); },
  };
  return { d, calls };
}

describe('реестр: ai=own', () => {
  it('own — в реестре рядом с original и toy; набор собирается, describeModules даёт ai=own; по умолчанию — original', () => {
    expect(Object.keys(REGISTRY.ai ?? {})).toContain('own');
    expect(describeModules(resolveModules(spec('own'), REGISTRY)).ai).toBe('own');
    expect(describeModules(resolveModules(PLAY_MODULES, REGISTRY)).ai).toBe('original');
    expect(PLAY_MODULES).toContain('ai=original');
    expect(PLAY_MODULES).not.toContain('ai=own');
  });
  it('боевой ИИ провинции — оригинальный (withTactics поверх составной): все его крючки на месте', () => {
    const own = resolveModules(spec('own'), REGISTRY).ai, orig = resolveModules(PLAY_MODULES, REGISTRY).ai;
    for (const k of ['battleSetup', 'battleInit', 'provinceFrame', 'refCount', 'provinceEnter', 'provinceLeave', 'command'] as const) {
      expect(typeof own[k], k).toBe('function');
      expect(typeof orig[k], k).toBe('function');
    }
  });
});

describe('составная реализация (делегат-шпион)', () => {
  it('племена своего ИИ — 0…5 кроме игрока; 6, 7 — нет', () => {
    const s = start();
    expect(OWN_TRIBES).toBe(6);
    expect([0, 1, 2, 3, 4, 5, 6, 7].map(t => isOwnTribe(s, t))).toEqual([false, true, true, true, true, true, false, false]);
  });
  it('think: 1…5 — свой (делегата не спрашивает), 6, 7 — делегат как есть', () => {
    const s = done(start()), { d, calls } = spy(), m = ownAi(d, () => []), ctx = ctxOf();
    for (const t of [1, 2, 3, 4, 5]) expect(m.think({ tribe: t, state: s, memory: s.save.game.empireAI[t] }, ctx)).toEqual([]);
    expect(calls).toEqual([]);
    expect(m.think({ tribe: 6, state: s, memory: null }, ctx)).toEqual([{ type: 'aiEmpireStep', tribe: 6 }]);
    expect(m.think({ tribe: 7, state: s, memory: null }, ctx)).toEqual([{ type: 'aiEmpireStep', tribe: 7 }]);
    expect(calls).toEqual(['think 6', 'think 7']);
    // правила хозяйства (этап 44) — только команды игрока своего племени, делегата не спрашивают
    const own = ownAi(d);
    for (const t of [1, 2, 3, 4, 5]) for (const c of own.think({ tribe: t, state: s, memory: s.save.game.empireAI[t] }, ctx)) expect(dishonest(c, t)).toBeNull();
    for (const c of ownThink({ tribe: 1, state: s, memory: null }, ctx)) expect(dishonest(c, 1)).toBeNull();
    expect(calls).toEqual(['think 6', 'think 7']);
  });
  it('команды: шов «армии числом» своих племён не исполняется (шаг автомата — «не исполнено»), у 6, 7 и прочие — делегату', () => {
    const s = start(), { d, calls } = spy(), m = ownAi(d), ctx = ctxOf();
    const n = (type: string, tribe: number) => ({ type, tribe, province: 22, unit: 0, armies: 5 }) as unknown as Command;
    expect(m.command!(s, n('aiEmpireStep', 1), ctx)).toBe(false);
    for (const t of ['aiSpawnArmy', 'aiPlaceWorkers', 'aiAddForce', 'aiArmyToUnit']) expect(m.command!(s, n(t, 2), ctx), t).toBe(true);
    expect(calls).toEqual([]);
    for (const t of NUMBER_COMMANDS) m.command!(s, n(t, 6), ctx);
    m.command!(s, n('aiUnitEnters', 1), ctx); // бой числом в Realm — Realm ↔ ИИ владельца, пока делегат (этап 45)
    m.command!(s, n('aiEmpireStep', 0), ctx); // игрок — не свой ИИ: как у оригинала (у него памяти нет)
    expect(calls).toEqual([...[...NUMBER_COMMANDS].map(t => `command ${t} 6`), 'command aiUnitEnters 1', 'command aiEmpireStep 0']);
    expect(ownAi({ impl: 'x', think: () => [] }).command!(s, n('build', 1), ctx)).toBe(false); // у делегата нет command
  });
  it('вход/выход игрока: провинция своего племени — делегата не зовут (AISpawnArmy, AIMenToArmy); 6, 7 — зовут', () => {
    const s = done(start()), { d, calls } = spy(), m = ownAi(d), ctx = ctxOf(), P = s.save.game.realm.provinces.items;
    const of = (t: number) => P.findIndex(p => p.owner === t);
    m.provinceEnter!(s, of(1), ctx); m.provinceLeave!(s, of(1), 1, ctx);
    m.provinceEnter!(s, of(7), ctx); m.provinceLeave!(s, of(7), 7, ctx);
    m.provinceLeave!(s, of(0), 3, ctx); // сейчас — игрока, при входе — племени 3: как оригинал берёт владельца при входе → свой
    m.provinceLeave!(s, of(0), 7, ctx); // при входе — нейтралов → делегат
    m.provinceEnter!(s, of(0), ctx); // провинция игрока → делегат (сам решит «не ИИ»)
    m.provinceEnter!(s, 999, ctx); // нет провинции — делегат (как оригинал: ничего)
    expect(calls).toEqual([`enter ${of(7)}`, `leave ${of(7)} 7`, `leave ${of(0)} 7`, `enter ${of(0)}`, 'enter 999']);
    ownAi({ impl: 'x', think: () => [] }).provinceEnter!(s, of(7), ctx); // у делегата нет крючков — ничего
    ownAi({ impl: 'x', think: () => [] }).provinceLeave!(s, of(7), 7, ctx);
  });
  it('честность: команды своего ИИ — только команды игрока и от своего племени; прочее — «не исполнено» с причиной', () => {
    const s = start(), ev: GameEvent[] = [], ctx = ctxOf(ev);
    const bad: Command[] = [
      { type: 'build', tribe: 2, province: 22, building: 1, x: 0, y: 0 }, // ок
      { type: 'aiSpawnArmy', tribe: 2, province: 22 } as unknown as Command, // шов числом
      { type: 'build', tribe: 3, province: 22, building: 1, x: 0, y: 0 }, // чужое племя
      { type: 'pause' }, // время — не племени
    ];
    const m = ownAi(spy().d, () => bad);
    done(s);
    expect(m.think({ tribe: 2, state: s, memory: null }, ctx)).toEqual([bad[0]]);
    expect(ev.map(e => (e as { reason: string }).reason)).toEqual([
      'ai2: «aiSpawnArmy» — не команда игрока', 'ai2: команда от имени племени 3, а думает племя 2', 'ai2: «pause» — не команда игрока']);
    expect(dishonest(bad[0], 2)).toBeNull();
    for (const c of NUMBER_COMMANDS) expect(PLAYER_COMMANDS.has(c), c).toBe(false);
    // список разрешённых — ровно список проекта (out/design.md §2.10): меняется только вместе с проектом
    expect([...PLAYER_COMMANDS].sort()).toEqual(['assignWorkers', 'build', 'caravanCargo', 'caravanDump', 'caravanTrade', 'ceremony',
      'demolish', 'diplomacy', 'diplomacyOffer', 'educate', 'educationCount', 'march', 'sacrifice', 'setStoreLimit', 'trashResource',
      'unitEnter', 'unitGo', 'unitTent', 'upgradePalace']);
    // наместник, ползунки работ, заклинания, убийство своих — не для своего ИИ (design.md §1.4)
    for (const t of ['governor', 'jobSlider', 'cast', 'menKill', 'provinceChangeOwner'])
      expect(dishonest({ type: t, tribe: 2 } as unknown as Command, 2), t).toBe(`ai2: «${t}» — не команда игрока`);
  });
});

describe('ai=own в такте ядра: вход в провинцию', () => {
  /** Партия после 5 суток с оригинальным ИИ (автоматы расставили армии) — общий старт для обоих ИИ. */
  async function base() {
    let cur = start();
    const sw = await soakWorld(files, () => cur);
    const m0 = resolveModules(PLAY_MODULES, REGISTRY);
    m0.economy.loaded?.(cur, sw.params);
    cur.timer.locks = 0;
    for (let d = 0; d < 5; d++) stepInPlace(cur, { dtUs: cur.save.game.realm.msPerDay * 1000 }, m0, sw.params, sw.world); // число: мс → мкс
    const s0 = cur;
    return {
      sw, async enter(ai: string, prov: number, frames = 0) {
        const s = structuredClone(s0); cur = s;
        await sw.prepare(s, prov);
        const mods = resolveModules(spec(ai), REGISTRY), ev: GameEvent[] = [];
        ev.push(...stepInPlace(s, { dtUs: 0, commands: [{ type: 'enterProvince', province: prov }] }, mods, sw.params, sw.world));
        for (let f = 0; f < frames; f++) ev.push(...stepInPlace(s, { dtUs: PROVINCE_FRAME_US }, mods, sw.params, sw.world));
        return { s, ev, mods };
      },
    };
  }
  const menOfTribe = (s: GameState, p: number, t: number) => { const l = s.save.game.realm.provinces.items[p].men[t]; return l ? menOf(l).length : 0; };

  it('провинция своего племени (22, Axocopan): первый вход — материализация племени (этап 44), выход — без AIMenToArmy, повторный вход — ничего', async () => {
    const b = await base(), P = 22, T = 1; // число: провинция 22 — Axocopan (племя 1)
    const o = await b.enter('original', P), w = await b.enter('own', P);
    expect(menOfTribe(o.s, P, T)).toBeGreaterThan(100); // оригинал: армия-число → люди
    expect(o.ev.some(e => e.type === 'aiSpawn')).toBe(true);
    // свой ИИ: игрок вошёл раньше, чем племя материализовалось (base — 5 суток оригинала) → материализация всего племени
    // функциями оригинала (SpawnArmy + PlaceWorkers из армий, какие есть: автомат уже не на шаге 0)
    const mat = w.ev.filter(e => e.type === 'ai2Materialized');
    expect(mat).toEqual([expect.objectContaining({ tribe: T, step0: false })]);
    expect(menOfTribe(w.s, P, T)).toBeGreaterThan(100);
    expect(w.ev.some(e => e.type === 'aiMenToArmy')).toBe(false);
    const mem0 = JSON.stringify(w.s.save.game.empireAI[T]);
    expect(w.s.save.game.empireAI[T]!.state).toBe(0);
    expect(w.s.save.game.empireAI[T]!.provinces.every(p => p.army === 0 && p.armyRemainder === 0)).toBe(true);
    const lv = stepInPlace(w.s, { dtUs: 0, commands: [{ type: 'leaveProvince' }] }, w.mods, b.sw.params, b.sw.world);
    expect(lv.some(e => e.type === 'aiMenToArmy')).toBe(false);
    expect(JSON.stringify(w.s.save.game.empireAI[T])).toBe(mem0);
    const men = menOfTribe(w.s, P, T);
    await b.sw.prepare(w.s, P);
    const again = stepInPlace(w.s, { dtUs: 0, commands: [{ type: 'enterProvince', province: P }] }, w.mods, b.sw.params, b.sw.world);
    expect(again.some(e => e.type.startsWith('ai'))).toBe(false); // ни материализации, ни AISpawnArmy
    // людей не прибавилось. Убавиться может: боевой ИИ при входе понижает строевых командиров (SetupBattleAI → Man_CloneAsCaste),
    // а порт при этом теряет подчинённых отряда (combat/capture.ts cloneAsCaste: unlink без возврата членов) — записано во
    // «Входящие» этапа 8 от этапа 44; у оригинального ИИ не видно: MenToArmy забирает людей при каждом выходе
    expect(menOfTribe(w.s, P, T)).toBeLessThanOrEqual(men);
  });
  it('провинция нейтралов (9): вход и 20 кадров боя — ровно как с оригинальным ИИ (делегат и боевой ИИ оригинала)', async () => {
    const b = await base(), P = 9; // число: провинция 9 — нейтралы (племя 7), боевой ИИ создаётся
    const o = await b.enter('original', P, 20), w = await b.enter('own', P, 20); // число: кадров провинции
    expect(o.s.battleAi).not.toBeNull();
    expect(w.s.battleAi).toEqual(o.s.battleAi);
    expect(saveGame(w.s)).toEqual(saveGame(o.s));
    expect(w.ev).toEqual(o.ev);
  });
});

describe('включение: лаборатория и новая партия', () => {
  const src: StateSource = { files, work: async () => null, human: () => null };
  const cat = buildCatalog(readOracleDescs());
  it('лаборатория: адрес с ai=own — набор модулей ai=own, вид ai открывается; шаги автомата только у 6, 7', async () => {
    const s = await openSession(cat, src, parseAddress('view=ai&state=built/ai-transfer-timer&modules=economy=original,realm=original,ai=own&game=run'));
    expect(moduleRows(s.modules).find(r => r.aspect === 'ai')).toEqual({ aspect: 'ai', impl: 'own', stub: false });
    for (let i = 0; i < 3; i++) s.stepDay();
    const h = aiTablesHtml(s);
    expect(h).toContain('id="ai-armies"');
    const steps = aiJournal(s.log).filter(r => r.kind === 'шаги').map(r => r.text).join(' ');
    expect(steps).toMatch(/\b6:/);
    expect(steps).not.toMatch(/\b[1-5]:/);
    const def = await openSession(cat, src, parseAddress('view=ai&state=built/ai-transfer-timer&modules=economy=original,realm=original,ai=original&game=run'));
    expect(moduleRows(def.modules).find(r => r.aspect === 'ai')!.impl).toBe('original');
  });
  it('новая партия: переключатель (aiForNewGame = own) — партия идёт с ai=own; без него — с набором страницы (original)', async () => {
    const page = PLAY_MODULES.replace(',sound=original', '');
    const def = await AppSession.open(files, page, REGISTRY);
    expect(def.aiForNewGame).toBeNull();
    expect(def.newGameModules()).toBe(page);
    await clickNewGame(def);
    expect(def.game!.runner.modules.ai.impl).toBe('original');
    const app = await AppSession.open(files, page, REGISTRY);
    app.aiForNewGame = 'own';
    expect(app.newGameModules()).toMatchObject({ ai: 'own', economy: 'original' });
    await clickNewGame(app);
    expect(app.game!.runner.modules.ai.impl).toBe('own');
    const saved = saveGame(app.game!.state);
    app.startGame(saved); // загрузка — с набором страницы (выбор ИИ в сохранении — этап 46), не ломается
    expect(app.game!.runner.modules.ai.impl).toBe('original');
  });
});
