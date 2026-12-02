const PORT = '/home/vscode/workspace/theocracy-worktrees/50-province-enter-2/port';
const { gridFor, step, waveWindow } = await import(PORT + '/src/combat/index.ts');
const { field } = await import(PORT + '/tests/lib/move.ts');
const f = field(120, 160); const g = gridFor(f.s, f.province, f.world.terrain)!;
const from = { x: 180, y: 240 };
for (const [d1, d2, d3] of [[6, 4, 2], [2, 4, 6], [0, 2, 4], [4, 6, 0], [1, 3, 5], [7, 1, 3], [6, 0, 2]]) for (let K = 20; K <= 70; K += 2) for (const M of [2, 4, 8]) {
  const cells = new Set<string>(); let c = from; cells.add(`${c.x},${c.y}`);
  for (let i = 0; i < K; i++) { c = step(c.x, c.y, d1); cells.add(`${c.x},${c.y}`); }
  for (let i = 0; i < M; i++) { c = step(c.x, c.y, d2); cells.add(`${c.x},${c.y}`); }
  for (let i = 0; i < K - 3; i++) { c = step(c.x, c.y, d3); cells.add(`${c.x},${c.y}`); }
  const to = c, free = (x: number, y: number) => cells.has(`${x},${y}`);
  const a = waveWindow(g, from, to, free) !== null, b = waveWindow(g, to, from, free) !== null;
  if (a !== b) console.log(d1, d2, d3, K, M, 'to', to, 'fwd', a, 'rev', b);
}
console.log('done');
