// Этап 87 (Б): в порте — сцена enter-19-win (этап 12, С12: arrived.tsg → вход в 19 → консоль `win` = Province_TransferTribe(19, t,
// игрок, 1) для чужих племён: vslot45 + понижение «до упора» Man_CloneAsCaste). Печатает людей, сменивших племя: клетка, байт
// карты (лес = 3), «в лесу» +0xe8 (rt.inForest), hideTime сразу после `win` (до кадра).
//   node --import ./stages/87-commanders-battle/src/alias-b.ts stages/87-commanders-battle/src/probe-appear-win.ts [провинция сцена]
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createRunner, loadGame, menOf, resolveModules } from '../../../port/src/core/index.ts';
import { diskFiles } from '../../../port/src/platform/node/disk.ts';
import { labWorld } from '../../../port/src/lab/world.ts';
import { loadParams } from '../../../port/src/lab/session.ts';
import { PLAY_MODULES, REGISTRY } from '../../../port/src/registry.ts';
import { liveOf } from '../../../port/src/combat/live.ts';
import { gridFor, mapByteAt } from '../../../port/src/combat/grid.ts';
import { moveCtx, transferTribe } from '../../../port/src/combat/index.ts';

const FRAME = 83_333;
const P = Number(process.argv[2] ?? 19), SC = process.argv[3] ?? 'enter-19-win';
const files = diskFiles();
const params = await loadParams({ files, async work() { return null; } });
const play = resolveModules(PLAY_MODULES, REGISTRY);
const state = loadGame(new Uint8Array(readFileSync(join(homedir(), 'workspace/theocracy/work/12-missions/scenarios', SC, 'arrived.tsg'))));
const world = labWorld(files, state); await world.ready;
const runner = createRunner(state, play, params, undefined, world);
await world.prepare(P);
runner.send({ type: 'enterProvince', province: P }); runner.stepBy(0);
for (let k = 0; k < 3; k++) runner.stepBy(FRAME);
const p = state.save.game.realm.provinces.items[P], pl = state.save.game.playerTribe;
const t = world.terrain(P)!;
const map = { W: t.w, H: t.h, map: t.flags };
const before = new Map(p.men.flatMap(l => (l ? menOf(l) : [])).map(m => [m.index, [m.tribe, m.caste]]));
const c = moveCtx(state, P, gridFor(state, P, world.terrain)!, { params, rng: state.rng.main, emit: () => {}, dispatch: () => {}, terrain: world.terrain } as never);
const rel = state.save.game.tribes[pl].relation;
for (let tr = 0; tr < 11; tr++) { if (tr === pl || tr === 9) continue; if ((rel[tr] ?? 0) !== 0 && rel[tr] === 5) continue; transferTribe(c, tr, pl, true); }
let n = 0, forest = 0, bad = 0;
for (const m of p.men.flatMap(l => (l ? menOf(l) : []))) {
  const b = before.get(m.index);
  if (!b || b[0] === m.tribe || m.cur[0] <= 0) continue;
  const cell = m.building ? -1 : mapByteAt(map, m.x, m.y), rt = liveOf(m).rt;
  n++; if (cell === 3) forest++; if ((cell === 3 ? 1 : 0) !== rt.inForest && !m.building) bad++;
  console.log(`${m.index} ${b[1]}→${m.caste} (${m.x},${m.y}) bld ${m.building} cell ${cell} inForest ${rt.inForest} hide ${rt.hideTime}`);
}
console.log(`перешли ${n}, на лесной клетке ${forest}, «в лесу» ≠ клетке: ${bad}`);
