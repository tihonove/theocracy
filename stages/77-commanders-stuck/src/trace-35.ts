// Этап 77: случай соседа — save07, вход в 35, командиру 760 одному «идти» в (19,183): маршрут fail?
import { liveOf } from '../../../port/src/combat/live.ts';
import { menIn, open, HUMAN } from './probe-home.ts';
import { step } from '../../../port/src/combat/grid.ts';
const [man = '760', xs = '19', ys = '183', fs = '96'] = process.argv.slice(2);
const { state, runner, world } = await open(`${HUMAN}/save07.tsg`);
const T = 0, to = 35;
await world.prepare(to);
runner.send({ type: 'enterProvince', province: to }); runner.stepBy(0);
const c = menIn(state, to, T).find(m => m.index === Number(man))!;
const gr = state.save.game.realm.provinces.items[to].men[T].groups.find(g => g.leader === c);
console.log(`#${c.index} c${c.caste} (${c.x},${c.y}) b${c.building} fl${c.formationLeading} отряд ${gr?.members.length}`);
runner.send({ type: 'manSelect', tribe: T, province: to, men: [c.index] });
runner.send({ type: 'manMove', tribe: T, province: to, men: [c.index], x: Number(xs), y: Number(ys) });
runner.stepBy(0);
const x0 = c.x, y0 = c.y;
for (let f = 1; f <= Number(fs); f++) {
  runner.stepBy(83333);
  const L = liveOf(c);
  if (f <= 30 || f % 16 === 0) console.log(`${f}: (${c.x},${c.y}) d${c.doing} dir${c.dir} m${L.rt.mode} s${L.rt.status} rs${L.mv.rsState} rt${JSON.stringify(L.mv.route)}c${L.mv.rsCoarse}@${L.mv.routePos} rsDir${L.mv.rsDir} bw${L.mv.blockWait} tw${L.mv.teamWait} q${L.mv.findRouteCounter} fb${L.mv.formBusy ? 1 : 0} f270${L.mv.form270 ? 1 : 0} fa${L.mv.formAttack ?? "-"} cf${L.mv.cmdFlag ? 1 : 0} membersMoved ${gr?.members.filter(m => liveOf(m).rt.mode !== 6).length}`);
}
for (let d = 0; d < 8; d++) { const n = step(c.x, c.y, d); const w = menIn(state, to, T).find(m => m.x === n.x && m.y === n.y && !m.building); const W = w && liveOf(w); console.log(`  сосед ${d} (${n.x},${n.y}): ${w ? `#${w.index} c${w.caste} m${W!.rt.mode} s${W!.rt.status} bw${W!.mv.blockWait} член ${gr?.members.includes(w)} dest(${W!.mv.destX},${W!.mv.destY}) rs${W!.mv.rsState}` : '-'}`); }
console.log(c.x === x0 && c.y === y0 ? 'СТОИТ' : 'ПОШЁЛ');
