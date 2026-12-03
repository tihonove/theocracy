// Этап 19: кадр рисуется только при изменении — версия кадра AppSession.frameVersion() (src/app/session.ts), main.ts зовёт
// render только при смене версии. Ошибка здесь — «застывший» экран, поэтому:
//   1) сторож эквивалентности: сценарии сессии с мелким dt (16 667 мкс с дрожанием); на каждом такте, если версия НЕ сменилась,
//      render() обязан дать те же пиксели, что прошлый показанный кадр;
//   2) тест на каждый источник изменения (список — stages/19-frame-pacing/out/frame-sources.md): сработал — версия выросла;
//      и обратные: в покое версия стоит, счётчики, которые тикают каждый вызов (курсор, таймер указателя, свиток), не дают
//      перерисовки чаще, чем меняется картинка.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { AppSession, slotPath } from '../src/app/session.ts';
import { shellToProvince } from '../src/app/shell.ts';
import { INFO_HOTKEY } from '../src/app/panels.ts';
import { loadGame, saveGame, defaultParams, type GameState } from '../src/core/index.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { INFO_PANEL, panelRegions, sidePanels, storagePanel } from '../src/view/panels/index.ts';
import { MISSION_WINDOW_STATES } from '../states/built/mission-windows.ts';
import { MISSION_STATES } from '../states/built/missions.ts';
import { gameFile } from './lib/data.ts';
import { click, key, newGame, OWN_PROVINCE_AT, toRealm } from './lib/port-saves.ts';
import { restSide } from './lib/side-rest.ts'; // этап 24: панель в покое (выезд — 12 кадров провинции)

const files = diskFiles();
const DT = 16667; // число: кадр монитора 60 Гц, мкс
const FRAME = 83333; // число: кадр провинции, мкс (PROVINCE_FRAME_US)
const RETURN = 0x48, ESC = 1, RIGHT = 2; // число: eKeyCode Return, Escape; правая кнопка мыши
const center = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
/** dt с дрожанием ±1 мс (детерминированно). */
const jitter = (i: number) => DT + ((i * 7919) % 2001) - 1000; // число: простое для разброса, ±1000 мкс
const frames = (app: AppSession) => (app.game?.state.screen.kind === 'province' ? app.game.state.screen.frames : -1);

/** Сторож: такт → версия; та же версия — render() даёт прошлый показанный кадр (как в main.ts, только render каждый раз). */
class Watch {
  shownVersion = -1;
  shown: Uint16Array | null = null;
  /** Смен версии (перерисовок main.ts) и проверок «та же версия — те же пиксели». */
  bumps = 0; same = 0; ticks = 0; i = 0;
  readonly app: AppSession;
  constructor(app: AppSession) { this.app = app; this.look(); }
  look(): boolean {
    const v = this.app.frameVersion(), px = this.app.render().px;
    if (v === this.shownVersion) {
      const eq = Buffer.from(px.buffer, px.byteOffset, px.byteLength).equals(Buffer.from(this.shown!.buffer));
      if (!eq) throw new Error(`версия ${v} не сменилась, а кадр другой (экран ${this.app.shell.screen}, такт ${this.ticks})`);
      this.same++;
      return false;
    }
    this.shownVersion = v; this.shown = Uint16Array.from(px); this.bumps++;
    return true;
  }
  tick(n = 1, dt?: number): void { for (let k = 0; k < n; k++) { this.app.tick(dt ?? jitter(this.i++)); this.ticks++; this.look(); } }
  input(e: Parameters<AppSession['input']>[0]): void { this.app.input(e); this.tick(); }
  move(x: number, y: number): void { this.input({ kind: 'move', x, y }); }
  click(p: { x: number; y: number }, button = 0): void {
    this.move(p.x, p.y); this.input({ kind: 'down', ...p, button, qualifier: 0 }); this.input({ kind: 'up', ...p, button, qualifier: 0 });
  }
  key(code: number): void { this.input({ kind: 'key', code, qualifier: 0 }); this.input({ kind: 'keyup', code }); }
  async settle(): Promise<void> { await this.app.settled(); this.tick(); }
}

