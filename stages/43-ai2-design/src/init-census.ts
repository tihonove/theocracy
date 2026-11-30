// Этап 43: перепись init.dat (новая партия Prophecy) кодеком порта — с чем свой ИИ начинает партию: по племени — провинции,
// живые люди в своих провинциях (по кастам), постройки, ресурсы складов, казна, армия-число (empireAI).
// Запуск: node --import ./stages/43-ai2-design/src/register.mjs stages/43-ai2-design/src/init-census.ts <init.dat>
import { readFileSync } from 'node:fs';
import { readSave, CASTES, BUILDING_TYPES } from '../../../port/src/core/index.ts';

const s = readSave(new Uint8Array(readFileSync(process.argv[2])));
const g = s.game, P = g.realm.provinces.items;
const rows: string[] = [];
for (let t = 0; t < 8; t++) {
  const own = P.map((p, i) => ({ p, i })).filter(x => x.p.owner === t);
  const castes = new Map<string, number>(), blds = new Map<string, number>();
  let men = 0, otherMen = 0; const stock = [0, 0, 0, 0, 0, 0, 0];
  for (const { p } of own) {
    for (let k = 0; k < p.men.length; k++) {
      const l = p.men[k]; if (!l) continue;
      const all = [...l.groups.flatMap(x => [x.leader, ...x.members]), ...l.singles].filter(m => m.cur[0] > 0);
      if (k === t) { men += all.length; for (const m of all) castes.set(CASTES[m.caste], (castes.get(CASTES[m.caste]) ?? 0) + 1); }
      else otherMen += all.length;
    }
    for (const b of p.buildings) if (b.tribe === t) blds.set(BUILDING_TYPES[b.type], (blds.get(BUILDING_TYPES[b.type]) ?? 0) + 1);
    for (const b of p.buildings) b.stock.forEach((v, r) => { if (r < stock.length) stock[r] += v; });
  }
  const ai = g.empireAI[t];
  const army = ai ? own.reduce((a, x) => a + (ai.provinces[x.i]?.army ?? 0), 0) : 0;
  rows.push(JSON.stringify({ tribe: t, player: t === g.playerTribe, provinces: own.map(x => x.i), men, otherMen,
    castes: Object.fromEntries([...castes].sort((a, b) => b[1] - a[1])), buildings: Object.fromEntries([...blds].sort((a, b) => b[1] - a[1])),
    stockSum: stock, jewel: g.tribes[t]?.jewel, aiState: ai?.state, army }));
}
console.log(rows.join('\n'));
