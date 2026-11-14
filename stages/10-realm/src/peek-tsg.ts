// Исследование: node --import ./register.mjs peek-tsg.ts file.tsg <js-выражение над d>
import { readFileSync } from 'node:fs';
import { readSave } from '../../../port/src/core/save/index.ts';
const d: any = readSave(new Uint8Array(readFileSync(process.argv[2])));
const r = d.game.realm;
console.log(JSON.stringify(eval(process.argv[3] ?? 'Object.keys(d)')));
