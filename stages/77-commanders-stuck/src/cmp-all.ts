// Этап 77: все люди игрока в сцене one — порт против эталона по кадрам (полная запись work/77-commanders-stuck/oracle/<прогон>/frames.jsonl).
//   node --import ./alias.ts src/cmp-all.ts one 5 20 [поля через запятую] [люди через запятую]
import { readFileSync } from 'node:fs';
import { liveOf } from '../../../port/src/combat/live.ts';
import { groupTargets } from '../../../port/src/app/combat-orders.ts';
import { menIn, open, HUMAN } from './probe-home.ts';
const [run = 'one', a = '5', b = '20', fl = 'x,y,dir,mode,st,do,rs,rLen,rPos,rsDir,bw', who = ''] = process.argv.slice(2);
const F0 = Number(a), F1 = Number(b), FIELDS = fl.split(','), WHO = who ? new Set(who.split(',').map(Number)) : null;
const O = JSON.parse(readFileSync(new URL(`../out/oracle/${run}.json`, import.meta.url), 'utf8'));
const L = readFileSync(`${HUMAN}/../77-commanders-stuck/oracle/${run}/frames.jsonl`, 'utf8').split('\n').filter(Boolean);
const K: string[] = JSON.parse(L[0]).keys; const ix = Object.fromEntries(K.map((k, i) => [k, i]));
const rec = new Map<number, Record<string, number[]>>();
for (const l of L.slice(1)) { const r = JSON.parse(l); if (r.f >= F0 && r.f <= F1) rec.set(r.f, r.men); }
const { state, runner, world } = await open(`${HUMAN}/save07.tsg`);
await world.prepare(35);
runner.send({ type: 'enterProvince', province: 35 }); runner.stepBy(0);
const fr = () => (state.screen as { frames: number }).frames;
const men = (process.env.TRIBES ?? '0').split(',').flatMap(t => menIn(state, 35, Number(t)));
const port = (m: (typeof men)[0], k: string): number => {
  const v = liveOf(m), mv = v.mv;
  switch (k) {
    case 'x': return m.x; case 'y': return m.y; case 'dir': return m.dir; case 'mode': return v.rt.mode; case 'st': return v.rt.status;
    case 'do': return m.doing; case 'fr': return mv.frame; case 'rs': return mv.rsState; case 'rLen': return mv.routeLen; case 'rPos': return mv.routePos;
    case 'rsDir': return mv.rsDir; case 'rsRep': return mv.rsRepeat; case 'bw': return mv.blockWait; case 'u17f': return mv.unk17f; case 'tw': return mv.teamWait ?? 0;
    case 'destX': return mv.destX; case 'destY': return mv.destY; case 'rsDelay': return (mv as never as Record<string, number>).rsDelay ?? -9;
    default: return -9;
  }
};
const ov = (v: number[], k: string) => k === 'bw' ? v[ix.bw] & 0xffff : v[ix[k]];
// групповой приказ — как ввод (app/combat-orders.ts moveOrders): каждому своя клетка (FUN_081c0fb0)
function order() {
  const all = menIn(state, 35, 0), sel: number[] = O.sel ?? [760];
  const ms = sel.map(i => all.find(m => m.index === i)!);
  const t = ms.length > 1 ? groupTargets(ms, { x: O.target[0], y: O.target[1] }) : new Map([[ms[0].index, { x: O.target[0], y: O.target[1] }]]);
  for (const m of ms) runner.send({ type: 'manMove', tribe: 0, province: 35, men: [m.index], x: t.get(m.index)!.x, y: t.get(m.index)!.y });
}
while (fr() < F1) {
  if (fr() === Number(process.env.ORDER ?? O.orderFrame) - 1) { runner.send({ type: 'manSelect', tribe: 0, province: 35, men: O.sel ?? [760] }); order(); }
  runner.stepBy(83333);
  const f = fr(), o = rec.get(f); if (!o) continue;
  let n = 0;
  for (const m of men) {
    if (WHO && !WHO.has(m.index)) continue;
    const v = o[String(m.index)]; if (!v) continue;
    const d = FIELDS.filter(k => port(m, k) !== ov(v, k));
    if (d.length || WHO) { n++; console.log(`${f} #${m.index} c${m.caste} L${v[ix.leader]} ` + FIELDS.map(k => `${k}=${port(m, k)}${port(m, k) !== ov(v, k) ? '/' + ov(v, k) : ''}`).join(' ')); }
  }
  if (!WHO) console.log(`${f}: разошлось ${n}`);
}
