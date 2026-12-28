// Состояния каталога этапа 107 (states/built/ally-annex.ts) → .tsg в каталог: node --import ./register.mjs save-state.ts <каталог>
import { writeFileSync } from 'node:fs';
import { saveGame } from '../../../port/src/core/index.ts';
import { buildEnv } from '../../../port/src/lab/build-env.ts';
import { diskFiles } from '../../../port/src/platform/node/disk.ts';
import { ALLY_ANNEX_STATES } from '../../../port/states/built/ally-annex.ts';
import { start } from '../../../port/tests/lib/realm.ts';
const env = await buildEnv(diskFiles());
for (const b of ALLY_ANNEX_STATES) writeFileSync(`${process.argv[2]}/${b.id}.tsg`, saveGame(b.build(start(), env)));
