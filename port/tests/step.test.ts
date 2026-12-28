// Такт: порядок вызовов модулей (FUN_081f97e0, FUN_081f94a0, FUN_081fa470 — time.md §3), команды времени и экрана,
// детерминизм (критерий 11) и независимость от настенных часов.
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  PROVINCE_FRAME_US, createRunner, defaultParams, describeModules, formatDay, loadGame, manualClock,
  resolveModules, saveGame, step, stepInPlace, rndRange, type Command, type GameEvent, type GameState,
  type ModuleSet, type StepInput,
} from '../src/core/index.ts';
import { gameFile } from './lib/data.ts';

const params = defaultParams();
const init = gameFile('data/campaign/init.dat');
const fresh = (): GameState => {
  const g = loadGame(init);
  g.save.game.playerTribe = 0; // в init.dat 7 — значение редактора; в партии игрок — племя 0 (assumptions)
  return g;
};
const S = 1_000_000; // мкс в секунде

/** Модули-шпионы: пишут порядок вызовов; ИИ отдаёт команду, миссии решают исход по дате. */
function spies(log: string[], opts: { winOn?: number; aiCmd?: (t: number) => Command[] } = {}): ModuleSet {
  const m = resolveModules();
  m.economy = { impl: 'spy', provincesPass: () => { log.push('economy.pass'); } };
  m.realm = {
    impl: 'spy',
    unitsAdvance: (_s, n) => { log.push(`realm.units(${n})`); },
    day: s => { log.push(`realm.day ${formatDay(s.save.game.realm.day)}`); },
  };
  m.ai = {
    impl: 'spy',
    think: (o, ctx) => { log.push(`ai.think ${o.tribe}`); rndRange(ctx.rng, 0, 9); return opts.aiCmd?.(o.tribe) ?? []; },
    command: (_s, c) => { if (c.type === 'march') { log.push(`ai.cmd march ${c.tribe}`); return true; } return false; },
    provinceFrame: (_s, p) => { log.push(`ai.frame ${p}`); },
  };
  m.missions = {
    impl: 'spy',
    day: () => { log.push('missions.day'); },
    afterDays: () => { log.push('missions.after'); },
    check: s => (opts.winOn !== undefined && s.save.game.realm.day >= opts.winOn ? 'won' : null),
  };
  m.combat = { impl: 'spy', provinceFrame: (st, p, ctx) => { log.push(`combat.frame ${p}`); ctx.provinceAi?.(st, p); } }; // ИИ боя — шаг 14 внутри кадра боя (этап 17)
  m.magic = { impl: 'spy', provinceFrame: (_s, p) => { log.push(`magic.frame ${p}`); } };
  return m;
}

const types = (ev: GameEvent[]) => ev.map(e => e.type);

