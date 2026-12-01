// Сохранения из состояний каталога порта (states/built) для эталона: <work>/40-shell-tails-3/saves/<id>/save00.tsg.
// Загрузка сохранений порта эталоном сверена этапом 6 (port-saves). Запуск: из port/ — MK=<id,id…> npx vitest run --config ../stages/40-shell-tails-3/src/vitest.mk.config.ts
import { it } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { loadGame, saveGame, withTitle } from '../../../port/src/core/index.ts';
import { buildEnv } from '../../../port/src/lab/build-env.ts';
import { diskFiles } from '../../../port/src/platform/node/disk.ts';
import { BUILT_STATES } from '../../../port/states/built/index.ts';
import { gameFile } from '../../../port/tests/lib/data.ts';

const out = join(homedir(), 'workspace/theocracy/work/40-shell-tails-3/saves');
it('сохранения', async () => {
const env = await buildEnv(diskFiles());
for (const id of (process.env.MK ?? '').split(',').filter(Boolean)) {
  const b = BUILT_STATES.find(x => x.id === id);
  if (!b) throw new Error(`нет состояния ${id}`);
  const s = await b.build(loadGame(gameFile('data/campaign/init.dat')), env);
  s.save = withTitle(s.save, id);
  mkdirSync(join(out, id), { recursive: true });
  writeFileSync(join(out, id, 'save00.tsg'), saveGame(s));
  console.log(join(out, id, 'save00.tsg'));
}
}, 600_000);
