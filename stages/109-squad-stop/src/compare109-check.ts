// Этап 109: порт против записей эталона с сохранениями ~/compare-109/ (compare109.py): клетки и HP всех людей по кадрам, кто ушёл вперёд.
//   node --import ./stages/109-squad-stop/src/alias.ts stages/109-squad-stop/src/compare109-check.ts
import { existsSync, readFileSync } from 'node:fs'; import { join } from 'node:path'; import { homedir } from 'node:os';
import { PROVINCE_FRAME_US, stepInPlace } from '../../../port/src/core/index.ts'; import { liveOf } from '../../../port/src/combat/index.ts';
import { portEnter, portFrameNo, portMen } from '../../../port/tests/lib/rng-battles.ts'; import { selapParams } from '../../../port/tests/lib/economy-oracle.ts';
const C = join(homedir(), 'workspace/theocracy/work/109-squad-stop/compare'), SLOT: any = { 's109-march': 0, 's109-foe-far': 1, 's109-foe-near': 2 };
for (const n of Object.keys(SLOT)) for (const k of ['s', 'h']) {
  const D = join(C, `${n}-${k}`); if (!existsSync(join(D, 'trace.jsonl'))) continue;
  const tr = readFileSync(join(D, 'trace.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l)), meta = JSON.parse(readFileSync(join(D, 'meta.json'), 'utf8'));
  const by = new Map(tr.map((r: any) => [r.f, r])), last = tr.at(-1).f - 1; let mv = 0, stop = 0, prev: any = null;
  const sq = (r: any) => Object.entries(r.men).filter(([i, m]: any) => +i === 280 || m.leader === 280) as any[];
  for (const r of tr) { if (prev) {
    if (!mv && r.f >= meta.orders[0]?.frames[0] && r.men[280].mode === 0 && prev.men[280].mode !== 0) mv = r.f;
    if (!stop && meta.orders[1] && r.f >= meta.orders[1].frames[0] && sq(r).filter(([i, m]) => prev.men[i] && [0, 10].includes(prev.men[i].mode) && [6, 7].includes(m.mode) && m.status === 13).length >= 2) stop = r.f; } prev = r; }
  const away = new Set<string>(); for (const r of tr) if (stop && r.f > stop + 14 && r.f < stop + 60) for (const [i, m] of sq(r)) if (+i !== 280 && m.mode === 0 && m.hp > 0) away.add(i);
  const p = await portEnter({ dir: '', prov: 25, calls: [], trace: [], start: join(homedir(), 'compare-109', `save0${SLOT[n]}.tsg`) } as any);
  const bad: string[] = []; let seen = 0;
  for (;;) { const f = portFrameNo(p.s); if (f < 0) break; const r: any = by.get(f);
    if (r) { seen++; const men = portMen(p.s, 25); for (const [i, m] of Object.entries(r.men) as any) { if (m.tribe === 9) continue; const w = men.get(+i); if (m.hp <= 0 && (!w || w.cur[0] <= 0)) continue; const at = (v: number) => v === 65535 ? -1 : v; if (!w || at(w.x) !== m.x || at(w.y) !== m.y || w.cur[0] !== m.hp) bad.push(`@${f} ${i}: ${w && [at(w.x), at(w.y), w.cur[0]]} ≠ ${[m.x, m.y, m.hp]}`); } }
    if (f >= last) break;
    const c: any[] = []; if (f + 1 === mv) c.push({ type: 'manMove', tribe: 0, province: 25, men: [280], x: meta.orders[0].dest[0], y: meta.orders[0].dest[1] }); if (f + 1 === stop) c.push({ type: 'menOrder', tribe: 0, province: 25, men: [280], order: k === 's' ? 'stop' : 'holdpos', code: 0 });
    stepInPlace(p.s, { dtUs: PROVINCE_FRAME_US, commands: c }, p.mods, selapParams(), p.world); }
  console.log(n, k, 'эталон: стояли до приказа', meta.stood, 'марш', mv, 'приказ', stop, 'ушли вперёд', away.size, [...away].join(','), '| порт: кадров', last, 'сверено', seen, 'расхождений', bad.length, bad.slice(0, 3).join(' ; '));
}
