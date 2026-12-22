// Узкие места между врагом и точкой входа игрока: «самый широкий путь» по сетке людей (максимум наименьшего просвета).
// Просвет клетки — расстояние (клетки, ряд = 1/2) до ближайшей непроходимой; ширина ≈ 2·просвет. node … narrow.ts <сцена>…
import { join } from 'node:path';
import { portEnter } from '../../../port/tests/lib/rng-battles.ts';
import { rowOf, SCENES88, cells } from '../../../port/tests/lib/enemy-88.ts';
import { gridFor, inMen, mapByteAt, passable, step } from '../../../port/src/combat/grid.ts';
import { readFileSync } from 'node:fs';
const PROVS: Record<string, number> = Object.fromEntries([...readFileSync(new URL('./oracle88.py', import.meta.url), 'utf8').matchAll(/'(\w+)': dict\(save='[^']+', prov=(\d+)/g)].map(m => [m[1], +m[2]]));
for (const n of process.argv.slice(2)) {
  const prov = PROVS[n];
  const p = await portEnter({ dir: '', prov, calls: [], trace: [], start: join(SCENES88(), n, 'start.tsg') });
  const g = gridFor(p.s, prov, p.world.terrain as never)!;
  const W = g.w, H = g.h, ok = (x: number, y: number) => inMen(g, x, y) && passable(mapByteAt(g, x, y));
  // просвет: Дейкстра-волна от непроходимых — достаточно точного перебора в радиусе 12
  const R = 12, clr = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!ok(x, y)) { clr[y * W + x] = -1; continue; }
    let best = R;
    for (let dy = -2 * R; dy <= 2 * R; dy++) for (let dx = -R; dx <= R; dx++) { const d = Math.hypot(dx, dy / 2); if (d < best && !ok(x + dx, y + dy)) best = d; }
    clr[y * W + x] = best;
  }
  const men = Object.values(rowOf(p.s, prov)).filter(m => m.x >= 0 && !m.building && m.hp > 0);
  const own = men.filter(m => m.tribe === 0), foe = men.filter(m => m.tribe > 0 && m.tribe < 8);
  const mid = (a: typeof men) => a.toSorted((p1, p2) => a.reduce((s, q) => s + cells(p1, q), 0) - a.reduce((s, q) => s + cells(p2, q), 0))[0];
  const a = mid(own), b = mid(foe);
  const wide = new Float32Array(W * H).fill(-1), prev = new Int32Array(W * H).fill(-1);
  const bucket: number[][] = Array.from({ length: R * 10 + 1 }, () => []);
  wide[a.y * W + a.x] = clr[a.y * W + a.x]; bucket[Math.floor(clr[a.y * W + a.x] * 10)].push(a.y * W + a.x);
  for (let k = R * 10; k >= 0; k--) while (bucket[k].length) {
    const c = bucket[k].pop()!, x = c % W, y = (c - x) / W;
    for (let d = 0; d < 8; d++) { const q = step(x, y, d); if (!ok(q.x, q.y)) continue; const i = q.y * W + q.x, w = Math.min(wide[c], clr[i]); if (w > wide[i]) { wide[i] = w; prev[i] = c; bucket[Math.min(k, Math.floor(w * 10))].push(i); } }
  }
  let min = 99, at = -1, len = 0;
  for (let c = b.y * W + b.x; c >= 0; c = prev[c]) { len++; if (clr[c] < min && cells({ x: c % W, y: Math.floor(c / W) }, a) > 5 && cells({ x: c % W, y: Math.floor(c / W) }, b) > 5) { min = clr[c]; at = c; } }
  console.log(`${n} (пров. ${prov}): игрок ${own.length} у (${a.x},${a.y}), враг ${foe.length} у (${b.x},${b.y}), по прямой ${cells(a, b).toFixed(0)} клеток; узкое место на самом широком пути — просвет ${min.toFixed(1)} (ширина ≈ ${(2 * min - 1).toFixed(0)} клеток) у (${at % W},${Math.floor(at / W)}); карта ${W}×${H}`);
}
