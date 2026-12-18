// Этап 72: замер в Node (без браузера) — страница игры целиком (AppSession: оболочка, такт ядра всеми модулями игры, кадр вида)
// на сцене из сохранения человека (scene.ts). Мс на кадр провинции: такт (app.tick на 83 333 мкс — ровно один кадр провинции
// cProvince::Do) и кадр вида (app.render), отдельно спокойная провинция и бой; разбивка такта по модулям (обёртки методов
// модулей партии). Realm: мс на такт кадра монитора (16 667 мкс) на шкалах 1 / сохранения / 100.
//   node --import ./stages/72-perf/src/alias.ts stages/72-perf/src/bench.ts [--frames 300] [--save save02.tsg] [--prov 16,19]
//     [--forces 0,100] [--modes classic,web] [--tag before] [--only prov|realm]
// Вывод: таблица в stdout, JSON — work/72-perf/bench-<tag>-<время>.json; сцены .tsg — work/72-perf/scene-*.tsg (для браузера).
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { loadGame } from '../../../port/src/core/state.ts';
import { menOf, saveGame, type GameState, type ModuleSet } from '../../../port/src/core/index.ts';
import { AppSession } from '../../../port/src/app/session.ts';
import { shellToProvince } from '../../../port/src/app/shell.ts';
import { PLAY_MODULES, REGISTRY } from '../../../port/src/registry.ts';
import { memoryStore } from '../../../port/src/platform/store.ts';
import { muteMusicPlayer } from '../../../port/src/sound/index.ts';
import { buildScene, census, files, HUMAN, WORK } from './scene.ts';

const arg = (k: string, d: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const FRAMES = Number(arg('frames', '300'));
const WARM = Number(arg('warm', '24')); // кадров прогрева (JIT) до замера
const SAVE = arg('save', 'save02.tsg');
const PROVS = arg('prov', '16,19').split(',').map(Number);
const FORCES = arg('forces', '0,100').split(',').map(Number); // 0 — спокойная провинция (сохранение как есть)
const MODES = arg('modes', 'classic,web').split(',') as ('classic' | 'web')[];
const TAG = arg('tag', 'before');
const ONLY = arg('only', '');
const WEB_W = Math.floor(600 * 1920 / 1080); // число: окно 1920×1080 → кадр W×600 (main.ts layout), web-mode fitWidth прижмёт к 1440
const FRAME_US = 83_333; // число: кадр провинции (core/time.ts PROVINCE_FRAME_US)
const RAF_US = 16_667; // число: кадр монитора 60 Гц
const LOAD = { x: 43, y: 291 }, SLOT1 = { x: 400, y: 156 }; // число: меню Load и слот 1 (как tests/feedback-37.test.ts)

mkdirSync(WORK, { recursive: true });
const now = () => performance.now();
const stats = (a: number[]) => {
  const s = [...a].sort((x, y) => x - y), q = (p: number) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
  return { n: s.length, mean: a.reduce((x, y) => x + y, 0) / Math.max(1, a.length), med: q(0.5), p95: q(0.95), max: s.at(-1) ?? 0 };
};
const f1 = (x: number) => x.toFixed(1);

/** Обёртки методов модулей: суммарное время за кадр по имени (ai.provinceFrame — внутри combat.provinceFrame). */
const WRAP: [keyof ModuleSet, string][] = [
  ['economy', 'provinceFrame'], ['combat', 'provinceFrame'], ['magic', 'provinceFrame'], ['combat', 'fogFrame'],
  ['missions', 'provinceFrame'], ['ai', 'provinceFrame'], ['sound', 'frame'], ['realm', 'day'], ['realm', 'unitsAdvance'],
  ['economy', 'provincesPass'], ['ai', 'think'], ['missions', 'day'], ['magic', 'provincesPass'],
];
function wrapModules(m: ModuleSet, acc: Record<string, number>): void {
  for (const [a, f] of WRAP) {
    const o = m[a] as unknown as Record<string, unknown>;
    const fn = o?.[f];
    if (typeof fn !== 'function' || (fn as { __w?: boolean }).__w) continue;
    const k = `${a}.${f}`;
    const w = function (this: unknown, ...xs: unknown[]) { const t = now(); try { return (fn as (...y: unknown[]) => unknown).apply(this, xs); } finally { acc[k] = (acc[k] ?? 0) + now() - t; } };
    (w as { __w?: boolean }).__w = true;
    o[f] = w;
  }
}

function click(app: AppSession, p: { x: number; y: number }) {
  app.input({ kind: 'move', ...p }); app.tick(0);
  app.input({ kind: 'down', ...p, button: 0 }); app.tick(0);
  app.input({ kind: 'up', ...p, button: 0 }); app.tick(0);
}
async function openApp(bytes: Uint8Array, mode: 'classic' | 'web'): Promise<AppSession> {
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, memoryStore(), muteMusicPlayer(), { mode });
  if (mode === 'web') app.resize(WEB_W);
  await app.importSave(bytes, 0);
  const dx = (app.frameWidth() - 800) / 2; // число: картинка 800 по центру широкого кадра (web-mode centerShift)
  click(app, { x: LOAD.x + dx, y: LOAD.y }); await app.settled(); app.tick(0);
  click(app, { x: SLOT1.x + dx, y: SLOT1.y }); await app.settled(); app.tick(0);
  if (app.shell.screen !== 'realm') throw new Error(`не Realm после загрузки: ${app.shell.screen}`);
  return app;
}
async function enter(app: AppSession, province: number): Promise<void> {
  // как правый щелчок по провинции на карте Realm (shell.ts: goto 'game' + действие enterProvince → AppSession.enterScreen)
  const a = app as unknown as { shell: AppSession['shell']; frames: number; enterScreen(p: number, send: boolean): void };
  a.shell = shellToProvince(a.shell, province, a.frames);
  a.enterScreen(province, true);
  await app.settled(); app.tick(0); await app.settled();
  if (app.shell.screen !== 'game' || app.shell.province !== province) throw new Error(`не вошли в ${province}: ${app.shell.screen}`);
}
const hashState = (s: GameState) => createHash('sha256').update(JSON.stringify(s)).digest('hex').slice(0, 16);
const hashFrame = (app: AppSession) => { const f = app.render(); return createHash('sha256').update(new Uint8Array(f.px.buffer, f.px.byteOffset, f.px.byteLength)).digest('hex').slice(0, 16); };

