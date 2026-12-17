// Этап 72: сводка профиля Node (--cpu-prof): функции с долями self и total (total — без двойного счёта рекурсии).
//   node stages/72-perf/src/prof-top.ts <файл.cpuprofile> [N=40] [--under <имя функции>]
// --under — доли внутри поддерева функции (например provinceFrame), проценты — от её total.
import { readFileSync } from 'node:fs';

interface Node { id: number; callFrame: { functionName: string; url: string; lineNumber: number }; children?: number[]; hitCount?: number }
const [file, nArg = '40'] = process.argv.slice(2).filter(a => !a.startsWith('--'));
const ui = process.argv.indexOf('--under'), under = ui > 0 ? process.argv[ui + 1] : null;
const prof = JSON.parse(readFileSync(file, 'utf8')) as { nodes: Node[]; samples: number[]; timeDeltas: number[] };
const byId = new Map(prof.nodes.map(n => [n.id, n]));
const parent = new Map<number, number>();
for (const n of prof.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
// время сэмпла: timeDeltas[i+1] (как DevTools) — приближённо timeDeltas[i]
const selfUs = new Map<number, number>();
prof.samples.forEach((id, i) => selfUs.set(id, (selfUs.get(id) ?? 0) + (prof.timeDeltas[i + 1] ?? prof.timeDeltas[i] ?? 0)));
const key = (n: Node) => { const u = n.callFrame.url.replace(/^.*\/(port|stages)\//, '$1/'); return `${n.callFrame.functionName || '(anon)'} ${u}:${n.callFrame.lineNumber + 1}`; };
const self = new Map<string, number>(), total = new Map<string, number>();
let all = 0, underAll = 0;
for (const [id, us] of selfUs) {
  const n = byId.get(id)!;
  // стек
  const stack: Node[] = [];
  for (let c: number | undefined = id; c !== undefined; c = parent.get(c)) stack.push(byId.get(c)!);
  if (under && !stack.some(s => s.callFrame.functionName === under)) continue;
  if (n.callFrame.functionName === '(idle)' || n.callFrame.functionName === '(program)') { if (!under) all += us; continue; }
  all += us; underAll += us;
  const k = key(n);
  self.set(k, (self.get(k) ?? 0) + us);
  const seen = new Set<string>();
  for (const s of stack) { const sk = key(s); if (seen.has(sk)) continue; seen.add(sk); total.set(sk, (total.get(sk) ?? 0) + us); }
}
const base = under ? underAll : all;
const pct = (x: number) => (100 * x / base).toFixed(1).padStart(5);
console.log(`${file}: ${(base / 1e6).toFixed(2)} с${under ? ` внутри ${under}` : ''}`);
console.log('\nself %  total % | функция');
for (const [k, v] of [...self].sort((a, b) => b[1] - a[1]).slice(0, Number(nArg))) console.log(`${pct(v)} ${pct(total.get(k) ?? 0)} | ${k}`);
console.log('\ntotal % self % | функция (по total)');
for (const [k, v] of [...total].sort((a, b) => b[1] - a[1]).filter(e => !/^\(root\)|^\(anon\) $/.test(e[0])).slice(0, Number(nArg))) console.log(`${pct(v)} ${pct(self.get(k) ?? 0)} | ${k}`);