describe('такт: время Realm', () => {
  it('после загрузки время стоит (заперто); resume — пошло: 1000 мс/сутки → 2.5 с = 2 суток', () => {
    const s0 = fresh();
    expect(s0.timer.locks).toBe(1);
    const mods = resolveModules();
    const a = step(s0, { dtUs: 5 * S }, mods, params);
    expect(a.state.save.game.realm.day).toBe(518058);
    const b = step(a.state, { dtUs: 0, commands: [{ type: 'resume' }] }, mods, params);
    expect(types(b.events)).toEqual(['resumed']);
    const c = step(b.state, { dtUs: 2.5 * S }, mods, params);
    expect(formatDay(c.state.save.game.realm.day)).toBe('1419/07/06');
    expect(c.events).toEqual([{ type: 'days', count: 2, day: 518060 }]);
    expect(c.state.timer.elapsedUs).toBe(0); // остаток 0.5 с потерян (FUN_081f5860)
    expect(s0.save.game.realm.day).toBe(518058); // вход не изменён
  });

  it('порядок: units(n) → [missions.day, ai 1…7, realm.day] × n → economy → missions.after', () => {
    const log: string[] = [];
    const s = fresh();
    s.timer.locks = 0;
    stepInPlace(s, { dtUs: 2 * S }, spies(log), params);
    const day = ['missions.day', ...[1, 2, 3, 4, 5, 6, 7].map(t => `ai.think ${t}`)];
    expect(log).toEqual([
      'realm.units(2)', ...day, 'realm.day 1419/07/04', ...day, 'realm.day 1419/07/05', 'economy.pass', 'missions.after',
    ]);
    expect(s.rng.main.count).toBe(14); // ИИ брал случайные числа из RandomServer
  });

  it('не больше 10 суток за кадр, шкала 100 → 10 мс/сутки', () => {
    const s = fresh();
    const mods = resolveModules();
    const r = step(s, { dtUs: 0, commands: [{ type: 'resume' }, { type: 'timeScale', value: 100 }] }, mods, params);
    expect(r.state.save.game.realm.msPerDay).toBe(10);
    expect(r.events.at(-1)).toEqual({ type: 'timeScale', msPerDay: 10 });
    const r2 = step(r.state, { dtUs: 10 * S }, mods, params);
    expect(r2.state.save.game.realm.day - s.save.game.realm.day).toBe(10);
  });

  it('pause/timeLock/timeUnlock: вложенные запирания; resume снимает все', () => {
    const s = fresh();
    const mods = resolveModules();
    let ev = stepInPlace(s, { dtUs: 0, commands: [{ type: 'resume' }, { type: 'timeLock' }, { type: 'timeLock' }] }, mods, params);
    expect(types(ev)).toEqual(['resumed', 'paused']);
    expect(s.timer.locks).toBe(2);
    ev = stepInPlace(s, { dtUs: 0, commands: [{ type: 'timeUnlock' }, { type: 'timeUnlock' }, { type: 'timeUnlock' }] }, mods, params);
    expect(types(ev)).toEqual(['resumed', 'warning', 'resumed']);
    ev = stepInPlace(s, { dtUs: 0, commands: [{ type: 'pause' }, { type: 'pause' }, { type: 'resume' }] }, mods, params);
    expect(types(ev)).toEqual(['paused', 'resumed']);
    expect(s.timer.locks).toBe(0);
  });

  it('пауза хранит накопленное: 0.6 с, пауза, 10 с, пуск, 0.6 с → 1 сутки', () => {
    const s = fresh();
    const mods = resolveModules();
    stepInPlace(s, { dtUs: 0, commands: [{ type: 'resume' }] }, mods, params);
    stepInPlace(s, { dtUs: 0.6 * S }, mods, params);
    stepInPlace(s, { dtUs: 0, commands: [{ type: 'pause' }] }, mods, params);
    stepInPlace(s, { dtUs: 10 * S }, mods, params);
    stepInPlace(s, { dtUs: 0, commands: [{ type: 'resume' }] }, mods, params);
    expect(s.save.game.realm.day).toBe(518058);
    stepInPlace(s, { dtUs: 0.6 * S }, mods, params);
    expect(s.save.game.realm.day).toBe(518059);
  });

  it('клавиши скорости FUN_081f9390: 0 — пауза; >0 из паузы — пуск и шкала; <0 — ничего', () => {
    const s = fresh();
    const mods = resolveModules();
    let ev = stepInPlace(s, { dtUs: 0, commands: [{ type: 'speedKey', value: 0 }] }, mods, params);
    expect(types(ev)).toEqual([]); // уже заперт: v < 1 — выход
    ev = stepInPlace(s, { dtUs: 0, commands: [{ type: 'speedKey', value: 4 }] }, mods, params);
    expect(types(ev)).toEqual(['resumed', 'timeScale']);
    expect(s.save.game.realm.msPerDay).toBe(250);
    ev = stepInPlace(s, { dtUs: 0, commands: [{ type: 'speedKey', value: -1 }, { type: 'speedKey', value: 0 }] }, mods, params);
    expect(types(ev)).toEqual(['paused']);
    ev = stepInPlace(s, { dtUs: 0, commands: [{ type: 'speedKey', value: 0 }, { type: 'resume' }, { type: 'speedKey', value: 2 }] }, mods, params);
    expect(types(ev)).toEqual(['resumed', 'timeScale']);
    expect(s.save.game.realm.msPerDay).toBe(500);
  });

  it('исход миссий: won останавливает сутки; проверка каждый кадр', () => {
    const log: string[] = [];
    const s = fresh();
    s.timer.locks = 0;
    const ev = stepInPlace(s, { dtUs: 3 * S }, spies(log, { winOn: 518061 }), params);
    expect(s.flow).toBe('won');
    expect(ev.at(-1)).toEqual({ type: 'outcome', result: 'won' });
    stepInPlace(s, { dtUs: 3 * S }, spies(log), params);
    expect(s.save.game.realm.day).toBe(518061); // партия кончилась — суточный цикл не идёт
  });
});