/** Версия после n тактов dt без ввода: сколько раз выросла, на скольких тактах без кадра провинции. */
function idle(app: AppSession, n: number, dt = DT): { bumps: number; offFrame: number; provFrames: number } {
  let v = app.frameVersion(), bumps = 0, offFrame = 0, provFrames = 0;
  for (let i = 0; i < n; i++) {
    const f0 = frames(app);
    app.tick(dt);
    const f1 = frames(app), nv = app.frameVersion();
    if (f1 !== f0) provFrames++;
    if (nv !== v) { bumps++; if (f1 === f0) offFrame++; }
    v = nv;
  }
  return { bumps, offFrame, provFrames };
}

const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
};
async function loadedState(id: string): Promise<AppSession> {
  const st = await buildCatalog(readOracleDescs()).find(e => e.id === id)!.load(src);
  const saves = memoryStore();
  await saves.putMany([[slotPath(0), saveGame(st)]]);
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, saves);
  click(app, center(app.lay.menu.buttons.find(b => b.id === 'load')!.rect)); await app.settled();
  click(app, center(app.lay.saveLoad.slots[0])); await app.settled(); app.tick(0);
  return app;
}
const builtMission = (id: string): GameState => {
  const init = loadGame(gameFile('data/campaign/init.dat'));
  return [...MISSION_WINDOW_STATES, ...MISSION_STATES].find(x => x.id === id)!.build(init);
};

