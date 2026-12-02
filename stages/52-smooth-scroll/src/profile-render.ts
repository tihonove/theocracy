// Этап 52, кусок 1: профиль кадра при прокрутке провинции — без браузера (Node), та же AppSession, что у /play.html.
// Повтор (из port/):
//   node --import ../stages/52-smooth-scroll/src/loaders-alias.mjs ../stages/52-smooth-scroll/src/profile-render.ts [метка]
// Метка — приставка файла сводки (по умолчанию before): stages/52-smooth-scroll/out/node-profile-<метка>.json.
// Что делает: состояние (p25 — Prophecy → Ok; иначе состояние каталога → слот → Load → Realm → правый щелчок по 25) →
// камера в (0, 0) → 180 тактов по 16 667 мкс (кадр 60 Гц), как цикл main.ts: tick → frameVersion → (сменилась) render →
// frameToRgba. Сценарии: ближний/дальний вид × стрелки (вправо+вниз) / курсор в углу (799, 599).
// 1) время частей вызова (performance.now): tick, frameVersion, render, frameToRgba;
// 2) отдельный проход под профилировщиком V8 (node:inspector, шаг 100 мкс): включительное время функций отрисовки —
//    доли от render (профилировщик сам замедляет — абсолютные мс берём из прохода 1, доли — из 2).
// Поведение порта не меняет: только вызовы AppSession, как у main.ts, и прямая установка камеры перед сценарием.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { Session as Inspector } from 'node:inspector/promises';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { AppSession, slotPath } from '../../../port/src/app/session.ts';
import { provInputIdle } from '../../../port/src/app/province-input.ts';
import { saveGame } from '../../../port/src/core/index.ts';
import { buildCatalog } from '../../../port/src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../../../port/src/lab/node/work-plugin.ts';
import { diskFiles } from '../../../port/src/platform/node/disk.ts';
import { memoryStore } from '../../../port/src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../../../port/src/registry.ts';
import { frameToRgba } from '../../../port/src/view/index.ts';

const files = diskFiles();
const DT = 16667; // число: кадр 60 Гц, мкс
const TICKS = 180; // число: 3 с по 60 Гц
const ESC = 1, ENTER = 0x48, F2 = 0x27, RIGHT = 0x33, DOWN = 0x34; // число: eKeyCode (KeyTableConvert)
const OWN_25 = { x: 421, y: 352 }; // число: провинция 25 на карте Realm (сценарий play этапа 0)
const STATES = ['p25', 'built/t40-team-lonely', 'built/panels-bld-work'];
const TAG = process.argv[2] ?? 'before';
// режим сессии (кусок 3): PROFILE_MODE=web — плавная камера, кадр каждый такт; по умолчанию — классический (как замер «до»)
const MODE = (process.env.PROFILE_MODE ?? 'classic') as 'web' | 'classic';
const OUT = fileURLToPath(new URL(`../out/node-profile-${TAG}.json`, import.meta.url));

type Pt = { x: number; y: number };
const center = (r: { x: number; y: number; w: number; h: number }): Pt => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
function click(app: AppSession, p: Pt, button = 0): void {
  app.input({ kind: 'move', ...p }); app.tick(0);
  app.input({ kind: 'down', ...p, button, qualifier: 0 }); app.tick(0);
  app.input({ kind: 'up', ...p, button, qualifier: 0 }); app.tick(0);
}
const key = (app: AppSession, code: number) => { app.input({ kind: 'key', code, qualifier: 0 }); app.tick(0); app.input({ kind: 'keyup', code }); app.tick(0); };

async function open(id: string): Promise<AppSession> {
  if (id === 'p25') {
    const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, undefined, undefined, { mode: MODE });
    click(app, center(app.lay.menu.buttons.find(b => b.id === 'single')!.rect));
    key(app, ENTER); await app.settled(); app.tick(0);
    return app;
  }
  const src = { files, async work(f: Parameters<typeof workFileStatus>[0]) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null };
  const st = await buildCatalog(readOracleDescs()).find(e => e.id === id)!.load(src as never);
  const saves = memoryStore();
  await saves.putMany([[slotPath(0), saveGame(st)]]);
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, saves, undefined, { mode: MODE });
  click(app, center(app.lay.menu.buttons.find(b => b.id === 'load')!.rect)); await app.settled();
  click(app, center(app.lay.saveLoad.slots[0])); await app.settled(); app.tick(0);
  if (app.shell.screen !== 'realm') throw new Error(`${id}: после Load экран ${app.shell.screen}`);
  click(app, OWN_25, 2); await app.settled(); app.tick(0);
  if (app.shell.screen !== 'game') throw new Error(`${id}: после входа экран ${app.shell.screen}`);
  return app;
}

