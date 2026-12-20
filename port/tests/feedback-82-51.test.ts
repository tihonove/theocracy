// Этап 82, замечание 51: шкала времени Realm (cVOTime, FUN_081ae4d0; stages/82-feedback-19/out/research.md). У оригинала
// щелчок по дорожке ничего не делает (cVOSlider::vslot2 0x82ceee0), бегунок cVODragBox берётся за точку нажатия:
// место = указатель − точка взятия, Bound (0 … 83), GetXX = место·0xffff/83 & 0xffff, cVOSlider::Notify: значение =
// 1 + XX·99/0xffff, бегунок встаёт по значению (knobX); мс/сутки = ⌊1000/значение⌋ на каждое изменение (cVOTime::Notify).
// Значение ползунка держится, пока мс/сутки = ⌊1000/значение⌋ (cVOTime::vslot2), иначе — ⌊1000/мс⌋ (клавиши, загрузка).
// Таблица — числа эталона (stages/82-feedback-19/src/oracle51.py, кадры work/82-feedback-19/oracle51, сохранения save00…02).
// Классика и веб широкого кадра — один путь оболочки.
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { centerShift } from '../src/app/web-mode.ts';
import { MS_PER_DAY_AT_SCALE_1, saveGame } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import { REGISTRY } from '../src/registry.ts';
import { muteMusicPlayer } from '../src/sound/music.ts';
import { knobX, realmKnobAt, realmSliderDragTo, realmSliderTravel, scaleOf, SLIDER } from '../src/view/index.ts';
import { shellRes } from './lib/shell-frames.ts';

const ENTER = 0x48, ESC = 1, KEY_B = 0xd; // число: eKeyCode Return, Escape, b (шкала 1)
const WEB_W = 1280; // число: ширина окна веб-режима в тесте
const Y = SLIDER.y + 15; // число: середина высоты дорожки

/** Место бегунка (от левого края дорожки) → значение и место бегунка по значению: числа эталона (кадры A/B/D, сохранения). */
const ORACLE: readonly (readonly [pos: number, value: number, knob: number])[] = [
  // ✅ кадры A-p1, A-p2, A-p5, A-p10, A-p38/A-up (save00: 21 мс), A-p60, A-p83, A-p200, A-m100 (взят за левый край)
  [1, 2, 0], [2, 3, 1], [5, 6, 4], [10, 12, 9], [38, 46, 37], [60, 72, 59], [83, 100, 83], [200, 100, 83], [-100, 1, 0],
  // ✅ B-p2, B-p5/B-up (save01: 19 мс), B-m60 (взят за правый край); D-m1, D-p3, D-far (за середину)
  [39, 47, 38], [42, 51, 41], [-23, 1, 0], [40, 48, 39], [44, 53, 43], [61, 73, 60],
];

type Pt = { x: number; y: number };
function click(app: AppSession, p: Pt): void {
  app.input({ kind: 'move', ...p }); app.tick(0);
  app.input({ kind: 'down', ...p, button: 0, qualifier: 0 }); app.tick(0);
  app.input({ kind: 'up', ...p, button: 0, qualifier: 0 }); app.tick(0);
}
const key = (app: AppSession, code: number) => { app.input({ kind: 'key', code, qualifier: 0 }); app.tick(0); };

async function inRealm(web: boolean): Promise<AppSession> {
  const app = await AppSession.open(diskFiles(), '', REGISTRY, memoryStore(), muteMusicPlayer(), { mode: web ? 'web' : 'classic' });
  if (web) app.resize(WEB_W);
  const r = app.lay.menu.buttons.find(b => b.id === 'single')!.rect;
  click(app, { x: r.x + (r.w >> 1) + centerShift(app.frameWidth()), y: r.y + (r.h >> 1) });
  key(app, ENTER); await app.settled(); app.tick(0);
  key(app, ESC); await app.settled(); app.tick(0);
  await app.settled(); app.tick(0);
  expect(app.shell.screen).toBe('realm');
  return app;
}

/** Сдвиг x окна для полосы Realm: классика — картинка по центру, широкий Realm — полоса как есть (ищем, где бегунок берётся). */
function barShift(app: AppSession): number {
  const k = knobX(app.res, app.realmView()!.scale) + 1;
  for (const dx of [0, centerShift(app.frameWidth())]) {
    app.input({ kind: 'move', x: k + dx, y: Y }); app.tick(0);
    app.input({ kind: 'down', x: k + dx, y: Y, button: 0, qualifier: 0 }); app.tick(0);
    const held = app.shell.sliderDrag != null;
    app.input({ kind: 'up', x: k + dx, y: Y, button: 0, qualifier: 0 }); app.tick(0);
    if (held) return dx;
  }
  throw new Error('бегунок не берётся');
}

