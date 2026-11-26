// Конец партии против эталона (этап 28, кусок К2; критерий 7): победа (YOU WIN) и поражение (GAME OVER AZTEC/SPAIN) — сцена
// эталона от сохранения «накануне» (stages/28-verify-late/src/late_oracle.py: win, lose-aztec, famine, lose-spain-end; записи
// work/28-verify-late/scenes/<сцена>/, срез stages/28-verify-late/out/records/<сцена>.json) до окна конца партии, кадр окна и
// что после Ok. Порт от того же before.tsg со всеми настоящими модулями (tests/lib/late.ts): (1) те же сутки — ГСЧ, владельцы,
// обработчик, ИИ — до конца; (2) конец партии в те же сутки с тем же кодом; (3) окно — тот же кадр (кадр эталона против
// paintGameOver с подобранным положением свитка: несовпадение — только под указателем мыши, как missions-windows-frames этапа 12);
// (4) оболочка порта (AppSession, /play.html без браузера) от того же before.tsg приходит к тому же окну, Ok → главное меню.
// Что уже покрыто этапом 12 (не дублируется): кадры окон из сохранений этапа 12 (missions-windows-frames), конец партии на
// заглушках (missions-records-province: С10, С16, С17), Ok → меню на собранном состоянии (missions-app).
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { decodePng } from '@loaders/node/pngread.ts';
import { AppSession } from '../src/app/session.ts';
import { GAME_END } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { createFrame, frameToRgba, gameOverFiles, gameOverLayout, LOCALE_SDB, paintGameOver, rgb565, SCROLL_RECT, scrollStart } from '../src/view/index.ts';
import { provRes } from './lib/province-frames.ts';
import { firstDaily, hasRecord, hasScene, replayScene, sceneDir, sceneRecord, type SceneRecord } from './lib/late.ts';

const W = 800, H = 600; // число: экран
const POINTER_MAX = 40; // число: указатель мыши (move.spn) меньше 40×40
const RETURN = 0x48, SPACE = 0x51; // число: eKeyCode Return, Space
const FRAME_US = 83333; // число: кадр оболочки, мкс
const CREDITS = 9; // число: картинок титров data/credits/1…9.raw ✅ С17 этапа 12

interface EndScene {
  id: string; code: number; result: 'won' | 'lost'; log: RegExp;
  /** Что эталон показал после Ok (событие afterEnd): титры до меню — у победы. */
  credits: boolean;
  /** Сутки: известные расхождения порта (строки «день путь»). */
  known?: string[];
  /** Оболочка (AppSession) — только если сцена не требует входа в провинцию. */
  app: boolean;
}
const SCENES: EndScene[] = [
  { id: 'win', code: GAME_END.win, result: 'won', log: /YOU WIN/, credits: true, app: true },
  { id: 'lose-aztec', code: GAME_END.aztec, result: 'lost', log: /GAME OVER \(AZTEC\)/, credits: false, app: true },
  // критерий 8: новая партия без действий игрока (pt-famine) — голод в 25, пустая провинция → нейтралам, GAME OVER;
  // сверка по суткам — 828 суток (ГСЧ, владельцы, обработчик, ИИ, люди в списках и запасы 25)
  { id: 'famine', code: GAME_END.aztec, result: 'lost', log: /GAME OVER \(AZTEC\)/, credits: false, app: true },
  { id: 'lose-spain-end', code: GAME_END.spain, result: 'lost', log: /GAME OVER \(SPAIN\)/, credits: false, app: true },
];

const ev = (r: SceneRecord, kind: string) => r.events.find(e => e.kind === kind);
/** Кадр эталона окна конца партии: второй снимок (свиток дальше) — run-end2-<сутки>.png. */
const endShot = (id: string): string | null => {
  const d = sceneDir(id);
  if (!existsSync(d)) return null;
  const f = readdirSync(d).find(n => /^run-end2-\d+\.png$/.test(n));
  return f ? join(d, f) : null;
};

/** Кадр окна порта (paintGameOver) с положением свитка, подобранным по кадру эталона; → прямоугольник несовпадения и число. */
async function frameVsOracle(code: number, png: string): Promise<{ box: { x: number; y: number; w: number; h: number }; bad: number; scroll: number }> {
  const { res } = await provRes();
  await res.load([LOCALE_SDB]);
  await res.load(gameOverFiles(res, code));
  const lay = gameOverLayout(res, code);
  const buf = readFileSync(png);
  const ref = decodePng(new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength));
  const px = new Uint16Array(W * H);
  for (let i = 0; i < px.length; i++) px[i] = rgb565(ref.rgba[i * 4], ref.rgba[i * 4 + 1], ref.rgba[i * 4 + 2]); // число: RGBA
  const f = createFrame();
  paintGameOver(f, res, code, lay, { scroll: -100000, running: false, accUs: 0 }, null); // число: свиток за окном — фон
  const base = f.px.slice(), R = SCROLL_RECT;
  let best = { scroll: 0, bad: Infinity };
  for (let sc = scrollStart().scroll; sc <= lay.scrollEnd; sc++) {
    let bad = 0;
    for (let y = R.y; y < R.y + R.h && bad < best.bad; y++) for (let x = R.x; x < R.x + R.w; x++) {
      const ty = y - R.y + sc, t = ty >= 0 && ty < lay.text.height ? lay.text.px[ty * lay.text.width + x - R.x] : 0;
      if ((t || base[y * W + x]) !== px[y * W + x]) bad++;
    }
    if (bad < best.bad) best = { scroll: sc, bad };
  }
  paintGameOver(f, res, code, lay, { scroll: best.scroll, running: false, accUs: 0 }, null);
  const a = frameToRgba(f);
  let x0 = W, y0 = H, x1 = -1, y1 = -1, bad = 0;
  for (let i = 0; i < W * H; i++) if (a[i * 4] !== ref.rgba[i * 4] || a[i * 4 + 1] !== ref.rgba[i * 4 + 1] || a[i * 4 + 2] !== ref.rgba[i * 4 + 2]) { // число: RGBA
    const x = i % W, y = Math.trunc(i / W);
    bad++; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  return { box: x1 < 0 ? { x: 0, y: 0, w: 0, h: 0 } : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }, bad, scroll: best.scroll };
}

