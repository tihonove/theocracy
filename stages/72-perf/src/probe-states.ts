// Этап 72: прогон состояний perf72-crowd-* (каталог, без файлов человека): вход в 25 и N кадров провинции — люди на карте,
// в постройках, живые враги, мс на кадр. node --import ./stages/72-perf/src/alias.ts stages/72-perf/src/probe-states.ts [кадров]
import { readFileSync } from 'node:fs';
import { menOf } from '../../../port/src/core/index.ts';
import { buildCatalog, type StateSource } from '../../../port/src/lab/catalog.ts';
import { parseAddress } from '../../../port/src/lab/address.ts';
import { openSession } from '../../../port/src/lab/session.ts';
import { readOracleDescs, workFileStatus } from '../../../port/src/lab/node/work-plugin.ts';
import { diskFiles } from '../../../port/src/platform/node/disk.ts';
import { PLAY_MODULES } from '../../../port/src/registry.ts';
import { PERF72_STATES } from '../../../port/states/built/perf-72.ts';

const N = Number(process.argv[2] ?? 100);
const src: StateSource = { files: diskFiles(), async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null };
const cat = buildCatalog(readOracleDescs());
for (const b of PERF72_STATES) {
  const t0 = performance.now();
  const s = await openSession(cat, src, parseAddress(`view=play&state=built/${b.id}&modules=${PLAY_MODULES}&cmd=enterProvince:province=25&t=1`));
  const t1 = performance.now();
  const p = s.state.save.game.realm.provinces.items[25];
  const desc = () => p.men.map((l, t) => { const ms = menOf(l).filter(m => m.cur[0] > 0); return ms.length ? `${t}:${ms.length} (карта ${ms.filter(m => m.x !== 0xffff && !m.building).length}, внутри ${ms.filter(m => m.building).length})` : ''; }).filter(Boolean).join(' ');
  console.log(`${b.id}: сборка+вход ${((t1 - t0) / 1000).toFixed(1)} с; ${desc()}; работников в постройках ${p.buildings.reduce((a, x) => a + x.workers.length, 0)}`);
  const ts: number[] = [];
  for (let k = 0; k < N; k++) { const a = performance.now(); s.runner.stepBy(83333); ts.push(performance.now() - a); }
  ts.sort((x, y) => x - y);
  console.log(`  ${N} кадров: мед ${ts[N >> 1].toFixed(1)} макс ${ts.at(-1)!.toFixed(1)} мс; ${desc()}; экран ${s.state.screen.kind}`);
}
