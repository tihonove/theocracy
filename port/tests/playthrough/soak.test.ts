// Автопрогон (этап 13, критерий 9), укороченный вариант для npm run check: новая партия Prophecy, все модули настоящие
// (PLAY_MODULES), три сида по 1 500 тактов (≈ 2 минуты игры каждый) случайных допустимых команд — без исключений, состояние
// сериализуется, сохранение → загрузка → те же байты, числа модели целые и не отрицательные. Полный час (43 200 тактов) —
// tests/full/soak-hour.test.ts (npm run check:full); браузерный — tests/e2e/soak-game.spec.ts. Отчёт: stages/13-playthrough/out/soak.md.
import { beforeAll, describe, expect, it } from 'vitest';
import { loadGame, newGame, saveGame, type GameState } from '../../src/core/index.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { INIT_DAT } from '../../src/app/session.ts';
import { badNumber, firstDiff, HOUR_TICKS, negative, runSoak, saveLoadSame, serializes } from './lib/soak-run.ts';
import { BUILDABLE, GEN_KINDS, genAction, soakRand, SOAK_DT_US, type GenKind } from './lib/soak-gen.ts';
import { SOAK_KNOWN, unknownErrors } from './lib/soak-known.ts';

const files = diskFiles();
const SEEDS = [1, 2, 3]; // число: сиды укороченного прогона
const TICKS = 1500; // число: тактов на сид в npm run check (≈ 6 с на сид)
let initBytes: Uint8Array;
beforeAll(async () => { initBytes = await files.read(INIT_DAT); });

describe('автопрогон случайными допустимыми командами (укороченный)', () => {
  it('час игры — 43 200 тактов по 83 333 мкс', () => {
    expect(SOAK_DT_US).toBe(83333);
    expect(HOUR_TICKS).toBe(43200);
  });

  const reps: Awaited<ReturnType<typeof runSoak>>[] = [];
  it.each(SEEDS)('сид %i: без падений, сериализуется, сохранение → загрузка — те же байты', async seed => {
    const rep = await runSoak({ files, seed, ticks: TICKS, exclude: SOAK_KNOWN.exclude, batch: 200, checkpointEvery: 2 }); // число: пакет и точки чаще, чем в часовом
    expect(unknownErrors(rep.errors).unknown.map(e => `${e.where} (такт ${e.tick}): ${e.message.split('\n')[0]}`)).toEqual([]); // известные — lib/soak-known.ts
    expect(rep.ticks).toBe(TICKS);
    expect(rep.actions).toBeGreaterThan(TICKS / 24); // число: в среднем действие раз в 12 тактов — не меньше половины
    expect(rep.batches).toBe(Math.floor(TICKS / 200)); // число: пакет
    expect(rep.checkpoints).toBeGreaterThan(0);
    reps.push(rep);
    // исполнители больше половины действий приняли (остальное — серые кнопки, занятое место)
    const sent = Object.values(rep.byType).reduce((a, t) => a + t.sent, 0), refused = Object.values(rep.byType).reduce((a, t) => a + t.refused, 0);
    expect(refused).toBeLessThan(sent / 2); // число: половина
  }, 120_000);
  it('за все сиды: время Realm шло, в провинции входили, сохраняли и загружали', () => {
    expect(reps.reduce((a, r) => a + r.days, 0)).toBeGreaterThan(0);
    expect(reps.reduce((a, r) => a + r.enters, 0)).toBeGreaterThan(0);
    expect(reps.reduce((a, r) => a + r.provinceTicks, 0)).toBeGreaterThan(0);
    expect(reps.reduce((a, r) => a + r.saveLoads, 0)).toBeGreaterThan(0);
  });
});

