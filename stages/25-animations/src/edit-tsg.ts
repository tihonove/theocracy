// Этап 25 (как stages/26-battle-exact/src/edit-tsg.ts). Подмостки сцен стенда: правка сохранения кодеком порта
// (тождественный readSave/writeSave).  node stages/25-animations/src/edit-tsg.ts in.tsg out.tsg '<js над d (g = d.game, r = g.realm)>'
//   (node --import stages/25-animations/src/register.mjs …); out.tsg = '-' — только выполнить (печать).
import { readFileSync, writeFileSync } from 'node:fs';
import { readSave, writeSave } from '../../../port/src/core/save/index.ts';
const d: any = readSave(new Uint8Array(readFileSync(process.argv[2])));
const g = d.game, r = g.realm;
eval(process.argv[4]);
if (process.argv[3] !== '-') writeFileSync(process.argv[3], writeSave(d));
