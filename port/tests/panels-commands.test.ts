// Панели провинции: открытие кнопкой и клавишей, как в оригинале (FUN_080bc060, cVOProvince::Notify 0x80c0460,
// FUN_081e2330), и команды кнопок (критерий 11): щелчок → команда-заготовка ядра в такте (модуль-заглушка отвечает
// событием unhandled); панель сама ничего не исполняет — saveGame до и после одинаков. Всё в node на файлах игры.
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { BUILD_HOTKEY, INFO_HOTKEY, KEY_SPACE } from '../src/app/panels.ts';
import { saveGame, type GameEvent } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { BUILD_AT, buildButtonId, BUILD_PANEL, INFO_BUTTONS, panelRegions } from '../src/view/panels/index.ts';
import { confirmPanel } from '../src/view/panels/windows/index.ts';
import { TOP_BUTTONS, type Pt } from '../src/view/province/index.ts';
import type { TextButton } from '../src/view/index.ts';
import { restSide } from './lib/side-rest.ts'; // этап 24: панель в покое (выезд — 12 кадров провинции)

const files = diskFiles();
const center = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
function click(app: AppSession, p: Pt) {
  app.input({ kind: 'move', ...p }); app.tick(0);
  app.input({ kind: 'down', ...p, button: 0 }); app.tick(0);
  app.input({ kind: 'up', ...p, button: 0 }); app.tick(0); restSide(app);
}
const key = (app: AppSession, code: number) => { app.input({ kind: 'key', code, qualifier: 0 }); app.tick(0); restSide(app); };
async function inProvince(): Promise<AppSession> {
  const app = await AppSession.open(files);
  click(app, center(app.lay.menu.buttons.find((b: TextButton) => b.id === 'single')!.rect));
  key(app, 0x48); // Enter — Ok заставки
  await app.settled();
  app.tick(0);
  return app;
}
const pn = (app: AppSession) => app.shell.prov!.panels!;
const top = (id: string) => { const b = TOP_BUTTONS.find(x => x.id === id)!; return { x: b.x + 10, y: b.y + 10 }; }; // число: середина кнопки 23×23
const unhandled = (app: AppSession, type: string) => app.log.filter((e): e is Extract<GameEvent, { type: 'unhandled' }> => e.type === 'unhandled' && e.command.type === type);

describe('открытие панелей провинции', () => {
  it('боковая: пробел и кнопка sp; сетка: b и кнопка build (и закрытие тем же)', async () => {
    const app = await inProvince();
    expect(pn(app).side).toEqual({ open: false, child: 'men' }); // новая партия: панель скрыта (panelToggle = 0)
    key(app, KEY_SPACE);
    expect(pn(app).side.open).toBe(true);
    expect(app.shell.prov!.panel).toBe(true);
    click(app, top('sp'));
    expect(pn(app).side.open).toBe(false);
    key(app, BUILD_HOTKEY); // скрытая боковая открывается вместе с сеткой (FUN_080fd5d0)
    expect(pn(app).side).toEqual({ open: true, child: 'build' });
    click(app, top('build'));
    expect(pn(app).side).toEqual({ open: true, child: 'men' });
  });
  it('Province Info: клавиша i и кнопка 5.raw; закрыть — OK, Escape (провинцию не покидает)', async () => {
    const app = await inProvince();
    key(app, INFO_HOTKEY);
    expect(pn(app).info).toBe(true);
    const frame = app.render();
    expect(frame.px.some(v => v !== 0)).toBe(true);
    key(app, 1); // Escape — закрывает Info, провинция остаётся
    expect(app.shell.screen).toBe('game');
    expect(pn(app).info).toBe(false);
    click(app, top('info'));
    expect(pn(app).info).toBe(true);
    const ok = INFO_BUTTONS[0];
    click(app, { x: ok.x + 20, y: ok.y + 10 }); // число: внутри кнопки OK
    expect(pn(app).info).toBe(false);
    expect(app.log.filter(a => a.type === 'command').map(a => (a as { command: { type: string } }).command.type))
      .toEqual(['openProvinceInfo', 'closeProvinceInfo', 'openProvinceInfo', 'closeProvinceInfo']);
  });
  it('щелчок по своей постройке открывает боковую с панелью постройки; выделение людей — панель людей', async () => {
    const app = await inProvince();
    click(app, { x: 320, y: 282 }); // храм (targets.json panels-new, ✅ кадр bld)
    expect(pn(app).side).toEqual({ open: true, child: 'bld' });
    expect(app.shell.prov!.selectedBuilding).not.toBeNull();
    click(app, { x: 115, y: 182 }); // разведчик
    expect(pn(app).side.child).toBe('men');
  });
});

describe('команды кнопок панелей (критерий 11)', () => {
  it('сетка: кнопка постройки + щелчок по карте → build; снос: dem.raw → окно cConfirmVO → Yes → demolish; партия не меняется', async () => {
    const app = await inProvince();
    const before = saveGame(app.game!.state);
    key(app, BUILD_HOTKEY);
    const c = app.panelCtx()!;
    const lumber = panelRegions(BUILD_PANEL, c).find(r => r.id === buildButtonId(17))!; // число: тип 17 (Hut — Lumberyard), рамка 0
    expect(lumber.rect).toMatchObject({ x: BUILD_AT.x + 4, y: BUILD_AT.y + 4 });
    click(app, center(lumber.rect));
    expect(pn(app).placing).toBe(17);
    click(app, { x: 200, y: 400 });
    app.tick(100_000); // такт: команда уходит в ядро
    const b = unhandled(app, 'build');
    expect(b.length).toBe(1);
    expect(b[0].command).toMatchObject({ type: 'build', tribe: 0, province: 0x19, building: 17 });
    // снос: выделить храм, кнопка dem.raw (0x2f, 0x1f5) боковой панели
    key(app, BUILD_HOTKEY); // закрыть сетку
    click(app, { x: 320, y: 282 });
    click(app, { x: 0x280 + 0x2f + 10, y: 0x1e + 0x1f5 + 10 }); // число: внутри dem.raw
    app.tick(100_000);
    // cVOBldPanel::Notify 0xc3: сначала окно cConfirmVO «BLDTEXT_DemConfirm» (по центру экрана), команды нет
    expect(app.shell.windows?.confirm?.kind).toBe('demolish');
    expect(unhandled(app, 'demolish')).toEqual([]);
    const yes = panelRegions(confirmPanel('demolish'), app.panelCtx()!).find(r => r.id === 'confirm-yes')!;
    const no = panelRegions(confirmPanel('demolish'), app.panelCtx()!).find(r => r.id === 'confirm-no')!;
    click(app, center(no.rect)); // No — закрыть, команды нет
    app.tick(100_000);
    expect(app.shell.windows?.confirm ?? null).toBeNull();
    expect(unhandled(app, 'demolish')).toEqual([]);
    click(app, { x: 0x280 + 0x2f + 10, y: 0x1e + 0x1f5 + 10 }); // число: внутри dem.raw
    click(app, center(yes.rect)); // Yes (0x29a → 0xc4) — команда demolish
    app.tick(100_000);
    expect(app.shell.windows?.confirm ?? null).toBeNull();
    expect(unhandled(app, 'demolish').map(e => e.command)).toEqual([{ type: 'demolish', tribe: 0, province: 0x19, building: app.shell.prov!.selectedBuilding }]);
    const after = saveGame(app.game!.state);
    expect(after.length).toBe(before.length);
    expect(Buffer.from(after).equals(Buffer.from(before))).toBe(true);
  });
});
