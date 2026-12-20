// Этап 80, критерий 4 (stages/80-feedback-17/out/research-lists.md): остальные списки и ползунки с бегунком (cVOSlider +
// cVODragBox) — бегунок берётся и тащится, значение меняется, отпущенный — остаётся. Ошибка замечаний 19, 49, 50 — «бегунок
// нарисован, но не берётся». Тем же кодом страницы игры (AppSession; ввод — события мыши и клавиш, как играет человек) в
// классике и в веб-режиме ШИРОКОГО кадра (как у человека на /play.html: окна Realm и Province Info — по центру, боковая
// панель провинции — у правого края). Точная сверка значений с эталоном — в своих тестах (feedback-38a, tails3-unitreq,
// tails3-team, panels-v2-settings, feedback-78-49): здесь — что бегунок вообще берётся на пути человека в обоих режимах.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { AppSession } from '../src/app/session.ts';
import { KEY_SPACE, panelUi } from '../src/app/panels.ts';
import { saveGame } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import type { TextButton } from '../src/view/index.ts';
import {
  INFO_SCROLL_IDLE, infoSliderGeom, MUSIC_SLIDER, settingsKnobAt, SETTINGS_AT, SLIDERS, unitReqThumbAt, type InfoScroll, type PanelCtx, type SettingsUi,
} from '../src/view/panels/index.ts';
import { keyCodeOf } from '../src/input/index.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import type { ModeId } from '../src/app/web-mode.ts';
import { SEL_ALL } from './lib/fb38.ts';

const files = diskFiles();
type Pt = { x: number; y: number };
const WIDE = 1280; // число: ширина логического кадра веб-режима (окно 16:9 высотой 600)
const SCREEN = 800; // число: ширина кадра оригинала
const LOAD = { x: 43, y: 291 }, SLOT1 = { x: 400, y: 156 }, HOME_ON_REALM = { x: 421, y: 352 }; // число: Load, слот 1, 25 на карте Realm
const UNITS_25 = { x: 422, y: 357 }; // число: отряды у 25 (m_unitreq.py этапа 40)
const KEY_ENTER = 0x48, KEY_I = 0x14, KEY_O = 0x1a; // число: eKeyCode Return, i, o
const FRAME = 83_334, SLIDE = 14; // число: кадр провинции, мкс; кадров выезда боковой панели с запасом

const src: StateSource = { files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null };
const cat = buildCatalog(readOracleDescs(), []);

/** Точка логического кадра fw × 600 для точки игры (кадр 800×600) в слое center (окна Realm, Province Info, TeamHandler):
 *  обратное к преобразованию сессии (toScreen: сдвиг на центр, строки широкого Realm). Кадр оригинала — как есть. */
function rawCenter(app: AppSession, p: Pt): Pt {
  if (app.frameWidth() === SCREEN) return p;
  const a = app as unknown as { toScreen(q: Pt): Pt };
  for (let x = 1; x < app.frameWidth() - 1; x++) { const q = a.toScreen({ x, y: p.y }); if (q.x === p.x && q.y === p.y) return { x, y: p.y }; }
  throw new Error(`точки (${p.x}, ${p.y}) нет в широком кадре`);
}
type Map = (app: AppSession, p: Pt) => Pt;
const asIs: Map = (_app, p) => p;
const ev = (app: AppSession, e: Parameters<AppSession['input']>[0]) => { app.input(e); app.tick(0); };
const move = (app: AppSession, p: Pt, m: Map = rawCenter) => ev(app, { kind: 'move', ...m(app, p) });
const down = (app: AppSession, p: Pt, m: Map = rawCenter, button = 0) => ev(app, { kind: 'down', ...m(app, p), button });
const up = (app: AppSession, p: Pt, m: Map = rawCenter, button = 0) => ev(app, { kind: 'up', ...m(app, p), button });
function click(app: AppSession, p: Pt, m: Map = rawCenter, button = 0) { move(app, p, m); down(app, p, m, button); up(app, p, m, button); }
const key = (app: AppSession, code: number) => ev(app, { kind: 'key', code, qualifier: 0 });
/** Протащить: взять в from, вести шагами по 4 пикс. до to, отпустить там. */
function drag(app: AppSession, from: Pt, to: Pt, m: Map = rawCenter, onStep?: () => void) {
  move(app, from, m); down(app, from, m);
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y)) / 4)); // число: шаг 4 пикс.
  for (let k = 1; k <= n; k++) { move(app, { x: Math.round(from.x + ((to.x - from.x) * k) / n), y: Math.round(from.y + ((to.y - from.y) * k) / n) }, m); onStep?.(); }
  up(app, to, m);
}

