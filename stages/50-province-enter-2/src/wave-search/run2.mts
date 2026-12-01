const PORT = '/home/vscode/workspace/theocracy-worktrees/50-province-enter-2/port';
const { replaceToSmallMap: orig } = await import(PORT + '/src/combat/enter.ts');
const { replaceToSmallMap: mut } = await import('./mut.mts');
const { gridFor, mapCellCenter, manToMapCell } = await import(PORT + '/src/combat/index.ts');
const { field, put } = await import(PORT + '/tests/lib/move.ts');
const W = Number(process.argv[2]), H = Number(process.argv[3]);
function one(X: number, Y: number, fn: any) {
  const f = field(W, H);
  const c = mapCellCenter(X, Y); const m = put(f, 'Swordsman', c.x, c.y);
  try { fn(gridFor(f.s, f.province, f.world.terrain), m, null); } catch (e) { return 'ERR'; }
  const q = manToMapCell(m.x, m.y); return `${q.x},${q.y},${m.cur[0] > 0}`;
}
let n = 0;
for (let Y = 0; Y < H && n < 6; Y += 3) for (let X = 0; X < W && n < 6; X += 3) {
  if (X >= 20 && X < W - 20 && Y >= 40 && Y < H - 40) continue;
  const a = one(X, Y, orig), b = one(X, Y, mut);
  if (b === 'ERR') console.log('ERR', X, Y);
  if (a !== b && b !== 'ERR') { console.log(X, Y, 'orig', a, 'mut', b); n++; }
}
console.log('done');
