// Этап 52: пересчёт сводки замера прокрутки из сырых строк (THEO_WORK/52-smooth-scroll/<метка>/*.json) и таблица для
// research.md. Из port/: node ../stages/52-smooth-scroll/src/reanalyse.ts [метка=before]
// Пишет stages/52-smooth-scroll/out/browser-<метка>.json (заменяет сводку спека — тот же разбор scroll-analyse.ts).
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyse, stat, type Row } from './scroll-analyse.ts';

const TAG = process.argv[2] ?? 'before';
const RAW = join(process.env.THEO_WORK ?? join(homedir(), 'workspace/theocracy/work'), '52-smooth-scroll', TAG);
const OUT = fileURLToPath(new URL(`../out/browser-${TAG}.json`, import.meta.url));
const prev = (() => { try { return JSON.parse(readFileSync(OUT, 'utf8')) as Record<string, unknown>; } catch { return {}; } })();

const groups = new Map<string, Row[][]>();
for (const f of readdirSync(RAW).filter(f => f.endsWith('.json')).sort()) {
  const k = f.replace(/-\d+\.json$/, '');
  groups.set(k, [...groups.get(k) ?? [], JSON.parse(readFileSync(join(RAW, f), 'utf8')) as Row[]]);
}
const out: Record<string, unknown> = { tag: TAG, date: prev.date, cpus: prev.cpus, reanalysed: new Date().toISOString() };
console.log('| состояние, сценарий | кадр rAF med / p95 / max, мс | кадр с render med / p95, мс | render med / p95 | tick в кадре провинции med | RGBA+put med | кадров rAF с шагом 0 | шаг за кадр провинции | скорость уст., пикс./с (x, y) | кадров rAF > 16 мс |');
console.log('|---|---|---|---|---|---|---|---|---|---|');
for (const [k, runs] of groups) {
  const a = runs.map(analyse);
  out[k] = a;
  const all = runs.flat(), rendered = all.filter(r => r[4] > 0);
  const fr = stat(all.map(r => r[1])), fre = stat(rendered.map(r => r[1])), re = stat(rendered.map(r => r[4]));
  const tk = stat(rendered.map(r => r[2])), rest = stat(rendered.map(r => r[1] - r[2] - r[3] - r[4]));
  const z = a.reduce((t, x) => t + x.scroll.zeroStepRaf, 0), n = a.reduce((t, x) => t + x.scroll.rafInSpan, 0);
  const mode = Object.keys(a[0].scroll.stepHist).find(s => s !== '0,0');
  const v = a.map(x => x.scroll.steadyPxPerSec).filter(x => x);
  const vx = v.map(x => x!.x).join('/'), vy = v.map(x => x!.y).join('/');
  console.log(`| ${k} | ${fr.median} / ${fr.p95} / ${fr.max} | ${fre.median} / ${fre.p95} | ${re.median} / ${re.p95} | ${tk.median} | ${rest.median} | ${z}/${n} (${Math.round(100 * z / n)} %) | ${mode} | ${vx}; ${vy} | ${(100 * all.filter(r => r[1] > 16).length / all.length).toFixed(1)} % |`);
}
writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log('→', OUT);