describe('сторож эквивалентности: та же версия — те же пиксели', () => {
  // этап 52: тот же сценарий и в веб-режиме (плавная камера: прокрутка у края и стрелкой — каждый такт)
  for (const mode of ['classic', 'web'] as const)
  it(`меню → Prophecy → заставка → провинция 25 (ход, прокрутка у края, выделение) → Realm (время идёт) → Save (строка имени) → меню → Load${mode === 'web' ? ' — веб-режим' : ''}`, { timeout: 300_000 }, async () => {
    const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, undefined, undefined, { mode });
    const w = new Watch(app);
    // меню: покой, движение по кнопкам (фокус), нажатие и удержание (анимация курсора)
    w.tick(30);
    for (let x = 0; x < 800; x += 37) w.move(x, (x * 3) % 600); // число: проход по экрану
    w.input({ kind: 'down', x: 700, y: 50, button: 0, qualifier: 0 }); w.tick(20); w.input({ kind: 'up', x: 700, y: 50, button: 0, qualifier: 0 }); w.tick(20);
    // Prophecy → заставка: свиток по dt, пауза, повтор
    w.click(center(app.lay.menu.buttons.find(b => b.id === 'single')!.rect));
    await w.settle();
    w.tick(200);
    w.click(center(app.lay.intro.buttons.find(b => b.id === 'pause')!.rect)); w.tick(30);
    w.click(center(app.lay.intro.buttons.find(b => b.id === 'replay')!.rect)); w.tick(30);
    // Ok → провинция 25: файлы грузятся (pending), потом кадры провинции
    w.key(RETURN);
    w.tick(3);
    await w.settle();
    expect(app.shell.prov).not.toBeNull();
    w.tick(120);
    // выделить своего, приказ идти, человек идёт
    const p = app.game!.state.save.game.realm.provinces.items[25];
    const c = app.shell.prov!;
    const man = [...p.men[0]!.groups.flatMap(g => [g.leader, ...g.members]), ...p.men[0]!.singles]
      .map(m => ({ m, sx: m.x * 32 - (m.y & 1 ? 16 : 0) + 16 - c.view.x, sy: m.y * 10 - c.view.y + 30 })) // число: клетка 32×20, как feedback-timing.spec.ts
      .find(x => x.m.building === 0 && x.m.cur[0] > 0 && x.sx > 150 && x.sx < 500 && x.sy > 150 && x.sy < 450)!;
    w.click({ x: man.sx, y: man.sy - 10 });
    w.click({ x: man.sx - 128, y: man.sy }, RIGHT); // число: 4 клетки левее
    w.tick(240);
    // рамка выделения (левая кнопка зажата, движение)
    w.input({ kind: 'down', x: 200, y: 200, button: 0, qualifier: 0 });
    for (let k = 0; k < 10; k++) w.move(200 + k * 8, 200 + k * 6); // число: тянуть рамку
    w.input({ kind: 'up', x: 280, y: 260, button: 0, qualifier: 0 });
    // прокрутка у края: указатель у правого края — камера едет на кадрах провинции
    w.move(799, 300); w.tick(60); w.move(400, 300); w.tick(10);
    // стрелка клавиатуры
    w.input({ kind: 'key', code: 0x33, qualifier: 0 }); w.tick(30); w.input({ kind: 'keyup', code: 0x33 }); w.tick(10); // число: eKeyCode «вправо»
    // боковая панель (пробел), Province Info (i), назад
    w.key(0x51); w.tick(20); w.key(INFO_HOTKEY); w.tick(20); w.key(INFO_HOTKEY); w.tick(10); // число: пробел
    // Escape → Realm; пуск времени (Pause), сутки идут
    w.key(ESC); await w.settle(); w.tick(5);
    expect(app.shell.screen).toBe('realm');
    w.click(center(app.lay.realm.find(b => b.id === 'pause')!.rect)); await w.settle();
    w.tick(240);
    w.click(center(app.lay.realm.find(b => b.id === 'pause')!.rect)); await w.settle(); w.tick(10);
    // Save → слот → строка имени: мигание курсора, ввод
    w.click(center(app.lay.realm.find(b => b.id === 'save')!.rect)); await w.settle();
    w.click(center(app.lay.saveLoad.slots[2]));
    w.tick(40);
    w.key(0x20); w.tick(5); // число: eKeyCode u
    w.click(center(app.lay.saveLoad.nameOk)); await w.settle(); w.tick(10);
    // Exit → окно → Yes → меню → Load → слот → Realm
    w.click(center(app.lay.realm.find(b => b.id === 'exit')!.rect)); w.tick(5);
    w.key(RETURN); await w.settle(); w.tick(5);
    expect(app.shell.screen).toBe('menu');
    w.click(center(app.lay.menu.buttons.find(b => b.id === 'load')!.rect)); await w.settle();
    w.click(center(app.lay.saveLoad.slots[2])); await w.settle(); w.tick(30);
    expect(app.shell.screen).toBe('realm');
    expect(w.same).toBeGreaterThan(w.bumps); // сторож действительно проверял: тактов без перерисовки больше, чем с ней
  });

  it('Storage Limit (автоповтор ▲), patrol (таймер указателя), окно выхода из меню', { timeout: 120_000 }, async () => {
    const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
    await newGame(app);
    const w = new Watch(app);
    w.tick(20);
    w.key(INFO_HOTKEY); w.tick(5);
    w.click(center(panelRegions(INFO_PANEL, app.panelCtx()!).find(r => r.id === 'info-limit')!.rect)); w.tick(5);
    const up = center(panelRegions(storagePanel(app.shell.prov!.panels!.storage!), app.panelCtx()!).find(g => g.id === 'sto-up-0')!.rect);
    w.move(up.x, up.y); w.input({ kind: 'down', ...up, button: 0, qualifier: 0 }); w.tick(60); w.input({ kind: 'up', ...up, button: 0, qualifier: 0 });
    w.key(0x1b); w.key(INFO_HOTKEY); w.tick(10); // число: p — Ok окна; i — закрыть Info
    // patrol
    w.key(0x51); restSide(app); // число: пробел — боковая панель (этап 24: сразу в покое — выезд не предмет теста)
    const sp = app.game!.state.save.game.realm.provinces.items[25].men[0]!.singles.find(m => m.caste === 1)!; // число: копейщик
    app.shell = { ...app.shell, prov: { ...app.shell.prov!, selectedMen: [sp.index] } };
    w.tick();
    w.click(center(panelRegions(sidePanels(defaultParams()).men, app.panelCtx()!).find(g => g.id === 'man-patrol')!.rect));
    w.move(300, 300); w.tick(90);
    expect(app.shell.provPointer).toBe('patrol');
    w.click({ x: 300, y: 300 }, RIGHT); w.tick(20);
    // Escape при чужих — окно выхода; в меню — Exit окно
    w.key(ESC); await w.settle(); w.tick(10);
    expect(w.same).toBeGreaterThan(0);
  });

  it('окно миссии (свиток, партия стоит) и GAME OVER (свиток, Pause)', { timeout: 120_000 }, async () => {
    for (const id of ['mw-m1-eve', 'defeat']) {
      const app = await AppSession.open(files, 'missions=original', REGISTRY);
      const st = id === 'defeat' ? (() => { const s = builtMission('missions-day1'); s.save.game.realm.provinces.items[25].owner = 7; return s; })() : builtMission(id); // число: 25 — нейтралам (AZTEC)
      app.startGame(saveGame(st)); await app.settled();
      app.shell = { ...app.shell, screen: 'realm' };
      app.game!.runner.send({ type: 'resume' });
      const w = new Watch(app);
      for (let k = 0; k < 400 && !app.missionWins.info && !app.gameOver; k++) { w.tick(1, FRAME); await app.settled(); }
      expect(!!(app.missionWins.info || app.gameOver), id).toBe(true);
      w.tick(150);
      w.key(0x36); w.tick(30); w.key(0x36); w.tick(30); // число: Pause свитка
      w.key(RETURN); await w.settle(); w.tick(30);
    }
  });

  it('бой: окно итогов боя (провинция стоит), Return — Realm', { timeout: 300_000 }, async () => {
    const app = await loadedState('built/fight-1v1');
    click(app, OWN_PROVINCE_AT, RIGHT); await app.settled(); app.tick(0);
    expect(app.shell.screen).toBe('game');
    const w = new Watch(app);
    for (let k = 0; k < 3000 && !app.shell.windows?.battleStat; k++) { app.tick(FRAME); if (k % 25 === 0) w.look(); } // число: предел кадров; сторож — через 25
    expect(app.shell.windows?.battleStat).toBeTruthy();
    w.tick(60);
    w.move(400, 300); w.tick(10);
    w.key(RETURN); await w.settle(); w.tick(30);
  });
});

