// Этап 77: отряд 760 в пр. 35 (save07) после входа — поля по кадрам (сверка с oracle/one frames.jsonl).
//   node --import ./alias.ts dump-35.ts [кадров] [номера через запятую]
import { liveOf } from '../../../port/src/combat/live.ts';
import { formPos, gridFor, moveCtx } from '../../../port/src/combat/index.ts';
import { menIn, open, HUMAN } from './probe-home.ts';
const [fs = '3', only = ''] = process.argv.slice(2);
const { state, runner, world } = await open(`${HUMAN}/save07.tsg`);
const T = 0, to = 35;
await world.prepare(to);
runner.send({ type: 'enterProvince', province: to }); runner.stepBy(0);
const P = state.save.game.realm.provinces.items[to];
const c760 = menIn(state, to, T).find(m => m.index === 760)!;
const gr = P.men[T].groups.find(g => g.leader === c760)!;
const want = only ? only.split(',').map(Number) : [760, ...gr.members.map(m => m.index).sort((a, b) => a - b).slice(0, 11)];
const show = (f: number) => {
  console.log('frame', f, 'screen', (state.screen as { frames?: number }).frames);
  for (const i of want) {
    const m = [c760, ...gr.members].find(x => x.index === i)!;
    const L = liveOf(m);
    console.log(`  ${i} (${m.x},${m.y}) dir${m.dir} m${L.rt.mode} s${L.rt.status} rs${L.mv.rsState} dest(${L.mv.destX},${L.mv.destY}) join${L.mv.joinRetry} u${L.mv.userCmd?.cmd ?? "-"} do${m.doing} fr${L.mv.frame}/${L.mv.endFrame}`);
  }
};
show(0);
for (let f = 1; f <= Number(fs); f++) { runner.stepBy(83333); show(f); }
void formPos; void gridFor; void moveCtx;
