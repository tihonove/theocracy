// Память ИИ из сохранения: node --import ./register.mjs ai-tsg.ts file.tsg → JSON
// {day, owners, tribes: [{id, jewel, relation, modification}], ai: {t: {state, lastGrowthTime, provListTribe, heroes,
//  provs: [[i, army, rem, days, cap, fade, unit, timer]] (все 44)}}, units: [{k, tribe, armies(fields[12]), id, cmds}]}
import { readFileSync } from 'node:fs';
import { readSave } from '../../../port/src/core/save/index.ts';
const d: any = readSave(new Uint8Array(readFileSync(process.argv[2])));
const g = d.game, r = g.realm;
const ai: any = {};
g.empireAI.forEach((e: any, t: number) => {
  if (!e) return;
  ai[t] = { state: e.state, lastGrowthTime: e.lastGrowthTime, provListTribe: e.provListTribe,
    heroes: e.men.groups.length + e.men.singles.length,
    provs: e.provinces.map((p: any, i: number) => [i, p.army, p.armyRemainder, p.days, p.capitalArmy, p.fadeDays, p.realmUnit, p.transferTimer]) };
});
console.log(JSON.stringify({
  day: r.day, msPerDay: r.msPerDay, owners: r.provinces.items.map((p: any) => p.owner),
  tribes: g.tribes.slice(0, 8).map((t: any) => ({ id: t.id, jewel: t.jewel, relation: t.relation, modification: t.modification })),
  ai,
  units: r.realmUnits.items.map((u: any, k: number) => ({ k, tribe: u.fields[4], armies: u.fields[12], id: u.id, province: u.province,
    men: u.men.groups.reduce((s: number, x: any) => s + 1 + x.members.length, 0) + u.men.singles.length,
    cmds: u.cmds.items.map((c: any) => [c.cls, c.unk4, c.unk10]) })),
}));
