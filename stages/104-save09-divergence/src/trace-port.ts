// Журнал ГСЧ порта на сцене этапа и сверка с журналом эталона (rnd.jsonl):
//   node --import ./trace-register.mjs trace-port.ts <сцена> [сутки = 1] [полный]
// Печатает по суткам расхождения среза (day.jsonl → out/records/<сцена>.json) и серии вызовов порта и эталона суток расхождения.
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { replayScene, type SceneRecord } from '../../../port/tests/lib/late.ts';

const [id = 'human', days = '1'] = process.argv.slice(2);
const DIR = join(homedir(), 'workspace/theocracy/work/104-save09-divergence/scenes', id);
const rec = JSON.parse(readFileSync(new URL(`../out/records/${id}.json`, import.meta.url), 'utf8')) as SceneRecord;
rec.daily = rec.daily.slice(0, Number(days) + 1);
rec.steps = [{ ...rec.steps[0], step: ['days', Number(days)], day: rec.loaded.day + Number(days) }];
delete rec.gameEnd;
const calls: { n: number; at: string[] }[] = [];
let on = true;
Error.stackTraceLimit = 40; // число: глубина стека
(globalThis as any).__rng = (r: { count: number }) => {
  if (!on) return;
  const at = new Error().stack!.split('\n').slice(3).map(l => l.trim().replace(/^at /, '').replace(/\(?file:.*\/port\/(src|tests)\//, '(').replace(/:(\d+)\)?$/, ')')).filter(l => !/random\.ts/.test(l));
  const man = (globalThis as any).__man as string | null;
  calls.push({ n: r.count, at: [...(man ? [man] : []), ...at.map(a => a.replace(/^Object\./, '').replace(/ \(.*\/(\S+?\.ts).*$/, '@$1')).filter(a => !/^(dirAndFood|createMan|step|run|replay|day|tick|realmFrame|provincesPass)/.test(a))] });
};
const run = await replayScene(id, { dir: DIR, rec });
on = false;
for (const d of run.daily) console.log(`Δ ${d.day}: ${d.diff.slice(0, 12).join('; ')}`);
console.log(`суток сверено ${run.lines}, с расхождениями ${run.daily.length}`);
const last = rec.daily.at(-1)!.rng[0], prev = rec.daily.at(-2)?.rng[0] ?? 0;
const oracle = readFileSync(join(DIR, 'rnd.jsonl'), 'utf8').trimEnd().split('\n').map(l => JSON.parse(l) as { obj: string; count: number; at: (string | null)[] });
const k = oracle.findLastIndex(r => r.obj === 'S' && r.count === 1);
const series = (rows: { n: number; key: string }[]): string[] => {
  const out: string[] = [];
  for (let i = 0; i < rows.length;) {
    let j = i; while (j < rows.length && rows[j].key === rows[i].key) j++;
    out.push(`${String(rows[i].n).padStart(6)} ×${String(j - i).padEnd(4)} ${rows[i].key}`);
    i = j;
  }
  return out;
};
const depth = Number(process.argv[4] ?? 4); // число: уровней стека в печати
console.log(`\n=== эталон, вызовы ${prev + 1}…${last}`);
console.log(series(oracle.slice(k).filter(r => r.obj === 'S' && r.count > prev && r.count <= last).map(r => ({ n: r.count, key: r.at.slice(0, depth).map(a => a?.replace(/^(cMan::ctorNew|cWorker::cWorker)\+.*/, '$1')).filter(a => a && !/^cMan::ctorNew$|^cWorker::cWorker$|^FUN_081beb|^FUN_082[45]/.test(a)).join(' < ') }))).join('\n'));
console.log(`\n=== порт`);
console.log(series(calls.filter(c => c.n > prev).map(c => ({ n: c.n, key: c.at.slice(0, depth).join(' < ') }))).join('\n'));