describe('источники изменения кадра: сработал — версия выросла; в покое — стоит', () => {
  it('покой: меню без ввода — версия стоит (курсор не нажат, анимации нет)', async () => {
    const app = await AppSession.open(files);
    app.tick(0); app.frameVersion();
    expect(idle(app, 120).bumps).toBe(0);
  });

  it('курсор: движение мыши — версия растёт; анимация нажатия (cSprClick, кадр раз в 3 вызова) — по смене кадра, не каждый вызов', async () => {
    const app = await AppSession.open(files);
    app.tick(0);
    const v0 = app.frameVersion();
    app.input({ kind: 'move', x: 10, y: 10 }); app.tick(DT);
    expect(app.frameVersion()).toBe(v0 + 1);
    app.input({ kind: 'down', x: 700, y: 50, button: 0, qualifier: 0 }); app.tick(DT); app.frameVersion();
    const before = app.shell.cursor.frame;
    let changes = 0, prev = before;
    const r = (() => { let v = app.frameVersion(), b = 0; for (let i = 0; i < 60; i++) { app.tick(DT); const nv = app.frameVersion(); if (nv !== v) b++; v = nv; if (app.shell.cursor.frame !== prev) { changes++; prev = app.shell.cursor.frame; } } return b; })();
    expect(changes).toBeGreaterThan(0);
    expect(r).toBe(changes); // перерисовка — ровно на смене кадра курсора
    expect(idle(app, 30).bumps).toBe(0); // кадр дошёл до конца — стоит
  });

  it('любой ввод (клик, клавиша) — версия растёт', async () => {
    const app = await AppSession.open(files);
    app.tick(0);
    let v = app.frameVersion();
    app.input({ kind: 'key', code: 0x20, qualifier: 0 }); expect(app.frameVersion()).toBe(++v); // число: u — ничего не делает
    app.input({ kind: 'down', x: 5, y: 5, button: 0, qualifier: 0 }); expect(app.frameVersion()).toBe(++v);
  });

  it('свиток заставки (по dt): перерисовка — на каждом сдвиге строки и только на нём', async () => {
    const app = await AppSession.open(files);
    click(app, center(app.lay.menu.buttons.find(b => b.id === 'single')!.rect)); await app.settled(); app.tick(0);
    expect(app.shell.screen).toBe('intro');
    let v = app.frameVersion(), s = app.shell.scroll.scroll, bumps = 0, moves = 0;
    for (let i = 0; i < 180; i++) {
      app.tick(jitter(i));
      const nv = app.frameVersion();
      if (nv !== v) bumps++;
      if (app.shell.scroll.scroll !== s) moves++;
      v = nv; s = app.shell.scroll.scroll;
    }
    expect(moves).toBeGreaterThan(30); // 20 пикс/с × 3 с
    expect(bumps).toBe(moves);
    expect(bumps).toBeLessThan(180 / 2); // не каждый вызов
  });

  it('смена экрана и подгрузка файлов (pending): после догрузки версия растёт; загрузка ресурса сама по себе — тоже', async () => {
    const app = await AppSession.open(files);
    await newGame(app);
    app.frameVersion();
    const v = app.frameVersion();
    await app.res.load(['data/realm/1b.raw']); // число: любой файл
    expect(app.frameVersion()).toBe(v + 1);
    app.input({ kind: 'key', code: ESC, qualifier: 0 });
    const v1 = app.frameVersion();
    await app.settled();
    app.tick(0);
    expect(app.shell.screen).toBe('realm');
    // правый клик по своей провинции — экран провинции сразу (prov ещё null), после загрузки файлов — снова
    app.input({ kind: 'down', ...OWN_PROVINCE_AT, button: RIGHT, qualifier: 0 }); app.tick(0);
    const v2 = app.frameVersion();
    expect(v2).toBeGreaterThan(v1);
    expect(app.shell.prov).toBeNull();
    await app.settled();
    expect(app.shell.prov).not.toBeNull();
    expect(app.frameVersion()).toBe(v2 + 1);
  });

  it('кадр провинции (screen.frames вырос) — версия растёт; между кадрами без ввода — стоит (≈12 перерисовок в секунду, не 60)', async () => {
    const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
    await newGame(app);
    app.input({ kind: 'move', x: 400, y: 300 }); app.tick(DT); app.frameVersion();
    const r = idle(app, 180);
    expect(r.provFrames).toBeGreaterThanOrEqual(35); // 3 с по 12 кадров
    expect(r.offFrame).toBe(0);
    expect(r.bumps).toBeLessThanOrEqual(r.provFrames);
    expect(r.bumps).toBeGreaterThan(0);
  });

  it('таймер указателя patrol (33 мс, кадр раз в 6 тиков): перерисовка вне кадров провинции — только на шаге анимации', async () => {
    const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
    await newGame(app);
    key(app, 0x51); // число: пробел
    const sp = app.game!.state.save.game.realm.provinces.items[25].men[0]!.singles.find(m => m.caste === 1)!; // число: копейщик
    app.shell = { ...app.shell, prov: { ...app.shell.prov!, selectedMen: [sp.index] } };
    app.tick(0);
    click(app, center(panelRegions(sidePanels(defaultParams()).men, app.panelCtx()!).find(g => g.id === 'man-patrol')!.rect));
    app.input({ kind: 'move', x: 300, y: 300 }); app.tick(0); app.tick(0);
    expect(app.shell.provPointer).toBe('patrol');
    let v = app.frameVersion(), steps = app.shell.ptrAnim?.steps.patrol ?? 0, stepChanges = 0, offBumps = 0, offStep = 0;
    for (let i = 0; i < 120; i++) {
      const f0 = frames(app);
      app.tick(DT);
      const nv = app.frameVersion(), st = app.shell.ptrAnim?.steps.patrol ?? 0;
      if (st !== steps) stepChanges++;
      if (nv !== v && frames(app) === f0) { offBumps++; if (st !== steps) offStep++; }
      v = nv; steps = st;
    }
    expect(stepChanges).toBeGreaterThanOrEqual(8); // 2 с / (6 × 33 мс)
    expect(offBumps).toBeGreaterThan(0);
    expect(offBumps).toBe(offStep); // вне кадров провинции перерисовка — только от шага указателя
  });

  it('автоповтор Storage Limit (▲ зажата): версия растёт при смене числа; отпущена — стоит (кроме кадров провинции)', async () => {
    const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
    await newGame(app);
    key(app, INFO_HOTKEY);
    click(app, center(panelRegions(INFO_PANEL, app.panelCtx()!).find(r => r.id === 'info-limit')!.rect));
    const up = center(panelRegions(storagePanel(app.shell.prov!.panels!.storage!), app.panelCtx()!).find(g => g.id === 'sto-up-0')!.rect);
    app.input({ kind: 'move', ...up }); app.tick(0);
    app.input({ kind: 'down', ...up, button: 0, qualifier: 0 }); app.tick(0);
    let v = app.frameVersion(), lim = app.shell.prov!.panels!.storage!.limits[0], cur = app.shell.cursor.frame, changes = 0, offBumps = 0, offSeen = 0;
    for (let i = 0; i < 60; i++) {
      const f0 = frames(app);
      app.tick(DT);
      const nv = app.frameVersion(), l = app.shell.prov!.panels!.storage!.limits[0], c = app.shell.cursor.frame;
      if (l !== lim) changes++;
      // кнопка мыши зажата — идёт и анимация нажатия курсора (свой источник)
      if (nv !== v && frames(app) === f0) { offBumps++; if (l !== lim || c !== cur) offSeen++; }
      v = nv; lim = l; cur = c;
    }
    expect(changes).toBeGreaterThan(3);
    expect(offBumps).toBe(offSeen); // задержка автоповтора (hold.wait) перерисовки не даёт
    app.input({ kind: 'up', ...up, button: 0, qualifier: 0 }); app.tick(0);
    for (let i = 0; i < 30; i++) app.tick(DT); // курсор отпущен — его анимация идёт назад (свой источник), ждём конца
    app.frameVersion();
    expect(idle(app, 60).offFrame).toBe(0);
  });

  it('строка ввода имени: мигание курсора (шаг яркости каждый Paint) — версия растёт каждый такт', async () => {
    const app = await AppSession.open(files);
    await newGame(app); await toRealm(app);
    click(app, center(app.lay.realm.find(b => b.id === 'save')!.rect)); await app.settled();
    click(app, center(app.lay.saveLoad.slots[0]));
    expect(app.shell.saveName).not.toBeNull();
    app.frameVersion();
    expect(idle(app, 20).bumps).toBe(20);
  });

  it('Realm: время идёт — версия растёт со сменой суток; пауза — стоит', async () => {
    const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
    await newGame(app); await toRealm(app);
    app.input({ kind: 'move', x: 760, y: 300 }); app.tick(0); app.frameVersion();
    expect(idle(app, 60).bumps).toBe(0); // пауза (выход из провинции ставит паузу)
    click(app, center(app.lay.realm.find(b => b.id === 'pause')!.rect)); await app.settled(); app.tick(0);
    app.input({ kind: 'move', x: 760, y: 300 }); app.tick(0); app.frameVersion();
    const d0 = app.game!.state.save.game.realm.day;
    const r = idle(app, 120);
    const days = app.game!.state.save.game.realm.day - d0;
    expect(days).toBeGreaterThan(0);
    expect(r.bumps).toBeGreaterThan(0);
    expect(r.bumps).toBeLessThan(120); // мс_на_сутки = 1000 / шкала — не каждый вызов
  });

  it('окно миссии: свиток — по сдвигу строки; GAME OVER — так же; окно итогов боя открылось — версия выросла (событие)', { timeout: 120_000 }, async () => {
    const app = await AppSession.open(files, 'missions=original', REGISTRY);
    app.startGame(saveGame(builtMission('mw-m1-eve'))); await app.settled();
    app.shell = { ...app.shell, screen: 'realm' };
    app.game!.runner.send({ type: 'resume' });
    for (let k = 0; k < 40 && !app.missionWins.info; k++) { app.tick(FRAME); await app.settled(); }
    expect(app.missionWins.info).toBeTruthy();
    app.tick(0);
    let v = app.frameVersion(), s = app.missionWins.info!.scroll.scroll, bumps = 0, moves = 0;
    for (let i = 0; i < 120; i++) {
      app.tick(DT);
      const nv = app.frameVersion();
      if (nv !== v) bumps++;
      if (app.missionWins.info!.scroll.scroll !== s) moves++;
      v = nv; s = app.missionWins.info!.scroll.scroll;
    }
    expect(moves).toBeGreaterThan(20);
    expect(bumps).toBe(moves);
    // окно итогов боя: поле оболочки windows.battleStat — часть ключа
    const v1 = app.frameVersion();
    app.shell = { ...app.shell, windows: { battleStat: { victory: true } as never } };
    expect(app.frameVersion()).toBe(v1 + 1);
    app.shell = shellToProvince(app.shell, 25, app.frames); // смена экрана
    expect(app.frameVersion()).toBe(v1 + 2);
  });
});
