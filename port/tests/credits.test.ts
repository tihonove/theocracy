// Титры после победы (этап 30, критерий 8): YOU WIN → Ok → 9 картинок data/credits/1…9.raw (Space / левая кнопка — следующая;
// Escape / правая — выход) → главное меню; ролик end.mpg не играем. Источник — FUN_08145920, cCreditBitmap::vslot1/vslot2
// (src/app/credits.ts, src/view/credits.ts). Кадры против эталона: work/28-verify-late/scenes/win/run-after-end-0…8.png
// (late_oracle.py win: Ok, затем Space с паузой 2,5 с) — то же побайтно, что work/12-missions/scenarios/after-win/win-ok.png,
// credits-0…7.png (С17); манифест — stages/30-playthrough-2/out/manifest-credits.sha256. Нет кадров — сверка пропускается.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { decodePng } from '@loaders/node/pngread.ts';
import { AppSession } from '../src/app/session.ts';
import { creditsInput, creditsStart } from '../src/app/credits.ts';
import { loadGame, saveGame } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { REGISTRY } from '../src/registry.ts';
import { createFrame, CREDITS_FILES, paintCredits, rgb565, paintRealmPointer, REALM_POINTER } from '../src/view/index.ts';
import { gameFile, workDir } from './lib/data.ts';
import { provRes } from './lib/province-frames.ts';
import { dump } from './lib/panel-frames.ts';
import { creditsLabFrame, missionLabOpts } from '../src/app/missions/lab.ts';
import { findView } from '../src/lab/views.ts';

const SPACE = 0x51, ESCAPE = 1, RETURN = 0x48, A_KEY = 0x0c; // число: eKeyCode Space, Escape, Return, a
const WIN = 2; // число: код YOU WIN (core GAME_END.win)
const FRAME_US = 83333; // число: кадр оболочки, мкс
const W = 800, H = 600; // число: экран
const POINTER_MAX = 40; // число: указатель мыши (move.spn) меньше 40×40
const SEARCH = 3; // число: поиск точки указателя ±3 пикселя от прямоугольника несовпадения
const key = (code: number) => ({ kind: 'key', code, qualifier: 0 }) as const;
const down = (button: number) => ({ kind: 'down', x: 400, y: 300, button }) as const; // число: точка экрана — любая (объект во весь экран)

describe('cCreditBitmap::vslot2 — листание (app/credits.ts)', () => {
  it('Space и левая кнопка — следующая; Escape и правая — выход; прочее — ничего', () => {
    const c = creditsStart();
    expect(c.index).toBe(0);
    expect(creditsInput(c, key(SPACE))).toEqual({ index: 1 });
    expect(creditsInput(c, down(0))).toEqual({ index: 1 });
    expect(creditsInput(c, key(ESCAPE))).toBeNull();
    expect(creditsInput(c, down(2))).toBeNull(); // число: правая кнопка
    expect(creditsInput(c, key(RETURN))).toBe(c);
    expect(creditsInput(c, key(A_KEY))).toBe(c);
    expect(creditsInput(c, down(1))).toBe(c); // число: средняя кнопка
    expect(creditsInput(c, { kind: 'up', x: 1, y: 1, button: 0 })).toBe(c);
    expect(creditsInput(c, { kind: 'move', x: 1, y: 1 })).toBe(c);
    expect(creditsInput(c, { kind: 'keyup', code: SPACE })).toBe(c);
  });
  it('после 9-й картинки — выход (vslot1: счётчик ≥ 9); автосмены нет', () => {
    let c = creditsStart();
    for (let i = 1; i < CREDITS_FILES.length; i++) { c = creditsInput(c, key(SPACE))!; expect(c.index).toBe(i); }
    expect(creditsInput(c, key(SPACE))).toBeNull();
    expect(CREDITS_FILES).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(n => `data/credits/${n}.raw`));
  });
  it('paintCredits: не загружено или вне 0…8 — кадр не трогается', async () => {
    const { res } = await provRes();
    const f = createFrame();
    expect(paintCredits(f, res, 0)).toBe(false);
    await res.load(CREDITS_FILES);
    expect(paintCredits(f, res, 9)).toBe(false); // число: за последней
    expect(paintCredits(f, res, 0)).toBe(true);
  });
});

/** Сессия с партией и окном YOU WIN (окно открывается так же, как по событию outcome ядра). */
async function winApp(): Promise<AppSession> {
  const app = await AppSession.open(diskFiles(), 'missions=original', REGISTRY);
  app.startGame(saveGame(loadGame(gameFile('data/campaign/init.dat'))));
  await app.settled();
  app.shell = { ...app.shell, screen: 'realm' };
  app.openGameOver(WIN);
  await app.settled();
  expect(app.gameOver?.code).toBe(WIN);
  return app;
}

