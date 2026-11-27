// Контрольные числа .tsg (тот же код, что у тестов порта): node --import ./register.mjs ctl.ts file.tsg [js над c]
import { readFileSync } from 'node:fs';
import { readSave } from '../../../port/src/core/save/index.ts';
import { control } from '../../../port/tests/playthrough/lib/control.ts';
const c: any = control(readSave(new Uint8Array(readFileSync(process.argv[2]))));
console.log(JSON.stringify(process.argv[3] ? eval(process.argv[3]) : c));
