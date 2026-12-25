// Этап 98: стартовое меню и кнопка Help против кадров эталона (stages/98-menu-buttons/src/oracle98.py, сеанс e98-a; кадры —
// work/98-menu-buttons/oracle, не в git, хеши — stages/98-menu-buttons/out/manifest-oracle.sha256). Нет записи или файлов
// игры — пропуск. Тот же ввод, что в сеансе эталона, — в AppSession (классика); сверяется весь кадр 800×600 до пикселя,
// вместе с курсором.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { decodePng } from '@loaders/node/pngread.ts';
import { encodePng } from '@loaders/node/png.ts';
import { readFileSync } from 'node:fs';
import { AppSession } from '../src/app/session.ts';
import { keyCodeOf, qualifierOf, type InputEvent } from '../src/input/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { frameToRgba } from '../src/view/index.ts';
import { workDir } from './lib/data.ts';
import { HAS_HELP } from './lib/help96.ts';

const DIR = join(workDir(), '98-menu-buttons/oracle'), OUT = join(workDir(), '98-menu-buttons/port-frames');
const has = HAS_HELP && existsSync(join(DIR, 'M07-after-help-exit.png'));
type Pt = readonly [number, number];
const PARK: Pt = [600, 590]; // число: oracle98.py
const HELP: Pt = [43, 430], CREDITS: Pt = [50, 460], INTRO: Pt = [43, 490], EXIT: Pt = [577, 500]; // число: oracle98.py
const GAMEPLAY: Pt = [197, 95], HOTKEYS: Pt = [135, 295]; // число: oracle98.py
const key = (k: string, shift = false): InputEvent => ({ kind: 'key', code: keyCodeOf(k, k), qualifier: qualifierOf({ shiftKey: shift }) });

/** Сколько пикселей кадра порта не равны кадру эталона (RGB565 эталона → 8 бит, как frameToRgba) и их рамка. */
function compare(app: AppSession, name: string): { n: number; box: string } {
  const f = app.render(), rgba = frameToRgba(f);
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, `${name}.png`), encodePng({ width: f.width, height: f.height, rgba: new Uint8Array(rgba.buffer) }));
  const ref = decodePng(readFileSync(join(DIR, `${name}.png`)));
  const ch = ref.rgba.length / (ref.width * ref.height), mine = new Uint8Array(rgba.buffer);
  let n = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  for (let y = 0; y < 600; y++) for (let x = 0; x < 800; x++) { // число: кадр 800×600
    const i = y * 800 + x;
    let d = false;
    for (let c = 0; c < 3; c++) if (Math.abs(mine[i * 4 + c]! - ref.rgba[i * ch + c]!) > 7) d = true; // число: шаг 565 при пересчёте в 8 бит
    if (d) { n++; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  }
  return { n, box: n ? `${x0},${y0}–${x1},${y1}` : '' };
}

describe.skipIf(!has)('меню, Help, Credits и Intro без ролика против эталона (e98-a)', () => {
  it('тот же ввод — те же кадры', async () => {
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY, memoryStore(), undefined, { mode: 'classic' });
    const move = (p: Pt) => { app.input({ kind: 'move', x: p[0], y: p[1] }); app.tick(0); };
    const down = (p: Pt) => { app.input({ kind: 'down', x: p[0], y: p[1], button: 0 }); app.tick(0); };
    const up = (p: Pt) => { app.input({ kind: 'up', x: p[0], y: p[1], button: 0 }); app.tick(0); };
    const click = async (p: Pt) => { move(p); down(p); up(p); await app.settled(); app.tick(0); };
    const got: Record<string, { n: number; box: string }> = {};
    const shot = async (name: string, at: Pt | null = PARK) => { if (at) move(at); await app.settled(); for (let i = 0; i < 36; i++) app.tick(16_667); got[name] = compare(app, name); }; // число: ≈ 0,6 с — пауза перед кадром в oracle98.py
    await shot('M00-menu');
    for (const [nm, at] of [['help', HELP], ['credits', CREDITS], ['intro', INTRO]] as const) {
      move(at); await shot(`M01-hover-${nm}`, null);
      down(at); await shot(`M02-down-${nm}`, null);
      move(PARK); await shot(`M03-down-off-${nm}`, null);
      up(PARK); await shot(`M04-up-off-${nm}`);
    }
    await click(HELP); await shot('H00-help-click', null);
    expect(app.help).not.toBeNull();
    await shot('H01-help-park'); await shot('H02-help-4s');
    await click(GAMEPLAY); await click(HOTKEYS); await shot('H03-hotkeys');
    app.input(key('Escape')); await shot('M05-after-help-esc');
    app.input(key('h')); await shot('M06-key-h');
    app.input(key('h', true)); await shot('H04-shift-h');
    await click(EXIT); await shot('M07-after-help-exit');
    expect(app.help).toBeNull();
    // Credits (case 5 → FUN_08145920): 9 картинок, Space и левый щелчок по очереди; 12 с без ввода; Return, → — ничего
    const rdown = (p: Pt) => { app.input({ kind: 'down', x: p[0], y: p[1], button: 2 }); app.tick(0); app.input({ kind: 'up', x: p[0], y: p[1], button: 2 }); app.tick(0); }; // число: правая кнопка (xdotool 3)
    const wait = (s: number) => { for (let t = 0; t < s * 1e6; t += 16_667) app.tick(16_667); }; // число: мкс кадра
    await click(CREDITS); wait(1); await shot('C00-credits-1', null);
    expect(app.credits).toEqual({ index: 0 });
    await shot('C01-credits-1-park'); wait(10); await shot('C02-credits-1-12s');
    for (let i = 2; i <= 9; i++) {
      if (i % 2) await click([400, 300]); else app.input(key(' '));
      await shot(`C${String(i + 1).padStart(2, '0')}-credits-${i}`);
    }
    app.input(key('Enter')); app.input(key('ArrowRight')); await shot('C11-credits-9-keys');
    expect(app.credits).toEqual({ index: 8 });
    app.input(key(' ')); wait(1); await shot('M08-after-credits');
    expect(app.credits).toBeNull();
    await click(CREDITS); app.input(key(' ')); await shot('C12-credits-2b'); // вход заново — с первой картинки
    app.input(key('Escape')); wait(1); await shot('M09-after-credits-esc');
    await click(CREDITS); await shot('C13-credits-1c');
    move([400, 300]); rdown([400, 300]); wait(1); await shot('M10-after-credits-rclick');
    expect([app.credits, app.shell.screen, app.game]).toEqual([null, 'menu', null]);
    // Intro без ролика (сеанс без роликов — эталон их прячет): «no movie found intro.mpg», сразу меню ✅ M11, M12
    await click(INTRO); wait(3); await shot('M11-after-intro'); wait(2); await shot('M12-after-intro-5s');
    expect(app.log).toContainEqual({ type: 'playVideo', name: 'intro' });
    const bad = Object.entries(got).filter(([, v]) => v.n);
    expect(bad, JSON.stringify(bad)).toEqual([]);
  }, 120_000);
});
