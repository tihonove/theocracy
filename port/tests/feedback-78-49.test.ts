// Этап 78, замечание человека 49 (stages/78-feedback-16/out/research-49.md): «в просмотре зданий и юнитов Province Info есть
// скроллинг, и он не работает». БАГ ПОРТА: ползунки списков построек и людей (cVOScrollWindow, FUN_0808c640) рисовались с
// бегунком вверху, но не брались — ввода у них не было вовсе. У оригинала прокрутка — только перетаскиванием бегунка
// (cVODragBox::Process libmvos 0x97ed0 → cVOSlider::Notify 0x82cea60 → cVOScrollWindow::Notify 0x808d2f0: область в y = −значение);
// щелчок по дорожке, клавиши, колесо — ничего 📖. Тем же кодом страницы игры (AppSession; ввод — события мыши и клавиш, как
// играет человек): состояние built/fb78-info-scroll (25: построек 18 видов — 6 рядов, людей 17 каст) → .tsg → Load → Realm →
// 25 → i. Веб-режим — колесо (модификация, out/differences-49.md). Сохранение человека save02 (пр. 25 и 22) — если есть.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { AppSession } from '../src/app/session.ts';
import { saveGame } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { createFrame, type Frame, type TextButton } from '../src/view/index.ts';
import { INFO_PANEL, INFO_SCROLL_IDLE, infoBuildings, infoMen, infoSliderGeom, paintPanel, type InfoScroll, type PanelCtx } from '../src/view/panels/index.ts';
import { WHEEL, wheelPx } from '../src/app/web-mode.ts';
import { keyCodeOf } from '../src/input/index.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { realmPanelCtx } from '../src/app/panels/realm.ts';
import type { ModeId } from '../src/app/web-mode.ts';

const files = diskFiles();
type Pt = { x: number; y: number };
const HOME = 25; // число: Halls of Freedom
const KEY_I = 0x14, KEY_ENTER = 0x48; // число: eKeyCode i, Return
const KEY_DOWN = keyCodeOf('ArrowDown'), KEY_PGDN = keyCodeOf('PageDown');
const LOAD = { x: 43, y: 291 }, SLOT1 = { x: 400, y: 156 }, HOME_ON_REALM = { x: 421, y: 352 }; // число: Load, слот 1, 25 на карте Realm
const LIST_H = 0x87, AREA = { x: 0x29 + 0x13, y: 100 + 4 }, MEN_AREA = { x: 0x1a1 + 0x13, y: 100 + 4 }; // число: FUN_0808c640 — окно 0x87, области списков
const ROW = 0x26; // число: ряд списка (cVOScrollItem)
const HUMAN = `${process.env.HOME}/workspace/theocracy/work/human-saves`;

const HUMAN_SAVES = ['save02.tsg'].filter(n => existsSync(`${HUMAN}/${n}`));
const src: StateSource = { files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: n => (HUMAN_SAVES.includes(n) ? new Uint8Array(readFileSync(`${HUMAN}/${n}`)) : null) };
const cat = buildCatalog(readOracleDescs(), HUMAN_SAVES);

const center = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
const ev = (app: AppSession, e: Parameters<AppSession['input']>[0]) => { app.input(e); app.tick(0); };
const move = (app: AppSession, p: Pt) => ev(app, { kind: 'move', ...p });
const down = (app: AppSession, p: Pt) => ev(app, { kind: 'down', ...p, button: 0 });
const up = (app: AppSession, p: Pt) => ev(app, { kind: 'up', ...p, button: 0 });
function click(app: AppSession, p: Pt, button = 0) { move(app, p); ev(app, { kind: 'down', ...p, button }); ev(app, { kind: 'up', ...p, button }); }
const key = (app: AppSession, code: number) => ev(app, { kind: 'key', code, qualifier: 0 });
const scroll = (app: AppSession): InfoScroll => (app.shell.screen === 'game' ? app.shell.prov?.panels?.infoScroll : app.shell.realmPanels?.infoScroll) ?? INFO_SCROLL_IDLE;
const ctx = (app: AppSession): PanelCtx => app.panelCtx()!;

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
/** Realm → правый щелчок по провинции → провинция → i (Province Info). */
async function info(app: AppSession, at = HOME_ON_REALM, prov = HOME): Promise<void> {
  click(app, at, 2); await app.settled(); app.tick(0);
  expect(app.shell.screen).toBe('game');
  expect(app.shell.province).toBe(prov);
  key(app, KEY_I); await app.settled(); app.tick(0);
  expect(app.shell.prov?.panels?.info).toBe(true);
}
/** Середина бегунка списка i при прокрутке sc (точка взятия — +6 от верха). */
function knob(c: PanelCtx, i: number, sc: InfoScroll): Pt {
  const g = infoSliderGeom(c, i);
  return { x: g.x + 2 + (g.kw >> 1), y: g.y + 2 + sc[i]!.thumb + 6 }; // число: кольцо 2, точка взятия 6
}
/** Ожидаемое по коду оригинала: Bound (0…ход), GetYY, cVOSlider::Notify. */
function expected(c: PanelCtx, i: number, thumb: number) {
  const g = infoSliderGeom(c, i), t = Math.min(g.travel, Math.max(0, thumb));
  const yy = g.travel ? Math.trunc((t * 0xffff) / g.travel) & 0xffff : 0; // число: шкала GetYY
  return { value: Math.trunc((yy * g.max) / 0xffff), thumb: t };
}
function frameOf(c: PanelCtx): Frame { const f = createFrame(); paintPanel(f, INFO_PANEL, c); return f; }
/** Строки y0…y0+h столбцов x0…x0+w кадра. */
const rows = (f: Frame, x0: number, w: number, y0: number, h: number): number[] => {
  const out: number[] = [];
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) out.push(f.px[y * f.width + x]!);
  return out;
};

