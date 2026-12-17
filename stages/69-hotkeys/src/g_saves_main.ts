// Этап 69, замечание 36: сохранения состояний каталога g69-* (port/states/built/group-g.ts) для эталона —
// work/69-hotkeys/oracle-g/<id>/save00.tsg (слот 1) и sets.json (состав наборов 1 / 2). Запуск из port/:
//   node ../stages/69-hotkeys/src/g_saves.ts   (сначала g_saves.ts: путь @loaders, как port/vite.config.ts)
import { mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { saveGame, startNewGame } from '../../../port/src/core/index.ts';
import { diskFiles } from '../../../port/src/platform/node/disk.ts';
import { initEntry } from '../../../port/src/lab/catalog.ts';
import { G69_STATES, g69Limit, g69Members, g69Singles } from '../../../port/states/built/group-g.ts';

const OUT = join(homedir(), 'workspace/theocracy/work/69-hotkeys/oracle-g');
const src = { files: diskFiles(), work: async () => null, human: () => null };
const sets: Record<string, unknown> = {
  'g69-singles': (s: Parameters<typeof g69Singles>[0]) => g69Singles(s),
  'g69-members': (s: Parameters<typeof g69Members>[0]) => g69Members(s),
  'g69-limit': (s: Parameters<typeof g69Limit>[0]) => g69Limit(s, 10), // число: LAMADRIVER_INFERIORS по умолчанию
};
for (const b of G69_STATES) {
  const s = b.build(await initEntry.load(src));
  const dir = join(OUT, b.id);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'save00.tsg'), saveGame(s));
  writeFileSync(join(dir, 'sets.json'), JSON.stringify((sets[b.id] as (x: unknown) => unknown)(startNewGame(await initEntry.load(src)))));
  console.log(dir);
}
