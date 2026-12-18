// Этап 72, критерий 4: журнал хэшей «до/после» правок ускорения (тот же ввод — то же состояние и тот же кадр).
// Прогоны (файлы человека — work/human-saves, в git нет; init.dat — файлы игры):
//   battle16 — сцена save02, пр. 16, 100 испанцев (scene.ts), страница игры classic: 700 кадров провинции, точка каждые 50 —
//              хэш состояния (JSON) + sha .tsg + хэш кадра; battle16w — то же, web 1066, 300 кадров;
//   calm16   — save02 как есть, вход в 16, 300 кадров; realm02/realm07 — Realm save02/save07, шкала 100, 120 тактов по 16 667 мкс
//              (≥ 60 суток), точка каждые 20; init — новая партия (init.dat): 60 суток Realm, вход в 25, 300 кадров (ядро, без вида).
//   node --import ./stages/72-perf/src/alias.ts stages/72-perf/src/golden.ts --tag before [--only battle16,calm16,...]
// Вывод: work/72-perf/golden-<tag>.json; с --cmp <tag> — сравнение с журналом <tag> (первая расхождшаяся точка).
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createRunner, resolveModules, saveGame, type GameState } from '../../../port/src/core/index.ts';
import { newGame } from '../../../port/src/core/newgame.ts';
import { AppSession } from '../../../port/src/app/session.ts';
import { shellToProvince } from '../../../port/src/app/shell.ts';
import { loadParams } from '../../../port/src/lab/session.ts';
import { labWorld } from '../../../port/src/lab/world.ts';
import { INIT_PATH } from '../../../port/src/lab/catalog.ts';
import { PLAY_MODULES, REGISTRY } from '../../../port/src/registry.ts';
import { memoryStore } from '../../../port/src/platform/store.ts';
import { muteMusicPlayer } from '../../../port/src/sound/index.ts';
import { buildScene, files, HUMAN, WORK } from './scene.ts';

const arg = (k: string, d: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const TAG = arg('tag', 'before');
const ONLY = arg('only', '').split(',').filter(Boolean);
const CMP = arg('cmp', '');
const FRAME_US = 83_333, RAF_US = 16_667; // число: кадр провинции / кадр монитора
const WEB_W = Math.floor(600 * 1920 / 1080); // число: как bench.ts
const LOAD = { x: 43, y: 291 }, SLOT1 = { x: 400, y: 156 }; // число: меню Load и слот 1 (как bench.ts)

const sha = (b: Uint8Array | string) => createHash('sha256').update(b).digest('hex').slice(0, 16);
const hashState = (s: GameState) => sha(JSON.stringify(s));
const hashTsg = (s: GameState) => { try { return sha(saveGame(s)); } catch (e) { return `err:${(e as Error).message.slice(0, 40)}`; } };
const hashFrame = (app: AppSession) => { const f = app.render(); return sha(new Uint8Array(f.px.buffer, f.px.byteOffset, f.px.byteLength)); };
type Point = { at: number; state: string; tsg: string; frame?: string };
const journal: Record<string, Point[]> = {};

function click(app: AppSession, p: { x: number; y: number }) {
  app.input({ kind: 'move', ...p }); app.tick(0);
  app.input({ kind: 'down', ...p, button: 0 }); app.tick(0);
  app.input({ kind: 'up', ...p, button: 0 }); app.tick(0);
}
async function openApp(bytes: Uint8Array, mode: 'classic' | 'web'): Promise<AppSession> {
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, memoryStore(), muteMusicPlayer(), { mode });
  if (mode === 'web') app.resize(WEB_W);
  await app.importSave(bytes, 0);
  const dx = (app.frameWidth() - 800) / 2;
  click(app, { x: LOAD.x + dx, y: LOAD.y }); await app.settled(); app.tick(0);
  click(app, { x: SLOT1.x + dx, y: SLOT1.y }); await app.settled(); app.tick(0);
  if (app.shell.screen !== 'realm') throw new Error(`не Realm после загрузки: ${app.shell.screen}`);
  return app;
}
async function enter(app: AppSession, province: number): Promise<void> {
  const a = app as unknown as { shell: AppSession['shell']; frames: number; enterScreen(p: number, send: boolean): void };
  a.shell = shellToProvince(a.shell, province, a.frames);
  a.enterScreen(province, true);
  await app.settled(); app.tick(0); await app.settled();
  if (app.shell.screen !== 'game' || app.shell.province !== province) throw new Error(`не вошли в ${province}: ${app.shell.screen}`);
}
const want = (k: string) => !ONLY.length || ONLY.includes(k);