interface ProvRow { scene: string; mode: string; width: number; men: Record<number, number>; menAfter: Record<number, number>; tick: ReturnType<typeof stats>; render: ReturnType<typeof stats>; total: ReturnType<typeof stats>; parts: Record<string, number>; stateHash: string; frameHash: string }
const rows: ProvRow[] = [];
const realmRows: { scene: string; scale: number; msPerDay: number; tick: ReturnType<typeof stats>; render: ReturnType<typeof stats>; days: number; parts: Record<string, number> }[] = [];

async function sceneBytes(save: string, prov: number, force: number): Promise<{ bytes: Uint8Array; log: string[] }> {
  if (force === 0) return { bytes: new Uint8Array(readFileSync(`${HUMAN}/${save}`)), log: [`${save}: без врага (как сохранено)`] };
  const path = `${WORK}/scene-${save.replace('.tsg', '')}-p${prov}-f${force}.tsg`;
  // сцена до входа: отряд испанцев осадил провинцию (Realm), вход — в замере
  const sc = await buildScene(save, prov, force, 400, false);
  const bytes = saveGame(sc.state);
  writeFileSync(path, bytes);
  return { bytes, log: [...sc.log, `сцена → ${path}`] };
}

async function measureProvince(save: string, prov: number, force: number, mode: 'classic' | 'web'): Promise<void> {
  const { bytes, log } = await sceneBytes(save, prov, force);
  for (const l of log) console.log(`  ${l}`);
  const app = await openApp(bytes, mode);
  await enter(app, prov);
  const st = app.game!.state, parts: Record<string, number> = {};
  wrapModules(app.game!.runner.modules, parts);
  const men = census(st, prov);
  for (let k = 0; k < WARM; k++) { app.tick(FRAME_US); app.render(); }
  for (const k of Object.keys(parts)) parts[k] = 0;
  const tk: number[] = [], rd: number[] = [], tot: number[] = [];
  for (let k = 0; k < FRAMES; k++) {
    const t0 = now(); app.tick(FRAME_US); const t1 = now(); app.render(); const t2 = now();
    tk.push(t1 - t0); rd.push(t2 - t1); tot.push(t2 - t0);
  }
  for (const k of Object.keys(parts)) parts[k] /= FRAMES;
  const r: ProvRow = {
    scene: `${save} пр.${prov} ${force ? `испанцы ${force}` : 'спокойно'}`, mode, width: app.frameWidth(), men, menAfter: census(st, prov),
    tick: stats(tk), render: stats(rd), total: stats(tot), parts, stateHash: hashState(st), frameHash: hashFrame(app),
  };
  rows.push(r);
  console.log(`  ${r.scene} [${mode} ${r.width}]: люди ${JSON.stringify(men)} → ${JSON.stringify(r.menAfter)}; такт мед ${f1(r.tick.med)} p95 ${f1(r.tick.p95)} макс ${f1(r.tick.max)}; кадр вида мед ${f1(r.render.med)} p95 ${f1(r.render.p95)} макс ${f1(r.render.max)} мс; по модулям ${Object.entries(parts).filter(e => e[1] > 0.05).map(([k, v]) => `${k} ${f1(v)}`).join(', ')}`);
}