const scale = (app: AppSession) => app.realmView()!.scale;
const msPerDay = (app: AppSession) => app.game!.state.save.game.realm.msPerDay;
const sent = (app: AppSession) => app.log.filter((a): a is { type: 'timeScale'; value: number } => a.type === 'timeScale' && 'value' in a).map(a => a.value);

describe('замечание 51: формула бегунка (точка взятия + Bound + GetXX · Notify)', () => {
  it('ход 83 пикс. (дорожка 104, бегунок 21); значение по месту — по коду и таблицей эталона', async () => {
    const { res } = await shellRes();
    expect(realmSliderTravel(res)).toBe(83);
    // взят за левый край (точка взятия 0): место = x − 298
    const at = (pos: number) => realmSliderDragTo(res, 0, SLIDER.x + pos);
    expect([0, 1, 2, 5, 10, 38, 39, 60, 82, 83].map(at)).toEqual([1, 2, 3, 6, 12, 46, 47, 72, 98, 100]);
    expect(at(-100)).toBe(1); // упор слева
    expect(at(200)).toBe(100); // упор справа
    // точка взятия сдвигает всё: взят за правый край (20) — то же место бегунка
    expect(realmSliderDragTo(res, 20, SLIDER.x + 38 + 20)).toBe(46);
    for (const [pos, v, k] of ORACLE) {
      expect(at(pos), `место ${pos}`).toBe(v);
      expect(knobX(res, v) - SLIDER.x, `бегунок значения ${v}`).toBe(k);
    }
  });
  it('бегунок по значению: 2 → 0, 3 → 1, 46 → 37, 47 → 38, 100 → 83 (не каждый пиксель — своё значение)', async () => {
    const { res } = await shellRes();
    expect([1, 2, 3, 46, 47, 48, 100].map(v => knobX(res, v) - SLIDER.x)).toEqual([0, 0, 1, 37, 38, 39, 83]);
  });
  it('бегунок берётся только в своём прямоугольнике (IsInFocus): точка взятия от левого края; дорожка — null', async () => {
    const { res } = await shellRes();
    const k = knobX(res, 46);
    expect(realmKnobAt(res, 46, k, Y)).toBe(0);
    expect(realmKnobAt(res, 46, k + 20, Y)).toBe(20);
    expect(realmKnobAt(res, 46, k + 21, Y)).toBeNull();
    expect(realmKnobAt(res, 46, k - 1, Y)).toBeNull();
    expect(realmKnobAt(res, 46, k + 5, SLIDER.y + 30)).toBeNull();
  });
  it('значение ползунка держится, пока мс/сутки = ⌊1000/значение⌋ (46 → 21 мс — 46, не 48); иначе ⌊1000/мс⌋ (21 → 47)', () => {
    expect(scaleOf(21, MS_PER_DAY_AT_SCALE_1, 46)).toBe(46);
    expect(scaleOf(21, MS_PER_DAY_AT_SCALE_1)).toBe(47);
    expect(scaleOf(21, MS_PER_DAY_AT_SCALE_1, 50)).toBe(47); // клавиша/загрузка поменяла мс — по мс
    expect(scaleOf(20, MS_PER_DAY_AT_SCALE_1, 46, true)).toBe(46); // взят — без сверки
    expect(scaleOf(166, MS_PER_DAY_AT_SCALE_1)).toBe(6);
  });
});

