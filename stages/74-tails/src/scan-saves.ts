// Этап 74: в сохранениях человека — верховные жрецы игрока (провинция, клетка, сфера, в постройке ли) и предметы на земле.
//   node --import ./register.mjs scan-saves.ts
import { readFileSync } from 'node:fs';
import { readSave } from '../../../port/src/core/save/index.ts';
import { menOf } from '../../../port/src/core/query.ts';
const H = `${process.env.HOME}/workspace/theocracy/work/human-saves`;
for (let k = 0; k < 10; k++) {
  const d: any = readSave(new Uint8Array(readFileSync(`${H}/save${String(k).padStart(2, '0')}.tsg`)));
  const provs = d.game.realm.provinces.items;
  const out: string[] = [];
  provs.forEach((p: any, pi: number) => {
    if (!p?.men) return;
    for (const l of p.men) for (const m of menOf(l)) {
      if (m.isHighPriest && m.tribe === 0) out.push(`  HP p${pi} #${m.index} caste ${m.caste} sphere ${m.sphere} (${m.x},${m.y}) bld ${m.building} doing ${m.doing}`);
      if (m.caste === 5) out.push(`  IT p${pi} #${m.index} (${m.x},${m.y}) unk ${m.mitem?.unk}`);
    }
  });
  console.log(`save0${k}:`); console.log(out.filter(s => s.includes('HP')).join('\n')); console.log(`  items: ${out.filter(s => s.includes('IT')).length}`);
}
