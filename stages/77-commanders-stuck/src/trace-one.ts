// Этап 77: трасса одного командира (и его отряда) по кадрам после приказа «идти» — где стоит и почему.
//   node --import ./alias.ts trace-one.ts <arrive.tsg> <to> <wait> [frames] [man]
import { liveOf } from '../../../port/src/combat/live.ts';
import { menIn, open } from './probe-home.ts';
import { COMM } from './probe-attack.ts';
const [file, tos, ws, fs = '120', mi] = process.argv.slice(2);
const to = Number(tos), wait = Number(ws);
const { state, runner, world } = await open(file);
const g = state.save.game, T = g.playerTribe, P = g.realm.provinces.items[to];
await world.prepare(to);
runner.send({ type: 'enterProvince', province: to }); runner.stepBy(0);
for (let f = 0; f < wait; f++) runner.stepBy(83333);
const us = menIn(state, to, T).filter(m => m.cur[0] > 0 && !m.building);
const c = mi ? us.find(m => m.index === Number(mi))! : us.find(m => COMM.has(m.caste))!;
const gr = P.men[T].groups.find(x => x.leader === c);
const foes = P.men.flatMap((l, t) => (t !== T && l ? menIn(state, to, t) : [])).filter(m => m.cur[0] > 0 && !m.building);
const foe = foes.reduce((b, m) => (Math.hypot(m.x - c.x, m.y - c.y) < Math.hypot(b.x - c.x, b.y - c.y) ? m : b));
console.log(`командир #${c.index} c${c.caste} (${c.x},${c.y}) строй ${c.formationLeading} отряд ${gr?.members.length}; цель (${foe.x},${foe.y})`);
const row0 = (m: typeof c) => { const L = liveOf(m); return `(${m.x},${m.y}) m${L.rt.mode} s${L.rt.status} u${JSON.stringify(L.mv.userCmd)} fl${m.formationLeading}`; };
if (process.env.F) { // строй всем командирам (как F9…F12), до приказа
  for (const k of us.filter(m => COMM.has(m.caste))) runner.send({ type: 'formation', tribe: T, province: to, man: k.index, formation: Number(process.env.F) });
  runner.stepBy(0); console.log('после строя', row0(c));
}
const SEL = process.env.ALL ? us.filter(m => COMM.has(m.caste)).map(m => m.index) : [c.index];
runner.send({ type: 'manSelect', tribe: T, province: to, men: SEL });
runner.send({ type: 'manMove', tribe: T, province: to, men: SEL, x: foe.x, y: foe.y });
console.log(runner.stepBy(0).filter(e => e.type === 'unhandled'));
console.log('после приказа', row0(c));
const row = (m: typeof c) => { const L = liveOf(m), mv = L.mv; return `(${m.x},${m.y}) d${m.doing} m${L.rt.mode} s${L.rt.status} u${mv.userCmd?.cmd ?? '-'} dest(${mv.destX},${mv.destY}) rs${mv.rsState} rt${mv.route?.length ?? '-'}@${mv.routePos} bw${mv.blockWait} tw${mv.teamWait ?? '-'} fb${mv.formBusy ? 1 : 0} fr${mv.frame}/${mv.endFrame}`; };
for (let f = 1; f <= Number(fs); f++) {
  runner.stepBy(83333);
  if (f <= 20 || f % 10 === 0) {
    const ms = gr?.members ?? [];
    const mv = ms.filter(m => liveOf(m).rt.mode !== 6).length;
    console.log(`${f}: ${row(c)} | отряд: не-rest ${mv}/${ms.length} ${ms.slice(0, 2).map(row).join(' ; ')}`);
  }
}
