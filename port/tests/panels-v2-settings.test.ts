// Этап 16, кусок В2: Game Settings из провинции (критерий 7) и модальность Settings / Storage Limit (критерий 8).
// Источник: cRealmMenu::Notify 0x8191d20 (Realm, FUN_08166950(p, 1)), cVOProvince::Notify case 0xba 0x80c0f3a (провинция,
// FUN_08166950(p, 0)), FUN_081ac4b0 (Storage) — все ставят окну +0x6e = 1; cVObject::ProcessTree (libmvos 0x8cb80) после
// такого ребёнка не идёт дальше — окно модально. Разбор — src/app/panels/prov-settings.ts.
// Кадры эталона — набор v2-modal (stages/16-panels-rest/src/v2_frames.py): сценарий прогоняется на AppSession порта
// (tests/lib/trade-replay.ts) с того же старта (C0 этапа 10), в каждой точке shot кадр порта сравнивается с кадром эталона
// в прямоугольнике окна; у окна в провинции — без прозрачных пикселей options.raw (режим key: под ними люди провинции ходят).
import { describe, expect, it } from 'vitest';
import { frameToRgba, type Frame, type Rect } from '../src/view/index.ts';
import { MUSIC_AREA, SETTINGS_AT, SETTINGS_BG, SETTINGS_SIZE, STORAGE_AT, STORAGE_SIZE, settingsUiOf, settingsKnobAt, SLIDERS, type PanelCtx } from '../src/view/panels/index.ts';
import { sliderKnobDx } from '../src/view/panels/realm/common.ts';
import type { GameState } from '../src/core/index.ts';
import { settingsWindowInput, PROV_SETTINGS_BUTTON } from '../src/app/panels/prov-settings.ts';
import { hasTradeSet, tradeFrame, tradeReplay, type TradeShot } from './lib/trade-replay.ts';
import type { AppSession } from '../src/app/session.ts';
import { dump } from './lib/panel-frames.ts';

const SET = 'v2-modal';
const SETTINGS: Rect = { ...SETTINGS_AT, ...SETTINGS_SIZE };
const STORAGE: Rect = { ...STORAGE_AT, ...STORAGE_SIZE };

/** Сравнение области: пиксели, где skip(x, y) — не считаются. Возвращает число несовпавших и сравнённых. */
function diff(f: Frame, ref: { width: number; rgba: Uint8Array }, a: Rect, skip: (x: number, y: number) => boolean = () => false) {
  const p = frameToRgba(f);
  let bad = 0, n = 0;
  for (let y = a.y; y < a.y + a.h; y++) for (let x = a.x; x < a.x + a.w; x++) {
    if (skip(x, y)) continue;
    n++;
    const i = (y * 800 + x) * 4, j = (y * ref.width + x) * 4; // число: ширина кадра 800, RGBA
    if (p[i] !== ref.rgba[j] || p[i + 1] !== ref.rgba[j + 1] || p[i + 2] !== ref.rgba[j + 2]) bad++;
  }
  return { bad, n };
}
/** Прозрачные пиксели options.raw (индекс 0, режим key — cGD +0x30 PutBitmapAMask_I). */
const keyMask = (app: AppSession) => {
  const img = app.res.image(SETTINGS_BG);
  return (x: number, y: number) => img.pixels[(y - SETTINGS_AT.y) * img.width + (x - SETTINGS_AT.x)] === 0;
};

