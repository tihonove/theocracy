// Замечание 62: сроки Dragon1 и М6, владелец 43 — по сохранениям. node --import ./register.mjs peek62.ts <файл.tsg…>
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { readSave } from '../../../port/src/core/save/index.ts';
const d = (n: number) => `${Math.floor(n / 365)}/${Math.floor((n % 365) / 20) + 1}/${((n % 365) % 20) + 1}`; // число: год 365 суток, месяц 20
for (const f of process.argv.slice(2)) {
  const g = (readSave(new Uint8Array(readFileSync(f))) as any).game, t = g.missions.timers[1], m = g.missions.missions[5]; // число: Dragon1, М6
  console.log(basename(f), 'дата', d(g.realm.day), '43 у', g.realm.provinces.items[43].owner, 'Dragon1', d(t.day), 'сработал', t.flags[1], 'М6', d(m.day), 'начата', m.flags[2], 'разница', m.day - t.day);
}