describe('оболочка: YOU WIN → Ok → титры → главное меню', () => {
  it('Ok → 9 картинок (Space ×9) → меню; партия стоит, музыку титры не трогают', { timeout: 120_000 }, async () => {
    const app = await winApp();
    app.input(key(RETURN));
    expect(app.gameOver).toBeNull();
    expect(app.credits).toEqual({ index: 0 });
    expect(app.shell.screen).not.toBe('menu');
    await app.settled();
    const day = app.game!.state.save.game.realm.day, v0 = app.frameVersion();
    app.tick(FRAME_US);
    expect(app.musicScreen()).toBeNull();
    expect(app.game!.state.save.game.realm.day).toBe(day);
    const { res } = await provRes();
    await res.load(CREDITS_FILES);
    for (let i = 0; i < 2; i++) { // число: первые две картинки — кадр render() = картинка, кроме указателя
      const f = app.render(), g = createFrame();
      paintCredits(g, res, i);
      let bad = 0;
      for (let k = 0; k < f.px.length; k++) if (f.px[k] !== g.px[k]) bad++;
      expect(bad).toBeLessThan(POINTER_MAX * POINTER_MAX);
      if (i === 0) app.input(key(SPACE));
    }
    for (let i = 2; i < CREDITS_FILES.length; i++) {
      app.input(key(SPACE));
      expect(app.credits?.index).toBe(i);
      expect(app.frameVersion()).toBeGreaterThan(v0);
    }
    app.input(key(SPACE));
    expect(app.credits).toBeNull();
    expect(app.shell.screen).toBe('menu');
    expect(app.game).toBeNull();
    expect(app.missionWins.modal).toBe(false);
  });
  it('Escape и правая кнопка — сразу в меню; левая — следующая', { timeout: 120_000 }, async () => {
    for (const exit of [key(ESCAPE), down(2)]) { // число: правая кнопка
      const app = await winApp();
      app.input(key(RETURN));
      app.input(down(0));
      expect(app.credits?.index).toBe(1);
      expect(app.shell.pointer).toEqual({ x: 400, y: 300 }); // число: точка down()
      app.input(exit);
      expect(app.shell.screen).toBe('menu');
      expect(app.game).toBeNull();
    }
  });
  it('GAME OVER (не победа): Ok — сразу меню, без титров', { timeout: 120_000 }, async () => {
    const app = await AppSession.open(diskFiles(), 'missions=original', REGISTRY);
    app.startGame(saveGame(loadGame(gameFile('data/campaign/init.dat'))));
    await app.settled();
    app.openGameOver(1); // число: GAME OVER (AZTEC)
    await app.settled();
    app.input(key(RETURN));
    expect(app.credits).toBeNull();
    expect(app.shell.screen).toBe('menu');
  });
});

describe('лаборатория: вид mission-credits', () => {
  it('в реестре; page=1…9 (вне — ближайшая); кадр — картинка и указатель', { timeout: 120_000 }, async () => {
    expect(findView('mission-credits')).toBeDefined();
    expect(missionLabOpts(new URLSearchParams('page=4')).page).toBe(4); // число: картинка 4
    const files = diskFiles(), { res } = await provRes();
    await res.load(CREDITS_FILES);
    const same = (a: Uint16Array, b: Uint16Array) => { let bad = 0; for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) bad++; return bad; };
    for (const [page, i] of [[undefined, 0], [0, 0], [4, 3], [99, 8]] as const) { // число: страницы адреса → картинка
      const f = await creditsLabFrame(files, { page }), g = createFrame();
      paintCredits(g, res, i);
      expect(same(f.px, g.px), `page=${page}`).toBeLessThan(POINTER_MAX * POINTER_MAX);
      expect(same(f.px, g.px), `page=${page}`).toBeGreaterThan(0);
    }
  });
});

// ---------------------------------------------------------------- кадры против эталона
const shot = (i: number): string | null => {
  const a = join(workDir(), `28-verify-late/scenes/win/run-after-end-${i}.png`);
  if (existsSync(a)) return a;
  const b = join(workDir(), `12-missions/scenarios/after-win/${i === 0 ? 'win-ok' : `credits-${i - 1}`}.png`);
  return existsSync(b) ? b : null;
};
const shots = CREDITS_FILES.map((_, i) => i).filter(i => shot(i));

describe.skipIf(!shots.length)('титры против эталона (кадр порта = кадр эталона, указатель move.spn — в той же точке)', () => {
  it.each(shots)('картинка %i', { timeout: 120_000 }, async i => {
    const { res } = await provRes();
    await res.load([...CREDITS_FILES, REALM_POINTER]);
    const buf = readFileSync(shot(i)!);
    const rgba = decodePng(new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength)).rgba;
    const ref = new Uint16Array(W * H);
    for (let k = 0; k < ref.length; k++) ref[k] = rgb565(rgba[k * 4], rgba[k * 4 + 1], rgba[k * 4 + 2]); // число: RGBA
    const f = createFrame();
    expect(paintCredits(f, res, i)).toBe(true);
    // несовпадение без указателя — прямоугольник указателя; затем точка указателя, где кадр совпал целиком
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (f.px[y * W + x] !== ref[y * W + x]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    }
    expect(x1 >= 0 && x1 - x0 < POINTER_MAX && y1 - y0 < POINTER_MAX, `несовпадение не только под указателем: (${x0},${y0})…(${x1},${y1})`).toBe(true);
    const fr = res.sprite(REALM_POINTER).sprite.frames[0];
    let best = { x: -1, y: -1, bad: Infinity };
    for (let py = y0 - fr.y - SEARCH; py <= y0 - fr.y + SEARCH; py++) for (let px = x0 - fr.x - SEARCH; px <= x0 - fr.x + SEARCH; px++) {
      const g = createFrame(); g.px.set(f.px);
      paintRealmPointer(g, res, px, py, 0);
      let bad = 0;
      for (let k = 0; k < ref.length; k++) if (g.px[k] !== ref[k]) bad++;
      if (bad < best.bad) best = { x: px, y: py, bad };
    }
    dump(`credits-${i}`, f);
    console.log(`титры ${i + 1}: несовпадение без указателя (${x0},${y0})…(${x1},${y1}); указатель в (${best.x},${best.y}) — остаток ${best.bad}`);
    expect(best.bad).toBe(0);
  });
});