describe('генератор: каждая команда даётся и допустима по форме', () => {
  it('все типы GEN_KINDS выпадают за прогон сидов (3 × 400 тактов) (кроме зависящих от партии — их форма проверена ниже)', async () => {
    const seen = new Set<string>();
    for (const seed of SEEDS) {
      const rep = await runSoak({ files, seed, ticks: 400, rate: 1 / 2 }); // число: короткий частый прогон
      Object.keys(rep.byType).forEach(k => seen.add(k));
      if (rep.saveLoads) seen.add('saveLoad');
    }
    expect(seen.size).toBeGreaterThan(GEN_KINDS.length / 2); // число: больше половины типов — в случайной партии за 3 × 400 тактов
  }, 120_000);

  it('каждый тип по отдельности (остальные исключены) — в провинции 25 и в Realm', () => {
    const s = newGame(initBytes);
    const r = soakRand(7); // число: сид
    const w = { mapSize: () => ({ w: 128, h: 256 }) }; // число: размер карты для генератора (клетки)
    const made: Record<string, number> = {};
    const tryAll = (st: GameState) => {
      for (const k of GEN_KINDS) {
        const ex = new Set<string>(GEN_KINDS.filter(x => x !== k));
        for (let i = 0; i < 20; i++) { // число: попыток
          const a = genAction(st, r, w, ex);
          if (!a) continue;
          const t = a.kind === 'saveLoad' ? 'saveLoad' : a.command.type;
          expect(t).toBe(k as GenKind);
          if (a.kind === 'command' && 'tribe' in a.command) expect(a.command.tribe).toBe(0);
          made[t] = (made[t] ?? 0) + 1;
        }
      }
    };
    tryAll(s); // Realm
    s.screen = { kind: 'province', province: 25, accUs: 0, frames: 0 }; // число: провинция 25 — своя
    tryAll(s);
    for (const k of ['build', 'assignWorkers', 'jobSlider', 'manMove', 'manAttack', 'menOrder', 'leaveProvince', 'enterProvince', 'march', 'resume', 'timeScale', 'diplomacy', 'diplomacyOffer', 'saveLoad'])
      expect(made[k] ?? 0, k).toBeGreaterThan(0);
    expect(BUILDABLE.length).toBeGreaterThan(20); // число: строящихся типов в Prophecy больше 20
    expect(genAction(s, r, w, new Set(GEN_KINDS))).toBeNull(); // всё исключено — действия нет
  });
});

describe('проверки прогона ловят нарушения', () => {
  it('NaN, дробное, отрицательная казна, мана и запас; различие моделей; поле вне диапазона кодека', () => {
    const s = newGame(initBytes);
    expect(badNumber(s.save)).toBeNull();
    expect(negative(s)).toBeNull();
    expect(badNumber({ a: [1, Number.NaN] })).toBe('save.a[1] = NaN');
    expect(badNumber({ a: 1.5 })).toBe('save.a = 1.5');
    const t = structuredClone(s);
    t.save.game.tribes[0].jewel = -1; // число: отрицательная казна
    expect(negative(t)).toMatch(/jewel = -1/);
    t.save.game.tribes[0].jewel = 0; t.save.game.tribes[1].mana[2] = -5; // число: мана
    expect(negative(t)).toMatch(/mana\[2\] = -5/);
    t.save.game.tribes[1].mana[2] = 0;
    const b = t.save.game.realm.provinces.items.find(p => p.buildings.length)!.buildings[0];
    b.stock[3] = -2; // число: запас
    expect(negative(t)).toMatch(/stock\[3\] = -2/);
    b.stock[3] = 0; b.needLeft[1] = -3; // число: долг стройки
    expect(negative(t)).toMatch(/needLeft\[1\] = -3/);
    const live = new Set<string>();
    expect(firstDiff({ a: 1, b: [1, 2] }, { a: 1, b: [1, 2], combat: {} }, 'x', live)).toBeNull();
    expect([...live]).toEqual(['combat']);
    expect(firstDiff({ a: 1 }, { a: 2 })).toMatch(/save\.a: 1 ≠ 2/);
    expect(firstDiff([1], [1, 2])).toMatch(/длина/);
    const ok = serializes(s);
    expect('bytes' in ok).toBe(true);
    if ('bytes' in ok) {
      expect(saveLoadSame(ok.bytes)).toBeNull();
      expect(loadGame(ok.bytes).save.game.realm.day).toBe(s.save.game.realm.day);
      expect(saveGame(s).length).toBe(ok.bytes.length);
    }
    const u = structuredClone(s); u.save.game.tribes[0].jewel = 2 ** 33; // число: вне u32 — кодек не вернёт то же
    const e = serializes(u);
    expect('error' in e ? e.error : '').toMatch(/saveGame: .*outside/);
  });
});
