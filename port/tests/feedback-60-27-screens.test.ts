// Этап 60, замечание 27, кр. 2 (stages/60-feedback-11/out/research.md, «27», таблица экранов): КАЖДЫЙ экран слоя center
// веб-режима, достижимый в Node, при W 1066 (окна 1280×720 и 1920×1080) и 1422 (2560×1080): пиксели вне картинки 800 побайтно
// равны эталонному фону — камню боков на всю высоту (buildSideFill — тот же камень, что у широкого Realm); при realmfill=black —
// чёрные; картинка 800 — та же, что при black (фон не трогает экран; у Save/Load — кроме сдвига bg.raw). Отсюда «между любыми
// двумя экранами фон вне картинки совпадает». Классика — кадр 800×600 оригинала (обход парой сессий с классикой и хэши кадров
// — tests/wide-screens.test.ts, этап 53; здесь — классическая сессия на тех же экранах: кадр 800, тот же объект).
// Этап 62 (замечание 30, stages/62-feedback-12/out/research-30.md, перечень экранов) — тест обновлён: камень вне картинки только
// у Save, Load и окна имени (родной фон — тот же камень, что карта Realm); остальные экраны — свой фон, чёрные поля при любом
// realmfill (как до этапа 60). У Save/Load середина — свой фон (buildSaveBg), её не сравниваем.
// Обход — как wide-screens.test.ts: меню, окно Exit, Load, заставка, Province Info и Storage Limit над ним, окно построений,
// Province Info из Realm, Save, окно имени, заглушка игры, итоги боя, GAME OVER (испанцы, ацтеки), YOU WIN, титры, брифинг.
// Этап 66 (замечание 32, stages/66-feedback-14/out/research-32.md) — добавлены итоги боя «поражение» и итоги боя над Realm
// (бой кончился выходом из провинции, shellToRealm): до правки широкий Realm резал строки полос окна и клал камень по бокам.
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { regionsOf, shellToRealm, type ShellHit } from '../src/app/shell.ts';
import { centerShift } from '../src/app/web-mode.ts';
import { loadGame, saveGame } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { REGISTRY } from '../src/registry.ts';
import { buildSideFill, realmWideFiles, type QuiltStone } from '../src/view/realm/wide.ts';
import type { Frame } from '../src/view/index.ts';
import { MISSION_WINDOW_STATES } from '../states/built/mission-windows.ts';
import { gameFile } from './lib/data.ts';

type Pt = { x: number; y: number };
type Rect = { x: number; y: number; w: number; h: number };
const ENTER = 0x48, ESC = 1, KEY_T = 0x1f, RIGHT = 2; // число: eKeyCode Return, Escape, t; правая кнопка
const H = 600; // число: высота кадра
const hit = (a: AppSession): ShellHit => (a as unknown as { hit(): ShellHit }).hit();
const regions = (a: AppSession) => regionsOf(a.shell, a.lay, hit(a));
const mid = (r: Rect): Pt => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
const copy = (f: Frame): Frame => ({ width: f.width, height: f.height, px: f.px.slice() });

/** Веб-сессия шириной W (камень собран) и классическая — одни действия; ввод веба — при black (картинка по центру, + cx). */
class Walk {
  readonly seen: string[] = [];
  readonly cx: number;
  ref!: Frame;
  readonly w: AppSession;
  readonly c: AppSession;
  readonly W: number;
  constructor(w: AppSession, c: AppSession, W: number) { this.w = w; this.c = c; this.W = W; this.cx = centerShift(W); }
  static async open(W: number, modules: Parameters<typeof AppSession.open>[1] = {}, reg: Parameters<typeof AppSession.open>[2] = {}): Promise<Walk> {
    const w = await AppSession.open(diskFiles(), modules, reg, undefined, undefined, { mode: 'web' });
    const c = await AppSession.open(diskFiles(), modules, reg);
    w.resize(W);
    w.realmFill = 'wide';
    await w.res.load(realmWideFiles());
    await w.realmReady();
    const k = new Walk(w, c, W);
    k.ref = buildSideFill((w as unknown as { quiltStone: QuiltStone }).quiltStone, W, H)!;
    w.realmFill = 'black';
    return k;
  }
  async settle(): Promise<void> { for (const a of [this.w, this.c]) { await a.settled(); a.tick(0); } }
  async clickPic(p: Pt, button = 0): Promise<void> {
    for (const [a, q] of [[this.c, p], [this.w, { x: p.x + this.cx, y: p.y }]] as const) {
      a.input({ kind: 'move', ...q }); a.tick(0); a.input({ kind: 'down', ...q, button }); a.tick(0); a.input({ kind: 'up', ...q, button }); a.tick(0);
    }
    await this.settle();
  }
  /** Регион по id — у каждой сессии свой (слой province сдвигает правую часть сам). */
  async clickId(id: string): Promise<void> {
    for (const a of [this.c, this.w]) {
      const r = regions(a).find(x => x.id === id); expect(r, id).toBeTruthy();
      const p = mid(r!.rect); a.input({ kind: 'move', ...p }); a.tick(0); a.input({ kind: 'down', ...p, button: 0 }); a.tick(0); a.input({ kind: 'up', ...p, button: 0 }); a.tick(0);
    }
    await this.settle();
  }
  async key(code: number): Promise<void> { for (const a of [this.c, this.w]) { a.input({ kind: 'key', code, qualifier: 0 }); a.tick(0); } await this.settle(); }

