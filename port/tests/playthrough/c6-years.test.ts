// Сквозная партия, кусок c6 (сценарий «б», годы консолью `date`): Load c4/y1 (1420/07/05) → `date 1421 7 1` → 20 суток →
// `date 1422 7 1` → 20 → `date 1423 7 1` → 20 → `date 1424 6 18` → сутки до 1424/07/08: 1424/07/04 — миссия 1 «Mystery of
// Nine Hills» (брифинг, active = initialized = 1). Конец партии: 1424/07/08 — 5 лет 4 суток от старта (1419/07/04).
// `date` в порте — смена realm.day (эталон: вехи jYYYY сразу после консоли отличаются от «до» только датой — тест ниже).
import { describe, expect, it } from 'vitest';
import { diffPaths } from './lib/control.ts';
import { chunkRecord, hasPlay, marks, playMeta, playState, runChunk, type RunResult } from './lib/play.ts';

const START = 518058; // число: 1419/07/04 — старт Prophecy

function run() {
  const s = playState('c6', 'before.tsg');
  const out: RunResult[] = [];
  for (const m of marks('c6').slice(1)) {
    if (/^j\d+\.tsg$/.test(m.file)) { s.save.game.realm.day = m.day; continue; } // консоль `date`
    out.push(runChunk('c6', s, m.day, { from: 'x' }));
  }
  return { s, out };
}

describe.skipIf(!hasPlay('c6', 'before.tsg'))('c6: прыжки по годам консолью date и миссия 1 на 1424/07/04', () => {
  it('`date` эталона меняет только дату (control вехи jYYYY = предыдущее состояние, кроме day)', () => {
    const ms = chunkRecord('c6').marks;
    for (let i = 1; i < ms.length; i++) {
      if (!/^j\d+\.tsg$/.test(ms[i].file)) continue;
      expect(diffPaths(ms[i - 1].control, ms[i].control)).toEqual([`day: ${ms[i - 1].day} ≠ ${ms[i].day}`]);
    }
  });

  it('4 отрезка после прыжков (71 сутки): всё побитово, кроме известного — мана Звёзд (пирамида 32) и ГСЧ первых суток после 1421', () => {
    const { s, out } = run();
    const daily = out.flatMap(r => r.daily.map(d => `${d.day} ${d.diff.join('; ')}`));
    // (1) 518786 — первые сутки после `date 1421` (Р-3, разобрано этапом 20 — stages/20-fixes/out/fixes-a.md): строка day.jsonl
    //     эталона снята посреди прохода провинций. Province_EatHealBirth 25 (роды 5 × 2 Rnd) в конце шлёт «Halls of Freedom:
    //     Starving» (FUN_0806a170(…, 3, …)) — окно встаёт, кадр стоит, снимок DayTracer (два одинаковых чтения подряд)
    //     берёт ГСЧ 10 до родов 32 (2 × 2 Rnd). Событие «message» тех же суток (meta.json, после прохода) — ГСЧ (14,
    //     3278402316) = порт. Курсоры прохода (Realm +0x5c4…0x5c6) у эталона 0 на всех вехах — проход не прерывался.
    expect(daily.filter(d => d.includes('rng'))).toEqual(['518786 rng.count: 14 ≠ 10; rng.x: 3278402316 ≠ 1676735152']); // мана Звёзд этих суток — равна (Р-2)
    const msg = (playMeta('c6').events as { kind: string; day: number; rng: { count: number; x: number } }[]).find(e => e.kind === 'message' && e.day === 518786); // число: сутки окна
    expect(msg?.rng).toEqual({ count: 14, x: 3278402316 }); // число: ГСЧ эталона после прохода суток = порт (строка выше, слева)
    // (2) мана Звёзд игрока (Р-2, исправлено этапом 20 — stages/20-fixes/out/fixes-b.md): при первом проходе после прыжка
    //     пирамида 32 получает приток за все пропущенные сутки (Δt = сегодня − lastEmulateDay, +180 за 361 сутки — малая
    //     пирамида, 1 за 2 суток) — у порта так же; на 4 вехах всё побитово, мана Звёзд — числом эталона
    const marksDiff = out.flatMap(r => r.marks.map(m => `${m.file}: ${m.diff.join('; ')}`));
    expect(marksDiff).toEqual(['j1421-20.tsg: ', 'j1422-20.tsg: ', 'j1423-20.tsg: ', 'end.tsg: ']);
    const stars = out.flatMap(r => r.marks.map(m => [m.file, (chunkRecord('c6').marks.find(x => x.file === m.file)!.control.tribes[0] as { mana: number[] }).mana[2]]));
    expect(stars).toEqual([['j1421-20.tsg', 448], ['j1422-20.tsg', 631], ['j1423-20.tsg', 813], ['end.tsg', 989]]); // число: мана Звёзд эталона на вехах (срез play.json)
    expect(daily.filter(d => /mana/.test(d))).toEqual([]); // и каждые сутки трассы
    const g = s.save.game;
    expect(g.realm.day - START).toBeGreaterThanOrEqual(5 * 365); // число: 5 лет
    expect(g.missions.missions[0].day).toBe(519883); // число: миссия 1 — 1424/07/04 (missionstat эталона: TimeCond 1424/07/04)
    expect(g.missions.missions[0].flags.slice(0, 3)).toEqual([0, 1, 1]); // complete 0, active 1, initialized 1
    expect(g.missions.missions[1].day).toBe(519932); // число: миссия 2 «Gardens of Death» — 1424/09/13 = взятие 32 + 5 лет
    expect(g.realm.provinces.items[25].owner).not.toBe(0); // 25 потеряна (голод, «Halls of Freedom: Starving» 1421/07/02), партия идёт: у игрока 32
    expect(g.realm.provinces.items[32].owner).toBe(0);
  }, 300000);
});
