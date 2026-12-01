// Сценарии своего ИИ, этап 44: `node scripts/ai2-scenarios.ts [--set check|full] [--only id1;id2] [--out каталог]` (из port/).
// Прогоняет сценарии (scripts/ai2-scenarios-lib.ts), печатает таблицу «сценарий × порог × число × итог»; с --out пишет
// scenarios.json (числа) и, для набора full, arena-economy.json/.md — арена 3 года × 5 сидов с метриками хозяйства
// (сводка арены как у scripts/arena.ts --metrics). Файлы игры — как у тестов (THEO_GAME_DIR / THEO_CHROOT).
import { registerHooks } from 'node:module';
import { writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const loaders = resolve(here, '../../stages/2-resources/out/loaders/src');
registerHooks({
  resolve(spec, ctx, next) {
    return next(spec.startsWith('@loaders/') ? pathToFileURL(resolve(loaders, spec.slice('@loaders/'.length))).href : spec, ctx);
  },
});

const lib = await import('./ai2-scenarios-lib.ts');
const { econTable, markdownTable, spreadTable } = await import('./arena-lib.ts');
const { diskFiles } = await import('../src/platform/node/disk.ts');

const arg = (name: string) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : undefined; };
const set = arg('set') ?? 'check', out = arg('out'), only = arg('only')?.split(';');
let list = set === 'full' ? lib.FULL_SCENARIOS : lib.CHECK_SCENARIOS;
if (only) list = [...list, ...lib.LAB_SCENARIOS].filter(s => only.includes(s.id)); // --only: и состояния «только лаборатория»

const results = [];
for (const sc of list) {
  const r = await lib.runScenario(diskFiles(), sc);
  results.push(r);
  process.stderr.write(`${sc.id}: ${r.wallMs} мс\n`);
}
const rows = results.flatMap(r => lib.checks(r));
const md = ['| сценарий | племя | порог | число | итог |', '|---|---|---|---|---|',
  ...rows.map(c => `| ${c.scenario} | ${c.tribe ?? '1…5'} | ${c.threshold} | ${c.value} | ${c.ok ? '✅' : '❌'}${c.note ? ` ${c.note}` : ''} |`)].join('\n');
const starts = results.filter(r => !r.scenario.states.length);
const extra: string[] = [];
if (starts.length > 1) {
  const ratios = starts.map(r => r.tribes.reduce((a, t) => a + t.people[lib.YEARS], 0) / r.tribes.reduce((a, t) => a + t.people[0], 0));
  const wall = starts.reduce((a, r) => a + r.wallMs, 0);
  extra.push('', `44-3 медиана по ${starts.length} сидам: ×${lib.median(ratios).toFixed(3)} (${ratios.map(x => x.toFixed(3)).join(', ')}) — ${lib.median(ratios) >= lib.THRESHOLDS.growth ? '✅' : '❌'}`,
    `44-5 арена ${lib.YEARS} года × ${starts.length} сидов: ${(wall / 1000).toFixed(0)} с (порог ${lib.THRESHOLDS.arenaMs / 60000} мин) — ${wall <= lib.THRESHOLDS.arenaMs ? '✅' : '❌'}`);
}
// Г-1 строго: смерти от голода по всем провинциям, рядом — нижняя граница лучшей игры (scripts/ai2-bound.ts)
const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);
const strict = ['', '### Г-1 строго: смерти от голода по всем провинциям (год 1 / 2 / 3) и лучшая игра', '',
  '| сценарий | племя | † строго | провинция: † (лучшая игра ≥) — вывод | лучшая игра: людей в конце ≤ (старт) |', '|---|---|---|---|---|',
  ...results.flatMap(r => r.tribes.filter(t => !r.scenario.states.length || t.state).map(t => {
    const rows = Object.entries(t.starvedBy).sort(([a], [b]) => Number(a) - Number(b)).map(([i, n]) => {
      const lb = sum(t.bound[Number(i)]?.deaths ?? []);
      return `пр. ${i}: ${n.join('/')} (≥ ${lb}) — ${lb > 0 ? 'неизбежно' : '**не доказано: промах ИИ**'}`;
    });
    const total = Array.from({ length: lib.YEARS }, (_, k) => sum(Object.values(t.starvedBy).map(n => n[k])));
    return `| ${r.scenario.id} | ${t.tribe} | ${total.join(' / ')} | ${rows.join('; ') || '—'} | ${t.best.people} (${t.people[0]}) |`;
  }))];
process.stdout.write(md + extra.join('\n') + strict.join('\n') + '\n');
if (out) {
  const nums = results.map(r => ({ scenario: r.scenario, wallMs: r.wallMs, tribes: r.tribes }));
  writeFileSync(join(out, set === 'full' ? 'scenarios.json' : 'scenarios-check.json'), JSON.stringify({ checks: rows, results: nums }, null, 1) + '\n');
  if (set === 'full' && starts.length) {
    const reps = starts.map(r => r.report);
    writeFileSync(join(out, 'arena-economy.json'), JSON.stringify(reps, null, 1) + '\n');
    const amd = [
      `## Арена своего ИИ с правилами хозяйства: ${lib.YEARS} года, сиды ${reps.map(r => r.seed).join(', ')}`, '',
      `Команда: \`node scripts/ai2-scenarios.ts --set full --out ../stages/44-ai2-economy/out\` · модули: \`${reps[0].modules}\` · прогон ${reps.map(r => `${r.wallMs} мс`).join(', ')}`, '',
      `### Разброс по ${reps.length} сидам`, '', spreadTable(reps, [1, 3]), '', `### Сид ${reps[0].seed}: все годы`, '', markdownTable(reps[0]), '',
      ...reps.flatMap(r => [`### Хозяйство, сид ${r.seed} († голод — смерти от голода за период)`, '', econTable(r.metrics!), '']),
    ].join('\n');
    writeFileSync(join(out, 'arena-economy.md'), amd);
  }
}
