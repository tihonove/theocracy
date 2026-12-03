// Этап 53, критерий 7: симуляция от ширины кадра не зависит. Одна партия Prophecy с одним и тем же вводом, заданным в
// точках мира (экранная точка = точка мира − камера + окно карты): рамка выделения, приказ правой кнопкой, постройка из
// панели, смена вида, прокрутка стрелками, выход в Realm — при W = 800 (классика), 1066 и 1422 (веб) и со сменой W посреди
// провинции. Состояния ядра равны без полей камеры провинции: CAMERA_FIELDS (tests/smooth-camera-sim.test.ts) — Province.viewX,
// viewY, enterView, panelToggle. Ядро читает камеру только при выходе из провинции (leaveProvince.camera → эти четыре поля,
// core/step.ts, «этап 30: камера — в провинции»); grep-доказательство — тест ниже. Сохранение из широкой партии грузится в
// классике.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AppSession, slotPath } from '../src/app/session.ts';
import { regionsOf, type ShellHit } from '../src/app/shell.ts';
import { camWindow } from '../src/app/province-input.ts';
import { centerShift } from '../src/app/web-mode.ts';
import { loadGame, type Command, type GameState } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { newGame, OWN_PROVINCE_AT } from './lib/port-saves.ts';

const files = diskFiles();
type Pt = { x: number; y: number };
const RIGHT = 2, ESC = 1, F1 = 0x26, F2 = 0x27, KEY_B = 0xd, ARROW_RIGHT = 0x33, ARROW_DOWN = 0x34; // число: правая кнопка; eKeyCode
const jitter = (i: number) => 16667 + ((i * 7919) % 2001) - 1000; // число: кадр 60 Гц ±1 мс (как smooth-camera-sim)
/** Поля камеры провинции — исключены из сравнения (вид; тот же список, что CAMERA_FIELDS tests/smooth-camera-sim.test.ts). */
const CAMERA_FIELDS = ['viewX', 'viewY', 'enterView', 'panelToggle'] as const;
const simJson = (s: GameState) => JSON.stringify(s, (k, v: unknown) => (CAMERA_FIELDS as readonly string[]).includes(k) ? undefined : v);
const center = (r: { x: number; y: number; w: number; h: number }): Pt => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
const hit = (app: AppSession): ShellHit => (app as unknown as { hit(): ShellHit }).hit();

/** Точка мира → точка кадра (окно карты провинции, текущая камера). */
function screenOf(app: AppSession, w: Pt): Pt {
  const c = app.shell.prov!, win = camWindow(c);
  return { x: w.x - c.view.x + win.x, y: w.y - c.view.y + win.y };
}
function press(app: AppSession, p: Pt, button = 0): void {
  app.input({ kind: 'move', ...p }); app.tick(0); app.input({ kind: 'down', ...p, button }); app.tick(0); app.input({ kind: 'up', ...p, button }); app.tick(0);
}
/** Рамка выделения между точками мира. */
function band(app: AppSession, wa: Pt, wb: Pt): void {
  const a = screenOf(app, wa), b = screenOf(app, wb);
  app.input({ kind: 'move', ...a }); app.input({ kind: 'down', ...a, button: 0 }); app.input({ kind: 'move', ...b }); app.input({ kind: 'up', ...b, button: 0 });
}
const key = (app: AppSession, code: number) => app.input({ kind: 'key', code, qualifier: 0 });
/** Мышь — посреди кадра (не у края: прокрутка краем только там, где задана). */
const park = (app: AppSession) => app.input({ kind: 'move', x: app.frameWidth() >> 1, y: 300 }); // число: середина

