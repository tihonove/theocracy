// Этап 71, замечание 40: жрецы звёзд (каста JudasPriest3, сфера Stars) в сохранениях человека work/human-saves/save00…09.tsg.
//   cd stages/71-feedback-15/src && node --import ./register.mjs stars1-human-scan.ts
// Печать: слот, провинция (номер, владелец), жрец (номер, клетка, верховный, HP), враги в той же провинции, мана Stars племени.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { CASTES, menOf, readSave } from '../../../port/src/core/index.ts';

const DIR = join(homedir(), 'workspace/theocracy/work/human-saves');
const STARS_PRIEST = CASTES.indexOf('JudasPriest3');
for (let k = 0; k < 10; k++) {
  const f = join(DIR, `save0${k}.tsg`);
  if (!existsSync(f)) continue;
  const s = readSave(new Uint8Array(readFileSync(f)));
  const g = s.game, pl = g.playerTribe;
  const lines: string[] = [];
  g.realm.provinces.items.forEach((p, i) => {
    const all = p.men.flatMap(l => (l ? menOf(l) : []));
    const pr = all.filter(m => m.caste === STARS_PRIEST);
    if (!pr.length) return;
    const foes = all.filter(m => m.tribe !== pr[0].tribe && m.cur[0] > 0).length;
    lines.push(`  пров. ${i}: жрецов звёзд ${pr.length} [${pr.slice(0, 3).map(m => `${m.index}@(${m.x},${m.y}) племя ${m.tribe}${m.isHighPriest ? ' верх.' : ''} b${m.building}`).join('; ')}${pr.length > 3 ? ' …' : ''}], чужих людей ${foes}`);
  });
  const units = g.realm.realmUnits.items.flatMap(u => menOf(u.men)).filter(m => m.caste === STARS_PRIEST).length;
  console.log(`save0${k}: игрок ${pl}, мана Stars ${g.tribes[pl]?.mana[2]}, жрецов звёзд в отрядах Realm ${units}`);
  for (const l of lines) console.log(l);
}
