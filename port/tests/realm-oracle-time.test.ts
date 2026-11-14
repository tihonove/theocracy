// Сверка времени Realm с эталоном (этап 10, критерий 9; stages/10-realm/out/scenarios.md «Время Realm», записи t1-scale):
// В1 — шкала партии 1000 мс/сутки, 10 суток за ≈10 с, на паузе — 0; В2 — в провинции дата стоит, после выхода — пауза;
// В3 — ползунок: мс_на_сутки = 1000/шкала, интервал между сменами суток в trace.jsonl = мс_на_сутки (кадр Realm ≈ 1 мс —
// остаток таймера при смене суток теряется, но он меньше кадра). Число суток за настенные секунды не сравнивается: часы
// скрипта и нажатие Pause расходятся на десятки–сотни мс (scenarios.md, В3).
import { describe, expect, it } from 'vitest';
import { msPerDayForScale, stepInPlace, timerLocked, type Command, type GameState } from '../src/core/index.ts';
import { realmMods, selap, world } from './lib/realm.ts';
import { records, scenLines, scenState } from './lib/realm-oracle.ts';

interface TimeRes { label: string; msPerDay?: number; day?: number; wall?: number; days?: number; day0?: number; day1?: number; beforeEnter?: number; atEnter?: number; after20s?: number; atExit?: number; exitPlus4s?: number }
const T = records<{ results: TimeRes[] }>('time')['t1-scale'].results;
const res = (l: string): TimeRes => T.find(r => r.label === l)!;
const FRAME_US = 1000; // число: такт порта 1 мс (кадр Realm эталона ≈ 1 мс — интервалы trace.jsonl, см. В3)

const mods = () => realmMods();
const step = (s: GameState, dtUs: number, commands: Command[] = []) => stepInPlace(s, { dtUs, commands }, mods(), selap(), world());
/** Такты по 1 мс на `ms` миллисекунд. */
function run(s: GameState, ms: number): void { for (let t = 0; t < ms * 1000; t += FRAME_US) step(s, FRAME_US); } // число: мс → мкс

describe('В1–В3: время Realm против эталона (t1-scale)', () => {
  it('В1: шкала партии 1000 мс/сутки (из сохранения); 10 с хода — 10 суток; 5 с паузы — 0 суток', () => {
    const s = scenState('t1-scale');
    expect(s.save.game.realm.msPerDay).toBe(res('start').msPerDay);
    const d0 = s.save.game.realm.day;
    expect(d0).toBe(res('start').day);
    step(s, 0, [{ type: 'resume' }]);
    run(s, 10_000); // число: 10 с
    expect(s.save.game.realm.day - d0).toBe(res('scale-init').days);
    step(s, 0, [{ type: 'pause' }]);
    const d1 = s.save.game.realm.day;
    run(s, 5_000); // число: 5 с
    expect(s.save.game.realm.day - d1).toBe(res('paused-5s').days);
  });

  it('В2: время идёт → вход в провинцию: 20 с — дата стоит; выход — Realm на паузе (4 с — дата стоит), пускает только Pause', () => {
    const s = scenState('t1-scale'), r = res('province');
    step(s, 0, [{ type: 'resume' }]);
    run(s, 1_500); // число: 1,5 с — сутки идут
    step(s, 0, [{ type: 'enterProvince', province: 25 }]); // число: провинция игрока
    const at = s.save.game.realm.day;
    for (let i = 0; i < 20; i++) step(s, 1_000_000); // число: 20 с кадров провинции по 1 с
    expect(s.save.game.realm.day - at).toBe(r.after20s! - r.atEnter!);
    step(s, 0, [{ type: 'leaveProvince' }]);
    expect(timerLocked(s.timer)).toBe(true);
    run(s, 4_000); // число: 4 с после выхода
    expect(s.save.game.realm.day - at).toBe(r.exitPlus4s! - r.atEnter!);
    step(s, 0, [{ type: 'resume' }]);
    run(s, 1_000); // число: 1 с после Pause
    expect(s.save.game.realm.day - at).toBe(1);
  });

  it('В3: ползунок — мс_на_сутки = ⌊1000/шкала⌋ (эталон: 200, 125, 71, 45, 25, 14, 10 при шкале 5, 8, 14, 22, 40, 71, 100)', () => {
    expect([5, 8, 14, 22, 40, 71, 100].map(msPerDayForScale)).toEqual([200, 125, 71, 45, 25, 14, 10]); // число: шкалы ползунка (scenarios.md В3)
    for (const r of T.filter(x => x.label.startsWith('slider'))) expect([200, 25, 10, 1000]).toContain(r.msPerDay); // число: снятые положения
  });

  it('В3: сутки = Σdt / мс_на_сутки — интервал смены суток эталона (медиана trace.jsonl) = мс_на_сутки порта ± кадр', () => {
    const tr = scenLines<{ t: number; day: number; msPerDay: number }>('t1-scale', 'trace.jsonl');
    const gaps = new Map<number, number[]>();
    for (let i = 1; i < tr.length; i++)
      if (tr[i].day === tr[i - 1].day + 1 && tr[i].msPerDay === tr[i - 1].msPerDay) (gaps.get(tr[i].msPerDay) ?? gaps.set(tr[i].msPerDay, []).get(tr[i].msPerDay)!).push((tr[i].t - tr[i - 1].t) * 1000); // число: с → мс
    for (const ms of [1000, 200, 25, 10]) { // число: снятые шкалы
      const g = gaps.get(ms)!.sort((a, b) => a - b), med = g[g.length >> 1];
      const s = scenState('t1-scale');
      s.save.game.realm.msPerDay = ms;
      step(s, 0, [{ type: 'resume' }]);
      const d0 = s.save.game.realm.day;
      run(s, ms * 20); // число: 20 суток
      expect(s.save.game.realm.day - d0).toBe(20); // число: порт — ровно Σdt / мс при кадре, кратном суткам
      expect(Math.abs(med - ms)).toBeLessThanOrEqual(3); // число: ± кадр эталона (≈1 мс) и округление времени в trace (1 мс)
    }
  });
});