/** Realm → Save → слот 1 → Ok (кнопки картинки 800×600 — со сдвигом к центру кадра). Байты слота. */
async function saveFrom(app: AppSession): Promise<Uint8Array> {
  const cx = centerShift(app.frameWidth());
  const at = (r: { x: number; y: number; w: number; h: number }) => { const c = center(r); press(app, { x: c.x + cx, y: c.y }); };
  at(app.lay.realm.find(b => b.id === 'save')!.rect); await app.settled(); app.tick(0);
  at(app.lay.saveLoad.slots[1]!);
  at(app.lay.saveLoad.nameOk); await app.settled(); app.tick(0);
  const b = await app.saves.get(slotPath(1));
  if (!b) throw new Error('слот 1 пуст');
  return b;
}
/** Классика: Load слота 0 с байтами → Realm. */
async function loadClassic(bytes: Uint8Array): Promise<AppSession> {
  const saves = memoryStore();
  await saves.putMany([[slotPath(0), bytes]]);
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, saves, undefined, { mode: 'classic' });
  press(app, center(app.lay.menu.buttons.find(b => b.id === 'load')!.rect)); await app.settled();
  press(app, center(app.lay.saveLoad.slots[0]!)); await app.settled(); app.tick(0);
  expect(app.shell.screen).toBe('realm');
  return app;
}

interface Run { app: AppSession; cmds: Command[]; views: Pt[] }
/** Партия: провинция 25, 500 тактов (рамка и приказ, постройка, отмена правой, приказ в храм, дальний и ближний вид,
 *  стрелки), выход в Realm. `widths` — W до входа (800 — классика) и смены W по тактам. */
async function play(widths: number[], at: number[] = []): Promise<Run> {
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, undefined, undefined, { mode: widths[0] === 800 && !at.length ? 'classic' : 'web' });
  await newGame(app);
  const v00 = app.shell.prov!.view;
  const site = { x: v00.x + 320, y: v00.y + 470 }; // число: точка постройки — (320, 500) кадра классики при входе (место свободно — подбор)
  app.resize(widths[0]!);
  park(app);
  const p = app.game!.state.save.game.realm.provinces.items[25]!; // число: провинция 25
  // люди — в точках мира (камера входа одна во всех прогонах до resize: центр окна сохранён)
  const men = [...p.men[0]!.groups.flatMap(g => [g.leader, ...g.members]), ...p.men[0]!.singles]
    .map(m => ({ m, x: m.x * 32 - (m.y & 1 ? 16 : 0) + 16, y: m.y * 10 })) // число: клетка людей 32×20
    .filter(x => x.m.building === 0 && x.m.cur[0] > 0);
  const v0 = app.shell.prov!.view, win0 = camWindow(app.shell.prov!);
  const mid = { x: v0.x + (win0.w >> 1), y: v0.y + (win0.h >> 1) }; // точка мира в середине окна — одна во всех прогонах
  const near = men.filter(x => Math.abs(x.x - mid.x) < 250 && Math.abs(x.y - mid.y) < 150) // число: окно 800 вокруг середины
    .sort((a, b) => a.m.index - b.m.index);
  const t = near[0]!;
  const views: Pt[] = [];
  for (let i = 0; i < 500; i++) { // число: такты
    const k = at.indexOf(i);
    if (k >= 0) { app.resize(widths[k + 1]!); park(app); }
    if (i === 5) { // рамка вокруг первого человека (± 40 пикс. мира) и приказ правой кнопкой на 4 клетки левее
      band(app, { x: t.x - 40, y: t.y - 40 }, { x: t.x + 40, y: t.y + 20 }); // число: рамка
      press(app, screenOf(app, { x: t.x - 128, y: t.y }), RIGHT); park(app); // число: 4 клетки
    }
    if (i === 40) key(app, KEY_B); // число: такт; панель построек
    if (i === 60) { // первая постройка панели — в точку мира site
      const r = regionsOf(app.shell, app.lay, hit(app)).find(x => /^build-\d+$/.test(x.id));
      if (r) { press(app, center(r.rect));  press(app, screenOf(app, site)); }
      park(app);
    }
    if (i === 70) { press(app, screenOf(app, site), RIGHT); park(app); } // число: такт; правая — постройку из руки
    if (i === 80) { press(app, screenOf(app, mid), RIGHT); park(app); } // число: такт; второй приказ — в середину окна входа (храм: manToBuilding)
    if (i === 100) key(app, F2); // число: дальний вид
    if (i === 160) key(app, F1); // число: ближний
    if (i === 330) { key(app, ARROW_RIGHT); key(app, ARROW_DOWN); } // число: прокрутка
    if (i === 390) { app.input({ kind: 'keyup', code: ARROW_RIGHT }); app.input({ kind: 'keyup', code: ARROW_DOWN }); } // число: то же
    if (i === 480) { views.push({ ...app.shell.prov!.view }); key(app, ESC); } // число: выход в Realm
    app.tick(jitter(i));
  }
  await app.settled(); app.tick(0);
  const cmds = app.log.filter(a => a.type === 'command').map(a => (a as { command: Command }).command);
  return { app, cmds, views };
}

