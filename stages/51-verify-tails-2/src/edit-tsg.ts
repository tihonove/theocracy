// Копия stages/41-verify-tails/src (этап 51 не ходит в чужой src).
// Подмостки: правка сохранения кодеком порта (тождественный readSave/writeSave).
//   node --import ./register.mjs edit-tsg.ts in.tsg out.tsg '<js над d (g = d.game, r = g.realm)>'
import { readFileSync, writeFileSync } from 'node:fs';
import { readSave, writeSave } from '../../../port/src/core/save/index.ts';
const d: any = readSave(new Uint8Array(readFileSync(process.argv[2])));
const g = d.game, r = g.realm;
eval(process.argv[4]);
writeFileSync(process.argv[3], writeSave(d));
