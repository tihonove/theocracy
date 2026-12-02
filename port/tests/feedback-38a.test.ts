// Этап 38, замечание человека 19 (stages/38-feedback-8/out/feedback-19.md): «не работает прокрутка в списке отрядов — когда
// выделено много юнитов, видно только 3; там есть бегунок, и в оригинале прокрутка работала». Тем же кодом страницы игры
// (AppSession, ввод — события мыши и клавиш, как играет человек) по ходу эталона e38-slider (stages/38-feedback-8/src/oracle/
// slider.txt: новая партия → пробел → рамка на всё окно карты (7 каст) → щелчки по дорожке и стрелкам → бегунок вправо шагами
// по 8 пикс. → влево до упора → на середину → снять → снова рамка). Значение ползунка по кадрам эталона — таблица ниже
// (номера значков у эталона: какие касты видны). БАГ ПОРТА: бегунок не брался вовсе — прокрутки не было.
// Механизм (📖 cVODragBox::Process, cVOSlider::Notify, FUN_080cd200, cVOManPanel::vslot2; ✅ e38-slider, e38-reentry,
// e38-newload) — view/panels/province/men.ts, app/panels/men-slider.ts.
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { KEY_SPACE, panelUi } from '../src/app/panels.ts';
import { menScrollValue, menThumbOf, menScrollRange } from '../src/view/panels/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import type { TextButton } from '../src/view/index.ts';
import { SEL_ALL } from './lib/fb38.ts';

const files = diskFiles();
type Pt = { x: number; y: number };
const FRAME = 83_334; // число: кадр провинции, мкс
const SLIDE = 14; // число: кадров выезда боковой панели (12) с запасом
const KEY_ENTER = 0x48, KEY_ESC = 1; // число: eKeyCode Return, Escape
const HOME_ON_REALM = { x: 421, y: 352 }; // число: 25 на карте Realm (play.txt эталона)
// точки — как у эталона (slider.txt)
const BAND: [Pt, Pt] = [{ x: 2, y: 32 }, { x: 636, y: 566 }]; // число: рамка на всё окно карты
const TRACK_RIGHT = { x: 763, y: 201 }, ARROW_L = { x: 655, y: 175 }, ARROW_R = { x: 773, y: 175 }; // число: дорожка, места стрелок
const GRAB = { x: 669, y: 201 }; // число: бегунок у левого края (663 + 6)
const EMPTY = { x: 300, y: 520 }; // число: пустая земля
/** x указателя → значение по кадрам эталона d08 … d121 (кадр d104 — указатель ниже дорожки, y = 230: y не важен). */
const DRAG_STEPS: [number, number, number, number][] = [ // число: [x, y, x бегунка, значение] — кадры e38-slider
  [677, 201, 8, 0], [685, 201, 16, 0], [693, 201, 24, 0], [701, 201, 32, 1], [709, 201, 40, 1], [717, 201, 48, 1],
  [725, 201, 56, 2], [733, 201, 64, 2], [741, 201, 72, 2], [749, 201, 80, 3], [757, 201, 88, 3], [765, 201, 96, 3],
  [773, 230, 104, 4], [790, 201, 104, 4],
];

const center = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
const ev = (app: AppSession, e: Parameters<AppSession['input']>[0]) => { app.input(e); app.tick(0); };
const move = (app: AppSession, p: Pt) => ev(app, { kind: 'move', ...p });
const down = (app: AppSession, p: Pt, button = 0) => ev(app, { kind: 'down', ...p, button });
const up = (app: AppSession, p: Pt, button = 0) => ev(app, { kind: 'up', ...p, button });
function click(app: AppSession, p: Pt, button = 0) { move(app, p); down(app, p, button); up(app, p, button); }
function band(app: AppSession) { move(app, BAND[0]); down(app, BAND[0]); move(app, { x: 200, y: 200 }); move(app, { x: 450, y: 400 }); move(app, BAND[1]); up(app, BAND[1]); app.tick(FRAME); } // этап 50 (п. 12): выделение — трубой, показ (панель, указатель) — с кадра
const key = (app: AppSession, code: number) => ev(app, { kind: 'key', code, qualifier: 0 });
/** Значение ползунка и x бегунка, как их видит панель людей (PanelUi.menScroll). */
const scroll = (app: AppSession) => panelUi(app.shell.prov!.panels!, { selectedMen: app.shell.prov!.selectedMen, selectedBuilding: null }, null).menScroll;

async function inProvince(): Promise<AppSession> {
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
  click(app, center(app.lay.menu.buttons.find((b: TextButton) => b.id === 'single')!.rect));
  key(app, KEY_ENTER); // Ok заставки
  await app.settled(); app.tick(0);
  key(app, KEY_SPACE); // боковая панель
  for (let k = 0; k < SLIDE; k++) app.tick(FRAME);
  return app;
}