describe('такт: команды племён и модули', () => {
  it('команды ИИ исполняются тем же путём, что команды игрока; чужие — unhandled', () => {
    const log: string[] = [];
    const s = fresh();
    s.timer.locks = 0;
    const ev = stepInPlace(s, { dtUs: S, commands: [{ type: 'build', tribe: 0, province: 25, building: 3, x: 1, y: 2 }] },
      spies(log, { aiCmd: t => (t === 3 ? [{ type: 'march', tribe: 3, from: 1, to: 2, count: 10 }] : []) }), params);
    expect(log).toContain('ai.cmd march 3');
    expect(ev[0]).toMatchObject({ type: 'unhandled', command: { type: 'build' } });
  });

  it('ctx.dispatch из модуля', () => {
    const s = fresh();
    const mods = resolveModules();
    mods.missions = { ...mods.missions, impl: 'spy', check: (_s, ctx) => { ctx.dispatch({ type: 'pause' }); return null; } };
    s.timer.locks = 0;
    const ev = stepInPlace(s, { dtUs: 0 }, mods, params);
    expect(types(ev)).toEqual(['paused']);
  });
});

describe('такт: провинция (FUN_081fa470, кадр 83 333 мкс)', () => {
  it('вход запирает Realm; кадр сразу и раз в 83 333 мкс; не больше одного за такт; выход — снова пауза', () => {
    const log: string[] = [];
    const s = fresh();
    const mods = spies(log);
    stepInPlace(s, { dtUs: 0, commands: [{ type: 'resume' }] }, mods, params);
    let ev = stepInPlace(s, { dtUs: 0, commands: [{ type: 'enterProvince', province: 25 }] }, mods, params);
    expect(types(ev)).toEqual(['paused', 'enteredProvince']);
    expect(log).toEqual(['combat.frame 25', 'ai.frame 25', 'magic.frame 25']); // ИИ боя зовёт кадр боя (SimContext.provinceAi, этап 17)
    log.length = 0;
    stepInPlace(s, { dtUs: 50_000 }, mods, params);
    expect(log).toEqual([]);
    stepInPlace(s, { dtUs: 40_000 }, mods, params); // 90 000 ≥ 83 333 → кадр, остаток 6 667
    expect(log.length).toBe(3);
    stepInPlace(s, { dtUs: 10 * S }, mods, params); // отставание не догоняется
    expect(log.length).toBe(6);
    expect(s.screen).toMatchObject({ kind: 'province', accUs: 0, frames: 3 });
    expect(s.save.game.realm.day).toBe(518058); // в провинции сутки стоят ✅ (эталон п. 4)
    ev = stepInPlace(s, { dtUs: 0, commands: [{ type: 'resume' }, { type: 'leaveProvince' }] }, mods, params);
    expect(types(ev)).toEqual(['unhandled', 'resumed', 'paused', 'leftProvince']);
    expect(s.timer.locks).toBe(1);
  });

  it('ошибки экрана: нет провинции, уже в провинции, не в провинции', () => {
    const s = fresh();
    const mods = resolveModules();
    const ev = stepInPlace(s, { dtUs: 0, commands: [
      { type: 'leaveProvince' }, { type: 'enterProvince', province: 999 }, { type: 'enterProvince', province: 1 },
      { type: 'enterProvince', province: 2 },
    ] }, mods, params);
    expect(ev.filter(e => e.type === 'unhandled').map(e => (e as { reason: string }).reason))
      .toEqual(['not in a province', 'no province 999', 'already in a province']);
    expect(PROVINCE_FRAME_US).toBe(83333);
  });
});

