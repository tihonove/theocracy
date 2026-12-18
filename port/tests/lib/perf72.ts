// Этап 72 (замечание 42, скорость): журнал хэшей поведения на состояниях каталога — до и после правок ускорения должен
// совпасть (тот же ввод — то же состояние и тот же кадр). Значения «до» сняты на коде до правок (stages/72-perf/src/
// states-hashes.ts → tests/data/perf72-before.json), сравнивает tests/perf72-states.test.ts. База «до» — port/src из main
// 7877d1e0 (уже с тревогой этапа 73: при враге новых носильщиков нет) + состояния и скрипты этапа 72, без его правок port/src.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRunner, resolveModules, saveGame, type GameState } from '../../src/core/index.ts';
import { buildCatalog, type StateSource } from '../../src/lab/catalog.ts';
import { parseAddress } from '../../src/lab/address.ts';
import { loadParams, openSession } from '../../src/lab/session.ts';
import { labWorld } from '../../src/lab/world.ts';
import { readOracleDescs, workFileStatus } from '../../src/lab/node/work-plugin.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../../src/registry.ts';
import { provinceLabFrame } from '../../src/app/lab-views.ts';
import { PERF72_CALM_STATES, PERF72_PROVINCE, PERF72_STATES } from '../../states/built/perf-72.ts';

export const src: StateSource = {
  files: diskFiles(),
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: () => null,
};
export const cat = buildCatalog(readOracleDescs());
const FRAME_US = 83_333; // число: кадр провинции (core/time.ts PROVINCE_FRAME_US)
const US_PER_MS = 1000; // число: мкс в мс
/** Кадров провинции после входа и точка журнала (каждые EVERY). */
export const FRAMES = 120, EVERY = 40; // число: своё (регрессия)
/** Суток Realm и точка журнала. */
export const DAYS = 30, DAYS_EVERY = 10; // число: своё (регрессия)
/** Состояния журнала: perf72-* (вход + кадры, сутки) и имеющиеся состояния экономики (сутки). */
export const PROVINCE_IDS = [...PERF72_STATES, ...PERF72_CALM_STATES].map(b => b.id);
export const REALM_IDS = [...PERF72_STATES.map(b => b.id), 'econ-governor', 'econ-farms', 'econ-crowd'];

const sha = (b: Uint8Array | string) => createHash('sha256').update(b).digest('hex').slice(0, 16);
/** Хэш состояния: JSON (с живыми полями людей и построек) и байты .tsg. */
export const stateHash = (s: GameState) => `${sha(JSON.stringify(s))}/${sha(saveGame(s))}`;

/** Вход в 25 и FRAMES кадров провинции всеми модулями игры: точки — хэш состояния и кадра вида (дальний вид). */
export async function provinceJournal(id: string): Promise<string[]> {
  const s = await openSession(cat, src, parseAddress(`view=play&state=built/${id}&modules=${PLAY_MODULES}&cmd=enterProvince:province=${PERF72_PROVINCE}&t=1`));
  const out: string[] = [];
  for (let k = 0; k <= FRAMES; k++) {
    if (k % EVERY === 0) {
      const f = await provinceLabFrame(s.files, 'province', s.state, { prov: PERF72_PROVINCE, v: 1 });
      out.push(`${k}:${stateHash(s.state)}:${sha(new Uint8Array(f.px.buffer, f.px.byteOffset, f.px.byteLength))}`);
    }
    if (k < FRAMES) s.runner.stepBy(FRAME_US);
  }
  return out;
}

/** DAYS суток Realm всеми модулями игры (без входа): точки — хэш состояния. */
export async function realmJournal(id: string): Promise<string[]> {
  const state = await cat.find(e => e.id === `built/${id}`)!.load(src);
  const params = await loadParams(src);
  const world = labWorld(src.files, state); await world.ready;
  const r = createRunner(state, resolveModules(PLAY_MODULES, REGISTRY), params, undefined, world);
  r.send({ type: 'resume' });
  const out: string[] = [];
  for (let d = 0; d <= DAYS; d++) {
    if (d % DAYS_EVERY === 0) out.push(`${d}:${stateHash(state)}`);
    if (d < DAYS) r.stepBy(state.save.game.realm.msPerDay * US_PER_MS);
  }
  return out;
}
