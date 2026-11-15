// Сверка ИИ державы с эталоном по срезам в git (stages/11-ai/out/records/, этап 11, критерии 3 и 7; scenarios.md «Сверка
// порта»). Нужны только файлы игры: «до» трасс С1 `daily` и С2 `long` — новая партия Prophecy (B0 = chain/0.tsg = init.dat
// после старта, L0 — то же с другим темпом), её порт строит сам (start()), и она совпадает с записью с первых суток.
// Сравнение побитовое: ГСЧ {count, x}, шаг автомата, Σармий, отряды Realm — каждые сутки; полный снимок (владельцы, казна,
// отношения, давность, у ИИ — шаг, lastGrowthTime и все свои провинции: армия, остаток, дни, таймер, отряд) — по датам среза.
import { describe, expect, it } from 'vitest';
import { rngNext, type GameState } from '../src/core/index.ts';
import { armyCap } from '../src/ai/index.ts';
import { aiRecord, compactDay, fullDay, runTo } from './lib/ai-oracle.ts';
import { start } from './lib/ai.ts';
import { diff, show } from './lib/realm-oracle.ts';

interface Trace { days: Record<string, any>[]; full: Record<string, any>[]; events: unknown[][]; missedDays: number[][] | null }
const DAILY = aiRecord<Trace>('trace-daily'), LONG = aiRecord<Trace>('trace-long');
/** Смерть героя игрока (Spearman_Hero №768) от голода в закрытой провинции 25 на сутках 518661 → 518662: эталон тратит 4
 *  вызова ГСЧ, порт (экономика, этап 7) — 0. Не ИИ: в провинции 25 ИИ нет, шаг ИИ тех суток (3, дипломатия) ГСЧ не тратит;
 *  люди и постройки 25 после этого побитово равны (t600.tsg). Сверка «дальше» — с этой поправкой (scenarios.md, Д-В2-1). */
const HERO_DEATH = { day: 518662, calls: 4 }; // число: сутки и вызовы ГСЧ эталона (trace-long, ai.jsonl)

/** Прогон от новой партии по суткам до `to`; на каждые сутки — compact_day, на даты среза — full_day. */
function replay(t: Trace, to: number, fix = false): { bad: string[]; s: GameState } {
  const s = start(), bad: string[] = [];
  const days = new Map(t.days.map(d => [d.day as number, d])), full = new Map(t.full.map(d => [d.day as number, d]));
  const check = (want: Record<string, any> | undefined, got: Record<string, unknown>, what: string) => {
    if (!want) return;
    if (want.day === 518058) return; // число: первая строка — армии из init.dat (мусор 0xAAAAAAAA), до InitProvinces
    const d = show(diff(got, want), 6);
    if (d) bad.push(`${what} ${want.day}:\n${d}`);
  };
  runTo(s, to, undefined, st => {
    const day = st.save.game.realm.day;
    if (fix && day === HERO_DEATH.day) for (let k = 0; k < HERO_DEATH.calls; k++) rngNext(st.rng.main);
    check(days.get(day), compactDay(st), 'сутки');
    check(full.get(day), fullDay(st), 'снимок');
  });
  return { bad, s };
}

describe('С1 daily: новая партия → 16 суток подряд (шаги 0→1→2→3→4→5→1, InitProvinces, Grow Δt 1 и 5, переброска)', () => {
  it('каждые сутки: ГСЧ, шаг, Σармий, отряды; каждые сутки — полный снимок (17 дат) — побитово', () => {
    expect(DAILY.full).toHaveLength(17); // число: 518058…518074
    const { bad } = replay(DAILY, 518074); // число: последняя дата трассы
    expect(bad.join('\n')).toBe('');
  });
});