  /** Экран слоя center: вне картинки — эталонный фон (wide; у экранов без камня — чёрное) и чёрное (black); середина та же
   *  (кроме фона Save/Load); классика — кадр 800. */
  screen(name: string, bgShift = false): void {
    const stone = STONE.has(name);
    const { w, c, W, cx, ref } = this;
    expect(w.layoutOf(), name).toBe('center');
    const park = { x: 400, y: 599 }; // число: курсор внизу посередине картинки
    w.input({ kind: 'move', x: park.x + cx, y: park.y }); c.input({ kind: 'move', ...park }); w.tick(0); c.tick(0);
    w.realmFill = 'wide'; const fw = copy(w.render());
    w.realmFill = 'black'; const fb = copy(w.render());
    expect(fw.width, name).toBe(W);
    let bad = 0, lit = 0, mid0 = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (x < cx || x >= cx + 800) { if (fw.px[i] !== (stone ? ref.px[i] : 0)) bad++; if (fb.px[i]) lit++; } // число: картинка 800
      else if (!bgShift && fw.px[i] !== fb.px[i]) mid0++;
    }
    expect({ name, bad, lit, mid: mid0 }).toEqual({ name, bad: 0, lit: 0, mid: 0 });
    const cf = c.render();
    expect(cf, name).toBe(c.frame); expect(cf.width).toBe(800); // число: кадр оригинала
    this.seen.push(name);
  }
}

/** Этап 62: экраны с камнем по бокам (родной фон — камень Realm); остальные — чёрные поля. */
const STONE = new Set(['load', 'save', 'save-name']);
const SCREENS = ['menu', 'menu-exit', 'load', 'intro', 'prov-info', 'prov-info-limit', 'team', 'realm-info', 'save', 'save-name',
  'game-stub', 'battle-stat', 'battle-stat-defeat', 'battle-stat-defeat-realm', 'battle-stat-realm', 'game-over-spain', 'game-over-aztec', 'game-over-win', 'credits'];

