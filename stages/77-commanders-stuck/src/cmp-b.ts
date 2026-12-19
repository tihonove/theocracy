// Этап 77, бой: сцена эталона oracle77b.py (atk | boxatk) в порте и сверка по кадрам. Кадр приказа — первый кадр записи, где
// у 760 mode 4 и attackTarget = цель (приказ исполнен); в порте приказ уходит перед этим кадром (как scene-35.ts).
//   node --import ./stages/77-commanders-stuck/src/alias.ts stages/77-commanders-stuck/src/cmp-b.ts atk [до кадра] [шаг печати]
import { readFileSync } from 'node:fs';
import { liveOf, fightOf } from '../../../port/src/combat/live.ts';
import { menIn, open } from './probe-home.ts';

const [run = 'atk', lastS = '0', everyS = '10'] = process.argv.slice(2);
const DIR = `${process.env.HOME}/workspace/theocracy/work/77-commanders-stuck/oracle/${run}`;
const meta = JSON.parse(readFileSync(`${DIR}/meta.json`, 'utf8'));
const lines = readFileSync(`${DIR}/frames.jsonl`, 'utf8').trim().split('\n');
const KEYS: string[] = JSON.parse(lines[0]).keys;
const K = (k: string) => KEYS.indexOf(k);
const rows = new Map<number, Record<string, number[]>>();
for (const l of lines.slice(1)) { const r = JSON.parse(l); rows.set(r.f, r.men); }
const frames = [...rows.keys()].sort((a, b) => a - b);
const T = meta.target.i as number;
const exec = frames.find(f => { const v = rows.get(f)!['760']; return v && v[K('mode')] === 4 && v[K('at')] === T; })!;
const last = Number(lastS) || frames[frames.length - 1];
console.log(`${run}: цель #${T} (${meta.target.x},${meta.target.y}), приказ исполнен у эталона на ${exec}; кадры ${frames[0]}…${frames[frames.length - 1]} (${frames.length})`);

const { state, runner, world } = await open('save07.tsg');
await world.prepare(35);
runner.send({ type: 'enterProvince', province: 35 }); runner.stepBy(0);
const fr = () => (state.screen as { frames: number }).frames;
const P = state.save.game.realm.provinces.items[35];
const all = () => P.men.flatMap((_, t) => menIn(state, 35, t)).filter(m => !m.building);
const by = () => new Map(all().map(m => [m.index, m]));
const sel: number[] = run === 'atk' ? [760] : meta.selBox;
let same = 0, near1 = 0, diff = 0, firstDiff = -1;
const diffAt = new Map<number, number>();
const at = (f: number) => rows.get(f) ?? rows.get(f - 1) ?? rows.get(f + 1);
while (fr() < last) {
  if (fr() === exec - 1) {
    runner.send({ type: 'manSelect', tribe: 0, province: 35, men: sel });
    runner.send({ type: 'manAttack', tribe: 0, province: 35, men: sel, target: T });
  }
  runner.stepBy(83333);
  const f = fr(), o = rows.get(f);
  if (!o) continue;
  const b = by();
  let d = 0;
  for (const [i, v] of Object.entries(o)) {
    const m = b.get(Number(i));
    if (!m || v[K('tribe')] !== 0) continue;
    if (m.x === v[K('x')] && m.y === v[K('y')]) { same++; continue; }
    const nb = [rows.get(f - 1)?.[i], rows.get(f + 1)?.[i]].some(w => w && w[K('x')] === m.x && w[K('y')] === m.y);
    if (nb) { near1++; continue; }
    diff++; d++;
    if (firstDiff < 0) firstDiff = f;
  }
  if (d) diffAt.set(f, d);
  if (f % Number(everyS) === 0 || (f >= exec - 1 && f <= exec + 3)) {
    const c = b.get(760)!, L = liveOf(c), v = at(f)?.['760'];
    console.log(`${f}: порт (${c.x},${c.y}) m${L.rt.mode}/${L.rt.status} rs${L.mv.rsState} bw${L.mv.blockWait} at${fightOf(c).attackTarget} | эталон ${v ? `(${v[K('x')]},${v[K('y')]}) m${v[K('mode')]}/${v[K('st')]} rs${v[K('rs')]} bw${v[K('bw')]} at${v[K('at')]}` : '—'} | разошлось людей игрока ${d}`);
  }
}
const step = (get: (f: number) => [number, number] | null) => { const s0 = get(frames[0]); for (const f of frames) { const p = get(f); if (p && s0 && (p[0] !== s0[0] || p[1] !== s0[1])) return f; } return -1; };
const oStep = step(f => { const v = rows.get(f)?.['760']; return v ? [v[K('x')], v[K('y')]] : null; });
console.log(`клетки людей игрока: совпало ${same}, ±1 кадр ${near1}, разошлось ${diff} (первый кадр расхождения ${firstDiff}); первый шаг 760 у эталона ${oStep}`);
console.log('кадры с расхождениями (первые 15):', [...diffAt].slice(0, 15).map(([f, n]) => `${f}:${n}`).join(' '));
