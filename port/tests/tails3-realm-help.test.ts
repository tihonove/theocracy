// Этап 40, кусок Б (критерии 11, 15): подсветка провинции под курсором (FUN_081f9300) и подсказки полосы Realm (цикл FUN_081a67a0,
// дерево объектов — app/realm-help.ts, окно торговли — view/panels/realm/trade.ts tradeHelpTree). Разбор — stages/40-shell-tails-3/
// out/part-b-realm.md. Сверка с памятью и кадрами эталона — tests/tails3-realm-oracle.test.ts.
import { describe, expect, it } from 'vitest';
import { realmHoverIdle, realmHoverLit, realmHoverStep, type RealmHover } from '../src/app/realm-help.ts';
import { loadedApp, t3Do } from './lib/tails3-realm.ts';
import { frameToRgba, realmPulseRgb } from '../src/view/index.ts';
import { workDir } from './lib/data.ts';
import { join } from 'node:path';

const C1 = join(workDir(), '13-playthrough/play/c1/cmd.tsg'); // c1 этапа 13: отряд игрока в городе 25

describe('подсветка под курсором: FUN_081f9300 (флаг +0x40aac, прошлая realm+0x1450)', () => {
  const run = (seq: (number | null)[]): (number | null)[] => {
    let h: RealmHover = realmHoverIdle();
    return seq.map(p => { h = realmHoverStep(h, p); return realmHoverLit(h); });
  };
  it('загорается на втором кадре подряд, гаснет на первом кадре вне её', () => {
    expect(run([5, 5, 5, 7, 7, null, null, 7])).toEqual([null, 5, 5, null, 7, null, null, null]);
  });
  it('вне карты / не провинция (0xff) — гаснет; снова та же — опять через кадр', () => {
    expect(run([3, 3, null, 3, 3])).toEqual([null, 3, null, null, 3]);
  });
});

describe('пульс подсветки: FUN_081f8ff0 (запись i + 1 палитры Realm каждый кадр, мкс системного времени)', () => {
  it('состояние 3 (под курсором) — серый: v = (мкс mod 500000) / 0x30d4; v < 20 → 20 − v, иначе v − 20', () => {
    expect(realmPulseRgb(3, 0)).toEqual([20, 20, 20]); // число: v = 0
    expect(realmPulseRgb(3, 12500 * 7)).toEqual([13, 13, 13]); // число: v = 7
    expect(realmPulseRgb(3, 12500 * 20)).toEqual([0, 0, 0]); // число: v = 20
    expect(realmPulseRgb(3, 12500 * 39 + 12499)).toEqual([19, 19, 19]); // число: v = 39
    expect(realmPulseRgb(3, 500000)).toEqual([20, 20, 20]); // число: период 0,5 с
  });
  it('состояние 1 (+0x40aa8) — синий (0, 0, b): v = (мкс mod 10⁶) / 0xd05, 150 − v / v + 0x6a (байт); 2 (+0x40a31) — красный (r, 0, 0)', () => {
    expect(realmPulseRgb(1, 0)).toEqual([0, 0, 150]); // число: v = 0
    expect(realmPulseRgb(1, 3333 * 150)).toEqual([0, 0, 0]); // число: v = 150 → 0x100 & 0xff
    expect(realmPulseRgb(1, 3333 * 299)).toEqual([0, 0, 149]); // число: v = 299
    expect(realmPulseRgb(2, 0)).toEqual([130, 0, 0]); // число: v = 0
    expect(realmPulseRgb(2, 641 * 2 * 100)).toEqual([30, 0, 0]); // число: v = (128200 / 641) >> 1 = 100
    expect(realmPulseRgb(2, 641 * 2 * 200)).toEqual([70, 0, 0]); // число: v = 200 → 326 & 0xff
  });
});

