// Касты жителей провинции по сохранениям (.tsg): племя → каста → число (живые; мёртвые/призраки — с пометкой).
//   node --import ./alias.mjs census.ts [--prov 19] a.tsg b.tsg …
import { readFileSync } from 'node:fs';
import { CASTES, loadGame, menOf } from '../../../port/src/core/index.ts';

const args = process.argv.slice(2);
let prov = 19;
if (args[0] === '--prov') { prov = Number(args[1]); args.splice(0, 2); }
for (const f of args) {
  const s = loadGame(new Uint8Array(readFileSync(f)));
  const g = s.save.game, p = g.realm.provinces.items[prov];
  const out: Record<string, Record<string, number>> = {};
  p.men.forEach((l, t) => {
    for (const m of menOf(l)) {
      const k = `${CASTES[m.caste] ?? m.caste}${m.cur[0] > 0 && m.doing !== 10 ? '' : '(dead)'}`; // число: doing 10 — призрак
      (out[t] ??= {})[k] = (out[t][k] ?? 0) + 1;
    }
  });
  const bld: Record<number, number> = {};
  for (const b of p.buildings) bld[b.tribe] = (bld[b.tribe] ?? 0) + 1;
  console.log(JSON.stringify({ file: f, day: g.realm.day, owner: p.owner, men: out, buildingsByTribe: bld }));
}