describe('замечание 49: прокрутка списков Province Info', () => {
  it('fb78-info-scroll: списки длиннее окна — бегунок меньше дорожки', async () => {
    const app = await loaded('built/fb78-info-scroll');
    await info(app);
    const c = ctx(app);
    expect(infoBuildings(c).length).toBeGreaterThan(12); // число: больше 4 рядов по 3 — не влезает в 0x87
    expect(infoMen(c).length).toBeGreaterThan(12);
    for (const i of [0, 1]) { const g = infoSliderGeom(c, i); expect(g.travel, `список ${i}`).toBeGreaterThan(0); expect(g.max).toBeGreaterThan(0); }
    expect(scroll(app)).toEqual(INFO_SCROLL_IDLE); // FUN_0808c640: значение 0, бегунок вверху
  }, 300_000);

  it('классика: дорожка и клавиши — ничего; бегунок построек и людей тащится (Bound, GetYY, Notify), список едет на значение', async () => {
    const app = await loaded('built/fb78-info-scroll');
    await info(app);
    const c = ctx(app), f0 = frameOf(c);
    // щелчок по дорожке ниже бегунка, клавиши ↓ / PgDn — у оригинала ничего (cVOSlider::vslot2 — звук; ввод — у cVODragBox)
    const g0 = infoSliderGeom(c, 0);
    click(app, { x: g0.x + 8, y: g0.y + 0x8a }); // число: низ дорожки (0x8c − 2)
    key(app, KEY_DOWN); key(app, KEY_PGDN);
    expect(scroll(app)).toEqual(INFO_SCROLL_IDLE);
    expect(app.shell.prov?.panels?.info).toBe(true);
    for (const i of [0, 1]) {
      const k = knob(c, i, scroll(app));
      move(app, k); down(app, k);
      for (const dy of [1, 10, 23, 300, 15, -40]) {
        move(app, { x: k.x + 3, y: k.y + dy });
        expect(scroll(app)[i], `список ${i}, сдвиг ${dy}`).toEqual(expected(c, i, dy));
        expect(scroll(app)[1 - i], 'другой список не тронут').toEqual(INFO_SCROLL_IDLE[1 - i]);
        // кадр: область списка — сдвиг клиента на значение (элементы и фон hatter.raw вместе): видимое окно = прежнее ниже на v
        const v = scroll(app)[i]!.value, a = i === 0 ? AREA : MEN_AREA, w = 300; // число: ширина сверки (внутри области)
        if (v > 0 && v < LIST_H) expect(rows(frameOf(ctx(app)), a.x, w, a.y, LIST_H - v), `кадр, значение ${v}`).toEqual(rows(f0, a.x, w, a.y + v, LIST_H - v));
      }
      move(app, { x: k.x, y: k.y + 300 }); // до упора вниз
      const end = expected(c, i, 300);
      expect(end.thumb).toBe(infoSliderGeom(c, i).travel);
      expect(end.value).toBe(infoSliderGeom(c, i).max);
      up(app, { x: k.x, y: k.y + 300 });
      move(app, { x: k.x, y: k.y + 100 }); // отпущен — не едет
      expect(scroll(app)[i]).toEqual(end);
      // вернуть вверх (бегунок взят заново в новом месте)
      const k2 = knob(c, i, scroll(app));
      move(app, k2); down(app, k2); move(app, { x: k2.x, y: k2.y - 500 }); up(app, { x: k2.x, y: k2.y - 500 });
      expect(scroll(app)[i]).toEqual({ value: 0, thumb: 0 });
    }
    // закрыть (Return) и открыть — снова вверху (FUN_0807b7e0 строит списки заново)
    const k = knob(c, 0, scroll(app));
    move(app, k); down(app, k); move(app, { x: k.x, y: k.y + 30 }); up(app, { x: k.x, y: k.y + 30 });
    expect(scroll(app)[0].value).toBeGreaterThan(0);
    key(app, KEY_ENTER); await app.settled(); app.tick(0);
    expect(app.shell.prov?.panels?.info).toBe(false);
    key(app, KEY_I); await app.settled(); app.tick(0);
    expect(scroll(app)).toEqual(INFO_SCROLL_IDLE);
    // классика: колеса нет
    expect(app.wheel(k.x, k.y + 40, ROW)).toBe(false);
    expect(scroll(app)).toEqual(INFO_SCROLL_IDLE);
  }, 300_000);

  it('веб-режим: колесо над списком — ряд за щелчок, в пределах [0, max]; бегунок — на месте значения; мимо списков — не забрано', async () => {
    const app = await loaded('built/fb78-info-scroll', 'web');
    await info(app);
    const c = ctx(app), fw = app.frameWidth(), dx = (fw - 800) / 2; // число: картинка Info по центру широкого кадра
    const over = { x: AREA.x + 50 + dx, y: AREA.y + 40 }; // число: над значками построек
    expect(wheelPx(0, WHEEL.notchPx, 0)).toEqual({ px: ROW, acc: 0 }); // щелчок колеса — ряд
    expect(app.wheel(over.x, over.y, ROW)).toBe(true);
    const g = infoSliderGeom(c, 0);
    expect(scroll(app)[0]).toEqual({ value: ROW, thumb: Math.round((ROW * g.travel) / g.max) });
    for (let k = 0; k < 10; k++) app.wheel(over.x, over.y, ROW);
    expect(scroll(app)[0]).toEqual({ value: g.max, thumb: g.travel });
    for (let k = 0; k < 10; k++) app.wheel(over.x, over.y, -ROW);
    expect(scroll(app)[0]).toEqual({ value: 0, thumb: 0 });
    expect(app.wheel(MEN_AREA.x + 50 + dx, MEN_AREA.y + 10, ROW)).toBe(true); // список людей
    expect(scroll(app)[1].value).toBe(ROW);
    expect(scroll(app)[0].value).toBe(0);
    expect(app.wheel(400 + dx, 500, ROW)).toBe(false); // число: ниже списков — не забрано
    // после колеса бегунок берётся там, где нарисован, и тащится дальше по формулам оригинала
    const k = knob(c, 1, scroll(app)), t0 = scroll(app)[1].thumb;
    move(app, k); down(app, k); move(app, { x: k.x, y: k.y + 5 }); up(app, { x: k.x, y: k.y + 5 });
    expect(scroll(app)[1]).toEqual(expected(c, 1, t0 + 5));
  }, 300_000);

  it('Province Info в Realm (i → щелчок по провинции): тот же бегунок; закрыть — сброс', async () => {
    const app = await loaded('built/fb78-info-scroll');
    key(app, KEY_I); click(app, HOME_ON_REALM); await app.settled(); app.tick(0);
    expect(app.shell.realmPanels?.info).toBe(HOME);
    const rc = app.realmPanelCtx()!, c = realmPanelCtx(rc, HOME, null);
    const k = knob(c, 0, INFO_SCROLL_IDLE);
    move(app, k); down(app, k); move(app, { x: k.x, y: k.y + 20 });
    expect(scroll(app)[0]).toEqual(expected(c, 0, 20));
    up(app, { x: k.x, y: k.y + 20 });
    key(app, KEY_ENTER); await app.settled(); app.tick(0);
    expect(app.shell.realmPanels?.info).toBe(null);
    expect(app.shell.realmPanels?.infoScroll ?? null).toBe(null);
  }, 300_000);

  it.skipIf(!HUMAN_SAVES.includes('save02.tsg'))('сохранение человека save02, пр. 25 (15 построек, 11 каст): оба бегунка тащатся до конца списка', async () => {
    const app = await loaded('human/save02.tsg');
    await info(app);
    const c = ctx(app);
    expect([infoBuildings(c).length, infoMen(c).length]).toEqual([15, 11]); // число: из сохранения человека
    for (const i of [0, 1]) {
      const k = knob(c, i, scroll(app));
      move(app, k); down(app, k); move(app, { x: k.x, y: k.y + 300 }); up(app, { x: k.x, y: k.y + 300 });
      expect(scroll(app)[i]).toEqual({ value: infoSliderGeom(c, i).max, thumb: infoSliderGeom(c, i).travel });
    }
  }, 300_000);
});