interface Run { tick: number[]; ver: number[]; render: number[]; rgba: number[]; total: number[]; cam: Pt[]; renders: number }
function scenario(app: AppSession, kind: 'arrows' | 'edge'): Run {
  const p = app.shell.prov!;
  app.shell = { ...app.shell, prov: { ...p, view: { x: 0, y: 0 }, input: provInputIdle() } };
  const ptr = kind === 'edge' ? { x: 799, y: 599 } : { x: 400, y: 300 }; // число: угол экрана / середина
  app.input({ kind: 'move', ...ptr });
  if (kind === 'arrows') { app.input({ kind: 'key', code: RIGHT, qualifier: 0 }); app.input({ kind: 'key', code: DOWN, qualifier: 0 }); }
  const out: Run = { tick: [], ver: [], render: [], rgba: [], total: [], cam: [], renders: 0 };
  let shown = -1;
  const rgba = new Uint8ClampedArray(800 * 600 * 4); // число: кадр 800×600 RGBA
  for (let i = 0; i < TICKS; i++) {
    const t0 = performance.now();
    app.tick(DT);
    const t1 = performance.now();
    const v = app.frameVersion();
    const t2 = performance.now();
    let t3 = t2, t4 = t2;
    if (v !== shown) { shown = v; const f = app.render(); t3 = performance.now(); frameToRgba(f, rgba); t4 = performance.now(); out.renders++; }
    out.tick.push(t1 - t0); out.ver.push(t2 - t1); out.render.push(t3 - t2); out.rgba.push(t4 - t3); out.total.push(t4 - t0);
    out.cam.push({ ...app.shell.prov!.view });
  }
  if (kind === 'arrows') { app.input({ kind: 'keyup', code: RIGHT }); app.input({ kind: 'keyup', code: DOWN }); }
  app.input({ kind: 'move', x: 400, y: 300 });
  for (let i = 0; i < 30; i++) app.tick(DT); // число: затухание скорости
  return out;
}

const q = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))] : NaN; };
const r2 = (x: number) => Math.round(x * 100) / 100;
const nz = (a: number[]) => a.filter(x => x > 0);
function summary(r: Run) {
  const all = r.cam.slice(1).map((c, i) => ({ x: c.x - r.cam[i].x, y: c.y - r.cam[i].y }));
  // первый ненулевой шаг — камера из (0, 0) в границы вида (BoundCoord), не прокрутка: выкинуть
  const first = all.findIndex(s => s.x || s.y), steps = all.filter((_, i) => i !== first);
  const moving = r.render.map((x, i) => x > 0 ? i : -1).filter(i => i >= 0);
  return {
    ticks: r.tick.length, renders: r.renders,
    totalMs: { median: r2(q(r.total, 0.5)), p95: r2(q(r.total, 0.95)), max: r2(Math.max(...r.total)) },
    renderMs: { median: r2(q(nz(r.render), 0.5)), p95: r2(q(nz(r.render), 0.95)), mean: r2(nz(r.render).reduce((a, b) => a + b, 0) / Math.max(1, nz(r.render).length)) },
    rgbaMs: { median: r2(q(nz(r.rgba), 0.5)) },
    tickMs: { median: r2(q(r.tick, 0.5)), p95: r2(q(r.tick, 0.95)), max: r2(Math.max(...r.tick)) },
    tickOnRenderMs: { median: r2(q(moving.map(i => r.tick[i]), 0.5)) },
    frameVersionMs: { median: r2(q(r.ver, 0.5)), p95: r2(q(r.ver, 0.95)) },
    zeroSteps: steps.filter(s => !s.x && !s.y).length, steps: steps.length,
    stepHist: Object.fromEntries([...steps.reduce((m, s) => m.set(`${s.x},${s.y}`, (m.get(`${s.x},${s.y}`) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1])),
    clamp: all[first], camEnd: r.cam.at(-1),
    // средняя скорость по осям, пикс./с — от первого шага прокрутки до последнего ненулевого (упор в границу не считаем)
    speed: (() => { const nzI = steps.map((s, i) => s.x || s.y ? i : -1).filter(i => i >= 0); if (nzI.length < 2) return null;
      const a = nzI[0], b = nzI.at(-1)!, sx = steps.slice(a, b + 1).reduce((t, s) => t + s.x, 0), sy = steps.slice(a, b + 1).reduce((t, s) => t + s.y, 0);
      const sec = (b - a + 1) * DT / 1e6; return { x: Math.round(sx / sec), y: Math.round(sy / sec), frames: b - a + 1 }; })(),
  };
}

// включительное время функций (мс) из профиля CDP
const WATCH = ['tick', 'tickFrame', 'frameVersion', 'frameKey', 'shellKey', 'render', 'renderShell', 'provinceScreen', 'paintProvinceScreen', 'paintProvince', 'paintTerrain', 'paintTerrainCached', 'copyOut', 'repaint', 'refreshChanged', 'paintCell', 'shift',
  'paintBuildings', 'paintBuildingAnims', 'paintMapAnims', 'paintPeople', 'paintPeopleFar', 'paintBirds', 'paintMissiles', 'screenVisibility',
  'computeVisibility', 'screenPeople', 'paintSide', 'paintSidePanel', 'paintCorners', 'paintTopBar', 'paintBottomBar', 'paintMsgBar',
  'paintProvincePointer', 'frameToRgba', 'stepBy', 'shellProvinceFrame', 'shellFrame', 'blit', 'blitLMask', 'walkCells', 'put', 'sceneMap', 'sceneLive'];
type Prof = { nodes: { id: number; callFrame: { functionName: string; url: string; lineNumber: number }; children?: number[] }[]; samples: number[]; timeDeltas: number[] };
function inclusive(p: Prof) {
  const parent = new Map<number, number>();
  for (const n of p.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
  const byId = new Map(p.nodes.map(n => [n.id, n]));
  const inc = new Map<string, number>(), self = new Map<string, number>();
  let total = 0;
  for (let i = 0; i < p.samples.length; i++) {
    const dt = (p.timeDeltas[i] ?? 0) / 1000;
    total += dt;
    const leaf = byId.get(p.samples[i])!;
    const lk = `${leaf.callFrame.functionName || '(anon)'} ${leaf.callFrame.url.replace(/^.*\/port\//, '')}:${leaf.callFrame.lineNumber + 1}`;
    self.set(lk, (self.get(lk) ?? 0) + dt);
    const seen = new Set<string>();
    for (let id: number | undefined = leaf.id; id !== undefined; id = parent.get(id)) {
      const fn = byId.get(id)!.callFrame.functionName;
      if (WATCH.includes(fn) && !seen.has(fn)) { seen.add(fn); inc.set(fn, (inc.get(fn) ?? 0) + dt); }
    }
  }
  return {
    totalMs: Math.round(total),
    inclusiveMs: Object.fromEntries(WATCH.filter(f => inc.has(f)).map(f => [f, Math.round(inc.get(f)!)])),
    selfTop: [...self].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, ms]) => ({ fn: k, ms: Math.round(ms) })),
  };
}