describe('строка 19: прокрутка блока значков каст (ввод мышью, ход эталона e38-slider)', () => {
  it('рамка → 7 каст, значение 1 (вход); дорожка и стрелки — ничего; бегунок — значения по кадрам; снять/выделить — бегунок к краю', async () => {
    const app = await inProvince();
    band(app);
    expect([...app.shell.prov!.selectedMen].sort((a, b) => a - b)).toEqual(SEL_ALL);
    expect(scroll(app)).toEqual({ value: 1, thumb: 0 }); // кадр sel: прокручено на 1 при бегунке у края
    click(app, TRACK_RIGHT); expect(scroll(app)).toEqual({ value: 1, thumb: 0 }); // кадр track-right
    click(app, ARROW_L); click(app, ARROW_R); expect(scroll(app)).toEqual({ value: 1, thumb: 0 }); // кадр arrows
    move(app, GRAB); down(app, GRAB);
    for (const [x, y, thumb, value] of DRAG_STEPS) { move(app, { x, y }); expect(scroll(app), `x ${x}`).toEqual({ value, thumb }); }
    up(app, { x: 790, y: 201 });
    move(app, { x: 400, y: 560 }); expect(scroll(app)).toEqual({ value: 4, thumb: 104 }); // кадр right-end: отпущен — остался
    move(app, { x: 773, y: 201 }); down(app, { x: 773, y: 201 }); move(app, { x: 720, y: 201 }); move(app, { x: 669, y: 201 }); move(app, { x: 600, y: 201 }); up(app, { x: 600, y: 201 });
    expect(scroll(app)).toEqual({ value: 0, thumb: 0 }); // кадр left-end
    move(app, GRAB); down(app, GRAB); move(app, { x: 700, y: 201 }); move(app, { x: 730, y: 201 }); up(app, { x: 730, y: 201 });
    expect(scroll(app)).toEqual({ value: 2, thumb: 61 }); // кадр mid
    expect(app.shell.prov!.selectedMen.length).toBe(SEL_ALL.length); // отпускание над картой — не рамка и не щелчок по земле
    click(app, EMPTY); expect(app.shell.prov!.selectedMen).toEqual([]); // кадр none
    band(app); expect(scroll(app)).toEqual({ value: 2, thumb: 0 }); // кадр resel: бегунок к краю, значение осталось
  });

  it('значок прокрученной очереди — свой: щелчок по первому видимому при значении 4 снимает касту 26; значение прижато к диапазону', async () => {
    const app = await inProvince();
    band(app);
    move(app, GRAB); down(app, GRAB); move(app, { x: 790, y: 201 }); up(app, { x: 790, y: 201 });
    expect(scroll(app)).toEqual({ value: 4, thumb: 104 });
    const castes = () => [...new Set(app.game!.state.save.game.realm.provinces.items[25]!.men[0]!.singles.concat(app.game!.state.save.game.realm.provinces.items[25]!.men[0]!.groups.flatMap(g => [g.leader, ...g.members]))
      .filter(m => app.shell.prov!.selectedMen.includes(m.index)).map(m => m.caste))].sort((a, b) => a - b);
    expect(castes()).toEqual([1, 6, 10, 25, 26, 31, 34]); // число: касты выделенных
    click(app, { x: 677, y: 235 }); // первый видимый значок (ICON0 этапа 14) — при значении 4 это пятая каста, 26
    expect(castes()).toEqual([1, 6, 10, 25, 31, 34]); // число: касты после снятия
    move(app, { x: 400, y: 560 });
    expect(scroll(app)).toEqual({ value: 3, thumb: 104 }); // FUN_080cd200: 4 > 6 − 3 — значение 3, бегунок по нему (до упора)
  });

  it('каждый вход — значение 1 конструктора (e38-reentry: вход ×3)', async () => {
    const app = await inProvince();
    band(app);
    move(app, GRAB); down(app, GRAB); move(app, { x: 790, y: 201 }); up(app, { x: 790, y: 201 });
    expect(scroll(app)).toEqual({ value: 4, thumb: 104 });
    key(app, KEY_ESC); await app.settled(); app.tick(0);
    expect(app.shell.screen).toBe('realm');
    click(app, HOME_ON_REALM, 2); await app.settled(); app.tick(0);
    expect(app.shell.screen).toBe('game');
    for (let k = 0; k < SLIDE; k++) app.tick(FRAME);
    if (!app.shell.prov!.panels?.side.open) { key(app, KEY_SPACE); for (let k = 0; k < SLIDE; k++) app.tick(FRAME); }
    band(app);
    expect(scroll(app)).toEqual({ value: 1, thumb: 0 }); // кадры reentry, reentry2
  });

  it('формулы: GetXX·диапазон / 0xffff и бегунок по значению (cVOSlider::Notify, FUN_080cd200; ход 104)', () => {
    for (const [, , thumb, value] of DRAG_STEPS) expect(menScrollValue(thumb, 4, 104)).toBe(value); // число: диапазон 4, ход 104
    expect(menScrollValue(61, 4, 104)).toBe(2); // число: кадр mid
    expect([0, 1, 2, 3].map(v => menThumbOf(v, 3, 104))).toEqual([0, 34, 69, 104]); // число: ((v·0xffff/3) & 0xffff)·104/0xffff
    expect(menThumbOf(0, 0, 104)).toBe(0);
    expect([2, 3, 4, 7].map(menScrollRange)).toEqual([0, 0, 1, 4]);
  });
});
