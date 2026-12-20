// Этап 60, замечание 26: ползунок времени Realm (cVOTime, шкала 1…100) тянут — звука нет, как у эталона ✅
// (f60-26-slider-1/-2: перетаскивание бегунка — ни одной строки slider3; щелчок Pause — button1, журнал жив).
// Разбор — stages/60-feedback-11/out/research.md, раздел 26. Классический и веб-режим — один путь оболочки.
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { soundInput } from '../src/app/sound.ts';
import { createShell, type ShellState } from '../src/app/shell.ts';
import { centerShift } from '../src/app/web-mode.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { originalSound, recordingMixer } from '../src/sound/index.ts';
import { SLIDER } from '../src/view/index.ts';
import { REGISTRY } from '../src/registry.ts';
import { memoryStore } from '../src/platform/store.ts';
import { muteMusicPlayer } from '../src/sound/music.ts';

const ENTER = 0x48, ESC = 1; // число: eKeyCode Return, Escape
const WEB_W = 1280; // число: ширина окна веб-режима в тесте (любая шире 800)

type Pt = { x: number; y: number };
const center = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
function click(app: AppSession, p: Pt): void {
  app.input({ kind: 'move', ...p }); app.tick(0);
  app.input({ kind: 'down', ...p, button: 0, qualifier: 0 }); app.tick(0);
  app.input({ kind: 'up', ...p, button: 0, qualifier: 0 }); app.tick(0);
}
const key = (app: AppSession, code: number) => { app.input({ kind: 'key', code, qualifier: 0 }); app.tick(0); };

/** Prophecy → Ok → Escape: Realm со звуком оригинала на записывающем микшере (классика или веб шириной WEB_W). */
async function inRealm(web: boolean): Promise<AppSession> {
  const reg = { ...REGISTRY, sound: { original: () => originalSound({ mixer: recordingMixer() }) } };
  const app = await AppSession.open(diskFiles(), 'sound=original', reg, memoryStore(), muteMusicPlayer(), { mode: web ? 'web' : 'classic' });
  if (web) app.resize(WEB_W);
  const r = center(app.lay.menu.buttons.find(b => b.id === 'single')!.rect);
  click(app, { x: r.x + centerShift(app.frameWidth()), y: r.y });
  key(app, ENTER); await app.settled(); app.tick(0);
  key(app, ESC); await app.settled(); app.tick(0);
  await app.settled(); app.tick(0); // веб: фон широкого Realm собирается асинхронно
  expect(app.shell.screen).toBe('realm');
  return app;
}

describe('замечание 26: ползунок времени Realm — без звука (как эталон)', () => {
  it('оболочка: начали и перестали тянуть шкалу времени (sliderDrag) — ни одного звука интерфейса', () => {
    const a: ShellState = { ...createShell(1), screen: 'realm' };
    const b: ShellState = { ...a, sliderDrag: 50 }, c: ShellState = { ...b, sliderDrag: 80 };
    expect(soundInput(a, b)).toEqual([]);
    expect(soundInput(b, c)).toEqual([]);
    expect(soundInput(c, a)).toEqual([]);
  });

  for (const web of [false, true]) {
    it(`${web ? 'веб' : 'классика'}: бегунок протащили туда и обратно — шкала меняется, slider3 не звучит`, async () => {
      const app = await inRealm(web);
      const before = app.sound!.log.length;
      const y = SLIDER.y + 15; // число: середина высоты дорожки
      // точка окна: широкий Realm — полоса как есть, иначе картинка по центру (сдвиг centerShift); бегунок — у левого края (шкала 6)
      const x0 = [0, centerShift(app.frameWidth())].map(dx => SLIDER.x + 4 + dx).find(x => { // число: 4 px — на бегунке
        app.input({ kind: 'move', x, y }); app.tick(0);
        app.input({ kind: 'down', x, y, button: 0, qualifier: 0 }); app.tick(0);
        if (app.shell.sliderDrag != null) return true;
        app.input({ kind: 'up', x, y, button: 0, qualifier: 0 }); app.tick(0);
        return false;
      });
      expect(x0).toBeDefined();
      if (x0 === undefined) return;
      for (let x = x0; x <= x0 + 90; x += 6) { app.input({ kind: 'move', x, y }); app.tick(0); }
      expect(app.realmView()!.scale).toBeGreaterThan(50); // этап 82: sliderDrag — точка взятия, значение — у вида
      for (let x = x0 + 90; x >= x0; x -= 6) { app.input({ kind: 'move', x, y }); app.tick(0); }
      app.input({ kind: 'up', x: x0, y, button: 0, qualifier: 0 }); app.tick(0);
      expect(app.shell.sliderDrag).toBeNull();
      expect(app.log.filter(a => a.type === 'timeScale').length).toBeGreaterThan(2);
      const fresh = app.sound!.log.slice(before);
      expect(fresh.filter(l => 'file' in l && /slider3/.test(String(l.file)))).toEqual([]);
      expect(fresh.filter(l => l.ev === 'play' || l.ev === 'loop')).toEqual([]);
    });
  }
});