describe('детерминизм (критерий 11)', () => {
  const script: StepInput[] = [
    { dtUs: 0, commands: [{ type: 'resume' }, { type: 'timeScale', value: 37 }] },
    ...Array.from({ length: 8 }, (_, i) => ({ dtUs: 316_667 + (i % 3) * 7 })),
    { dtUs: 1_000, commands: [{ type: 'enterProvince', province: 25 }] },
    ...Array.from({ length: 4 }, () => ({ dtUs: 90_000 })),
    { dtUs: 0, commands: [{ type: 'leaveProvince' }, { type: 'resume' }] },
    ...Array.from({ length: 5 }, () => ({ dtUs: 450_000 })),
  ];
  function run(): { save: Uint8Array; events: GameEvent[]; state: GameState } {
    let s = fresh();
    const events: GameEvent[] = [];
    const log: string[] = [];
    const mods = spies(log);
    for (const inp of script) { const r = step(s, inp, mods, params); s = r.state; events.push(...r.events); }
    return { save: saveGame(s), events, state: s };
  }

  it('одно состояние + одни команды дважды → побайтно одинаковый writeSave, события и ГСЧ', () => {
    const a = run(), b = run();
    expect(Buffer.compare(Buffer.from(a.save), Buffer.from(b.save))).toBe(0);
    expect(a.events).toEqual(b.events);
    expect(a.state.rng).toEqual(b.state.rng);
    expect(JSON.stringify(a.state)).toBe(JSON.stringify(b.state));
    expect(a.state.save.game.realm.day).toBeGreaterThan(518058); // время шло
    expect(a.state.rng.main.count).toBeGreaterThan(0);
  });

  afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

  it('такт не читает настенные часы: Date.now/performance.now ломаются — результат тот же', () => {
    const want = run().save;
    vi.useFakeTimers({ now: new Date('2099-01-01') }); // другое «сейчас»
    vi.spyOn(Date, 'now').mockImplementation(() => { throw new Error('такт прочитал Date.now'); });
    vi.spyOn(performance, 'now').mockImplementation(() => { throw new Error('такт прочитал performance.now'); });
    expect(Buffer.compare(Buffer.from(run().save), Buffer.from(want))).toBe(0);
  });

  it('состояние сериализуемо: JSON туда-обратно (BigInt нет) и structuredClone', () => {
    const s = run().state;
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
  });
});

describe('прогон (runner) для лаборатории', () => {
  it('часы → dt × скорость; остановка; шаг; события в звук', () => {
    const s = fresh();
    const played: string[] = [];
    const mods = resolveModules('clock=manual');
    mods.sound = { impl: 'spy', play: ev => { played.push(...ev.map(e => e.type)); } };
    const clock = mods.clock as ReturnType<typeof manualClock>;
    const seen: GameEvent[] = [];
    const r = createRunner(s, mods, params, ev => seen.push(...ev));
    r.send({ type: 'resume' });
    r.tick();
    r.speed = 4;
    clock.advance(0.5 * S);
    r.tick(); // 2 с игрового настенного → 2 суток
    expect(s.save.game.realm.day).toBe(518060);
    r.halted = true;
    clock.advance(10 * S);
    expect(r.tick()).toEqual([]);
    expect(s.save.game.realm.day).toBe(518060);
    r.stepBy(1 * S);
    expect(s.save.game.realm.day).toBe(518061);
    r.stepBy();
    expect(played).toEqual(['resumed', 'days', 'days']);
    expect(seen.length).toBe(3);
    expect(describeModules(r.modules).clock).toBe('manual');
  });
});
