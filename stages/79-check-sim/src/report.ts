// Этап 79: таблицы набора check:sim для out/research.md — из tests/sim-set.ts (признак, на лету) и out/times-full.json
// (время каждого файла в полном прогоне vitest, два воркера). Переписывает блок между <!-- sets:begin --> и <!-- sets:end -->.
//   node stages/79-check-sim/src/report.ts                    — обновить таблицы в out/research.md
//   node stages/79-check-sim/src/report.ts --times <a.json> [<b.json> …] [--source <откуда>] — сначала обновить
//     out/times-full.json из отчётов vitest (reporter json): время файла берётся из последнего отчёта, где он есть; файлы,
//     которых нет ни в одном отчёте, сохраняют прежнее время.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { CI_SET } from '../../../port/tests/ci-set.ts';
import { entry, NO_PROPAGATE, SIGNS, simSets, SLOW } from '../../../port/tests/sim-set.ts';
import { scan } from '../../../port/tests/lib/scan.ts';

const stage = resolve(import.meta.dirname, '..');
const port = resolve(stage, '../../port');
const timesPath = join(stage, 'out/times-full.json');
interface Times { source: string; files: Record<string, { s: number; status: string; tests: number; failed: number }> }

const ti = process.argv.indexOf('--times');
if (ti > 0) {
  const si = process.argv.indexOf('--source');
  const reports = process.argv.slice(ti + 1, si > ti ? si : undefined).filter(a => !a.startsWith('--'));
  const prev = (() => { try { return JSON.parse(readFileSync(timesPath, 'utf8')) as Times; } catch { return { source: '', files: {} }; } })();
  const files: Times['files'] = { ...prev.files };
  for (const p of reports) {
    const r = JSON.parse(readFileSync(p, 'utf8')) as
      { testResults: { name: string; startTime: number; endTime: number; status: string; assertionResults: { status: string }[] }[] };
    for (const f of r.testResults) {
      const rel = relative(port, f.name).split('\\').join('/');
      files[rel] = { s: Math.round((f.endTime - f.startTime) / 100) / 10, status: f.status, tests: f.assertionResults.length,
        failed: f.assertionResults.filter(a => a.status === 'failed').length };
    }
  }
  const sorted = Object.fromEntries(Object.entries(files).filter(([f]) => existsSync(join(port, f))).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(timesPath, JSON.stringify({ source: si > 0 ? process.argv[si + 1] : prev.source, files: sorted }, null, 1) + '\n');
}

const times = JSON.parse(readFileSync(timesPath, 'utf8')) as Times;
const sets = simSets();
const t = (f: string) => times.files[f]?.s;
const fmt = (s: number | undefined) => s === undefined ? '—' : s.toFixed(1);
const sum = (fs: string[]) => fs.reduce((a, f) => a + (t(f) ?? 0), 0);
const min = (s: number) => `${(s / 60).toFixed(1)} мин`;
const st = (f: string) => { const x = times.files[f]; return !x ? 'нет в прогоне' : x.failed ? `❌ ${x.failed} из ${x.tests}` : x.status === 'passed' ? '✅' : x.status; };
const signRow = (f: string) => { const e = entry(f); return `${e.signs.join(', ')}${e.via.length ? ` (через ${e.via.map(v => v.replace('tests/', '')).join(', ')})` : ''}`; };

const ciSet = new Set(CI_SET);
function table(files: string[], reason?: (f: string) => string): string {
  const rows = files.map(f => `| \`${f}\`${ciSet.has(f) ? ' (и в check:ci)' : ''} | ${signRow(f)} | ${fmt(t(f))} | ${st(f)} |${reason ? ` ${reason(f)} |` : ''}`);
  return [`| файл | признаки (почему в наборе) | время, с | итог прогона |${reason ? ' почему в :all |' : ''}`,
    `|---|---|---|---|${reason ? '---|' : ''}`, ...rows].join('\n');
}

/** Почему файл вне наборов — по смыслу (проверено чтением файла, заход 2); для прочих — какие слои порта он импортирует. */
const OUTSIDE_WHY: Record<string, string> = {
  'tests/feedback-63-31.test.ts': 'прямоугольник ролика на экране (арифметика вида), симуляции нет',
  'tests/file-cache.test.ts': 'локальная копия файлов «с сервера» на подставном fetch и хранилище в памяти (платформа)',
  'tests/platform/video/video-platform.test.ts': 'манифест и очередь перекодирования роликов, импорт образа (платформа)',
  'tests/save-download.test.ts': 'имя и байты скачиваемого слота сохранения из хранилища в памяти (приложение, без симуляции)',
  'tests/view-resources-inflight.test.ts': 'загрузка ресурсов вида не дублируется (вид; файлы игры — только как источник байтов)',
};
function outsideReason(f: string): string {
  if (OUTSIDE_WHY[f]) return OUTSIDE_WHY[f];
  const { imports } = scan(readFileSync(join(port, f), 'utf8'));
  const dirs = [...new Set(imports.map(i => i.spec).filter(s => s.startsWith('.'))
    .map(s => relative(port, resolve(join(port, f, '..'), s)).split('/').slice(0, 2).join('/')))].sort();
  return dirs.length ? dirs.join(', ') : 'нет импортов порта';
}

const esc = (x: string) => x.replace(/\|/g, '\\|');
const signTable = ['| признак | что значит | как узнаётся в коде (строки и имена, без комментариев) |', '|---|---|---|',
  ...SIGNS.map(s => `| \`${s.name}\` | ${s.why} | ${[s.str && `строка ~ \`${esc(s.str.source)}\``, s.id && `имя ~ \`${esc(s.id.source)}\``,
    s.imports && `импорт ~ \`${esc(s.imports.source.replace(/\\/g, ''))}\``].filter(Boolean).join('; ')} |`)].join('\n');

const onlySim = sets.fast.concat(sets.slow).filter(f => entry(f).signs.join() === 'sim');
const red = Object.entries(times.files).filter(([, x]) => x.failed || x.status === 'failed').map(([f, x]) => `\`${f}\` (${x.failed} из ${x.tests})`);
const block = `<!-- sets:begin -->
<!-- Блок пересоздаёт stages/79-check-sim/src/report.ts — руками не править. -->
### Признаки (\`port/tests/sim-set.ts\`, \`SIGNS\`)
${signTable}

Признак библиотеки (\`tests/**/*.ts\`, относительный импорт, транзитивно) переходит на импортёра; исключения (\`NO_PROPAGATE\`):
${Object.entries(NO_PROPAGATE).map(([f, why]) => `- \`${f}\` — ${why}`).join('\n')}

