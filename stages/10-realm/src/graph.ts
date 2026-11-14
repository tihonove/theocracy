// Граф Realm из .tsg: node --import ./register.mjs graph.ts file.tsg → JSON {towns:[{i,cls,prov,x,y,owner,roads}], roads:[{i,a,b,n,f}]}
import { readFileSync } from 'node:fs';
import { readSave } from '../../../port/src/core/save/index.ts';
const d: any = readSave(new Uint8Array(readFileSync(process.argv[2])));
const r = d.game.realm;
const towns = r.crosses.items.map((c: any, i: number) => ({ i, cls: c.cls, prov: c.province, x: c.fields[0], y: c.fields[1],
  owner: c.cls === 'cTown' ? r.provinces.items[c.province]?.owner : null, roads: c.longs.values, units: c.units.ids }));
const roads = r.roads.items.map((x: any, i: number) => ({ i, a: x.fields[0], ea: x.fields[1], b: x.fields[2], eb: x.fields[3], f4: x.fields[4],
  n: x.points.values.length / 2, units: x.units.items }));
console.log(JSON.stringify({ day: r.day, towns, roads }));
