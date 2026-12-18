// Этап 74, п. 5: счётчики кадра предметов на земле (+0x210) провинции в .tsg (по номерам людей).
//   node --import ./register.mjs tsg-items.ts файл.tsg [провинция=25]
import { readFileSync } from 'node:fs';
import { readSave } from '../../../port/src/core/save/index.ts';
import { menOf } from '../../../port/src/core/query.ts';
const d: any = readSave(new Uint8Array(readFileSync(process.argv[2]!)));
const p = d.game.realm.provinces.items[Number(process.argv[3] ?? 25)];
console.log('день', d.game.realm.day, JSON.stringify(Object.fromEntries(p.men.flatMap(menOf).filter((m: any) => m.caste === 5).map((m: any) => [m.index, m.mitem.unk]))));