describe('экран Realm в приложении: подсветка и полоса под курсором', () => {
  it('курсор над провинцией 32 два кадра — горит; окно команды открыто — застыла; строка карты — имя провинции', async () => {
    const app = await loadedApp(C1);
    await t3Do(app, 'move 455 385', 'sleep 0.3');
    expect(realmHoverLit(app.realmHover)).toBe(32); // число: провинция под (455, 385)
    expect(app.realmBar.help).toBe(app.res.str('provincename_32'));
    // кадр: провинция 32 светлее на серый пульса (фаза 0 — серый 20 → +2/+5/+2 в 565), соседняя 42 — нет
    const px = (x: number, y: number) => { const a = frameToRgba(app.render()); const i = (y * 800 + x) * 4; return [a[i], a[i + 1], a[i + 2]]; }; // число: RGBA, экран 800
    app.realmUs = 0;
    const lit32 = px(470, 370), other = px(470, 420); // число: точки провинций 32 и 42
    app.realmUs = 12500 * 20; // число: фаза v = 20 — серый 0: сложение не видно
    expect(px(470, 370)).not.toEqual(lit32);
    expect(px(470, 420)).toEqual(other);
    // выделить отряд, правый щелчок по 32 — Caravan Command Panel; курсор над окном (вне карты окна нет: модально) — 32 горит
    await t3Do(app, 'click 421 355', 'sleep 0.5', 'move 455 385', 'sleep 0.3', 'rclick 455 385', 'sleep 0.5', 'move 403 171', 'sleep 0.5');
    expect(app.shell.realmPanels?.unitCmd).toBeTruthy();
    expect(realmHoverLit(app.realmHover)).toBe(32);
    expect(app.realmBar.help).toBe(app.res.str('HTLE_Attack')); // кнопка 4 (cUCMDEnter) — +0x50 HTLE_Attack
    await t3Do(app, 'move 240 165', 'sleep 0.3');
    expect(app.realmBar.help).toBe(app.res.str('HTLE_GoThereAndWait')); // кнопка 1
    await t3Do(app, 'move 300 140', 'sleep 0.3');
    expect(app.realmBar.help).toBeNull(); // фон окна: +0x50 = 0
    // вне окна фокус — карта под окном, но её строка застыла (сообщение 1 до карты не доходит): имя 32, где был правый щелчок
    await t3Do(app, 'move 600 400', 'sleep 0.3');
    expect(app.realmBar.help).toBe(app.res.str('provincename_32'));
    await t3Do(app, 'move 91 12', 'sleep 0.3'); // кнопки верхней полосы — живые
    expect(app.realmBar.help).toBe(app.res.str('HTLE_ExitGame'));
    // Process полосы (0x40) под модальным окном не идёт: +0x84 («та же строка») стоит ✅ память c1-t0 (518 во всех кадрах)
    const same = app.realmBar.same, clock = app.realmBar.clock;
    await t3Do(app, 'sleep 1');
    expect([app.realmBar.same, app.realmBar.clock]).toEqual([same, clock]);
    expect(realmHoverLit(app.realmHover)).toBe(32);
  }, 120_000);

  it('окно торговли (Tharm0, отряд воинов): дни еды NV*_help, Exit, Tharm, здоровье, ползунок, люди, фон ядра', async () => {
    const app = await loadedApp(C1);
    await t3Do(app, 'click 421 355', 'sleep 0.5', 'click 421 355', 'sleep 0.5');
    expect(app.shell.realmPanels?.trade?.mode).toBe(0);
    const X = 72, Y = 45; // число: TRADE_AT (MoveToCenter 656×509)
    const at = async (x: number, y: number) => { await t3Do(app, `move ${X + x} ${Y + y}`, 'sleep 0.2'); return app.realmBar.help; };
    const s = (k: string) => app.res.str(k);
    expect(await at(0x73 + 5, 0x9c + 5)).toBe(s('NVL_help')); // число: c1NumberVO (0x73, 0x9c)
    expect(await at(0x73 + 5, 0xb8 + 5)).toBe(s('NVJ_help'));
    expect(await at(0x73 + 5, 0xe9 + 5)).toBe(s('NVMC_help'));
    expect(app.realmBar.helpId).toBe('NVMC_help'); // строки NVMC и NVMM одинаковы — разные записи (указатели)
    expect(await at(0x73 + 5, 0x106 + 5)).toBe(s('NVMM_help'));
    expect(app.realmBar.helpId).toBe('NVMM_help');
    expect(await at(300 + 5, 0x1dd + 5)).toBe(s('Trade_Exit')); // число: Exit (0x12c, 0x1dd)
    expect(await at(0x57 + 5, 0x52 + 1)).toBe(s('HTLE_TradeHealt')); // число: cVOSumLine (0x57, 0x52)
    expect(await at(0x47 + 100, 0x16f + 5)).toBe(s('Trade_Slider')); // число: cVOSlider
    expect(await at(0x48 + 300, 0x17f + 30)).toBe(s('Trade_Client')); // число: cClient
    expect(await at(0xf0 + 150, 0x2f + 150)).toBe(s('Trade_Tharm')); // число: Tharm (0xf0, 0x2f)
    expect(await at(30, 300)).toBe(s('Trade_erreq')); // фон ядра
  }, 120_000);

  it('верхняя полоса: кнопки, шкала времени, кувшины, драгоценности; нижняя полоса и фон карты — «NULL»', async () => {
    const app = await loadedApp(C1);
    const at = async (x: number, y: number) => { await t3Do(app, `move ${x} ${y}`, 'sleep 0.2'); return app.realmBar.help; };
    const s = (k: string) => app.res.str(k);
    expect(await at(0x53 + 5, 10)).toBe(s('HTLE_ExitGame'));
    expect(await at(0x6c + 5, 10)).toBe(s('HTLE_Savegame'));
    expect(await at(0x85 + 5, 10)).toBe(s('HTLE_Options'));
    expect(await at(0xaf + 5, 10)).toBe(s('HTLE_ProvinceInfo'));
    expect(await at(0xc8 + 5, 10)).toBe(s('HTLE_PricePanel'));
    expect(await at(0xe1 + 5, 10)).toBe(s('HTLE_Diplomacy'));
    expect(await at(0x10b + 5, 10)).toBe(s('HTLE_TimeScalePause'));
    expect(await at(0x1a0, 12)).toBe(s('HTLE_TimeScale'));
    expect(await at(0x208 + 10, 10)).toBe(s('HTLE_JewelDisplay'));
    expect(await at(0x29a + 0x18 + 5, 10)).toMatch(/Moon/);
    expect(await at(400, 590)).toBe('NULL');
  }, 120_000);
});
