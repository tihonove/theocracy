// Этап 77: сцена эталона oracle/one|early|box в порте — save07, вход в 35, приказ 760 (21, 203) на кадре эталона;
// трасса 760 и отряда против out/oracle/<прогон>.json.  node --import ./alias.ts scene-35.ts one|early [до кадра]
import { readFileSync } from 'node:fs';
import { liveOf } from '../../../port/src/combat/live.ts';
import { groupTargets } from '../../../port/src/app/combat-orders.ts';
import { menIn, open, HUMAN } from './probe-home.ts';
const [run = 'one', last = '372'] = process.argv.slice(2);
const O = JSON.parse(readFileSync(new URL(`../out/oracle/${run}.json`, import.meta.url), 'utf8'));
const { state, runner, world } = await open(`${HUMAN}/save07.tsg`);
await world.prepare(35);
runner.send({ type: 'enterProvince', province: 35 }); runner.stepBy(0);
const fr = () => (state.screen as { frames: number }).frames;
const P = state.save.game.realm.provinces.items[35];
const c = menIn(state, 35, 0).find(m => m.index === 760)!;
const sq = [c, ...P.men[0].groups.find(g => g.leader === c)!.members];
const at = (rows: number[][], f: number) => { let r = null; for (const x of rows) { if (x[0] <= f) r = x; else break; } return r; };
let posDiff = 0, n = 0; const firstStep: Record<string, number> = {};
const x0 = c.x, y0 = c.y; let stepP = -1, stepO = -1;
for (const r of O.squad['760']) if (stepO < 0 && (r[1] !== x0 || r[2] !== y0)) stepO = r[0];
while (fr() < Number(last)) {
  if (fr() === Number(process.env.ORDER ?? O.orderFrame) - 1) {
    const men: number[] = O.sel ?? [760];
    runner.send({ type: 'manSelect', tribe: 0, province: 35, men });
    const all = menIn(state, 35, 0), ms = men.map(i => all.find(m => m.index === i)!); // групповой — как ввод (FUN_081c0fb0)
    const t = ms.length > 1 ? groupTargets(ms, { x: O.target[0], y: O.target[1] }) : new Map([[760, { x: O.target[0], y: O.target[1] }]]);
    for (const m of ms) runner.send({ type: 'manMove', tribe: 0, province: 35, men: [m.index], x: t.get(m.index)!.x, y: t.get(m.index)!.y });
  }
  runner.stepBy(83333);
  const f = fr();
  if (stepP < 0 && (c.x !== x0 || c.y !== y0)) stepP = f;
  for (const m of sq) {
    const o = at(O.squad[String(m.index)] ?? [], f);
    if (!o) continue;
    n++; if (o[1] !== m.x || o[2] !== m.y) posDiff++;
  }
  const [d0, d1, who] = (process.env.DETAIL ?? '0,0,760').split(',').map(Number);
  if (f >= d0 && f <= d1) {
    const m = sq.find(x => x.index === who)!, L = liveOf(m), mv = L.mv;
    console.log(`${f} P x=${m.x} y=${m.y} dir=${m.dir} mode=${L.rt.mode} st=${L.rt.status} do=${m.doing} fr=${mv.frame} rs=${mv.rsState} rsDir=${mv.rsDir} rsRep=${mv.rsRepeat} rPos=${mv.routePos} rLen=${mv.routeLen} dest=${mv.destX},${mv.destY} bw=${mv.blockWait} u17f=${mv.unk17f} tw=${mv.teamWait} uc=${mv.userCmd?.cmd ?? 0}`);
  }
  if (process.env.CMP && f >= +process.env.CMP.split(',')[0] && f <= +process.env.CMP.split(',')[1]) {
    for (const m of sq) {
      const o = at(O.squad[String(m.index)] ?? [], f); if (!o) continue; const L = liveOf(m);
      const p = [m.x, m.y, L.rt.mode, L.rt.status, m.doing];
      if (p.some((v, i) => v !== o[i + 1])) console.log(`  ${f} #${m.index} порт ${p.join(',')} dir${m.dir} dest${L.mv.destX},${L.mv.destY} | эталон ${o.slice(1, 6).join(',')} dest${o[7]},${o[8]}`);
    }
  }
  if (f % 20 === 0 || (f >= O.orderFrame - 1 && f <= O.orderFrame + 8)) {
    const o = at(O.squad['760'], f)!; const L = liveOf(c);
    console.log(`${f}: порт (${c.x},${c.y}) m${L.rt.mode} s${L.rt.status} rs${L.mv.rsState} bw${L.mv.blockWait} | эталон (${o[1]},${o[2]}) m${o[3]} s${o[4]} rs${o[6]} bw${o[9]}`);
  }
}
console.log(`${run}: приказ ${O.orderFrame}; первый шаг 760: порт ${stepP}, эталон ${stepO}; клетки отряда не совпали ${posDiff}/${n}`);
void firstStep;