async function measureRealm(save: string): Promise<void> {
  for (const scale of [1, 12, 100]) { // число: шкала времени — 1 (init.dat, 1000 мс/сутки), 12 (сохранение человека: 83 мс/сутки), 100 (наибольшая)
    const app = await openApp(new Uint8Array(readFileSync(`${HUMAN}/${save}`)), 'classic');
    const st = app.game!.state, parts: Record<string, number> = {};
    wrapModules(app.game!.runner.modules, parts);
    app.game!.runner.send({ type: 'speedKey', value: scale }); app.tick(0);
    const n = Math.max(FRAMES, 120), tk: number[] = [], rd: number[] = [];
    const d0 = st.save.game.realm.day;
    for (let k = 0; k < n; k++) {
      const t0 = now(); app.tick(RAF_US); const t1 = now(); app.render(); const t2 = now();
      tk.push(t1 - t0); rd.push(t2 - t1);
      if (app.shell.screen !== 'realm') break;
    }
    for (const k of Object.keys(parts)) parts[k] /= tk.length;
    const row = { scene: `${save} Realm`, scale, msPerDay: st.save.game.realm.msPerDay, tick: stats(tk), render: stats(rd), days: st.save.game.realm.day - d0, parts };
    realmRows.push(row);
    console.log(`  Realm шкала ${scale} (${row.msPerDay} мс/сутки): ${tk.length} тактов по ${RAF_US} мкс, суток ${row.days}; такт мед ${f1(row.tick.med)} p95 ${f1(row.tick.p95)} макс ${f1(row.tick.max)}; кадр мед ${f1(row.render.med)} мс; по модулям/такт ${Object.entries(parts).filter(e => e[1] > 0.05).map(([k, v]) => `${k} ${f1(v)}`).join(', ')}`);
  }
}

console.log(`замер этапа 72 (${TAG}): ${SAVE}, провинции ${PROVS.join(',')}, кадров ${FRAMES} (прогрев ${WARM}), режимы ${MODES.join(',')}; load ${(await import('node:os')).loadavg().map(x => x.toFixed(2)).join(' ')}`);
if (ONLY !== 'prov') await measureRealm(SAVE);
if (ONLY !== 'realm') {
  for (const p of PROVS) for (const force of FORCES) for (const mode of MODES) await measureProvince(SAVE, p, force, mode);
}

console.log('\n| сцена | режим | ширина | людей (до → после) | такт мед / p95 / макс, мс | кадр вида мед / p95 / макс, мс | всего мед / p95, мс |');
console.log('|---|---|---|---|---|---|---|');
for (const r of rows) {
  const n = (o: Record<number, number>) => Object.entries(o).map(([t, k]) => `${t}:${k}`).join(' ');
  console.log(`| ${r.scene} | ${r.mode} | ${r.width} | ${n(r.men)} → ${n(r.menAfter)} | ${f1(r.tick.med)} / ${f1(r.tick.p95)} / ${f1(r.tick.max)} | ${f1(r.render.med)} / ${f1(r.render.p95)} / ${f1(r.render.max)} | ${f1(r.total.med)} / ${f1(r.total.p95)} |`);
}
if (realmRows.length) {
  console.log('\n| Realm | шкала | мс/сутки | суток за прогон | такт мед / p95 / макс, мс | кадр мед, мс |');
  console.log('|---|---|---|---|---|---|');
  for (const r of realmRows) console.log(`| ${r.scene} | ${r.scale} | ${r.msPerDay} | ${r.days} | ${f1(r.tick.med)} / ${f1(r.tick.p95)} / ${f1(r.tick.max)} | ${f1(r.render.med)} |`);
}
const out = `${WORK}/bench-${TAG}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
writeFileSync(out, JSON.stringify({ tag: TAG, save: SAVE, frames: FRAMES, warm: WARM, node: process.version, load: (await import('node:os')).loadavg(), rows, realmRows }, null, 1));
console.log(`\nJSON → ${out}`);
void existsSync; void menOf; void loadGame;