type Spec = { area: 'settings' | 'storage' | 'prov-settings'; check: (app: AppSession) => void };
const realmSettings = (app: AppSession) => {
  expect(app.shell.screen).toBe('realm');
  expect(app.shell.realmPanels?.settings).toBeTruthy();
  expect(app.shell.realmPanels?.mode).toBe(0); // кнопка Info / клавиша p не дошли: режим карты 0
};
const realmStorage = (app: AppSession) => {
  expect(app.shell.screen).toBe('realm');
  expect(app.shell.realmPanels?.storage?.province).toBe(25); // число: провинция 25 (Halls of Freedom)
  expect(app.shell.realmPanels?.settings ?? null).toBeNull(); // o не открыл Settings
  expect(app.shell.realmPanels?.mode).toBe(0);
};
const provSettings = (cd: number) => (app: AppSession) => {
  expect(app.shell.screen).toBe('game');
  expect(app.shell.windows?.settings?.settings.unkLast).toBe(cd);
  expect(app.shell.prov?.panels?.info ?? false).toBe(false); // клавиша i не открыла Province Info
};
/** Кадр эталона → что сверяется и что должно быть в оболочке порта. */
const SHOTS: Record<string, Spec> = {
  'r-set': { area: 'settings', check: realmSettings },
  'r-set-info': { area: 'settings', check: realmSettings },
  'r-set-rclick-out': { area: 'settings', check: realmSettings },
  'r-set-rclick-in': { area: 'settings', check: realmSettings },
  'r-set-p': { area: 'settings', check: realmSettings },
  'r-sto': { area: 'storage', check: realmStorage },
  'r-sto-o': { area: 'storage', check: realmStorage },
  'r-sto-info': { area: 'storage', check: realmStorage },
  'r-sto-rclick-out': { area: 'storage', check: realmStorage },
  'r-sto-rclick-town': { area: 'storage', check: realmStorage },
  'p-set': { area: 'prov-settings', check: provSettings(1) },
  'p-set-edge-back': { area: 'prov-settings', check: provSettings(1) },
  'p-set-rclick': { area: 'prov-settings', check: provSettings(1) },
  'p-set-key-i': { area: 'prov-settings', check: provSettings(1) },
  'p-set-cd': { area: 'prov-settings', check: provSettings(0) },
  'p-set-key-o': { area: 'prov-settings', check: provSettings(0) },
};

describe('Settings из провинции и модальность окон: кадры эталона v2-modal', () => {
  it.skipIf(!hasTradeSet(SET))('окна — 100 % (в провинции — без прозрачных пикселей options.raw); под окном ничего не сработало', async () => {
    const seen: string[] = [];
    let closed: { settings: boolean; screen: string } | null = null;
    const views: Record<string, { x: number; y: number } | undefined> = {};
    await tradeReplay(SET, (s: TradeShot) => {
      views[s.name] = s.app.shell.prov?.view;
      if (s.name === 'p-set-closed') closed = { settings: !!s.app.shell.windows?.settings, screen: s.app.shell.screen };
      const spec = SHOTS[s.name];
      if (!spec) return;
      dump(`v2-${s.name}`, s.frame);
      spec.check(s.app);
      const ref = tradeFrame(SET, s.name);
      // этап 22: ползунок музыки порта (MUSIC_AREA) — у оригинала его нет (создан, но не добавлен); область не сверяется
      // (stages/22-music/out/assumptions.md); остальное окно — 100 %
      const music = (x: number, y: number) => x >= SETTINGS_AT.x + MUSIC_AREA.x && x < SETTINGS_AT.x + MUSIC_AREA.x + MUSIC_AREA.w
        && y >= SETTINGS_AT.y + MUSIC_AREA.y && y < SETTINGS_AT.y + MUSIC_AREA.y + MUSIC_AREA.h;
      const key = keyMask(s.app);
      const d = spec.area === 'storage' ? diff(s.frame, ref, STORAGE)
        : spec.area === 'settings' ? diff(s.frame, ref, SETTINGS, music)
          : diff(s.frame, ref, SETTINGS, (x, y) => key(x, y) || music(x, y));
      expect(d.bad, `${s.name}: ${d.bad} из ${d.n}`).toBe(0);
      seen.push(s.name);
    });
    expect(seen).toEqual(Object.keys(SHOTS));
    expect(closed).toEqual({ settings: false, screen: 'game' }); // o закрыл окно (Process 0x816a930)
    // под окном курсор у края карту не двигал (в эталоне — тоже: p-set и p-set-edge-back равны вне людей)
    expect(views['p-set-edge-back']).toEqual(views['p-set']);
  }, 120000);
});

