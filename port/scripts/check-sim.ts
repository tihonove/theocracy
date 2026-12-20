// Этап 79: все файлы тестов со сверкой (записи эталона, снимки, симуляция на файлах игры, тесты под skipIf/runIf) — в том
// числе те, что есть в `check:ci`, где файлы игры спрятаны и сверки пропускаются, — `npm run check:sim` (быстрая часть) и
// `npm run check:sim:all` (долгая часть, список SLOW). Набор — tests/sim-set.ts (по признаку сверки, на лету); почему так —
// stages/79-check-sim/out/research.md. Перед досрочной сдачей правки симуляции: `npm run check:ci` (там tsc) + `npm run check:sim`.
//   Без живого эталона (THEO_FULL пустой), но С файлами игры и work/ (в отличие от check:ci ничего не прячет).
//   Один процесс vitest, воркеров SIM_WORKERS (по умолчанию 2), без покрытия; tsc не запускается (он в check:ci).
//   node scripts/check-sim.ts [--all] [--list] [-- <аргументы vitest>]
//     --all   долгая часть (SLOW) вместо быстрой;
//     --list  только напечатать файлы части (ничего не запускает);
//     прочие аргументы уходят в vitest как есть (например `-t <имя>` или фильтр файлов).
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { CI_SET } from '../tests/ci-set.ts';
import { simSets } from '../tests/sim-set.ts';

const port = resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const all = args.includes('--all'), list = args.includes('--list');
const rest = args.filter(a => a !== '--all' && a !== '--list' && a !== '--');
const sets = simSets();
const files = all ? sets.slow : sets.fast;
const name = all ? 'check:sim:all' : 'check:sim';

if (list) { for (const f of files) console.log(f); process.exit(0); }
console.log(`${name}: ${files.length} файлов (check:sim — ${sets.fast.length}, check:sim:all — ${sets.slow.length}, `
  + `check:ci — ${CI_SET.length}, из них и в check:sim(:all) — ${sets.both.length}, вне наборов — ${sets.outside.length}; признак — tests/sim-set.ts)`);
if (!files.length) process.exit(0);
const workers = process.env.SIM_WORKERS ?? '2';
const env = { ...process.env, THEO_FULL: '', THEO_SIM_PART: all ? 'all' : 'fast' };
const r = spawnSync(join(port, 'node_modules/.bin/vitest'), ['run', '--config', 'vitest.sim.config.ts', `--maxWorkers=${workers}`, ...rest],
  { cwd: port, env, stdio: 'inherit' });
process.exit(r.status ?? 1);
