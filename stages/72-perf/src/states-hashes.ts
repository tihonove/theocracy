// Этап 72: снять журнал хэшей поведения на состояниях каталога (tests/lib/perf72.ts) → port/tests/data/perf72-<tag>.json.
// Значения «до» (tag before) сняты на коде ДО правок ускорения; tests/perf72-states.test.ts сверяет с ними.
//   node --import ./stages/72-perf/src/alias.ts stages/72-perf/src/states-hashes.ts [tag]
import { writeFileSync } from 'node:fs';
import { PROVINCE_IDS, REALM_IDS, provinceJournal, realmJournal } from '../../../port/tests/lib/perf72.ts';

const tag = process.argv[2] ?? 'before';
const out: Record<string, string[]> = {};
for (const id of PROVINCE_IDS) { out[`province/${id}`] = await provinceJournal(id); console.log(id, out[`province/${id}`].at(-1)); }
for (const id of REALM_IDS) { out[`realm/${id}`] = await realmJournal(id); console.log(id, out[`realm/${id}`].at(-1)); }
const path = new URL(`../../../port/tests/data/perf72-${tag}.json`, import.meta.url).pathname;
writeFileSync(path, JSON.stringify(out, null, 1) + '\n');
console.log(`→ ${path}`);