for (const sc of SCENES) {
  describe(`${sc.id}: конец партии`, () => {
    it.skipIf(!hasRecord(sc.id))('срез эталона: окно конца партии, после Ok — меню', () => {
      const r = sceneRecord(sc.id);
      expect(r.err).toBeNull();
      expect(r.gameEnd).toBeTypeOf('number');
      const g = ev(r, 'gameEnd')!;
      expect(g.log!.some(l => sc.log.test(l)), JSON.stringify(g.log)).toBe(true);
      const a = ev(r, 'afterEnd') as unknown as { menu: boolean; log: string[] };
      expect(a.menu).toBe(true); // ✅ после Ok — главное меню
      expect(a.log.at(-1)).toMatch(/Inint menu buttons/);
    });

    it.skipIf(!hasScene(sc.id))('эталон после Ok: титры (кадры run-after-end-N — по Space) у победы, у поражения — сразу меню', () => {
      const n = readdirSync(sceneDir(sc.id)).filter(f => /^run-after-end-\d+\.png$/.test(f)).length;
      if (sc.credits) expect(n).toBe(CREDITS); else expect(n).toBe(0);
    });

    it.skipIf(!hasRecord(sc.id) || !hasScene(sc.id))('порт = эталон: сутки до конца, конец в те же сутки с тем же кодом', { timeout: 900_000 }, async () => {
      const r = sceneRecord(sc.id);
      const run = await replayScene(sc.id);
      expect(run.lines).toBeGreaterThan(0);
      const daily = run.daily.flatMap(d => d.diff.map(x => `${d.day} ${x}`));
      expect(daily, firstDaily(run)).toEqual(sc.known ?? []);
      expect(run.end, 'порт: конца партии нет').toBeDefined();
      expect(run.end!.result).toBe(sc.result);
      expect(run.end!.code).toBe(sc.code);
      expect(run.end!.day).toBe(ev(r, 'gameEnd')!.day);
    });

    it.skipIf(!endShot(sc.id))('кадр окна: порт = кадр эталона (несовпадение — только указатель мыши)', { timeout: 300_000 }, async () => {
      const { box, bad, scroll } = await frameVsOracle(sc.code, endShot(sc.id)!);
      console.log(`${sc.id}: свиток ${scroll}, несовпало ${bad} — ${JSON.stringify(box)}`);
      expect(box.w <= POINTER_MAX && box.h <= POINTER_MAX, `несовпадение не только под указателем: ${JSON.stringify(box)}`).toBe(true);
    });

    it.skipIf(!sc.app || !hasRecord(sc.id) || !hasScene(sc.id))('оболочка порта от before.tsg: то же окно в те же сутки, Ok → главное меню', { timeout: 900_000 }, async () => {
      const r = sceneRecord(sc.id);
      const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY);
      app.startGame(new Uint8Array(readFileSync(join(sceneDir(sc.id), 'before.tsg'))));
      await app.settled();
      app.shell = { ...app.shell, screen: 'realm' };
      app.game!.runner.send({ type: 'resume' });
      let day = 0;
      for (let i = 0; i < 20000 && !app.gameOver; i++) { // число: предел кадров
        if (app.missionWins.info) app.input({ kind: 'key', code: RETURN, qualifier: 0 }); // окна миссий по пути — Ok (как скрипт эталона)
        app.tick(FRAME_US);
        await app.settled();
        day = app.game?.state.save.game.realm.day ?? day;
      }
      expect(app.gameOver?.code).toBe(sc.code);
      expect(day).toBe(ev(r, 'gameEnd')!.day);
      app.input({ kind: 'key', code: RETURN, qualifier: 0 });
      // ✅ эталон: Ok → (у победы — ролик и титры) → главное меню; этап 30: ролик не играем, титры — 9 картинок по Space
      expect(app.credits?.index ?? null).toBe(sc.credits ? 0 : null);
      if (sc.credits) for (let i = 0; i < CREDITS; i++) app.input({ kind: 'key', code: SPACE, qualifier: 0 });
      expect(app.shell.screen).toBe('menu');
      expect(app.game).toBeNull();
    });
  });
}