for (const web of [false, true]) {
  describe(`замечание 51, ${web ? 'веб (широкий кадр)' : 'классика'}: путь человека`, () => {
    it('дорожка — ничего; взят за левый край — тянется на точку нажатия; упоры; отпустили — значение остаётся', async () => {
      const app = await inRealm(web);
      key(app, KEY_B); // шкала 1: бегунок у левого края (298)
      expect(scale(app)).toBe(1);
      const dx = barShift(app), n0 = sent(app).length;
      // щелчок по дорожке справа и слева от бегунка, нажать на дорожке и вести — ничего
      click(app, { x: SLIDER.x + 100 + dx, y: Y });
      app.input({ kind: 'down', x: SLIDER.x + 90 + dx, y: Y, button: 0, qualifier: 0 }); app.tick(0);
      expect(app.shell.sliderDrag).toBeNull();
      app.input({ kind: 'move', x: SLIDER.x + 40 + dx, y: Y }); app.tick(0);
      app.input({ kind: 'up', x: SLIDER.x + 40 + dx, y: Y, button: 0, qualifier: 0 }); app.tick(0);
      expect(sent(app).length).toBe(n0);
      expect(scale(app)).toBe(1);
      // взят за левый край (точка взятия 0)
      const x0 = SLIDER.x + dx;
      app.input({ kind: 'move', x: x0, y: Y }); app.tick(0);
      app.input({ kind: 'down', x: x0, y: Y, button: 0, qualifier: 0 }); app.tick(0);
      expect(app.shell.sliderDrag).toBe(0);
      const steps: [number, number][] = [[1, 2], [2, 3], [5, 6], [10, 12], [38, 46], [200, 100], [-100, 1], [38, 46]];
      for (const [d, v] of steps) {
        app.input({ kind: 'move', x: x0 + d, y: Y + 200 }); app.tick(0); // строка не важна
        expect(scale(app), `+${d}`).toBe(v);
        expect(msPerDay(app)).toBe(Math.floor(1000 / v)); // число: мс/сутки = ⌊1000/шкала⌋ — на каждое движение
      }
      app.input({ kind: 'up', x: x0 + 38, y: Y, button: 0, qualifier: 0 }); app.tick(0);
      expect(app.shell.sliderDrag).toBeNull();
      expect(scale(app)).toBe(46); // 21 мс/сутки, бегунок по 46, а не по ⌊1000/21⌋ = 47
      expect(msPerDay(app)).toBe(21);
      expect(sent(app).slice(n0)).toEqual([2, 3, 6, 12, 46, 100, 1, 46]);
      // взят за правый край (бегунок значения 46 — в 298 + 37): +2 → место 39 → 47; за левый упор → 1; к месту 22 → 27
      const r = SLIDER.x + 37 + 20 + dx;
      app.input({ kind: 'move', x: r, y: Y }); app.tick(0);
      app.input({ kind: 'down', x: r, y: Y, button: 0, qualifier: 0 }); app.tick(0);
      expect(app.shell.sliderDrag).toBe(20);
      expect(scale(app)).toBe(46); // взяли — не сдвинулся
      app.input({ kind: 'move', x: r + 1, y: Y }); app.tick(0);
      expect(scale(app)).toBe(46); // место 38 — то же значение
      app.input({ kind: 'move', x: r + 2, y: Y }); app.tick(0);
      expect(scale(app)).toBe(47);
      app.input({ kind: 'move', x: r - 60, y: Y }); app.tick(0);
      expect(scale(app)).toBe(1);
      app.input({ kind: 'move', x: SLIDER.x + 22 + 20 + dx, y: Y }); app.tick(0);
      app.input({ kind: 'up', x: SLIDER.x + 22 + 20 + dx, y: Y, button: 0, qualifier: 0 }); app.tick(0);
      expect(scale(app)).toBe(27);
      expect(msPerDay(app)).toBe(37);
      // не взят — движение ничего
      const n1 = sent(app).length;
      app.input({ kind: 'move', x: x0 + 80, y: Y }); app.tick(0);
      expect(sent(app).length).toBe(n1);
    });
    it('тот же ввод команд — то же состояние; загрузка сохранения с 21 мс/сутки — бегунок по ⌊1000/21⌋ = 47', async () => {
      const drag = async () => {
        const app = await inRealm(web);
        key(app, KEY_B);
        const dx = barShift(app), x0 = SLIDER.x + dx;
        app.input({ kind: 'move', x: x0, y: Y }); app.tick(0);
        app.input({ kind: 'down', x: x0, y: Y, button: 0, qualifier: 0 }); app.tick(0);
        app.input({ kind: 'move', x: x0 + 38, y: Y }); app.tick(0);
        app.input({ kind: 'up', x: x0 + 38, y: Y, button: 0, qualifier: 0 }); app.tick(0);
        return app;
      };
      const app = await drag(), twin = await drag();
      expect(scale(app)).toBe(46);
      const bytes = saveGame(app.game!.state);
      expect(saveGame(twin.game!.state)).toEqual(bytes); // тот же ввод — те же байты сохранения
      app.startGame(bytes); // значение ползунка в сохранение не входит — после загрузки по мс на сутки
      expect(msPerDay(app)).toBe(21);
      expect(scale(app)).toBe(47);
    });
  });
}