/** Состояние каталога → .tsg → слот 1 → Load → Realm (как человек на /play.html). Веб — широкий кадр. */
async function loaded(state: string, mode: ModeId): Promise<AppSession> {
  const e = cat.find(x => x.id === state)!;
  expect(e, state).toBeTruthy();
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, undefined, undefined, { mode });
  if (mode === 'web') app.resize(WIDE);
  await app.importSave(saveGame(await e.load(src)), 0);
  click(app, LOAD); await app.settled(); app.tick(0);
  click(app, SLOT1); await app.settled(); app.tick(0);
  await app.settled(); app.tick(0); // веб: фон широкого Realm собирается асинхронно
  expect(app.shell.screen).toBe('realm');
  return app;
}
/** Realm → правый щелчок по 25 → провинция. */
async function enter25(app: AppSession): Promise<void> {
  click(app, HOME_ON_REALM, rawCenter, 2); await app.settled(); app.tick(0);
  expect(app.shell.screen).toBe('game');
  expect(app.shell.province).toBe(25);
}

const MODES: ModeId[] = ['classic', 'web'];

describe('этап 80, критерий 4: бегунки списков и ползунков берутся (классика и широкий веб-кадр)', () => {
  for (const mode of MODES) {
    it(`${mode}: список отрядов Realm (cUnitReq, 7 отрядов у 25) — бегунок тащится, список едет, отпущен — остался`, async () => {
      const app = await loaded('built/trade-seven', mode);
      click(app, UNITS_25);
      const u0 = app.shell.realmPanels?.unitReq;
      expect(u0?.units.length).toBe(7); // число: 7 отрядов — бегунок меньше дорожки
      const grab = { x: 506, y: 250 }; // число: точка взятия эталона e40-unitreq (бегунок вверху)
      expect(unitReqThumbAt(u0!, grab.x, grab.y)).not.toBeNull();
      click(app, { x: grab.x, y: grab.y + 70 }); // число: щелчок по дорожке ниже бегунка — у cVODragBox ничего
      expect(app.shell.realmPanels!.unitReq!.scroll).toBe(0);
      const seen: number[] = [];
      drag(app, grab, { x: grab.x, y: grab.y + 60 }, rawCenter, () => seen.push(app.shell.realmPanels!.unitReq!.scroll)); // число: за низ хода
      expect(Math.max(...seen)).toBe(2); // число: 7 − 5 строк — наибольшее значение
      expect(app.shell.realmPanels!.unitReq!.scroll).toBe(2);
      expect(app.shell.realmPanels!.unitReq!.drag ?? null).toBeNull();
      move(app, { x: 300, y: 500 }); // число: отпущенный бегунок за мышью не идёт
      expect(app.shell.realmPanels!.unitReq!.scroll).toBe(2);
    }, 120000);

    it(`${mode}: Settings из Realm (cOptionsPanel, клавиша o) — каждый ползунок тащится вправо и обратно`, async () => {
      const app = await loaded('built/trade-seven', mode);
      key(app, KEY_O);
      expect(app.shell.realmPanels?.settings).toBeTruthy();
      const ctx = { res: app.res } as unknown as PanelCtx;
      const ui = (): SettingsUi => app.shell.realmPanels!.settings!;
      const ids = [...Object.keys(SLIDERS), ...(ui().music === undefined ? [] : ['music'])];
      expect(ids.length).toBeGreaterThanOrEqual(3); // число: Soundfx, Ambient, Scroll (+ музыка порта)
      for (const id of ids) {
        const yy = SETTINGS_AT.y + (id === 'music' ? MUSIC_SLIDER : SLIDERS[id as keyof typeof SLIDERS]).y + 2; // число: внутри бегунка
        const findKnob = (y: number) => { for (let x = SETTINGS_AT.x; x < SETTINGS_AT.x + 300; x++) if (settingsKnobAt(ctx, ui(), x, y)?.slider === id) return x; return null; }; // число: левая часть окна с запасом
        const x0 = findKnob(yy);
        expect(x0, `${id}: бегунок`).not.toBeNull();
        const before = JSON.stringify(ui());
        const sl = id === 'music' ? MUSIC_SLIDER : SLIDERS[id as keyof typeof SLIDERS];
        const d = x0! - (SETTINGS_AT.x + sl.x) > 30 ? -40 : 40; // число: 40 пикс. (бегунок 14) — в сторону, где есть ход (музыка порта — на максимуме)
        drag(app, { x: x0! + 3, y: yy }, { x: x0! + 3 + d, y: yy });
        const x1 = findKnob(yy);
        expect(JSON.stringify(ui()), `${id}: значение`).not.toBe(before);
        expect(x1 !== null && x1 !== x0, `${id}: бегунок переехал (${x0} → ${x1})`).toBe(true);
        expect(ui().drag ?? null).toBeNull();
        drag(app, { x: x1! + 3, y: yy }, { x: x0! + 3, y: yy });
        expect(Math.abs(findKnob(yy)! - x0!), `${id}: вернулся`).toBeLessThanOrEqual(2); // число: округление значения
      }
    }, 120000);

    it(`${mode}: Settings из провинции (кнопка верхней полосы, окно поверх широкой провинции) — ползунок Soundfx тащится`, async () => {
      const app = await loaded('built/trade-seven', mode);
      await enter25(app);
      click(app, { x: 0x6c + 10, y: 3 + 8 }, asIs); // число: кнопка sound (0x6c, 3), сообщение 0xba — левая часть полосы
      const ui = (): SettingsUi | undefined => app.shell.windows?.settings ?? undefined;
      expect(ui()).toBeTruthy();
      const cx = (app.frameWidth() - SCREEN) / 2; // окно поверх широкой провинции — по центру (wideShift cx)
      const win: Map = (_a, p) => ({ x: p.x + cx, y: p.y });
      const ctx = { res: app.res } as unknown as PanelCtx;
      const y = SETTINGS_AT.y + SLIDERS.sfx.y + 2; // число: внутри бегунка
      const knob = () => { for (let x = SETTINGS_AT.x; x < SETTINGS_AT.x + 300; x++) if (settingsKnobAt(ctx, ui()!, x, y)?.slider === 'sfx') return x; return null; }; // число: левая часть окна
      const x0 = knob();
      expect(x0).not.toBeNull();
      const v0 = ui()!.settings.volume;
      const d = x0! - (SETTINGS_AT.x + SLIDERS.sfx.x) > 30 ? -40 : 40; // число: 40 пикс. в сторону, где есть ход
      drag(app, { x: x0! + 3, y }, { x: x0! + 3 + d, y }, win);
      expect(ui()!.settings.volume).not.toBe(v0);
      expect(Math.sign(ui()!.settings.volume - v0)).toBe(Math.sign(d));
    }, 120000);

    it(`${mode}: TeamHandler (13 командиров, > 170 «одиноких») — оба бегунка тащатся`, async () => {
      const app = await loaded('built/t40-team-lonely', mode);
      await enter25(app);
      key(app, keyCodeOf('t')); await app.settled(); app.tick(0);
      expect(app.shell.team).toBeTruthy();
      const ldr = { x: 661, y: 172 }, lonely = { x: 68, y: 58 }; // число: точки взятия эталона e40-team (бегунки вверху)
      drag(app, ldr, { x: ldr.x, y: ldr.y + 160 }); // число: y 160 от взятия
      expect(app.shell.team!.ldrScroll).toBeGreaterThan(100); // число: e40-team — y 160 → значение 133
      drag(app, lonely, { x: lonely.x, y: lonely.y + 600 }); // число: за низ хода
      expect(app.shell.team!.lonelyScroll).toBe(92); // число: 12 рядов·0x30 − 0x1e4 ✅ память эталона
      const l = app.shell.team!.ldrScroll;
      move(app, { x: 400, y: 300 });
      expect(app.shell.team!.ldrScroll).toBe(l);
    }, 120000);

    it(`${mode}: Province Info из провинции (список построек) — бегунок тащится и в широком кадре`, async () => {
      const app = await loaded('built/fb78-info-scroll', mode);
      await enter25(app);
      key(app, KEY_I); await app.settled(); app.tick(0);
      expect(app.shell.prov?.panels?.info).toBe(true);
      const sc = (): InfoScroll => app.shell.prov?.panels?.infoScroll ?? INFO_SCROLL_IDLE;
      const g = infoSliderGeom(app.panelCtx()!, 0);
      const k = { x: g.x + 2 + (g.kw >> 1), y: g.y + 2 + 6 }; // число: рамка 2, точка взятия 6
      drag(app, k, { x: k.x, y: k.y + 300 }); // число: за низ хода
      expect(sc()[0]!.value).toBe(g.max);
      expect(sc()[0]!.thumb).toBe(g.travel);
    }, 120000);

    it(`${mode}: блок значков каст группы (cVOManBar, 7 каст) — бегунок тащится и у правого края широкого кадра`, async () => {
      const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, undefined, undefined, { mode });
      if (mode === 'web') app.resize(WIDE);
      const menu = app.lay.menu.buttons.find((b: TextButton) => b.id === 'single')!.rect;
      click(app, { x: menu.x + (menu.w >> 1), y: menu.y + (menu.h >> 1) });
      key(app, KEY_ENTER); await app.settled(); app.tick(0);
      expect(app.shell.screen).toBe('game');
      key(app, KEY_SPACE);
      for (let k = 0; k < SLIDE; k++) app.tick(FRAME);
      const dx = app.frameWidth() - SCREEN; // боковая панель широкого кадра — у правого края (wideShift)
      const side: Map = (_a, p) => ({ x: p.x + dx, y: p.y });
      const b0 = { x: 2, y: 32 }, b1 = { x: 636 + dx, y: 566 }; // число: рамка на всё окно карты (e38-slider), окно карты шире на dx
      move(app, b0, asIs); down(app, b0, asIs); move(app, { x: 200, y: 200 }, asIs); move(app, { x: 450, y: 400 }, asIs); move(app, b1, asIs); up(app, b1, asIs); app.tick(FRAME);
      const sel = [...app.shell.prov!.selectedMen].sort((a, b) => a - b);
      if (mode === 'classic') expect(sel).toEqual(SEL_ALL); else expect(sel).toEqual(expect.arrayContaining(SEL_ALL)); // широкое окно карты — рамка шире
      const scroll = () => panelUi(app.shell.prov!.panels!, { selectedMen: app.shell.prov!.selectedMen, selectedBuilding: null }, null).menScroll;
      expect(scroll()).toEqual({ value: 1, thumb: 0 }); // e38-slider: при входе значение 1, бегунок у края
      drag(app, { x: 669, y: 201 }, { x: 790, y: 201 }, side); // число: бегунок у левого края (663 + 6) → за правый край
      if (mode === 'classic') expect(scroll()).toEqual({ value: 4, thumb: 104 }); // число: 7 − 3 каст; ход 104 ✅ e38-slider
      else { expect(scroll()!.thumb).toBe(104); expect(scroll()!.value).toBeGreaterThanOrEqual(4); } // число: ход 104; каст не меньше 7
    }, 120000);
  }
});
