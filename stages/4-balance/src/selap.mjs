// Расшифровка data/selap.txt загрузчиком этапа 2 (stages/2-resources/out/loaders, ini.ts) → TSV: группа, имя, значение (JSON-строка).
// Запуск: node selap.mjs <путь к ini.ts> <путь к selap.txt>
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const { parseIni } = await import(pathToFileURL(process.argv[2]).href);
const ini = parseIni(new Uint8Array(readFileSync(process.argv[3])));
const out = [];
for (const g of ini.groups) for (const v of g.vars) out.push(`${g.name}\t${v.name}\t${JSON.stringify(v.value)}`);
process.stdout.write(out.join('\n') + '\n');
