// Этап 77 (blockWait, ord144): кто стоит впереди у людей (клетка по dir) — порт против полной записи эталона, по кадрам.
//   ORDER=144 node --import ./alias.ts src/trace-bw.ts ord144 305 340 1469,1679,1608
import { readFileSync } from 'node:fs';
import { liveOf } from '../../../port/src/combat/live.ts';
import { step } from '../../../port/src/combat/grid.ts';
import { menIn, open, HUMAN } from './probe-home.ts';
const [run = 'ord144', a = '305', b = '340', who = '1469'] = process.argv.slice(2);
const F0 = Number(a), F1 = Number(b), WHO = who.split(',').map(Number);
const O = JSON.parse(readFileSync(new URL(`../out/oracle/${run}.json`, import.meta.url), 'utf8'));
const L = readFileSync(`${HUMAN}/../77-commanders-stuck/oracle/${run}/frames.jsonl`, 'utf8').split('\n').filter(Boolean);
const K: string[] = JSON.parse(L[0]).keys; const ix = Object.fromEntries(K.map((k, i) => [k, i]));
const rec = new Map<number, Record<string, number[]>>();
for (const l of L.slice(1)) { const r = JSON.parse(l); if (r.f >= F0 && r.f <= F1) rec.set(r.f, r.men); }
const { state, runner, world } = await open(`${HUMAN}/save07.tsg`);
await world.prepare(35);
runner.send({ type: 'enterProvince', province: 35 }); runner.stepBy(0);
const fr = () => (state.screen as { frames: number }).frames;
const all = () => menIn(state, 35, 0).concat(menIn(state, 35, 1));
const P = (i: number) => { const m = all().find(x => x.index === i); if (!m) return '-'; const v = liveOf(m); return `${i}@${m.x},${m.y} d${m.dir} m${v.rt.mode} s${v.rt.status} rs${v.mv.rsState} p${v.mv.routePos}/${v.mv.routeLen} bw${v.mv.blockWait}`; };
const Q = (o: Record<string, number[]>, i: number) => { const v = o[String(i)]; if (!v) return '-'; return `${i}@${v[ix.x]},${v[ix.y]} d${v[ix.dir]} m${v[ix.mode]} s${v[ix.st]} rs${v[ix.rs]} p${v[ix.rPos]}/${v[ix.rLen]} bw${v[ix.bw] & 0xffff}`; };
while (fr() < F1) {
  if (fr() === Number(process.env.ORDER ?? O.orderFrame) - 1) { runner.send({ type: 'manSelect', tribe: 0, province: 35, men: [760] }); runner.send({ type: 'manMove', tribe: 0, province: 35, men: [760], x: O.target[0], y: O.target[1] }); }
  runner.stepBy(83333);
  const f = fr(), o = rec.get(f); if (!o) continue;
  for (const i of WHO) {
    const m = all().find(x => x.index === i)!; const n = step(m.x, m.y, m.dir);
    const pw = all().find(x => x.x === n.x && x.y === n.y && !x.building);
    const v = o[String(i)]; const on = step(v[ix.x], v[ix.y], v[ix.dir]);
    const ow = Object.keys(o).map(Number).find(k => o[k][ix.x] === on.x && o[k][ix.y] === on.y);
    console.log(`${f} P ${P(i)} -> ${pw ? P(pw.index) : 'free'}\n${f} O ${Q(o, i)} -> ${ow !== undefined ? Q(o, ow) : 'free'}`);
  }
}
