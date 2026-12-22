// Этап 87 (А), замечание 47 (второй случай: «в бою командир завис, солдаты тоже»): бой с приказом «атаковать врага» командиру
// с отрядом против записи эталона кадр в кадр. Сцены и как сняты — stages/87-commanders-battle/out/research-a.md; съёмка —
// stages/87-commanders-battle/src/oracle87.py (честный ввод: щелчок по командиру 280, правый щелчок по врагу, когда игра видит
// его под курсором — +0x40e44); основа — бой отряда SQ этапа 26 (своя 25, командир 280 + 5 мечников, враги консолью).
// 1) Полная сверка (нужны work/87-commanders-battle/oracle/<сцена>/): ГСЧ RandomServer после каждого кадра, все люди провинции
//    (клетка, направление, режим, статус, действие, HP, ST, опыт) и сервер шага 18 — как tests/combat-rng-exact.test.ts (этап 26).
// 2) Выжимка (tests/data/commanders-87.json, stages/87-…/src/digest87.py): ГСЧ по кадрам и командир, отряд, цель, враги и свои
//    консоли по кадрам (x, y, hp, mode, status, doing, +0x10f, dir) — нужен только start.tsg боя SQ (work/8-combat/squad).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { countAfter, menDiff, srvDiff, END } from './lib/rng-battles.ts';
import { loadScene, portRow, runScene, SCENES_DIR, PROV, type Scene } from './lib/commanders-87.ts';
import { workDir } from './lib/data.ts';

/** Сцена → кадр, до которого порт совпадает с эталоном (ГСЧ, люди, сервер шага 18); END — до конца записи. */
const EXPECT: Record<string, { rng: number; men: number; srv: number }> = {
  kill: { rng: END, men: END, srv: END },
  far: { rng: END, men: END, srv: END },
  'other-surr': { rng: END, men: END, srv: END },
  other2: { rng: END, men: END, srv: END },
  run: { rng: END, men: END, srv: END }, // цель дерётся с приманкой, потом идёт к отряду; отряд догоняет; в конце враг сдался
  'leave-surr': { rng: END, men: END, srv: END }, // цель сдалась (капитуляция) — отряд в покой
};

const have = (n: string) => ['start.tsg', 'rnd.jsonl', 'trace.jsonl', 'meta.json'].every(f => existsSync(join(SCENES_DIR(), n, f)));
const recs = Object.entries(EXPECT).filter(([n]) => have(n));

describe.skipIf(!recs.length)('приказ «атаковать» командиру с отрядом: порт против записи эталона кадр в кадр', () => {
  it.each(recs)('%s', async (name, exp) => {
    const sc = loadScene(name);
    const ca = countAfter(sc.b.calls);
    const byF = new Map(sc.b.trace.map(r => [r.f, r]));
    let rng = 0, men = 0, srv = 0;
    const why: string[] = [];
    await runScene(sc, ({ f, p }) => {
      const o = ca.get(f);
      if (!rng && o !== undefined && o !== p.s.rng.main.count + 1) { rng = f; why.push(`ГСЧ @${f}: ${p.s.rng.main.count + 1} ≠ ${o}`); }
      const r = byF.get(f);
      if (r && !men) { const d = menDiff(p.s, PROV, r); if (d.length) { men = f; why.push(`люди @${f}: ${d.slice(0, 4).join(' | ')}`); } }
      if (r && !srv) { const d = srvDiff(p.s, PROV, r as never); if (d) { srv = f; why.push(`сервер @${f}: ${d}`); } }
      return !(rng && men && srv);
    });
    console.log(`${name}: приказ ${sc.orders.map(o => `${o.who}→${o.target}@${o.frame}`).join(', ')}; консоль ${sc.spawns.map(s => `${s.ids}@${s.frame}`).join(', ')}; ${why.join('; ') || 'кадр в кадр до конца'}`);
    expect({ rng: rng || END, men: men || END, srv: srv || END }).toEqual(exp);
  }, 600_000);
});

interface Dig {
  prov: number; start: string; last: number; frames: number[]; rng: [number, number][]; keys: string[];
  orders: { who: number; target: number; frame: number; exec: number }[];
  spawns: { frame: number; ids: number[]; f: number; men: Record<string, Record<string, number>> }[];
  men: Record<string, (number | null)[][]>;
}
const DIG = JSON.parse(readFileSync(new URL('./data/commanders-87.json', import.meta.url), 'utf8')) as Record<string, Dig>;
const START = join(workDir(), '8-combat/squad/start.tsg'); // бой отряда SQ (этап 8/26), в git нет

/** Сцена из выжимки: консоль — поля людей из первой строки трассы с ними (spawnConsole), приказы — кадр ввода. */
function digScene(name: string): Scene {
  const d = DIG[name];
  const trace = d.spawns.map(sp => ({ f: sp.f, rng: [0, 0] as [number, number], men: sp.men as never }));
  return { name, b: { dir: '', prov: d.prov, calls: [], trace, start: START }, spawns: d.spawns.map(sp => ({ frame: sp.frame, ids: sp.ids })), orders: d.orders };
}
/** Сверка по выжимке: первый кадр расхождения ГСЧ и людей выжимки (строка человека держится до следующей). */
async function digRun(name: string): Promise<{ rng: number; men: number; why: string[] }> {
  const d = DIG[name];
  const rngAt = new Map(d.rng), frames = new Set(d.frames);
  const cur = new Map<string, (number | null)[]>(), idx = new Map<string, number>();
  let rng = 0, men = 0;
  const why: string[] = [];
  await runScene(digScene(name), ({ f, p }) => {
    const o = rngAt.get(f);
    if (!rng && o !== undefined && o !== p.s.rng.main.count + 1) { rng = f; why.push(`ГСЧ @${f}: ${p.s.rng.main.count + 1} ≠ ${o}`); }
    if (!men && frames.has(f)) {
      for (const [id, rows] of Object.entries(d.men)) {
        let k = idx.get(id) ?? 0;
        while (k < rows.length && (rows[k][0] as number) <= f) { cur.set(id, rows[k]); k++; }
        idx.set(id, k);
        const o2 = cur.get(id);
        if (!o2) continue;
        const pr = portRow(p.s, +id);
        const want = o2.slice(1);
        if (want[0] === null) { if (pr && pr[2] > 0 && pr[0] >= 0) { men = f; why.push(`люди @${f}: ${id} нет у эталона`); } continue; }
        if ((want[2] as number) <= 0 && (!pr || pr[2] <= 0)) continue; // мёртвые с обеих сторон
        const diff = d.keys.filter((k2, j) => !pr || pr[j] !== want[j]).map(k2 => `${k2} ${pr ? pr[d.keys.indexOf(k2)] : '—'}/${want[d.keys.indexOf(k2)]}`);
        if (diff.length && !men) { men = f; why.push(`люди @${f}: ${id}: ${diff.join(',')}`); }
      }
    }
    return !(rng && men);
  }, d.last);
  return { rng: rng || END, men: men || END, why };
}

const digs = Object.keys(DIG).filter(n => EXPECT[n]);
describe.skipIf(!existsSync(START))('выжимка эталона (tests/data/commanders-87.json): ГСЧ и командир, отряд, враги по кадрам', () => {
  it.each(digs)('%s', async name => {
    const r = await digRun(name);
    console.log(`${name} (выжимка): ${r.why.join('; ') || 'кадр в кадр до конца'}`);
    expect({ rng: r.rng, men: r.men }).toEqual({ rng: EXPECT[name].rng, men: EXPECT[name].men });
  }, 600_000);
});
