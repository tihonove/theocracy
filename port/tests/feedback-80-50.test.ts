// Этап 80, замечание человека 50 (stages/80-feedback-17/out/research.md): «в Transportation Panel у списка людей каравана
// бегунок прокрутки нарисован, но не берётся». БАГ ПОРТА: ползунок людей (cVOSlider + cVODragBox, FUN_08196c70) рисовался с
// бегунком у левого края, ввода у него не было, прокрутка cClient (+0x74) всегда 0. У оригинала прокрутка — только
// перетаскиванием бегунка (cVODragBox::Process libmvos 0x97ed0 → cVOSlider::Notify 0x82cea60 → cTradeVOCore::cClient::Notify
// 0x82d6000: +0x74 = значение); диапазон (0, n·W) ставит построитель после FUN_082cf1b0(0, −1); щелчок по дорожке, клавиши,
// колесо — ничего 📖. Тем же кодом страницы игры (AppSession; ввод — события мыши и клавиш, как играет человек): состояние
// built/fb80-caravan-scroll (у 25 отряд из 15 каст) → .tsg → Load → Realm → щелчок по отряду, второй щелчок — окно.
// Веб-режим — колесо (модификация, out/differences.md). Сохранение человека save02 (отряд 0, 3 касты) — если есть.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { AppSession } from '../src/app/session.ts';
import { saveGame } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { createFrame, type Frame } from '../src/view/index.ts';
import { paintPanel, TRADE_AT, TRADE_EXIT, tradeItemPx, tradePanel, tradePressed, tradeSliderGeom, type PanelCtx, type TradeUi } from '../src/view/panels/index.ts';
import { tradeWheelPx, WHEEL, wheelPx, type ModeId } from '../src/app/web-mode.ts';
import { keyCodeOf } from '../src/input/index.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { realmPanelCtx } from '../src/app/panels/realm.ts';

const files = diskFiles();
type Pt = { x: number; y: number };
const LOAD = { x: 43, y: 291 }, SLOT1 = { x: 400, y: 156 }; // число: Load, слот 1
const UNIT = { fb80: { x: 423, y: 355 }, h02: { x: 337, y: 357 } }; // число: отряд у города 25 (поля 10, 11 + начало карты (0, 30)); отряд 0 save02
const CLIENT = { x: TRADE_AT.x + 0x48, y: TRADE_AT.y + 0x17f, w: 0x1fc, h: 0x56 }; // число: cClient (0x48, 0x17f, 0x1fc, 0x56)
const SLIDER = { x: TRADE_AT.x + 0x47, y: TRADE_AT.y + 0x16f, w: 0x1fd, h: 0xd }; // число: cVOSlider (0x47, 0x16f, 0x1fd, 0xd)
const PAGE = 0x1fc; // число: cVOSlider +0x88 (страница)
const KEYS = ['ArrowRight', 'ArrowLeft', 'PageDown', 'End', 'Home'].map(k => keyCodeOf(k));
const HUMAN = `${process.env.HOME}/workspace/theocracy/work/human-saves`;

const HUMAN_SAVES = ['save02.tsg'].filter(n => existsSync(`${HUMAN}/${n}`));
const src: StateSource = { files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: n => (HUMAN_SAVES.includes(n) ? new Uint8Array(readFileSync(`${HUMAN}/${n}`)) : null) };
const cat = buildCatalog(readOracleDescs(), HUMAN_SAVES);

const ev = (app: AppSession, e: Parameters<AppSession['input']>[0]) => { app.input(e); app.tick(0); };
const move = (app: AppSession, p: Pt) => ev(app, { kind: 'move', ...p });
const down = (app: AppSession, p: Pt) => ev(app, { kind: 'down', ...p, button: 0 });
const up = (app: AppSession, p: Pt) => ev(app, { kind: 'up', ...p, button: 0 });
function click(app: AppSession, p: Pt) { move(app, p); down(app, p); up(app, p); }
const key = (app: AppSession, code: number) => ev(app, { kind: 'key', code, qualifier: 0 });
const trade = (app: AppSession): TradeUi => app.shell.realmPanels!.trade!;
const pos = (app: AppSession) => ({ scroll: trade(app).scroll, thumb: trade(app).thumb });
const ctx = (app: AppSession): PanelCtx => realmPanelCtx(app.realmPanelCtx()!, 0, null);