### Состав (на ${new Date().toISOString().slice(0, 10)}; актуальный — \`npm run check:sim -- --list\`, сторож чисел не сверяет)
Всего файлов тестов vitest вне \`tests/full/\`: **${sets.all.length}**. \`check:ci\`: **${CI_SET.length}** (из них с признаком и потому
ещё и в check:sim/check:sim:all — **${sets.both.length}**, только в check:ci — **${sets.ciOnly.length}**); \`check:sim\`: **${sets.fast.length}**;
\`check:sim:all\`: **${sets.slow.length}**; вне наборов: **${sets.outside.length}**. Из файлов check:sim/check:sim:all только с признаком
\`sim\` (без записей и снимков) — ${onlySim.length}.

Время по файлам — ${times.source}; сумма времён файлов (стена при двух воркерах ≈ 0,57 × сумма):
check:sim — ${min(sum(sets.fast))}, check:sim:all — ${min(sum(sets.slow))}, check:ci — ${min(sum([...CI_SET]))}, вне наборов — ${min(sum(sets.outside))}.
Красные файлы в этих прогонах: ${red.length ? red.join(', ') : 'нет'}.

### check:sim (${sets.fast.length} файлов, сумма ${min(sum(sets.fast))})
${table(sets.fast)}

### check:sim:all (${sets.slow.length} файлов, сумма ${min(sum(sets.slow))}) — список \`SLOW\`
${table(sets.slow, f => SLOW[f])}

### Вне наборов (${sets.outside.length}) — признака сверки нет: записей, work/ и снимков не читают, модулей симуляции и AppSession не трогают, skipIf/runIf нет
| файл | почему вне (что проверяет) | время, с |
|---|---|---|
${sets.outside.map(f => `| \`${f}\` | ${outsideReason(f)} | ${fmt(t(f))} |`).join('\n')}
<!-- sets:end -->`;

const rp = join(stage, 'out/research.md');
const doc = readFileSync(rp, 'utf8');
const re = /<!-- sets:begin -->[\s\S]*<!-- sets:end -->/;
if (!re.test(doc)) throw new Error(`${rp}: нет блока <!-- sets:begin --> … <!-- sets:end -->`);
writeFileSync(rp, doc.replace(re, () => block));
console.log(`research.md: check:sim ${sets.fast.length}, check:sim:all ${sets.slow.length}, вне ${sets.outside.length}`);
