// Расшифровка обработчика миссий в .tsg (formulas.md §3): node --import ./register.mjs mission-tsg.ts файл.tsg [...]
// Печатает дату обработчика, 4 таймера и 12 миссий (байты по смыслу), realm+0x838, владельцев провинций миссий.
import { readFileSync } from 'node:fs';
import { readSave } from '../../../port/src/core/save/index.ts';

const TIMERS = ['Dragon0', 'Dragon1', 'Spain0', 'Spain1'];
const MISSIONS = ['MountainVillage', 'VillageOfJaguar', 'Scroll', 'Scroll_lost', 'Vampire', 'Dragon', 'HeavyArmory',
  'TwoRings', 'Josda_Pre', 'Josda', 'TheWall', 'WallChecker'];
const PROVS = [19, 26, 28, 28, 23, 43, 5, 11, 38, 38, 2, 2];
const date = (d: number) => { const y = Math.floor(d / 365), r = d % 365; return `${y}/${Math.floor(r / 20) + 1}/${(r % 20) + 1}`; };

for (const f of process.argv.slice(2)) {
  const s: any = readSave(new Uint8Array(readFileSync(f)));
  const g = s.game, r = g.realm;
  const h = g.missions, h2 = r.missions2;
  const same = JSON.stringify(h) === JSON.stringify(h2);
  console.log(`# ${f}\n  realm.day=${r.day} handler.day=${h.day} (${date(h.day)}) копии равны=${same} realm+0x838=${r.unk838}`);
  h.timers.forEach((t: any, i: number) => console.log(`  T${i} ${TIMERS[i].padEnd(8)} ${date(t.day).padEnd(11)} missionNo=${t.flags[0]} fired=${t.flags[1]} armed=${t.flags[2]} extra=[${t.extra}]`));
  h.missions.forEach((m: any, i: number) => {
    const [c, a, ini, ta, ft] = m.flags;
    const own = r.provinces.items[PROVS[i]]?.owner;
    console.log(`  M${String(i + 1).padStart(2)} ${MISSIONS[i].padEnd(15)} ${date(m.day).padEnd(11)} complete=${c} active=${a} init=${ini} timeAct=${ta} firstTime=${ft} extra=[${m.extra}] prov${PROVS[i]}.owner=${own}`);
  });
}
