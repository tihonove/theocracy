// Этап 77: проба — в своей провинции сохранения человека командирам (и воинам) приказ «идти»; кто не сдвинулся.
//   node --import ./stages/77-commanders-stuck/src/alias.ts stages/77-commanders-stuck/src/probe-home.ts save01.tsg 8
import { readFileSync } from 'node:fs';
import { createRunner, menOf, resolveModules, type GameState, type Man } from '../../../port/src/core/index.ts';
import { loadGame } from '../../../port/src/core/state.ts';
import { labWorld } from '../../../port/src/lab/world.ts';
import { loadParams } from '../../../port/src/lab/session.ts';
import { diskFiles } from '../../../port/src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../../../port/src/registry.ts';
import { liveOf } from '../../../port/src/combat/live.ts';

export const HUMAN = `${process.env.HOME}/workspace/theocracy/work/human-saves`;
const files = diskFiles();
export async function open(save: string) {
  const state = loadGame(new Uint8Array(readFileSync(save.includes('/') ? save : `${HUMAN}/${save}`)));
  const params = await loadParams({ files, async work() { return null; } });
  const world = labWorld(files, state);
  await world.ready;
  const runner = createRunner(state, resolveModules(PLAY_MODULES, REGISTRY), params, undefined, world);
  return { state, runner, world };
}
export const menIn = (s: GameState, p: number, t: number): Man[] => { const l = s.save.game.realm.provinces.items[p].men[t]; return l ? menOf(l) : []; };
export const desc = (m: Man) => { const L = liveOf(m); return `#${m.index} c${m.caste} (${m.x},${m.y}) b${m.building} d${m.doing} mode${L.rt.mode} st${L.rt.status} u${JSON.stringify(L.mv.userCmd ?? null)}`; };

if (import.meta.main) {
  const [save = 'save01.tsg', ps = '8', who = 'comm'] = process.argv.slice(2);
  const P = Number(ps);
  const { state, runner, world } = await open(save);
  const T = state.save.game.playerTribe;
  runner.send({ type: 'resume' }); runner.stepBy(0);
  await world.prepare(P);
  runner.send({ type: 'enterProvince', province: P }); const ev = runner.stepBy(0);
  console.log('enter', ev.filter(e => e.type === 'unhandled'));
  for (let k = 0; k < 5; k++) runner.stepBy(83333);
  const men = menIn(state, P, T).filter(m => m.cur[0] > 0 && !m.building);
  const comms = men.filter(m => m.caste === 10 || m.caste === 30 || m.caste === 33 || m.caste === 34 || m.caste === 35);
  const sold = men.filter(m => m.caste === 6 || m.caste === 28);
  const sel = who === 'comm' ? comms : who === 'mix' ? [...comms, ...sold.slice(0, 20)] : sold.slice(0, 20);
  // цель: клетка самого дальнего от центра выделения своего человека
  const cx = sel.reduce((a, m) => a + m.x, 0) / sel.length, cy = sel.reduce((a, m) => a + m.y, 0) / sel.length;
  const far = men.reduce((b, m) => (Math.hypot(m.x - cx, m.y - cy) > Math.hypot(b.x - cx, b.y - cy) ? m : b));
  const tx = far.x, ty = far.y;
  console.log(`выделено ${sel.length} (комм ${comms.length}), цель (${tx},${ty}) от (${cx.toFixed(0)},${cy.toFixed(0)})`);
  const start = new Map(sel.map(m => [m.index, [m.x, m.y]]));
  runner.send({ type: 'manSelect', tribe: T, province: P, men: sel.map(m => m.index) });
  runner.send({ type: 'manMove', tribe: T, province: P, men: sel.map(m => m.index), x: tx, y: ty });
  const e2 = runner.stepBy(0); console.log('order', e2.filter(e => e.type === 'unhandled'));
  for (let f = 1; f <= 400; f++) {
    runner.stepBy(83333);
    if (f % 100 === 0) {
      const byIdx = new Map(menIn(state, P, T).map(m => [m.index, m]));
      const stuck = sel.filter(m => { const n = byIdx.get(m.index); const s0 = start.get(m.index)!; return n && n.x === s0[0] && n.y === s0[1]; });
      const d = sel.map(m => byIdx.get(m.index)).filter(Boolean).map(n => Math.hypot(n!.x - tx, n!.y - ty));
      console.log(`кадр ${f}: на старте ${stuck.length}/${sel.length} (комм ${stuck.filter(m => comms.includes(m)).length}); ср. до цели ${(d.reduce((a, b) => a + b, 0) / d.length).toFixed(1)}`);
      if (f === 400) for (const m of sel.slice(0, 12)) console.log('  ', desc(byIdx.get(m.index)!));
    }
  }
}