describe('критерий 7: ширина кадра не меняет симуляцию', () => {
  it('W 800 (классика) = 1066 = 1422 = 1066→1422→800 посреди провинции (без полей камеры); сохранение широкой грузится в классике', { timeout: 600_000 }, async () => {
    const cls = await play([800]); // число: кадр оригинала
    const types = cls.cmds.map(c => c.type);
    for (const t of ['manSelect', 'manMove', 'build', 'manToBuilding']) expect(types, t).toContain(t);
    expect(types.indexOf('manToBuilding')).toBeGreaterThan(types.indexOf('build')); // второй приказ — после постройки
    expect(cls.app.shell.screen).toBe('realm');
    const s = simJson(cls.app.game!.state);
    const runs = [await play([1066]), await play([1422]), await play([1066, 1422, 800], [120, 330])]; // число: W; такты смены
    for (const r of runs) {
      expect(r.cmds.map(c => JSON.stringify(c))).toEqual(cls.cmds.map(c => JSON.stringify(c)));
      expect(simJson(r.app.game!.state)).toBe(s);
    }
    // камера при выходе — разная (вид), а поля камеры — единственное, чем состояния отличаются
    expect(runs[1]!.views[0]).not.toEqual(cls.views[0]);
    const pv = (r: Run) => r.app.game!.state.save.game.realm.provinces.items[25]!; // число: провинция 25
    expect(pv(runs[1]!).viewX).toBe(runs[1]!.views[0]!.x);
    // сохранение из широкой (W 1422) и из классики: Realm → Save (кнопки — со сдвигом картинки по центру) → классика Load
    const bw = await saveFrom(runs[1]!.app), bc = await saveFrom(cls.app);
    expect(simJson(loadGame(bw))).toBe(simJson(loadGame(bc)));
    const lw = await loadClassic(bw), lc = await loadClassic(bc);
    expect(simJson(lw.game!.state)).toBe(simJson(lc.game!.state));
    press(lw, OWN_PROVINCE_AT, RIGHT); await lw.settled(); lw.tick(0);
    expect(lw.shell.prov).toBeDefined();
    for (let i = 0; i < 30; i++) lw.tick(16667); // число: полсекунды
    expect(lw.game!.state.screen.kind).toBe('province');
  });

  it('ядро читает камеру провинции только при выходе (leaveProvince.camera → viewX/viewY/enterView/panelToggle)', () => {
    // grep по симуляции: поля камеры пишутся только в core/step.ts (выход) и читаются только оболочкой (вход, вид)
    const root = join(__dirname, '../src');
    const sim = ['core', 'economy', 'combat', 'magic', 'realm', 'ai', 'missions'];
    const hits: string[] = [];
    const walk = (d: string) => {
      for (const e of readdirSync(d, { withFileTypes: true })) {
        const p = join(d, e.name);
        if (e.isDirectory()) walk(p);
        else if (p.endsWith('.ts')) readFileSync(p, 'utf8').split('\n').forEach((l, i) => {
          if (/\.(viewX|viewY|enterView|panelToggle)\b|\bcamera\b/.test(l) && !/^\s*(\/\/|\/?\*)/.test(l)) hits.push(`${p.slice(root.length + 1)}:${i + 1}`);
        });
      }
    };
    for (const m of sim) walk(join(root, m));
    // каждое упоминание — запись при выходе (step), тип команды (command), разбор/запись .tsg (codec); правил на них нет
    expect(hits.map(h => h.replace(/:\d+$/, '')).filter((h, i, a) => a.indexOf(h) === i).sort()).toEqual(['core/command.ts', 'core/save/codec.ts', 'core/step.ts']);
  });
});