describe('Settings провинции: бегунок ползунка (cVODragBox)', () => {
  it.skipIf(!hasTradeSet(SET))('взять бегунок Scroll и протащить: значение в окне, запись только при OK', async () => {
    const { app } = await tradeReplay(SET, () => {});
    const state = app.game!.state, c = { state, res: app.res } as unknown as PanelCtx;
    const u = settingsUiOf(state);
    const k = settingsKnobAt(c, u, 0, 0);
    expect(k).toBeNull();
    const t = app.res.image('data/realm/trade/csik.raw'), b = app.res.image('data/panel/opt/gomboc.raw');
    const x0 = SETTINGS_AT.x + SLIDERS.scroll.x + sliderKnobDx(SLIDERS.scroll, u.scroll, t.width, b.width) + 1, y0 = SETTINGS_AT.y + SLIDERS.scroll.y + 1;
    const down = settingsWindowInput(u, { kind: 'down', x: x0, y: y0, button: 0 }, [], c);
    expect(down.ui?.drag?.slider).toBe('scroll');
    const mv = settingsWindowInput(down.ui!, { kind: 'move', x: x0 + 20, y: y0 }, [], c); // число: на 20 пикс. правее
    expect(mv.ui!.scroll).toBeGreaterThan(u.scroll);
    expect(mv.actions).toEqual([]); // Scroll — только при OK (настройки не меняются)
    const up = settingsWindowInput(mv.ui!, { kind: 'up', x: x0 + 20, y: y0, button: 0 }, [], c);
    expect(up.ui!.drag).toBeNull();
    const sfx = SETTINGS_AT.x + SLIDERS.sfx.x + sliderKnobDx(SLIDERS.sfx, u.settings.volume, t.width, b.width) + 1;
    const d2 = settingsWindowInput(u, { kind: 'down', x: sfx, y: SETTINGS_AT.y + SLIDERS.sfx.y + 1, button: 0 }, [], c);
    const m2 = settingsWindowInput(d2.ui!, { kind: 'move', x: sfx + 30, y: 0 }, [], c); // число: на 30 пикс. правее
    expect(m2.actions).toEqual([{ type: 'settings', settings: m2.ui!.settings, write: false }]); // громкость — сразу (Notify id 2)
  }, 120000);
});

describe('Settings провинции: ввод окна (prov-settings.ts)', () => {
  it('кнопка верхней полосы провинции — sound (0x6c, 3), сообщение 0xba', () => {
    expect(PROV_SETTINGS_BUTTON).toBe('prov-sound');
  });
  it('OK / o / Escape / Return — записать и закрыть; флажок — сразу без записи (Process 0x816a930, Notify 0x816a990)', () => {
    const state = { settings: null, save: { game: { settings51: 80 } } } as unknown as GameState; // число: скорость прокрутки эталона
    const c = { state } as unknown as PanelCtx; // кнопки и клавиши окна ресурсов не читают
    const u = settingsUiOf(c.state);
    for (const code of [0x1a, 1, 0x48]) { // число: eKeyCode o, Escape, Return
      const r = settingsWindowInput(u, { kind: 'key', code, qualifier: 0 }, [], c);
      expect(r.ui).toBeNull();
      expect(r.actions).toEqual([{ type: 'settings', settings: { ...u.settings, value51: u.scroll }, write: true }]);
    }
    const other = settingsWindowInput(u, { kind: 'key', code: 0x1b, qualifier: 0 }, [], c); // p — ничего
    expect(other).toEqual({ ui: u, actions: [] });
    const cd = settingsWindowInput(u, { kind: 'up', x: 0, y: 0, button: 0 }, ['set-cd'], c);
    expect(cd.ui?.settings.unkLast).toBe(u.settings.unkLast ? 0 : 1);
    expect(cd.actions).toEqual([{ type: 'settings', settings: cd.ui!.settings, write: false }]);
    const ok = settingsWindowInput(u, { kind: 'up', x: 0, y: 0, button: 0 }, ['set-ok'], c);
    expect(ok.ui).toBeNull();
    expect(ok.actions[0].write).toBe(true);
  });
});
