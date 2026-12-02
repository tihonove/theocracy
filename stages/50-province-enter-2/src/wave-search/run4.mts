const PORT = '/home/vscode/workspace/theocracy-worktrees/50-province-enter-2/port';
const { replaceToSmallMap: orig } = await import(PORT + '/src/combat/enter.ts');
const { replaceToSmallMap: mut } = await import('./mut.mts');
const { gridFor, mapCellCenter, manToMapCell, step } = await import(PORT + '/src/combat/index.ts');
const { field, put } = await import(PORT + '/tests/lib/move.ts');
function rnd(seed: number) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const W = 46, H = 86;
const cells: { x: number; y: number }[] = []; const seen = new Set<string>();
for (let Y = 40; Y < 46; Y++) for (let X = 20; X < 26; X++) { const c = mapCellCenter(X, Y); for (const q of [c, ...[0,1,2,3,4,5,6,7].map(d => step(c.x, c.y, d))]) { const k = q.x + ',' + q.y; if (!seen.has(k)) { seen.add(k); cells.push(q); } } }
function scen(seed: number, fn: any) {
  const r = rnd(seed); const f = field(W, H);
  const holes = new Set<number>(); const nh = 1 + Math.floor(r() * 10); while (holes.size < nh) holes.add(Math.floor(r() * cells.length));
  cells.forEach((q, i) => { if (!holes.has(i)) put(f, 'Swordsman', q.x, q.y, 1); });
  let X: number, Y: number; do { X = Math.floor(r() * W); Y = Math.floor(r() * H); } while (X >= 20 && X < 26 && Y >= 40 && Y < 46);
  const c = mapCellCenter(X, Y); const m = put(f, 'Swordsman', c.x, c.y);
  try { fn(gridFor(f.s, f.province, f.world.terrain), m, null); } catch (e) { return 'ERR'; }
  const q = manToMapCell(m.x, m.y); return `${X},${Y} → ${q.x},${q.y},${m.cur[0] > 0} holes ${[...holes].map(i => cells[i].x + ':' + cells[i].y).join(' ')}`;
}
let n = 0;
for (let seed = 1; seed < Number(process.argv[2]) && n < 3; seed++) { const a = scen(seed, orig), b = scen(seed, mut); if (a !== b) { console.log('seed', seed, '\n orig', a, '\n mut ', b); n++; } }
console.log('done');