/** .tsg состояния каталога → слот 1 → Load → Realm (как человек на /play.html). */
async function loaded(state: string, mode: ModeId = 'classic'): Promise<AppSession> {
  const e = cat.find(x => x.id === state)!;
  const bytes = state.startsWith('human/') ? new Uint8Array(readFileSync(`${HUMAN}/${state.slice('human/'.length)}`)) : saveGame(await e.load(src));
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, undefined, undefined, { mode });
  await app.importSave(bytes, 0);
  click(app, LOAD); await app.settled(); app.tick(0);
  click(app, SLOT1); await app.settled(); app.tick(0);
  expect(app.shell.screen).toBe('realm');
  return app;
}
/** Щелчок по отряду (выделить), второй — Transportation Panel (FUN_081a8f60 → FUN_08196c70). */
async function openTrade(app: AppSession, at: Pt): Promise<void> {
  click(app, at); await app.settled(); app.tick(0);
  click(app, at); await app.settled(); app.tick(0);
  expect(app.shell.realmPanels?.trade).toBeTruthy();
}
/** Точка взятия бегунка (6 пикс. правее его левого края, середина по высоте). */
function knob(c: PanelCtx, u: TradeUi): Pt {
  const g = tradeSliderGeom(c, u);
  return { x: g.x + u.thumb + 6, y: g.y + (g.kh >> 1) }; // число: точка взятия 6
}
/** Ожидаемое по коду оригинала: Bound (0…ход), GetXX, cVOSlider::Notify (значение = XX·(n·W − (страница − 1)) / 0xffff). */
function expected(c: PanelCtx, u: TradeUi, thumb: number) {
  const g = tradeSliderGeom(c, u), t = Math.min(g.travel, Math.max(0, thumb));
  const xx = g.travel ? Math.trunc((t * 0xffff) / g.travel) & 0xffff : 0; // число: шкала GetXX
  return { scroll: Math.trunc((xx * g.max) / 0xffff), thumb: t };
}
function frameOf(c: PanelCtx, u: TradeUi): Frame { const f = createFrame(); paintPanel(f, tradePanel(u), { ...c, ui: { ...c.ui, pressed: tradePressed(u) } }); return f; }
const rect = (f: Frame, r: { x: number; y: number; w: number; h: number }): number[] => {
  const out: number[] = [];
  for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) out.push(f.px[y * f.width + x]!);
  return out;
};

