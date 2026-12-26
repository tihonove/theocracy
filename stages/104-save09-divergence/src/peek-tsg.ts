// Копия stages/13-playthrough/src (этап 28 не ходит в чужой src).
// Исследование: node --import ./register.mjs peek-tsg.ts file.tsg <js-выражение над d (r = d.game.realm, g = d.game)>
import { readFileSync } from 'node:fs';
import { readSave } from '../../../port/src/core/save/index.ts';
const d: any = readSave(new Uint8Array(readFileSync(process.argv[2])));
const g = d.game, r = g.realm;
console.log(JSON.stringify(eval(process.argv[3] ?? 'Object.keys(d)')));
