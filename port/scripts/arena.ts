// Арена-минимум (этап 43): `node scripts/arena.ts --years N --ai original|own [--seed S] [--out файл]` (из port/).
// Партия Prophecy без игрока N лет → сводка по племенам по годам: Markdown в stdout, JSON — в `--out` (и `--out файл.md` —
// рядом Markdown). Файлы игры — как у тестов (THEO_GAME_DIR / THEO_CHROOT, src/platform/node/gamedir.ts). Логика —
// scripts/arena-lib.ts. Node исполняет .ts сам; алиас `@loaders` (загрузчики этапа 2) разрешает хук ниже — как vite.config.ts.
import { registerHooks } from 'node:module';
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const loaders = resolve(here, '../../stages/2-resources/out/loaders/src');
registerHooks({
  resolve(spec, ctx, next) {
    return next(spec.startsWith('@loaders/') ? pathToFileURL(resolve(loaders, spec.slice('@loaders/'.length))).href : spec, ctx);
  },
});

const { runArena, markdownTable, casteTable, spreadTable, econTable, DEFAULT_SEED } = await import('./arena-lib.ts');
const { diskFiles } = await import('../src/platform/node/disk.ts');

function arg(name: string, def?: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : def;
}
const years = Number(arg('years', '5')), ai = arg('ai', 'original')!, out = arg('out');
// --metrics — метрики хозяйства (этап 44): срез «старт» и по годам; без флага отчёт как у этапа 43
const metrics = process.argv.includes('--metrics');
// --seeds a,b,c — несколько партий: полные таблицы первой и разброс по всем (годы 1, 3, 5, 10 — какие есть)
const seeds = (arg('seeds') ?? arg('seed', String(DEFAULT_SEED))!).split(',').map(Number);
if (!Number.isInteger(years) || years < 1 || !seeds.every(Number.isInteger)) throw new Error('нужно: --years N (≥ 1) [--seed S | --seeds S1,S2,…]');

const reps = [];
for (const seed of seeds) reps.push(await runArena({ files: diskFiles(), years, ai, seed, metrics }));
const rep = reps[0];
const cmd = `node scripts/arena.ts --years ${years} --ai ${ai} ${seeds.length > 1 ? `--seeds ${seeds.join(',')}` : `--seed ${rep.seed}`}${metrics ? ' --metrics' : ''}`;
const md = [
  `## Арена: ai=${rep.ai}, ${rep.years} лет, сид ${seeds.join(', ')}`, '',
  `Команда: \`${cmd}\` · модули: \`${rep.modules}\` · прогон ${reps.map(r => `${r.wallMs} мс`).join(', ')}`, '',
  ...(seeds.length > 1 ? [`### Разброс по ${seeds.length} сидам`, '', spreadTable(reps, [1, 3, 5, 10]), '', `### Сид ${rep.seed}: все годы`, ''] : []),
  `Исходы игрока: ${rep.outcomes.join('; ') || 'нет'} · харнесс: ${JSON.stringify(rep.harness)}`, '',
  markdownTable(rep), '', '### Люди по кастам', '', casteTable(rep), '',
  ...(metrics ? reps.flatMap(r => r.metrics ? [`### Хозяйство, сид ${r.seed} († голод — смерти от голода за период)`, '', econTable(r.metrics), ''] : []) : []),
].join('\n');
process.stdout.write(md);
if (out) {
  writeFileSync(out, JSON.stringify(seeds.length > 1 ? reps : rep, null, 1) + '\n');
  if (out.endsWith('.json')) writeFileSync(out.replace(/\.json$/, '.md'), md);
}
