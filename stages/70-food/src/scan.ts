// Исследование: найти сохранения эталона, где в провинции игрока работают и ферма, и ранчо (и есть ламы).
//   node --import ./register.mjs scan.ts файлы…
import { readFileSync } from 'node:fs';
import { readSave } from '../../../port/src/core/save/index.ts';
import { BUILDING_TYPES, CASTES } from '../../../port/src/core/index.ts';
const FARM = BUILDING_TYPES.indexOf('Farm1'), RANCH = BUILDING_TYPES.indexOf('Ranch'), FISH = BUILDING_TYPES.indexOf('Fisherman');
const LAMA = CASTES.indexOf('Lama');
for (const f of process.argv.slice(2)) {
  let d: any;
  try { d = readSave(new Uint8Array(readFileSync(f))); } catch { continue; }
  const g = d.game;
  for (const [i, p] of g.realm.provinces.items.entries()) {
    if (p.owner !== g.playerTribe) continue;
    const w = (t: number) => p.buildings.filter((b: any) => b.type === t).reduce((a: number, b: any) => a + b.assignedMen.reduce((x: number, y: number) => x + y, 0), 0);
    const men = p.men[g.playerTribe];
    const all = [...men.singles, ...men.groups.flatMap((x: any) => [x.leader, ...x.members])];
    const lamas = all.filter((m: any) => m.casteField === LAMA).length;
    const fm = w(FARM), rm = w(RANCH) + (FISH >= 0 ? w(FISH) : 0);
    if (rm > 0 && (fm > 0 || lamas > 0)) console.log(f, i, `farm ${fm} meat ${rm} lamas ${lamas} men ${all.length}`);
  }
}
