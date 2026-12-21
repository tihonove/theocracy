// Герой 1204 в порте: когда берёт цель (target, formAttack, doing) — node … probe-hero.ts <start.tsg> <от> <до>
import { liveOf, } from '../../../port/src/combat/index.ts';
import { portEnter, portFrame, portFrameNo, portMen } from '../../../port/tests/lib/rng-battles.ts';
const p = await portEnter({ dir: '', prov: 40, calls: [], trace: [], start: process.argv[2] }); let last = '';
while (portFrameNo(p.s) >= 0 && portFrameNo(p.s) < +process.argv[4]) {
  portFrame(p); const men = portMen(p.s, 40), m = men.get(1204); if (!m) continue; const L = liveOf(m) as any;
  const k = `цель ${L.ft?.target ?? 0} attackState ${L.mv.formAttack ?? 0} mode ${L.rt.mode}/${L.rt.status} doing ${m.doing} hp ${m.cur[0]}; отряд ${[...men.values()].filter(x => x.tribe === 0 && x !== m).map(x => `${liveOf(x).rt.mode}/${liveOf(x).rt.status}`).join(' ')}`;
  if (k !== last && portFrameNo(p.s) >= +process.argv[3]) console.log(portFrameNo(p.s), k); last = k;
}
