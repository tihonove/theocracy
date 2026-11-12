// Состояния каталога этапа 5 (сохранения эталона oracle/<состояние>@X) для тестов куска Б: work/5-core/saves/<состояние>/X.tsg.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadGame, type GameState } from '../../src/core/index.ts';
import { workDir } from './data.ts';

export function catalogState(st: string): GameState {
  const p = join(workDir(), '5-core/saves', st, 'X.tsg');
  try { return loadGame(new Uint8Array(readFileSync(p))); }
  catch (e) { throw new Error(`Нет сохранения каталога ${p} (этап 5: stages/5-core/out/how-to-run.md, «Каталог состояний»): ${String(e)}`); }
}