describe('замечания 27/30: фон вне картинки 800 на экранах слоя center — камень Realm у Save/Load, у остальных чёрный; black — чёрный', () => {
  for (const W of [1066, 1422]) { // число: W окон 1280×720 / 1920×1080 и 2560×1080
    it(`W ${W}: обход экранов`, async () => {
      const K = await Walk.open(W), { w, c } = K;
      K.screen('menu');
      w.lay.menu = { ...w.lay.menu, disabled: undefined }; // этап 60, 28: Exit веб-режима серый — окно выхода открыть как в классике
      await K.clickPic(mid(c.lay.menu.buttons.find(b => b.id === 'exit')!.rect));
      expect(w.shell.windows?.menuExit).toBe(true);
      K.screen('menu-exit');
      await K.clickPic(mid(regions(c).find(r => r.id === 'confirm-no')!.rect));
      await K.clickPic(mid(c.lay.menu.buttons.find(b => b.id === 'load')!.rect));
      expect(w.shell.screen).toBe('load');
      K.screen('load', true);
      await K.key(ESC);
      await K.clickPic(mid(c.lay.menu.buttons.find(b => b.id === 'single')!.rect));
      expect(w.shell.screen).toBe('intro');
      K.screen('intro');
      await K.clickPic(mid(regions(c).find(r => r.id === 'ok')!.rect));
      expect(w.layoutOf()).toBe('province');
      await K.clickId('prov-info');
      expect(w.shell.prov?.panels?.info).toBeTruthy();
      K.screen('prov-info');
      await K.clickPic(mid(regions(c).find(r => r.id === 'info-limit')!.rect));
      expect(w.shell.prov?.panels?.storage).toBeTruthy();
      K.screen('prov-info-limit');
      await K.clickPic(mid(regions(c).find(r => r.id === 'sto-ok')!.rect));
      await K.clickPic(mid(regions(c).find(r => r.id === 'info-ok' && r.rect.w > 0)!.rect));
      expect(w.layoutOf()).toBe('province');
      const hero = 768; // число: герой провинции 25 (team-window.test.ts)
      for (const a of [c, w]) a.shell = { ...a.shell, prov: { ...a.shell.prov!, selectedMen: [hero], selSlots: [hero] } };
      await K.key(KEY_T);
      expect(w.shell.team).toBeTruthy();
      K.screen('team');
      for (let i = 0; i < 4 && w.shell.screen !== 'realm'; i++) await K.key(ESC); // число: окно построений, затем провинция
      expect(w.shell.screen).toBe('realm');
      // Province Info из Realm: режим Info, щелчок по своей провинции
      await K.clickPic(mid(regions(c).find(r => r.id === 'info')!.rect));
      await K.clickPic({ x: 421, y: 352 }); // число: своя провинция 25 (OWN_PROVINCE_AT)
      expect(w.shell.realmPanels?.info).toBe(25); // число: то же
      K.screen('realm-info');
      await K.clickPic({ x: 700, y: 14 }); // число: OK Province Info
      expect(w.shell.realmPanels?.info ?? null).toBeNull();
      await K.clickPic(mid(regions(c).find(r => r.id === 'info')!.rect)); // режим Info — снять
      await K.clickPic(mid(regions(c).find(r => r.id === 'save')!.rect));
      expect(w.shell.screen).toBe('save');
      K.screen('save', true);
      await K.clickPic(mid(c.lay.saveLoad.slots[3])); // число: слот — окно имени
      expect(w.shell.saveName).not.toBeNull();
      K.screen('save-name', true);
      await K.clickPic(mid(c.lay.saveLoad.nameCancel)); await K.key(ESC); // этап 89: окно имени Escape не закрывает — кнопка Cancel
      expect(w.shell.screen).toBe('realm');
      for (const a of [c, w]) { const p = a === w ? { x: 421 + K.cx, y: 352 } : { x: 421, y: 352 }; a.input({ kind: 'move', ...p }); a.tick(0); a.input({ kind: 'down', ...p, button: RIGHT }); a.tick(0); a.input({ kind: 'up', ...p, button: RIGHT }); a.tick(0); } // число: своя провинция
      expect(w.shell.screen).toBe('game');
      expect(w.provinceScreen()).toBeNull();
      K.screen('game-stub');
      await K.settle();
      expect(w.layoutOf()).toBe('province');
      const { battleStatFiles } = await import('../src/view/panels/windows/index.ts');
      const bs = { victory: true, cols: [[1, 2, 3, 4], [5, 6, 7, 8]] }; // число: любые итоги
      for (const a of [c, w]) { await a.res.load(battleStatFiles()); a.shell = { ...a.shell, windows: { battleStat: bs } }; a.tick(0); }
      K.screen('battle-stat');
      for (const a of [c, w]) { a.shell = { ...a.shell, windows: { battleStat: { ...bs, victory: false } } }; a.tick(0); }
      K.screen('battle-stat-defeat');
      // этап 66 (замечание 32): бой кончился выходом из провинции — экран Realm, окно итогов ещё открыто (shellToRealm)
      for (const a of [c, w]) { a.shell = shellToRealm(a.shell, (a as unknown as { frames: number }).frames); a.tick(0); }
      expect(w.shell.screen).toBe('realm');
      K.screen('battle-stat-defeat-realm');
      for (const a of [c, w]) { a.shell = { ...a.shell, windows: { battleStat: bs } }; a.tick(0); }
      K.screen('battle-stat-realm');
      await K.clickPic(mid(regions(c).find(r => r.id === 'bstat-ok')!.rect));
      expect(w.shell.windows?.battleStat ?? null).toBeNull();
      for (const [code, name] of [[0, 'game-over-spain'], [1, 'game-over-aztec']] as const) { // число: коды конца партии (gameover.ts)
        for (const a of [c, w]) a.openGameOver(code);
        await K.settle();
        expect(w.gameOver).toBeTruthy();
        K.screen(name);
        for (const a of [c, w]) a.gameOver = null; // только вид: окно снято, партия та же
      }
      for (const a of [c, w]) a.openGameOver(2); // число: YOU WIN
      await K.settle();
      K.screen('game-over-win');
      await K.key(ENTER); // Ok → титры
      expect(w.credits).toBeTruthy();
      K.screen('credits');
      expect(K.seen).toEqual(SCREENS);
    }, 240_000);
  }

  it('брифинг миссии (окно миссии во весь экран) — W 1066 и 1422', async () => {
    const st = MISSION_WINDOW_STATES.find(x => x.id === 'mw-m1-eve')!.build(loadGame(gameFile('data/campaign/init.dat')));
    for (const W of [1066, 1422]) { // число: W
      const K = await Walk.open(W, 'missions=original', REGISTRY);
      for (const a of [K.c, K.w]) { a.startGame(saveGame(st)); await a.settled(); a.shell = { ...a.shell, screen: 'realm' }; a.game!.runner.send({ type: 'resume' }); }
      for (let i = 0; i < 40 && !K.w.missionWins.info; i++) { K.c.tick(83333); K.w.tick(83333); await K.settle(); } // число: предел тактов; кадр провинции, мкс
      expect(K.w.missionWins.info).toBeTruthy();
      K.screen('briefing');
    }
  }, 180_000);
});
