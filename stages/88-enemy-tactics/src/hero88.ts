// Сцена «герой-лучник во главе отряда» (Р2: 0x80b0440, конец — командир-стрелок берёт цель сам): save02, герой 1204 (Archer_Hero) из 25
// и 4 мечника под ним (строй — как states/built/combat.ts squad), поход 25 → 40 (племя 2, армия — <n>), сутки Realm порта до точки входа.
//   node --import ./register.mjs hero88.ts <вход.tsg> <выход.tsg> <армия ИИ>
import { readFileSync, writeFileSync } from 'node:fs';
import { loadGame, saveGame, stepInPlace, menOf, type Man } from '../../../port/src/core/index.ts';
import { playMods, realmWorld } from '../../../port/tests/playthrough/lib/play.ts';
import { selapParams } from '../../../port/tests/lib/economy-oracle.ts';
import { tribeMan } from '../../../port/states/built/combat.ts';
import { recalcStats } from '../../../port/src/economy/index.ts';
const [src, dst, army] = process.argv.slice(2);
const FROM = 25, TO = 40, HERO = 1204, GRID = 11, MID = 5, T = [-1, 0, 1, 4]; // число: как squad() states/built/combat.ts
const s = loadGame(new Uint8Array(readFileSync(src)));
const g = s.save.game, P = g.realm.provinces.items, p = P[FROM], l = p.men[0], prm = selapParams();
const L = [...menOf(l)].find(m => m.index === HERO)!;
l.singles = l.singles.filter(m => m !== L); l.groups = l.groups.filter(x => x.leader !== L);
const grp = { leader: L, members: [] as Man[] };
l.groups.push(grp);
L.grids = { w: GRID, h: GRID, cells: T.map(() => new Array<number>(GRID * GRID).fill(0)), tail: T.map(t => t >>> 0) };
L.unk1bc = 0; L.unk1bd = 0; L.unk1be = [];
for (let i = 0; i < T.length; i++) { L.unk1be.push(MID, MID); L.grids.cells[i][MID + MID * GRID] = L.index; }
for (const [dx, dy] of [[-1, 0], [1, 0], [0, 1], [0, -1]]) {
  const m = tribeMan(s, prm, p, 'Swordsman', 0, L.x + dx, L.y + dy * 2, 2);
  l.singles.splice(l.singles.indexOf(m), 1); grp.members.unshift(m); m.unk1be = [];
  for (let i = 0; i < T.length; i++) { m.unk1be.push(MID + dx, MID + dy); L.grids.cells[i][MID + dx + (MID + dy) * GRID] = m.index; }
  recalcStats(m, g.tribes[0]?.unkRect ?? [100, 100, 100, 100], prm, L.leadPct);
}
const mods = playMods(), world = realmWorld(), step = (c: object[], dtUs: number) => stepInPlace(s, { dtUs, commands: c as never }, mods, prm, world);
step([{ type: 'march', tribe: 0, from: FROM, to: TO, count: 1, men: [HERO] }], 0);
const ent = () => P[TO].enterPositions.find(e => [...menOf(e.men)].some(m => m.index === HERO));
for (let n = 0; !ent() && n < 2000; n++) { s.timer.locks = 0; step([], g.realm.msPerDay * 1000); }
if (!ent()) throw new Error('не дошли');
const owner = P[TO].owner;
g.empireAI[owner].provinces[TO].army = +army;
console.log(JSON.stringify({ day: g.realm.day, owner, army: +army, entry: [ent()!.x, ent()!.y], groups: ent()!.men.groups.map(x => [x.leader.index, x.members.map(m => m.index)]) }));
writeFileSync(dst, saveGame(s));
