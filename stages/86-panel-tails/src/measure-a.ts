// Этап 86, часть А: замер в Node — время такта и кадра (render) провинции человека с открытым Province Info и без него,
// «до» (провинция идёт под окном — AppSession.infoStill подменён на false) и «после» (правка: провинция стоит).
// Путь — как у человека: сохранение → Load → слот 1 → правый щелчок по городу провинции на карте → 24 кадра → i.
//   cd port && node ../stages/86-panel-tails/src/measure-a.ts [save01 16 classic|web] …
// Итог — JSON в work/86-panel-tails/measure-a-<save>-p<prov>-<mode>.json (в git — таблица в out/research-a.md).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { AppSession } from '../../../port/src/app/session.ts';
import type { ModeId } from '../../../port/src/app/web-mode.ts';
import { diskFiles } from '../../../port/src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../../../port/src/registry.ts';
import { INFO_HOTKEY, INFO_PANEL } from '../../../port/src/view/panels/index.ts';
import { panelRegions } from '../../../port/src/view/panels/panel.ts';

const MAIN = join(homedir(), 'workspace/theocracy');
const OUT = join(MAIN, 'work/86-panel-tails');
const [SAVE = 'save01', PROV = '16', MODE = 'classic'] = process.argv.slice(2);
const TICK_US = 16_667, N = 180; // число: такт 60 Гц, 3 с замера
const W_WEB = 1920; // число: окно веб-режима (как замер этапа 83)
const files = diskFiles();
type Pt = { x: number; y: number };

const ev = (app: AppSession, e: Parameters<AppSession['input']>[0]) => { app.input(e); app.tick(0); };
const click = (app: AppSession, p: Pt, button = 0) => { ev(app, { kind: 'move', ...p }); ev(app, { kind: 'down', ...p, button }); ev(app, { kind: 'up', ...p, button }); };
const pframes = (app: AppSession) => { const sc = app.game!.state.screen; return sc.kind === 'province' ? sc.frames : -1; };

const proto = AppSession.prototype as unknown as { infoStill: () => boolean };
const ORIG_STILL = proto.infoStill; // правка этапа 86; «до» — подмена на () => false (провинция идёт под окном)
async function enter(still: boolean): Promise<AppSession> {
  proto.infoStill = still ? ORIG_STILL : () => false;
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, undefined, undefined, { mode: MODE as ModeId });
  await app.importSave(new Uint8Array(readFileSync(join(MAIN, 'work/human-saves', `${SAVE}.tsg`))), 0);
  click(app, { x: 43, y: 291 }); await app.settled(); app.tick(0); // Load
  click(app, { x: 400, y: 156 }); await app.settled(); app.tick(0); // слот 1
  const r = app.game!.state.save.game.realm, c = r.crosses.items[r.provinces.items[+PROV]!.town]!;
  for (const dy of [20, 10, 30, 0, 40]) { // число: под крестом города (как e2e fb83); мимо (рядом соседняя метка) — ниже/выше
    click(app, { x: c.fields[0]!, y: c.fields[1]! + dy }, 2); await app.settled(); app.tick(0);
    if (app.shell.screen === 'game') break;
  }
  if (app.shell.screen !== 'game') throw new Error(`не вошли в провинцию: экран ${app.shell.screen}, окно Realm ${JSON.stringify(Object.keys(app.shell.realmPanels ?? {}).filter(k => (app.shell.realmPanels as Record<string, unknown>)[k]))}, миссия ${!!app.missionWins.modal}, крест ${c.fields[0]},${c.fields[1]}`);
  if (MODE === 'web') app.resize(W_WEB);
  for (let k = 0; k < 40; k++) { app.tick(TICK_US); await app.settled(); } // число: ~3 кадра провинции, догрузка файлов
  return app;
}

/** N тактов по 60 Гц, как цикл main.ts: такт, кадр — только если сменилась версия. */
function run(app: AppSession) {
  let tickMs = 0, renderMs = 0, renders = 0, ver = app.frameVersion();
  const f0 = pframes(app), w0 = app.windowFrames;
  for (let i = 0; i < N; i++) {
    const t0 = performance.now(); app.tick(TICK_US); const t1 = performance.now();
    tickMs += t1 - t0;
    const v = app.frameVersion();
    if (v !== ver) { ver = v; const t2 = performance.now(); app.render(); renderMs += performance.now() - t2; renders++; }
  }
  const r2 = (x: number) => Math.round(x * 100) / 100;
  return { tickMs: r2(tickMs / N), renderMs: renders ? r2(renderMs / renders) : 0, renders, frameMs: r2((tickMs + renderMs) / N), provFrames: pframes(app) - f0, windowFrames: app.windowFrames - w0 };
}

/** Отклик окна: наведение на кнопку Limit и щелчок (Storage Limit открывается) — ввод + такт + кадр, мс; затем закрыть. */
function response(app: AppSession) {
  const reg = panelRegions(INFO_PANEL, app.panelCtx()!).find(r => r.id === 'info-limit')!.rect;
  const p = { x: reg.x + (reg.w >> 1) + ((app.frameWidth() - 800) >> 1), y: reg.y + (reg.h >> 1) }, out: number[] = []; // число: картинка 800 по центру широкого кадра
  for (let k = 0; k < 5; k++) { // число: повторов
    const t0 = performance.now();
    app.input({ kind: 'move', ...p }); app.tick(TICK_US); app.input({ kind: 'down', ...p, button: 0 }); app.tick(TICK_US); app.input({ kind: 'up', ...p, button: 0 });
    app.tick(TICK_US); app.frameVersion(); app.render(); // три такта (наведение, нажатие, отпускание) и кадр
    out.push(performance.now() - t0);
    if (!app.shell.prov?.panels?.storage) throw new Error('Storage Limit не открылся');
    ev(app, { kind: 'key', code: 1, qualifier: 0 }); // число: eKeyCode Escape — закрыть Storage Limit
    for (let i = 0; i < 10; i++) app.tick(TICK_US); // число: тактов покоя
  }
  out.sort((a, b) => a - b);
  return { medianMs: Math.round(out[2]! * 100) / 100, minMs: Math.round(out[0]! * 100) / 100, maxMs: Math.round(out[4]! * 100) / 100 };
}

const result: Record<string, unknown> = { save: SAVE, prov: +PROV, mode: MODE, width: MODE === 'web' ? W_WEB : 800, tickUs: TICK_US, ticks: N, date: new Date().toISOString() };
for (const [name, still] of [['before', false], ['after', true]] as const) {
  const app = await enter(still);
  run(app); // прогрев
  const province = run(app);
  ev(app, { kind: 'key', code: INFO_HOTKEY, qualifier: 0 });
  if (!app.shell.prov?.panels?.info) throw new Error('Province Info не открылся');
  run(app); // прогрев
  const info = run(app);
  const resp = response(app);
  result[name] = { province, info, response: resp, men: app.game!.state.save.game.realm.provinces.items[+PROV]!.men.reduce((n, t) => n + (t?.singles.length ?? 0), 0) };
  console.log(name, JSON.stringify(result[name]));
}
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, `measure-a-${SAVE}-p${PROV}-${MODE}.json`), JSON.stringify(result, null, 1));
