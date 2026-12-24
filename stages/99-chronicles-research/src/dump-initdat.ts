// Сводка init.dat сценария (только чтение; разборщик этапа 2). Запуск: node dump-initdat.ts <путь к init.dat>
import { readFileSync } from 'node:fs';
import { parseSaveState } from '../../2-resources/out/loaders/src/formats/initdat.ts';
import { CASTES } from '../../2-resources/out/loaders/src/formats/savestate/man.ts';
import { BUILDING_TYPES } from '../../2-resources/out/loaders/src/formats/savestate/building.ts';

const st = parseSaveState(new Uint8Array(readFileSync(process.argv[2])));
const g: any = st.game;
const realm = g.realm;
console.log('scenarioId', g.scenarioId, 'unknown2d(playerTribe?)', g.unknown2d, 'scenarioFlag', g.scenarioFlag, 'realm.title', realm.title, 'day', realm.time,
  'date', `${Math.floor(realm.time / 365)}/${Math.floor((realm.time % 365) / 20) + 1}/${(realm.time % 365) % 20 + 1}`);
console.log('missions', JSON.stringify(g.missions));
console.log('jewels/mana per tribe:', g.players.map((p: any, i: number) => `${i}:${p.unknown1}/${p.slots5.map((x: any) => x.value).join(',')}`).join(' '));
console.log('relations of player tribes:', g.players.map((p: any, i: number) => `${i}:[${p.relations.map((r: any) => r.a).join('')}]`).join(' '));
console.log('AI present:', g.playerTails.map((t: any, i: number) => t ? i : '-').join(' '));
const count = (ml: any) => { const c: Record<string, number> = {}; const add = (m: any) => { const n = CASTES[m.caste] ?? String(m.caste); c[n] = (c[n] ?? 0) + 1; };
  for (const gr of ml.groups) { add(gr.leader); gr.members.forEach(add); } ml.singles.forEach(add); return c; };
realm.provinces.items.forEach((o: any, i: number) => {
  const p = o.data;
  console.log(`-- prov ${i} map=${p.map} owner(tail[3])=${p.tail[3]} town=${p.tail[12]} enterPos=${p.enterPositions.length}`);
  p.manLists.forEach((ml: any, t: number) => { const c = count(ml); const n = Object.values(c).reduce((a, b) => a + b, 0); if (n) console.log(`   tribe ${t}: ${n} men, groups ${ml.groups.length}: ${JSON.stringify(c)}`); });
  const b: Record<string, number> = {}; for (const x of p.buildings) { const k = `${BUILDING_TYPES[x.type] ?? x.type}/t${x.base.unknown3c}`; b[k] = (b[k] ?? 0) + 1; }
  console.log('   buildings', JSON.stringify(b));
  const stock = [0, 0, 0, 0, 0, 0, 0]; for (const x of p.buildings) for (let k = 0; k < 7; k++) stock[k] += x.base.pairs7[2 * k];
  console.log('   stock sum', stock.join(','));
});
console.log("realmUnits", realm.realmUnits.count, JSON.stringify(realm.realmUnits.items[0]?.data)?.slice(0, 400));
