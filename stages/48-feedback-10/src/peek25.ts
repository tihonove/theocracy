import { readFileSync } from 'node:fs';
import { loadGame, BUILDING_TYPES } from '../../../port/src/core/index.ts';
const s = loadGame(new Uint8Array(readFileSync(process.argv[2]!)));
const g = s.save.game;
console.log('day', g.realm.day, 'player', g.playerTribe);
g.realm.provinces.items.forEach((p, i) => {
  if (p.owner !== g.playerTribe) return;
  const men = p.men.map((l, t) => l ? l.groups.reduce((a, x) => a + 1 + x.members.length, 0) + l.singles.length : 0);
  console.log(i, 'owner', p.owner, 'men', men.join(','), 'blds', p.buildings.map(b => BUILDING_TYPES[b.type] + (b.underConstruction ? '*' : '')).join(' '));
});
g.realm.realmUnits.items.forEach((u, k) => console.log('unit', k, JSON.stringify(u.fields), u.men.groups.map(x => [x.leader.index, x.leader.caste, x.members.map(m => m.index + ':' + m.cargo.join('/'))]), u.unkA4));
