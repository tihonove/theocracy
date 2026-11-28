// Сводный список допущений всех этапов реализации (этап 30, критерий 6): out/assumptions.md этапов 5–34 (каких есть, в том числе
// самого этапа 30 — когда он появится) → stages/30-playthrough-2/out/assumptions-all.md. Сборка — кодом этапа 13
// (stages/13-playthrough/src/gen-assumptions-all.ts, buildAll с параметрами); раздел «Самое важное для играющего» — свой,
// по состоянию спринта 4: src/assumptions-player.md этого этапа.
// Запуск (откуда угодно): node stages/30-playthrough-2/src/gen-assumptions-all.ts
// Проверка «документ актуален»: port/tests/playthrough-assumptions.test.ts (пересборка = файл).
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildAll as build, ROOT, stageDocs as docs, type StageDoc, type SummaryCfg } from '../../13-playthrough/src/gen-assumptions-all.ts';

/** Этапы реализации порта: 5…34 (этапы 33, 34 — замечания человека, спринт 4; этапы 0–4 — разбор игры, у них допущений-документов этого вида нет). */
export const CFG30: SummaryCfg = { first: 5, last: 34, out: 'stages/30-playthrough-2/out/assumptions-all.md', // число: номера этапов
  player: 'stages/30-playthrough-2/src/assumptions-player.md', script: 'stages/30-playthrough-2/src/gen-assumptions-all.ts' };
export const OUT = join(ROOT, CFG30.out);
export const buildAll = (root = ROOT): string => build(root, CFG30);
export const stageDocs = (root = ROOT): StageDoc[] => docs(root, CFG30.first, CFG30.last);

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  writeFileSync(OUT, buildAll());
  console.log(`${stageDocs().length} документов → ${OUT}`);
}
