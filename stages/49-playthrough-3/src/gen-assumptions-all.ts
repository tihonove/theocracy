// Сводный список допущений всех этапов реализации (этап 49, критерий 7): out/assumptions.md этапов 5–55 (каких есть) →
// stages/49-playthrough-3/out/assumptions-all.md — один документ для человека. Сверху — рукописный раздел «Самое важное для
// играющего» (src/assumptions-player.md этого этапа, состояние на конец спринта 5), затем оглавление со счётчиками пометок
// (❓ / 📖 / ✅) и разделы этапов как есть (заголовки опущены на два уровня).
// Код сборки — копия stages/13-playthrough/src/gen-assumptions-all.ts (этап 30 импортировал его оттуда; здесь своя копия, чтобы
// не ходить в чужой src). Сводки этапов 13 (5–20) и 30 (5–37) остаются снимками своих спринтов, их скрипты не тронуты.
// Не путать с port/scripts/gen-assumptions.ts (`npm run gen:assumptions`): тот пишет перечень «❓ в коде» внутрь документа
// каждого этапа; здесь эти документы только собираются вместе.
// Запуск (откуда угодно): node stages/49-playthrough-3/src/gen-assumptions-all.ts
// Проверка «документ актуален»: port/tests/playthrough-assumptions.test.ts (пересборка = файл).
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(here, '../../..');

/** Что собирать и куда (пути — от корня репозитория). */
export interface SummaryCfg { first: number; last: number; out: string; player: string; script: string }
/** Этапы реализации порта 5…55 (0–4 — разбор игры; 42–46 в main без out/assumptions.md: 42 остановлен, 43–46 — свой ИИ отложен). */
export const CFG49: SummaryCfg = { first: 5, last: 55, out: 'stages/49-playthrough-3/out/assumptions-all.md', // число: номера этапов
  player: 'stages/49-playthrough-3/src/assumptions-player.md', script: 'stages/49-playthrough-3/src/gen-assumptions-all.ts' };
export const OUT = join(ROOT, CFG49.out);

export interface StageDoc { stage: string; n: number; path: string; text: string; marks: { q: number; book: number; ok: number } }

const count = (t: string, s: string): number => t.split(s).length - 1;

/** Документы допущений этапов first…last, которые есть (этапа без файла — нет в списке). */
export function stageDocs(root = ROOT, first = CFG49.first, last = CFG49.last): StageDoc[] {
  return readdirSync(join(root, 'stages'))
    .map(stage => ({ stage, n: Number(/^(\d+)-/.exec(stage)?.[1] ?? NaN) }))
    .filter(x => x.n >= first && x.n <= last && existsSync(join(root, 'stages', x.stage, 'out/assumptions.md')))
    .sort((a, b) => a.n - b.n || a.stage.localeCompare(b.stage))
    .map(({ stage, n }) => {
      const path = `stages/${stage}/out/assumptions.md`, text = readFileSync(join(root, path), 'utf8');
      return { stage, n, path, text, marks: { q: count(text, '❓'), book: count(text, '📖'), ok: count(text, '✅') } };
    });
}

/** Заголовки документа этапа — на два уровня ниже (# → ###), чтобы встать под «## Этап N». */
const demote = (t: string): string => t.split('\n').map(l => (/^#{1,4} /.test(l) ? `##${l}` : l)).join('\n');
/** Относительные ссылки документа этапа ([x](formulas.md)) — от out/ этого этапа (та же глубина каталогов). */
const relink = (t: string, stage: string): string =>
  t.replace(/\]\((?!https?:|#|\/)([^)]+)\)/g, (_m, p: string) => `](${p.startsWith('../') ? `../../${stage}/${p.slice(3)}` : `../../${stage}/out/${p}`})`);
const anchor = (stage: string): string => `этап-${stage}`;

export function buildAll(root = ROOT, cfg: SummaryCfg = CFG49): string {
  const { first: FIRST, last: LAST } = cfg;
  const docs = stageDocs(root, FIRST, LAST);
  const player = readFileSync(join(root, cfg.player), 'utf8').trim();
  const sum = docs.reduce((a, d) => ({ q: a.q + d.marks.q, book: a.book + d.marks.book, ok: a.ok + d.marks.ok }), { q: 0, book: 0, ok: 0 });
  const missing = Array.from({ length: LAST - FIRST + 1 }, (_, k) => FIRST + k).filter(n => !docs.some(d => d.n === n));
  const toc = [
    '| этап | файл | ❓ | 📖 | ✅ |', '|---|---|---|---|---|',
    ...docs.map(d => `| [${d.stage}](#${anchor(d.stage)}) | [\`${d.path}\`](../../../${d.path}) | ${d.marks.q} | ${d.marks.book} | ${d.marks.ok} |`),
    `| **всего** | ${docs.length} документов | ${sum.q} | ${sum.book} | ${sum.ok} |`,
  ].join('\n');
  const parts = docs.map(d => `<a id="${anchor(d.stage)}"></a>\n\n## Этап ${d.stage}\n\nИсточник: [\`${d.path}\`](../../../${d.path}).\n\n${demote(relink(d.text.trim(), d.stage))}`);
  return [
    '# Допущения всех этапов — сводный список',
    '',
    `Собрано скриптом \`${cfg.script}\` из \`out/assumptions.md\` этапов ${FIRST}–${LAST} — не править руками ` +
      `(раздел «Самое важное» — \`${cfg.player.replace(/^stages\/[^/]+\//, '')}\`). Пометки: ✅ сверено в эталоне, 📖 только по коду, ❓ предположение; ` +
      'счётчики — число пометок в документе этапа.' + (missing.length ? ` Документа нет у этапов: ${missing.join(', ')}.` : ''),
    '',
    player,
    '',
    '## Оглавление',
    '',
    toc,
    '',
    ...parts.flatMap(p => [p, '']),
  ].join('\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  writeFileSync(OUT, buildAll());
  console.log(`${stageDocs().length} документов → ${OUT}`);
}
