// Этап 77: сцена (г) — густая толпа в одной точке входа: отряд 1612 (built/c77-entry) + N одиночек 25 в той же точке входа.
// Приказ командиру «идти» через K кадров после входа; за сколько кадров шагнул, сколько подчинённых в rsState 4.
//   node --import ./src/alias.ts src/crowd.ts [одиночек=24] [кадр приказа=5] [кадров=300]
import { liveOf, MODE } from '../../../port/src/combat/live.ts';
import { loadGame, menOf, PROVINCE_FRAME_US, stepInPlace } from '../../../port/src/core/index.ts';
import { C77_LEADER, c77Entry } from '../../../port/states/built/commanders-77.ts';
import { gameFile } from '../../../port/tests/lib/data.ts';
import { selap } from '../../../port/tests/lib/economy.ts';
import { playMods, playWorld } from '../../../port/tests/playthrough/lib/play.ts';
const [N = 24, K = 5, T = 300] = process.argv.slice(2).map(Number);
const s = c77Entry(loadGame(gameFile('data/campaign/init.dat')));
const p = s.save.game.realm.provinces.items[25], l = p.men[0], e = p.enterPositions[0];
const extra = l.singles.filter(m => !m.building && !m.workBuilding && m.cur[0] > 0).slice(0, N);
l.singles = l.singles.filter(m => !extra.includes(m));
e.men.singles.push(...extra);
for (const m of extra) { m.x = 0xffff; m.y = 0xffff; m.doing = 1; m.unkF8 &= 0xf0; }
const world = await playWorld(s, [25]);
const mods = playMods();
const st = (commands: object[] = [], dt = PROVINCE_FRAME_US) => stepInPlace(s, { dtUs: dt, commands: commands as never }, mods, selap(), world);
st([{ type: 'enterProvince', province: 25 }], 0);
const c = menOf(l).find(m => m.index === C77_LEADER)!, team = l.groups.find(g => g.leader === c)!.members;
console.log(`одиночек в точке ${extra.length}, отряд ${team.length}; командир (${c.x},${c.y})`);
for (let k = 0; k < K; k++) st();
const [DX, DY] = (process.env.TO ?? "6,30").split(",").map(Number); const x0 = c.x, y0 = c.y, to = { x: c.x + DX, y: c.y + DY };
st([{ type: 'manSelect', tribe: 0, province: 25, men: [C77_LEADER] }, { type: 'manMove', tribe: 0, province: 25, men: [C77_LEADER], ...to }], 0);
let moved = -1, guard = 0;
for (let k = 1; k <= T; k++) {
  st();
  if (liveOf(c).rt.mode === MODE.guard) guard++;
  if (moved < 0 && (c.x !== x0 || c.y !== y0)) moved = k;
  if (k % 50 === 0) console.log(`${k}: командир (${c.x},${c.y}) mode ${liveOf(c).rt.mode} st ${liveOf(c).rt.status} rs ${liveOf(c).mv.rsState}; подчинённых rs4 ${team.filter(m => liveOf(m).mv.rsState === 4).length}, сдвинулись ${team.filter(m => liveOf(m).rt.mode === MODE.move).length} в Move`);
}
console.log(`шагнул через ${moved} кадров после приказа; кадров в охране ${guard}; до цели ${Math.hypot(c.x - to.x, (c.y - to.y) / 2).toFixed(1)}`);
import { step } from '../../../port/src/combat/grid.ts';
{
  const all = menOf(l);
  const who = (x: number, y: number) => all.find(m => m.x === x && m.y === y && !m.building);
  const ring = (m: typeof c) => [0, 1, 2, 3, 4, 5, 6, 7].map(d => { const n = step(m.x, m.y, d); const w = who(n.x, n.y); return w ? (team.includes(w) ? 'S' : w === c ? 'C' : `o${liveOf(w).rt.mode}/${liveOf(w).rt.status}`) : '.'; }).join(' ');
  console.log('соседи командира:', ring(c));
  for (const m of team) console.log(`  #${m.index} (${m.x},${m.y}) m${liveOf(m).rt.mode} st${liveOf(m).rt.status} rs${liveOf(m).mv.rsState}:`, ring(m));
}
if (process.env.W) {
  const m = menOf(l).find(x => x.index === Number(process.env.W))!;
  for (let k = 0; k < 12; k++) { st(); const L = liveOf(m), mv = L.mv; console.log(`#${m.index} (${m.x},${m.y}) d${m.dir} m${L.rt.mode} st${L.rt.status} rs${mv.rsState} from${mv.rsFromX},${mv.rsFromY} to${mv.rsToX},${mv.rsToY} dest${mv.destX},${mv.destY} rLen${mv.routeLen} rPos${mv.routePos} rsDir${mv.rsDir} frc${mv.findRouteCounter} bw${mv.blockWait} do${m.doing}`); }
}
