// Выжимка записей эталона для теста: node --import ./register.mjs digest88.ts [<сцена>…] → out/records/enemy-88.json (сцены без записи — как были)
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { digestOf, hasScene, SCENES88 } from '../../../port/tests/lib/enemy-88.ts';
const out = new URL('../out/records/enemy-88.json', import.meta.url);
mkdirSync(new URL('../out/records/', import.meta.url), { recursive: true });
const J = existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : {};
for (const n of process.argv.length > 2 ? process.argv.slice(2) : readdirSync(SCENES88()).filter(hasScene)) { J[n] = digestOf(n); console.log(n, J[n].rows.length, 'строк, боевой ИИ', J[n].battleAi); }
writeFileSync(out, '{\n' + Object.keys(J).sort().map(k => ` ${JSON.stringify(k)}: ${JSON.stringify(J[k])}`).join(',\n') + '\n}\n');