const result: Record<string, unknown> = { date: new Date().toISOString(), dtUs: DT, ticks: TICKS, mode: MODE, note: 'Node ' + process.version + ', loadavg до: ' + (await import('node:os')).loadavg().map(x => x.toFixed(2)).join(' ') };
const insp = new Inspector(); insp.connect();
await insp.post('Profiler.enable');
await insp.post('Profiler.setSamplingInterval', { interval: 100 });
for (const id of STATES) {
  let app: AppSession;
  try { app = await open(id); } catch (e) { console.log(String(e)); result[id] = { error: String(e) }; continue; }
  for (let i = 0; i < 60; i++) app.tick(DT); // число: разогрев — 1 с
  const p = app.game!.state.save.game.realm.provinces.items[app.shell.province!];
  const rec: Record<string, unknown> = { men: p.men.reduce((a, l) => a + (l ? l.singles.length + l.groups.reduce((b, g) => b + 1 + g.members.length, 0) : 0), 0), buildings: p.buildings.length, panel: app.shell.prov!.panel };
  for (const view of ['near', 'far'] as const) {
    if (view === 'far') { key(app, F2); for (let i = 0; i < 10; i++) app.tick(DT); }
    for (const kind of ['arrows', 'edge'] as const) {
      const runs = [0, 1, 2].map(() => summary(scenario(app, kind)));
      await insp.post('Profiler.start');
      scenario(app, kind);
      const { profile } = await insp.post('Profiler.stop') as { profile: Prof };
      rec[`${view}-${kind}`] = { runs, profile: inclusive(profile) };
      const s = runs[0];
      console.log(`${id} ${view}-${kind}: всего med ${s.totalMs.median} p95 ${s.totalMs.p95} max ${s.totalMs.max} | render med ${s.renderMs.median} p95 ${s.renderMs.p95} (×${s.renders}) | rgba ${s.rgbaMs.median} | tick(кадр) ${s.tickOnRenderMs.median} | ver ${s.frameVersionMs.median} | шаг0 ${s.zeroSteps}/${s.steps} ${JSON.stringify(s.stepHist).slice(0, 120)}`);
    }
  }
  result[id] = rec;
}
mkdirSync(fileURLToPath(new URL('../out/', import.meta.url)), { recursive: true });
writeFileSync(OUT, JSON.stringify(result, null, 1));
console.log('→', OUT);
process.exit(0);
