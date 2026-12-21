// Состав людей игрока по провинциям (касты; командиры с отрядами): node --import ./register.mjs comp.ts <сохранение> <провинции>
import { readFileSync } from 'node:fs';
import { loadGame, CASTES, menOf } from '../../../port/src/core/index.ts';
const s = loadGame(new Uint8Array(readFileSync(process.argv[2])));
for (const p of process.argv.slice(3).map(Number)) {
  const l = s.save.game.realm.provinces.items[p].men[0], by: Record<string, number> = {};
  for (const m of l.singles) by[CASTES[m.caste]] = (by[CASTES[m.caste]] ?? 0) + 1;
  console.log(p, JSON.stringify(by), l.groups.filter(g => g.members.length > 1).map(g => `${g.leader.index}:${CASTES[g.leader.caste]}+${g.members.length}${CASTES[g.members[0].caste]}`).join(' '));
}
