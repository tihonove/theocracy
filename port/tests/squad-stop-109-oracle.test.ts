// Этап 109, критерий 3: Stop и Hold отряду (командир и 17 подчинённых) на марше — порт против 7 записей эталона по каждому кадру:
// клетка, HP, mode / status, действие, направление, цель атаки, цель движения командира, отряда и врагов; число вызовов ГСЧ.
// Если лежат сами записи (work/109-squad-stop/oracle/<сцена>/), в том же прогоне — все люди провинции и сервер шага 18 (menDiff, srvDiff).
// Сцены, адреса оригинала — stages/109-squad-stop/out/research.md; данные — tests/data/squad-stop-109.json.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { menDiff, srvDiff, type ORow } from './lib/rng-battles.ts';
import { COMM, DIG109, PROV, row109, rngAt, run109, SCENES_109, START_109 } from './lib/squad-stop-109.ts';

/** Кадры с другим числом вызовов ГСЧ. hold-far 582: после боя пленный 350 с HP 0 начинает анимацию смерти на кадр раньше — не
 *  Stop / Hold, причина — stages/109-squad-stop/out/assumptions.md. */
const RNG_OFF: Record<string, number[]> = { 'hold-far': [582] }; // число: кадр записи
/** Первый замах отряда (doing 4 — удар, 5 — выстрел) после приказа — таблица research.md. */
const FIRST_SWING: Record<string, number | null> = { 'stop-far': 469, 'hold-far': 499, 'stop-near': 477, 'hold-near': 466, 'stop-none': null, 'stop-held': 483, 'stop-spam': 485 }; // число: кадры записей

const HP = 2, DOING = 5; // число: места полей в keys

it('выжимка: 7 сцен, командир и 17 подчинённых, приказы', () => {
  expect(Object.keys(DIG109).sort()).toEqual(Object.keys(FIRST_SWING).sort());
  for (const [n, d] of Object.entries(DIG109)) {
    expect(d.keys, n).toEqual(['x', 'y', 'hp', 'mode', 'status', 'doing', 'dir', 'atkTarget', 'destX', 'destY']);
    expect(d.orders[0][1], n).toBe('move');
    expect(new Set(d.orders.slice(1).map(o => o[1])), n).toEqual(new Set([n.startsWith('hold') ? 'holdpos' : 'stop']));
    expect(Object.keys(d.men).length, n).toBeGreaterThanOrEqual(1 + 17 + d.spawns.flatMap(s => s.ids).length); // число: командир и подчинённые
  }
  expect(DIG109['stop-spam'].orders.length - 1).toBe(10); // число: нажатий s
});

describe.skipIf(!existsSync(START_109()))('Stop / Hold на марше: порт = эталон до конца записи', () => {
  it.each(Object.keys(DIG109))('%s', async name => {
    const d = DIG109[name], rng = rngAt(d), missing = new Set(d.missing);
    const file = join(SCENES_109(), name, 'trace.jsonl');
    const full = existsSync(file) ? new Map(readFileSync(file, 'utf8').trim().split('\n').map(l => { const r = JSON.parse(l) as ORow; return [r.f, r] as const; })) : null;
    const ids = Object.keys(d.men), at = new Map(ids.map(i => [i, 0]));
    const rngOff: number[] = [], menOff: string[] = [], fullOff: string[] = [];
    const stop = d.orders[1][0], foes = new Set(d.spawns.flatMap(s => s.ids)), squad = ids.filter(i => !foes.has(+i));
    let swing: number | null = null, seen = 0, last = 0;
    await run109(d, (f, p) => {
      last = f;
      if (p.s.rng.main.count + 1 !== rng(f)) rngOff.push(f);
      for (const i of squad) { const w = row109(p, +i); if (swing === null && f >= stop && w && (w[DOING] === 4 || w[DOING] === 5)) swing = f; } // число: doing удара и выстрела
      if (missing.has(f)) return; // кадра нет в трассе
      seen++;
      for (const i of ids) {
        const rows = d.men[i];
        let k = at.get(i)!;
        while (k + 1 < rows.length && rows[k + 1][0]! <= f) k++;
        at.set(i, k);
        const want = rows[k].slice(1), got = row109(p, +i);
        if (want[0] === null) { if (got && got[HP] > 0) menOff.push(`@${f} ${i}: нет у эталона`); continue; }
        if (want[HP]! <= 0 && (!got || got[HP] <= 0)) continue; // мёртвые с обеих сторон
        if (JSON.stringify(got) !== JSON.stringify(want)) menOff.push(`@${f} ${i}: ${JSON.stringify(got)} ≠ ${JSON.stringify(want)}`);
      }
      const r = full?.get(f);
      if (r) { fullOff.push(...menDiff(p.s, PROV, r).map(x => `@${f} ${x}`)); const s = srvDiff(p.s, PROV, r as never); if (s) fullOff.push(`@${f} сервер ${s}`); }
    });
    console.log(`${name}: кадров ${last}, сверено ${seen}, людей ${ids.length}, с записью work/ — ${full ? 'да' : 'нет'}; первый замах ${swing}`);
    expect(last).toBe(d.last);
    expect(ids).toContain(String(COMM));
    expect({ rng: rngOff, men: menOff.slice(0, 5), full: fullOff.slice(0, 5) }).toEqual({ rng: RNG_OFF[name] ?? [], men: [], full: [] });
    expect(swing).toBe(FIRST_SWING[name]);
  }, 300_000);
});
