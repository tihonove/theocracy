// Племена из .tsg: node --import ./register.mjs tribes.ts file.tsg → JSON [{id, jewel, relation, modification, mana}] + число провинций
import { readFileSync } from 'node:fs';
import { readSave } from '../../../port/src/core/save/index.ts';
const d: any = readSave(new Uint8Array(readFileSync(process.argv[2])));
const prov = d.game.realm.provinces.items.map((p: any) => p.owner);
console.log(JSON.stringify({ day: d.game.realm.day, tribes: d.game.tribes.slice(0, 8).map((t: any) => ({ id: t.id, jewel: t.jewel,
  relation: t.relation, modification: t.modification, mana: t.mana, provinces: prov.filter((o: number) => o === t.id).length })) }));
