// Расхождения порта с записью по кадрам: node … who.ts <сцена> <от> <до> [номера через запятую — печатать строки целиком]
import { join } from 'node:path';
import { CASTES } from '../../../port/src/core/index.ts';
import { giveOrder, loadScene88 } from '../../../port/tests/lib/enemy-88.ts';
import { menDiff, portEnter, portFrame, portFrameNo, portMen, srvDiff } from '../../../port/tests/lib/rng-battles.ts';
import { liveOf } from '../../../port/src/combat/index.ts';
const [n, a, b, w = ''] = process.argv.slice(2), W = w ? w.split(',') : [];
const rec = loadScene88(n), p = await portEnter({ dir: rec.dir, prov: rec.prov, calls: [], trace: [], start: join(rec.dir, 'start.tsg') });
for (const r of rec.rows()) {
  if (r.f < 1) continue; if (r.f > +b) break;
  while (portFrameNo(p.s) >= 0 && portFrameNo(p.s) < r.f) { if (rec.order?.frame === portFrameNo(p.s)) giveOrder(p, rec.prov, rec.order); portFrame(p); }
  if (r.f < +a) continue;
  const d = menDiff(p.s, rec.prov, r), sv = srvDiff(p.s, rec.prov, r), men = portMen(p.s, rec.prov);
  console.log(`${r.f} ГСЧ ${p.s.rng.main.count + 1}/${rec.count.get(r.f)} люди ${d.length}: ${d.slice(0, 5).join(' | ')}${sv ? ' СРВ ' + sv.slice(0, 160) : ''}`);
  for (const i of W) { const o = r.men[i] as any, m = men.get(+i), L = m && liveOf(m); console.log(`   ${i} ${o && CASTES[o.caste]} т${o?.tribe} эталон ${JSON.stringify(o)}\n        порт x ${m?.x} y ${m?.y} hp ${m?.cur[0]} st ${m?.cur[1]} mode ${L?.rt.mode}/${L?.rt.status} doing ${m?.doing} цель ${(L as any)?.ft?.target}/${(L as any)?.ft?.attackTarget} dest ${L?.mv.destX},${L?.mv.destY} rs ${L?.mv.rsState} bw ${L?.mv.blockWait} rPos ${L?.mv.routePos} rLen ${L?.mv.routeLen} rsDir ${L?.mv.rsDir} rsRep ${(L?.mv as any)?.rsRepeat} frc ${(L?.mv as any)?.findRouteCounter} fr ${L?.mv.frame} route ${JSON.stringify((L?.mv as any)?.route)?.slice(0,60)}`); }
}