describe('замечание 50: бегунок людей каравана в Transportation Panel', () => {
  it('fb80-caravan-scroll: 15 каст — бегунок уже дорожки; ширина и диапазон по FUN_08196c70', async () => {
    const app = await loaded('built/fb80-caravan-scroll');
    await openTrade(app, UNIT.fb80);
    const c = ctx(app), u = trade(app), W = tradeItemPx(c.res), n = u.clients.length;
    expect(W).toBe(44); // число: ширина pap4 (DAT_085a9b00)
    expect(n).toBe(15); // число: 13 одиночек + погонщик + лама
    const g = tradeSliderGeom(c, u);
    // FUN_08196c70: диапазон (0, n·W); бегунок (w − 4)·0x1fc / (n·W + 1), не меньше h − 4; значение до n·W − (0x1fc − 1)
    expect(g.kw).toBe(Math.trunc(((0x1fd - 4) * PAGE) / (n * W + 1))); // число: w − 4
    expect([g.kw, g.travel, g.max]).toEqual([388, 117, 153]); // число: 505·508/661; 505 − 388; 660 − 507
    expect(pos(app)).toEqual({ scroll: 0, thumb: 0 }); // построитель: значение 0, бегунок у левого края
  }, 300_000);

  it('классика: дорожка и клавиши — ничего; бегунок тащится (Bound, GetXX, Notify), люди едут; Exit и снова — сброс; колеса нет', async () => {
    const app = await loaded('built/fb80-caravan-scroll');
    await openTrade(app, UNIT.fb80);
    const c = ctx(app), u0 = trade(app), f0 = frameOf(c, u0), save0 = saveGame(app.realmPanelCtx()!.state);
    const g = tradeSliderGeom(c, u0);
    click(app, { x: g.x + g.kw + 40, y: g.y + 4 }); // число: дорожка правее бегунка
    for (const k of KEYS) key(app, k);
    expect(pos(app)).toEqual({ scroll: 0, thumb: 0 });
    expect(app.shell.realmPanels?.trade).toBeTruthy();
    const k = knob(c, u0);
    move(app, k); down(app, k);
    expect(trade(app).grab).toBe(6); // число: точка взятия
    for (const dx of [1, 10, 30, 600, 560, -40]) {
      move(app, { x: k.x + dx, y: k.y + 3 });
      expect(pos(app), `сдвиг ${dx}`).toEqual(expected(c, u0, dx));
      const f = frameOf(c, trade(app)), t = trade(app).thumb;
      // бегунок нарисован в +2 + место: его пиксели — те же, что у бегунка у края (фактура от угла бегунка)
      expect(rect(f, { x: g.x + t, y: g.y, w: g.kw, h: g.kh }), `бегунок, сдвиг ${dx}`).toEqual(rect(f0, { x: g.x, y: g.y, w: g.kw, h: g.kh }));
      if (trade(app).scroll > 0) expect(rect(f, CLIENT), `люди сдвинуты, ${dx}`).not.toEqual(rect(f0, CLIENT));
    }
    move(app, { x: k.x + 600, y: k.y }); // до упора вправо
    expect(pos(app)).toEqual({ scroll: g.max, thumb: g.travel });
    up(app, { x: k.x + 600, y: k.y });
    move(app, { x: k.x + 100, y: k.y }); // отпущен — не едет
    expect(pos(app)).toEqual({ scroll: g.max, thumb: g.travel });
    // вернуть влево (взят заново в новом месте)
    const k2 = knob(c, trade(app));
    move(app, k2); down(app, k2); move(app, { x: k2.x - 700, y: k2.y }); up(app, { x: k2.x - 700, y: k2.y });
    expect(pos(app)).toEqual({ scroll: 0, thumb: 0 });
    expect(rect(frameOf(c, trade(app)), { x: TRADE_AT.x, y: TRADE_AT.y, w: 656, h: 509 })).toEqual(rect(f0, { x: TRADE_AT.x, y: TRADE_AT.y, w: 656, h: 509 })); // число: окно 656×509
    expect(saveGame(app.realmPanelCtx()!.state), 'симуляция не тронута').toEqual(save0);
    // Exit и снова открыть — значение 0, бегунок у края (построитель заново)
    move(app, k); down(app, k); move(app, { x: k.x + 50, y: k.y }); up(app, { x: k.x + 50, y: k.y });
    expect(trade(app).scroll).toBeGreaterThan(0);
    click(app, { x: TRADE_AT.x + TRADE_EXIT.x + 20, y: TRADE_AT.y + TRADE_EXIT.y + 8 }); await app.settled(); app.tick(0); // число: середина кнопки Exit
    expect(app.shell.realmPanels?.trade ?? null).toBe(null);
    await openTrade(app, UNIT.fb80);
    expect(pos(app)).toEqual({ scroll: 0, thumb: 0 });
    // классика: колесо не забирается
    expect(app.wheel(CLIENT.x + 100, CLIENT.y + 20, WHEEL.stepPx)).toBe(false);
    expect(pos(app)).toEqual({ scroll: 0, thumb: 0 });
  }, 300_000);

  it('веб-режим: колесо над людьми или ползунком — портрет за щелчок, в пределах [0, max]; мимо — не забрано; бегунок тащится дальше', async () => {
    const app = await loaded('built/fb80-caravan-scroll', 'web');
    const st = app.shell.realmPanels!;
    // окно открываем как построитель (щелчок по отряду в широком Realm — свои координаты слоя; путь мышью — e2e)
    const { tradeUiOf } = await import('../src/view/panels/index.ts');
    app.shell = { ...app.shell, realmPanels: { ...st, trade: tradeUiOf(app.realmPanelCtx()!.state, 0, app.params) } };
    const c = ctx(app), u0 = trade(app), W = tradeItemPx(c.res), g = tradeSliderGeom(c, u0), dx = (app.frameWidth() - 800) / 2; // число: окно по центру широкого кадра
    expect(wheelPx(0, WHEEL.notchPx, 0).px).toBe(WHEEL.stepPx);
    expect(tradeWheelPx(WHEEL.stepPx, W)).toBe(W); // щелчок — портрет
    expect(app.wheel(CLIENT.x + 100 + dx, CLIENT.y + 20, WHEEL.stepPx)).toBe(true);
    expect(pos(app)).toEqual({ scroll: W, thumb: Math.round((W * g.travel) / g.max) });
    for (let k = 0; k < 10; k++) app.wheel(SLIDER.x + 200 + dx, SLIDER.y + 5, WHEEL.stepPx); // число: над ползунком
    expect(pos(app)).toEqual({ scroll: g.max, thumb: g.travel });
    for (let k = 0; k < 10; k++) app.wheel(CLIENT.x + 100 + dx, CLIENT.y + 20, -WHEEL.stepPx);
    expect(pos(app)).toEqual({ scroll: 0, thumb: 0 });
    expect(app.wheel(400 + dx, 120, WHEEL.stepPx)).toBe(false); // число: верх окна — не забрано
    app.wheel(CLIENT.x + 100 + dx, CLIENT.y + 20, WHEEL.stepPx);
    // после колеса бегунок берётся там, где нарисован, и тащится по формулам оригинала (ввод — в широком кадре со сдвигом)
    const k = knob(c, trade(app)), t0 = trade(app).thumb;
    move(app, { x: k.x + dx, y: k.y }); down(app, { x: k.x + dx, y: k.y }); move(app, { x: k.x + dx + 7, y: k.y }); up(app, { x: k.x + dx + 7, y: k.y });
    expect(pos(app)).toEqual(expected(c, u0, t0 + 7));
  }, 300_000);

  it.skipIf(!HUMAN_SAVES.includes('save02.tsg'))('сохранение человека save02, отряд 0 (3 касты): люди влезают — бегунок во всю дорожку, хода нет (как у оригинала)', async () => {
    const app = await loaded('human/save02.tsg');
    await openTrade(app, UNIT.h02);
    const c = ctx(app), u = trade(app), g = tradeSliderGeom(c, u);
    expect(u.clients.length).toBe(3); // число: из сохранения человека
    expect([g.kw, g.travel, g.max]).toEqual([0x1fd - 4, 0, 0]); // число: w − 4 — ход 0
    const k = knob(c, u);
    move(app, k); down(app, k); move(app, { x: k.x + 100, y: k.y }); up(app, { x: k.x + 100, y: k.y });
    expect(pos(app)).toEqual({ scroll: 0, thumb: 0 });
  }, 300_000);
});
