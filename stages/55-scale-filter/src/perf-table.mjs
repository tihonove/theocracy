// Этап 55, кр. 4: сводка замеров out/perf-<метка>.json (scale55-perf.spec.ts) → out/perf.json и таблица Markdown (stdout).
// Метки: before<N> (?scale=pixelated — прежний вывод), after<N> (по умолчанию — в headless запасной путь), softgl<N>
// (?softgl&scale=area — WebGL на SwiftShader, справочно). На сценарий — медиана по прогонам (3 на метку) и по раундам.
//   node stages/55-scale-filter/src/perf-table.mjs
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '../out');
const med = a => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : NaN; };
const r2 = x => Math.round(x * 100) / 100;
const f = x => Number.isFinite(x) ? x.toFixed(1).replace('.', ',') : '—';

const files = readdirSync(OUT).filter(n => /^perf-(before|after|softgl)\d+\.json$/.test(n)).sort();
const byKind = {}; // kind → W → scenario → { frameP95: [], frameP50: [], rafP95: [], rafP50: [], glP95: [], load: [] }
const runs = [];
for (const n of files) {
  const j = JSON.parse(readFileSync(join(OUT, n), 'utf8')), kind = n.match(/perf-([a-z]+)/)[1];
  runs.push({ file: n, q: j.q, date: j.date });
  for (const [wk, rec] of Object.entries(j)) {
    if (!wk.startsWith('W')) continue;
    for (const [sc, list] of Object.entries(rec)) {
      if (!Array.isArray(list) || !list[0]?.frameMs) continue;
      const c = ((byKind[kind] ??= {})[wk] ??= {})[sc] ??= { frameP95: [], frameP50: [], rafP95: [], rafP50: [], glP95: [], load: [] };
      for (const r of list) {
        c.frameP95.push(r.frameMs.p95); c.frameP50.push(r.frameMs.median); c.rafP95.push(r.rafIntervalMs.p95); c.rafP50.push(r.rafIntervalMs.median);
        c.glP95.push(r.glMs.p95); c.load.push(r.load1);
      }
    }
  }
}
const summary = { runs, kinds: {} };
for (const [k, ws] of Object.entries(byKind)) for (const [w, scs] of Object.entries(ws)) for (const [sc, c] of Object.entries(scs))
  ((summary.kinds[k] ??= {})[w] ??= {})[sc] = { n: c.frameP95.length, frameP95: r2(med(c.frameP95)), frameP50: r2(med(c.frameP50)),
    rafP95: r2(med(c.rafP95)), rafP50: r2(med(c.rafP50)), glP95: r2(med(c.glP95)), loadMin: r2(Math.min(...c.load)), loadMax: r2(Math.max(...c.load)),
    frameP95All: c.frameP95 };
writeFileSync(join(OUT, 'perf.json'), JSON.stringify(summary, null, 1) + '\n');

const K = summary.kinds;
console.log('| окно (W) | сценарий | до: p95 кадра | после: p95 кадра | разница p95 | softgl: p95 кадра (gl p95) | rAF p95 до / после / softgl | load |');
console.log('|---|---|---|---|---|---|---|---|');
for (const w of Object.keys(K.before ?? {})) for (const sc of Object.keys(K.before[w])) {
  const b = K.before[w][sc], a = K.after?.[w]?.[sc], s = K.softgl?.[w]?.[sc];
  const loads = [b, a, s].filter(Boolean);
  console.log(`| ${w.slice(1)} | ${sc} | ${f(b.frameP95)} | ${f(a?.frameP95)} | ${a ? (a.frameP95 - b.frameP95 >= 0 ? '+' : '') + f(a.frameP95 - b.frameP95) : '—'} | ${f(s?.frameP95)} (${f(s?.glP95)}) | ${f(b.rafP95)} / ${f(a?.rafP95)} / ${f(s?.rafP95)} | ${f(Math.min(...loads.map(x => x.loadMin)))}–${f(Math.max(...loads.map(x => x.loadMax)))} |`);
}
