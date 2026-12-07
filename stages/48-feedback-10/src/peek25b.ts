// Разведка: провинции без складов (для записи «вход без складов»).
import { readFileSync } from 'node:fs';
import { loadGame, BUILDING_TYPES } from '../../../port/src/core/index.ts';
const s = loadGame(new Uint8Array(readFileSync(process.argv[2]!)));
const g = s.save.game;
const STORES = new Set(['Store1', 'Store2', 'Store3', 'Mstore']);
g.realm.provinces.items.forEach((p, i) => {
  const st = p.buildings.filter(b => STORES.has(BUILDING_TYPES[b.type] ?? '')).length;
  const men = p.men.map(l => l ? l.groups.reduce((a, x) => a + 1 + x.members.length, 0) + l.singles.length : 0);
  console.log(i, 'owner', p.owner, 'stores', st, 'blds', p.buildings.length, 'men', men.join(','));
});
