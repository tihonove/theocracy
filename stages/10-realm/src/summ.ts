// Срез Realm из .tsg кодеком порта: node --import ./register.mjs summ.ts file.tsg [провинции через запятую]
// → JSON: дата, племена 0…7 (казна, отношения, modification, мана), владельцы провинций, отряды Realm (поля, команды,
// люди: номер, каста, сытость, HP, груз), отряды на дорогах, склады выбранных провинций (Σ stock построек), люди по племенам.
import { readFileSync } from 'node:fs';
import { readSave } from '../../../port/src/core/save/index.ts';
const d: any = readSave(new Uint8Array(readFileSync(process.argv[2])));
const want = (process.argv[3] ?? '').split(',').filter(Boolean).map(Number);
const r = d.game.realm;
const flat = (ml: any) => [...ml.groups.flatMap((g: any) => [g.leader, ...g.members]), ...ml.singles];
const man = (m: any) => ({ i: m.index, c: m.caste, t: m.tribe, food: m.food, hp: m.cur[0], st: m.cur[1], att: m.cur[2], def: m.cur[3],
  max: m.max, xp: m.xp, cargo: m.cargo, x: m.x, y: m.y });
const out: any = {
  title: String.fromCharCode(...d.title.slice(0, d.title.indexOf(0))), day: r.day, msPerDay: r.msPerDay,
  tribes: d.game.tribes.slice(0, 8).map((t: any) => ({ id: t.id, jewel: t.jewel, relation: t.relation, modification: t.modification, mana: t.mana })),
  owners: r.provinces.items.map((p: any) => p.owner),
  units: r.realmUnits.items.map((u: any, k: number) => ({ k, cmds: u.cmds.items.map((c: any) => [c.cls, c.unk14, c.unk4, c.unk10]), currentCmd: u.currentCmd,
    town1: u.id, store: Array.from({ length: 7 }, (_, i) => u.unkA4[4 * i] | u.unkA4[4 * i + 1] << 8 | u.unkA4[4 * i + 2] << 16 | u.unkA4[4 * i + 3] << 24), storeCap: u.unkC4, fields: u.fields, tail: u.tail, unk28: u.unk28, unk2e: u.unk2e, province: u.province, unkC4: u.unkC4,
    groups: u.men.groups.map((g: any) => [g.leader.index, g.members.map((m: any) => m.index)]), men: flat(u.men).map(man) })),
  roads: r.roads.items.map((x: any, i: number) => ({ i, units: x.units.items })).filter((x: any) => x.units.length),
  towns: r.crosses.items.map((c: any, i: number) => ({ i, units: c.units.ids })).filter((x: any) => x.units.length),
  provinces: Object.fromEntries(want.map(i => { const p = r.provinces.items[i];
    const stock = [0, 0, 0, 0, 0, 0, 0]; for (const b of p.buildings) b.stock.forEach((v: number, k: number) => stock[k] += v);
    const men = p.men.map((ml: any, t: number) => [t, flat(ml).filter((m: any) => m.cur[0] > 0).length]).filter((x: any) => x[1]);
    const enter = p.enterPositions.map((e: any) => ({ x: e.x, y: e.y, dir: e.unk, men: flat(e.men).map(man) })).filter((e: any) => e.men.length);
    return [i, { owner: p.owner, stock, men, enter, underAttack: p.underAttack, emptyDays: p.emptyDays, menList: p.men.flatMap((ml: any) => flat(ml)).map(man) }]; })),
};
console.log(JSON.stringify(out));
