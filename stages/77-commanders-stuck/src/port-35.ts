// Этап 77, запись эталона: что нужно сценарию oracle77.py от порта — крест города 35 (и 25 для сверки) на карте Realm,
// войско игрока в 35 после входа (кадр 0) в JSON для сравнения с эталоном.
//   node --import ./stages/77-commanders-stuck/src/alias.ts stages/77-commanders-stuck/src/port-35.ts [кадры через запятую, напр. 5,30,135] > out.json
import { menIn, open, HUMAN } from './probe-home.ts';
import { liveOf } from '../../../port/src/combat/live.ts';

const marks = (process.argv[2] ?? '0').split(',').map(Number).filter(n => n > 0); // кадры, на которых снять войско
const { state, runner, world } = await open(`${HUMAN}/save07.tsg`);
const r = state.save.game.realm;
const cross = (p: number) => { const c = r.crosses.items[r.provinces.items[p].town]; return c && [c.fields[0], c.fields[1]]; };
const P = 35, T = 0;
await world.prepare(P);
runner.send({ type: 'enterProvince', province: P }); runner.stepBy(0);
const dump = () => menIn(state, P, T).filter(m => !m.building).map(m => {
  const L = liveOf(m);
  const gr = r.provinces.items[P].men[T].groups.find(g => g.members.includes(m));
  return [m.index, m.caste, m.x, m.y, L.rt.mode, L.rt.status, m.doing, gr ? gr.leader.index : 0, L.mv.rsState];
});
const out: Record<string, unknown> = { cross25: cross(25), cross35: cross(35), keys: ['i', 'caste', 'x', 'y', 'mode', 'st', 'do', 'leader', 'rs'], f0: dump() };
for (let f = 1; f <= Math.max(0, ...marks); f++) { runner.stepBy(83333); if (marks.includes(f)) out[`f${f}`] = dump(); }
console.log(JSON.stringify(out));