describe('С2 long: новая партия → 829 суток (до GAME OVER от голода), рост 996 шагов, 11 переброск', () => {
  it('до смерти героя игрока (518661) — побитово каждые сутки, вместе с ГСЧ', () => {
    const { bad } = replay(LONG, HERO_DEATH.day - 1);
    expect(bad.join('\n')).toBe('');
  });
  it('без поправки первое расхождение — ГСЧ на сутках 518662, ровно на 4 вызова (эталон 762, порт 758), память ИИ равна', () => {
    const { bad } = replay(LONG, HERO_DEATH.day);
    expect(bad).toHaveLength(1);
    expect(bad[0]).toBe('сутки 518662:\n.rng.0: порт 758 / эталон 762\n.rng.1: порт 827479268 / эталон 2321907776');
  });
  it('с поправкой на 4 вызова — побитово до конца трассы (518887): все сутки и 17 снимков, переброски, армии', () => {
    const { bad, s } = replay(LONG, 518887, true); // число: последняя дата трассы
    expect(bad.join('\n')).toBe('');
    expect(s.save.game.realm.day).toBe(518887); // число: последняя дата
  });
});

interface AiprovRow { prov: number; owner: number; console: number[] | null; memory: number[]; allTribes: Record<string, number[]> }
const AIPROV = aiRecord<{ marks: { day: number; provinces: AiprovRow[]; mismatch: number[] }[] }>('aiprov');
const NAMES = ['Axocopan', 'Yaxuna', 'Huatepec', 'Iztahuacan', 'Teotitlan', 'Spanish', 'Neutral']; // имена племён 1…7 в консоли aiprov

describe('критерий 7: армии всех провинций ИИ = aiprov эталона на 3 отметках (+4, +369, +733 суток)', () => {
  // Один прогон новой партии до последней отметки; на каждой — таблица по провинциям: [дни, потолок, армия] владельца
  // (консоль; у 18 — память, курсор у края) и строки всех племён относительно этой провинции.
  const s = start(), at = new Map<number, Record<string, unknown>>();
  const view = (st: GameState) => Object.fromEntries(st.save.game.realm.provinces.items.flatMap((p, i) => {
    const a = st.save.game.empireAI[p.owner];
    if (!a || p.owner === st.save.game.playerTribe) return [];
    const row = (t: number) => { const x = st.save.game.empireAI[t]!.provinces[i]; return [x.days, armyCap(x), x.army | 0]; };
    return [[i, { owner: p.owner, line: row(p.owner), all: Object.fromEntries(NAMES.map((n, k) => [n, row(k + 1)])) }]];
  }));
  const marks = AIPROV.marks.map(m => m.day);
  runTo(s, marks[marks.length - 1], undefined, st => {
    if (st.save.game.realm.day === HERO_DEATH.day) for (let k = 0; k < HERO_DEATH.calls; k++) rngNext(st.rng.main);
    if (marks.includes(st.save.game.realm.day)) at.set(st.save.game.realm.day, view(st));
  });
  it.each(AIPROV.marks.map(m => [m.day, m] as const))('отметка %i: 43 провинции ИИ — владелец, [дни, потолок, армия] (консоль = память), строки всех племён', (day, m) => {
    expect(m.provinces).toHaveLength(43); // число: провинций ИИ (44 − провинция игрока 25)
    const want = Object.fromEntries(m.provinces.map(r => [r.prov, { owner: r.owner, line: r.console ?? r.memory, all: r.allTribes }]));
    const got = structuredClone(at.get(day)!) as Record<string, { all?: unknown }>;
    for (const r of m.provinces) {
      if (r.console) expect(r.console).toEqual(r.memory); // консоль = память у 42
      else got[r.prov].all = r.allTribes; // 18: консоли нет (курсор у края) — только память владельца
    }
    expect(m.provinces.filter(r => !r.console).map(r => r.prov)).toEqual(m.mismatch);
    expect(show(diff(got, want), 20)).toBe('');
  });
  it('таблица отметок: Σармий племён (Axocopan, Yaxuna, Huatepec, Iztahuacan, Teotitlan, нейтралы) = эталон', () => {
    const sums = (d: number) => [1, 2, 3, 4, 5, 7].map(t => Object.values(at.get(d)!).reduce((a: number, r: any) => a + (r.owner === t ? r.line[2] : 0), 0)); // число: племена с провинциями
    expect(marks.map(sums)).toEqual([
      [741, 670, 768, 764, 1268, 600], // число: 518062 (scenarios.md С2)
      [749, 681, 773, 783, 1292, 645], // число: 518427
      [764, 695, 778, 804, 1319, 705], // число: 518791
    ]);
  });
});
