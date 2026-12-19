// Этап 77 (ord144): цены шага 18 cProvince::Do — порт против записи с полями сервера осмотра (oracle77.py: rsp, lsp, lq, looks).
//   ORDER=143 node --import ./alias.ts src/cmp-look.ts at137-1 [F0] [F1] [-v]
import { readFileSync } from 'node:fs';
import { fightOf, liveOf, provLive } from '../../../port/src/combat/live.ts';
import { menIn, open, HUMAN } from './probe-home.ts';
const [run = 'at137-1', a = '5', b = '400', verbose = ''] = process.argv.slice(2);
const F0 = Number(a), F1 = Number(b);
const L = readFileSync(`${HUMAN}/../77-commanders-stuck/oracle/${run}/frames.jsonl`, 'utf8').split('\n').filter(Boolean);
const rec = new Map<number, { rsp: number; lsp: number; lq: (number | string)[]; looks: Record<string, number[]>; men: Record<string, number[]> }>();
for (const l of L.slice(1)) { const r = JSON.parse(l); rec.set(r.f, r); }
const { state, runner, world } = await open(`${HUMAN}/save07.tsg`);
await world.prepare(35);
runner.send({ type: 'enterProvince', province: 35 }); runner.stepBy(0);
const fr = () => (state.screen as { frames: number }).frames;
const p = state.save.game.realm.provinces.items[35];
const ORDER = Number(process.env.ORDER ?? 143);
while (fr() < F1) {
  if (fr() === ORDER - 1) { runner.send({ type: 'manSelect', tribe: 0, province: 35, men: [760] }); runner.send({ type: 'manMove', tribe: 0, province: 35, men: [760], x: 21, y: 203 }); }
  runner.stepBy(83333);
  const f = fr(), o = rec.get(f); if (!o || f < F0) continue;
  const pc = provLive(p);
  const lq = (pc.looks ?? []).filter(k => k >= 0);
  const oq = o.lq.filter(k => typeof k === 'number') as number[];
  const same = pc.lookSpent === o.lsp && pc.routeSpent === o.rsp;
  const qs = JSON.stringify(lq) === JSON.stringify(oq);
  let dd = '';
  if (verbose || !qs) {
    const all = [0, 2, 9].flatMap(t => menIn(state, 35, t));
    for (const m of all) {
      const ol = o.looks[String(m.index)]; const pl = fightOf(m).look;
      if (!ol) continue;
      const pin = lq.includes(m.index) ? 1 : 0;
      if (ol[0] !== pin || (pin && (ol[3] !== pl.delay || ol[1] !== pl.type || ol[2] !== pl.radius))) dd += ` [${m.index} c${m.caste} m${liveOf(m).rt.mode}/${o.men[String(m.index)]?.[7]} P q${pin} t${pl.type} r${pl.radius} d${pl.delay} | O q${ol[0]} t${ol[1]} r${ol[2]} d${ol[3]}]`;
    }
  }
  if (process.env.ALL || !same || !qs || verbose) console.log(`${f} look ${pc.lookSpent}/${o.lsp} route ${pc.routeSpent}/${o.rsp} q ${lq.length}/${oq.length}${qs ? '' : ' QDIFF'}${dd}`);
}
