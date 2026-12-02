const PORT = '/home/vscode/workspace/theocracy-worktrees/50-province-enter-2/port';
const { replaceToSmallMap: orig } = await import(PORT + '/src/combat/enter.ts');
const { replaceToSmallMap: mut } = await import('./mut.mts');
const { gridFor, mapCellCenter, step } = await import(PORT + '/src/combat/index.ts');
const { field, put, setCell } = await import(PORT + '/tests/lib/move.ts');
function rnd(seed: number) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
function scen(seed: number, fn: any) {
  const r = rnd(seed); const W = 60, H = 100; const f = field(W, H);
  const nw = Math.floor(r() * 6);
  for (let k = 0; k < nw; k++) { const x0 = Math.floor(r() * W), y0 = Math.floor(r() * H), len = 5 + Math.floor(r() * 30), vert = r() < 0.5; for (let i = 0; i < len; i++) { const x = vert ? x0 : x0 + i, y = vert ? y0 + i : y0; if (x < W && y < H) setCell(f, x, y, 0); } }
  const nm = Math.floor(r() * 40);
  const seen = new Set<string>();
  for (let k = 0; k < nm * 3; k++) { const X = 20 + Math.floor(r() * 6) + (r() < 0.5 ? 0 : W - 46), Y = 40 + Math.floor(r() * (H - 80)); const c = mapCellCenter(X, Y); for (const q of [c, ...[0,1,2,3,4,5,6,7].map(d => step(c.x, c.y, d))]) { const kk = q.x + ',' + q.y; if (seen.has(kk)) continue; seen.add(kk); put(f, 'Swordsman', q.x, q.y, 1); } }
  let X: number, Y: number; do { X = Math.floor(r() * W); Y = Math.floor(r() * H); } while (X >= 20 && X < W - 20 && Y >= 40 && Y < H - 40);
  const c = mapCellCenter(X, Y); const m = put(f, 'Swordsman', c.x, c.y);
  fn(gridFor(f.s, f.province, f.world.terrain), m, null); 
  return `${m.x},${m.y},${m.cur[0] > 0}`;
}
let found = 0, errs = 0;
for (let seed = 1; seed < Number(process.argv[2] ?? 3000) && found < 4; seed++) {
  let a: string, b: string;
  try { a = scen(seed, orig); } catch (e) { a = 'ERR'; }
  try { b = scen(seed, mut); } catch (e) { b = 'ERR ' + e; errs++; }

  if (a !== b && !b.startsWith("ERR")) { console.log('seed', seed, 'orig', a, 'mut', b); found++; }
}
console.log('done', found, 'errs', errs);