async function province(key: string, bytes: Uint8Array, prov: number, mode: 'classic' | 'web', frames: number, every: number) {
  const app = await openApp(bytes, mode);
  await enter(app, prov);
  const st = app.game!.state, pts: Point[] = [];
  for (let k = 0; k <= frames; k++) {
    if (k % every === 0) pts.push({ at: k, state: hashState(st), tsg: hashTsg(st), frame: hashFrame(app) });
    if (k < frames) app.tick(FRAME_US);
  }
  journal[key] = pts;
}
async function realm(key: string, save: string, ticks: number, every: number) {
  const app = await openApp(new Uint8Array(readFileSync(`${HUMAN}/${save}`)), 'classic');
  const st = app.game!.state, pts: Point[] = [];
  app.game!.runner.send({ type: 'speedKey', value: 100 }); app.tick(0); // число: шкала 100
  const d0 = st.save.game.realm.day;
  for (let k = 0; k <= ticks; k++) {
    if (k % every === 0) pts.push({ at: k, state: hashState(st), tsg: hashTsg(st), frame: hashFrame(app) });
    if (k < ticks) app.tick(RAF_US);
  }
  console.log(`  ${key}: суток ${st.save.game.realm.day - d0}, экран ${app.shell.screen}`);
  journal[key] = pts;
}
async function initRun(key: string) {
  const state = newGame(await files.read(INIT_PATH));
  const params = await loadParams({ files, async work() { return null; } });
  const world = labWorld(files, state); await world.ready;
  const runner = createRunner(state, resolveModules(PLAY_MODULES, REGISTRY), params, undefined, world);
  const pts: Point[] = [];
  runner.send({ type: 'resume' });
  for (let d = 0; d <= 60; d++) { // число: суток
    if (d % 10 === 0) pts.push({ at: d, state: hashState(state), tsg: hashTsg(state) });
    if (d < 60) runner.stepBy(state.save.game.realm.msPerDay * 1000);
  }
  await world.prepare(25);
  runner.send({ type: 'enterProvince', province: 25 }); runner.stepBy(0);
  for (let k = 0; k <= 300; k++) {
    if (k % 50 === 0) pts.push({ at: 1000 + k, state: hashState(state), tsg: hashTsg(state) });
    if (k < 300) runner.stepBy(FRAME_US);
  }
  journal[key] = pts;
}

const t0 = performance.now();
if (want('battle16') || want('battle16w')) {
  const sc = await buildScene('save02.tsg', 16, 100, 400, false);
  const bytes = saveGame(sc.state);
  journal.scene = [{ at: 0, state: hashState(sc.state), tsg: sha(bytes) }];
  if (want('battle16')) await province('battle16', bytes, 16, 'classic', 700, 50);
  if (want('battle16w')) await province('battle16w', bytes, 16, 'web', 300, 50);
}
if (want('calm16')) await province('calm16', new Uint8Array(readFileSync(`${HUMAN}/save02.tsg`)), 16, 'classic', 300, 50);
if (want('realm02')) await realm('realm02', 'save02.tsg', 120, 20);
if (want('realm07')) await realm('realm07', 'save07.tsg', 120, 20);
if (want('init')) await initRun('init');
const out = `${WORK}/golden-${TAG}.json`;
writeFileSync(out, JSON.stringify(journal, null, 1));
console.log(`журнал → ${out} (${((performance.now() - t0) / 1000).toFixed(0)} с)`);
if (CMP) {
  const ref = JSON.parse(readFileSync(`${WORK}/golden-${CMP}.json`, 'utf8')) as Record<string, Point[]>;
  let bad = 0;
  for (const [k, pts] of Object.entries(journal)) {
    const r = ref[k];
    if (!r) { console.log(`  ${k}: нет в ${CMP}`); continue; }
    const diff = pts.find((p, i) => JSON.stringify(p) !== JSON.stringify(r[i]));
    if (diff) { bad++; console.log(`  ${k}: РАСХОДИТСЯ с ${CMP} в точке ${diff.at}: ${JSON.stringify(diff)} vs ${JSON.stringify(r.find(x => x.at === diff.at))}`); }
    else console.log(`  ${k}: совпадает с ${CMP} (${pts.length} точек)`);
  }
  console.log(bad ? `РАСХОЖДЕНИЙ: ${bad}` : 'всё совпадает');
  process.exitCode = bad ? 1 : 0;
}
void existsSync;
