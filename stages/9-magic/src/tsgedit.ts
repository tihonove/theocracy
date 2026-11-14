// Правка .tsg кодеком порта (port/src/core/save; writeSave — побайтно как эталон, этап 5) для подмостков съёмки магии:
//   node --import ./register.mjs tsgedit.ts <вход.tsg> <выход.tsg> '<JSON правок>'
// Правки: {"high": [номер человека…]} — isHighPriest = 1 (cMan_JudasPriest+0x210) и tribe.hasHighPriest[сфера] = 1;
//         {"mana": {"<племя>": [5 чисел]}} — мана племени (cTribe+0x34).
// Печатает JSON: что изменено.
import { readFileSync, writeFileSync } from 'node:fs';
import { readSave, writeSave } from '../../../port/src/core/save/index.ts';

const SPHERE: Record<number, number> = { 0: 0, 21: 1, 22: 2, 23: 3, 24: 4 };
const d: any = readSave(new Uint8Array(readFileSync(process.argv[2])));
const ed = JSON.parse(process.argv[4] ?? '{}');
const g = d.game;
const done: any = { high: [], mana: {} };
for (const want of ed.high ?? []) {
  for (const p of g.realm.provinces.items) for (const ml of p.men) {
    for (const m of [...ml.groups.flatMap((x: any) => [x.leader, ...x.members]), ...ml.singles]) {
      if (m.index !== want) continue;
      if (!(m.caste in SPHERE)) throw new Error(`человек ${want} — не жрец (каста ${m.caste})`);
      m.isHighPriest = 1;
      g.tribes[m.tribe].hasHighPriest[SPHERE[m.caste]] = 1;
      done.high.push({ index: m.index, caste: m.caste, tribe: m.tribe });
    }
  }
}
for (const [t, v] of Object.entries(ed.mana ?? {})) { g.tribes[+t].mana = v; done.mana[t] = v; }
writeFileSync(process.argv[3], writeSave(d));
console.log(JSON.stringify(done));
