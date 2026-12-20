// Этап 81 (замечание человека 52): кнопка боя cVOBattleButton — ребёнок нижней полосы cVOProvMsgBar, а не точка экрана.
// Оригинал 📖: FUN_080bc060 создаёт её с точкой (0x262, 2), cVOProvince::vslot2 (decomp.c ≈ 70305–70318) вешает её ребёнком полосы
// (+0x12b8c, (0, 0x240)); libmvos CalcAbsCoordTree 0x9cc40 — абсолютная точка = своя + родителя → (610, 578). Этап 69 рисовал её
// в (610, 2) — на верхней полосе. Проверки: место в кадре классики и веб-режима (несколько ширин кадра), на верхней полосе её нет,
// регион щелчка = место картинки, щелчок и w — то же действие и то же состояние партии в обоих режимах.
import { describe, expect, it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { AppSession, slotPath } from '../src/app/session.ts';
import { cycleScroll } from '../src/app/keygroups.ts';
import { camWindow } from '../src/app/province-input.ts';
import { centerShift, WIDE_CHROME } from '../src/app/web-mode.ts';
import { regionsOf, type ShellHit } from '../src/app/shell.ts';
import { createPointerLock, lockAcquired, lockArea, lockMove } from '../src/app/pointer-lock.ts';
import { barShift } from '../src/view/province/index.ts';
import { BATTLE_HELP, provinceHelp } from '../src/app/hover-help.ts';
import { saveGame, type GameState } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { buildEnv } from '../src/lab/build-env.ts';
import { memoryStore } from '../src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { initEntry } from '../src/lab/catalog.ts';
import { createFrame, type Frame, type Rect } from '../src/view/frame.ts';
import { BATTLE_BUTTON, BATTLE_IN_BAR, BOTTOM_AT, BOTTOM_BAR, DATE_BOX, FAR, NEAR, paintProvinceScreen } from '../src/view/province/index.ts';
import { framePng } from '../src/view/node/png.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { OWN_PROVINCE_AT } from './lib/port-saves.ts';

const FRAME = 83_334; // число: мкс кадра провинции
const files = diskFiles();
const src = { files, work: async () => null, human: () => null };
type Pt = { x: number; y: number };
/** Снимки кадров для глаз (stages/81-feedback-18/out/research.md): SHOTS81=<каталог> — PNG кадра страницы (AppSession.render). */
const SHOTS = process.env.SHOTS81;
const hit = (a: AppSession): ShellHit => (a as unknown as { hit(): ShellHit }).hit();

/** Партия hk69-battle → Load → Realm → правым щелчком в 25 → кадры до первого удара по своему и до «вкл» мигания. */
async function open(st: GameState, w: number | null): Promise<AppSession> {
  const saves = memoryStore();
  await saves.putMany([[slotPath(0), saveGame(st)]]);
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, saves, undefined, { mode: w !== null ? 'web' : 'classic' });
  if (w !== null) app.resize(w);
  const press = (p: Pt, button = 0) => {
    app.input({ kind: 'move', ...p }); app.tick(0); app.input({ kind: 'down', ...p, button }); app.tick(0); app.input({ kind: 'up', ...p, button }); app.tick(0);
  };
  const cx = () => centerShift(app.frameWidth());
  const at = (r: Rect) => press({ x: r.x + (r.w >> 1) + cx(), y: r.y + (r.h >> 1) });
  at(app.lay.menu.buttons.find(b => b.id === 'load')!.rect); await app.settled();
  at(app.lay.saveLoad.slots[0]!); await app.settled(); app.tick(0);
  press({ x: OWN_PROVINCE_AT.x + cx(), y: OWN_PROVINCE_AT.y }, 2); await app.settled(); app.tick(0);
  expect(app.shell).toMatchObject({ screen: 'game', province: 25 }); // число: Halls of Freedom
  app.input({ kind: 'move', x: app.frameWidth() >> 1, y: 300 }); app.tick(0); // число: мышь посреди кадра
  for (let n = 0; n < 2000 && !app.shell.prov!.battle; n++) app.tick(FRAME); // число: предел кадров до первого удара
  expect(app.shell.prov!.battle, 'удар по своему').toBeTruthy();
  for (let i = 0; i < 5 && !app.provinceScreen()!.top.battle; i++) app.tick(FRAME); // число: период мигания 5 (battleBlinkOn)
  expect(app.provinceScreen()!.top.battle).toBe(true);
  return app;
}

/** Рамка точек, где два кадра различаются (null — одинаковы). */
function diffBox(a: Frame, b: Frame): Rect | null {
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
  for (let y = 0; y < a.height; y++) for (let x = 0; x < a.width; x++) {
    if (a.px[y * a.width + x] === b.px[y * b.width + x]) continue;
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** Кадр экрана провинции с кнопкой боя и без неё (тот же экран, только флаг `top.battle`). */
function frames(app: AppSession): { on: Frame; off: Frame } {
  const sc = app.provinceScreen()!, w = app.frameWidth();
  const on = createFrame(w), off = createFrame(w);
  paintProvinceScreen(on, app.res, sc, app.params);
  paintProvinceScreen(off, app.res, { ...sc, top: { ...sc.top, battle: false } }, app.params);
  return { on, off };
}

describe('кнопка боя — ребёнок нижней полосы (этап 81, замечание 52)', () => {
  it('точка: (0x262, 2) от полосы (0, 0x240) → (610, 578); картинка — в границах полосы и в её правой (сдвигаемой) части', async () => {
    expect(BATTLE_IN_BAR).toEqual({ x: 0x262, y: 2 }); // число: FUN_080bc060
    expect(BOTTOM_AT).toEqual({ x: 0, y: 0x240 }); // число: cVOProvMsgBar
    expect(BATTLE_BUTTON).toMatchObject({ x: 610, y: 578 }); // число: 0x262, 0x240 + 2
    const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, memoryStore());
    await app.res.load([BATTLE_BUTTON.img, BATTLE_BUTTON.pressedImg, BOTTOM_BAR]);
    const bar = app.res.image(BOTTOM_BAR);
    for (const p of [BATTLE_BUTTON.img, BATTLE_BUTTON.pressedImg]) {
      const i = app.res.image(p);
      expect(BATTLE_BUTTON.x + i.width).toBeLessThanOrEqual(BOTTOM_AT.x + bar.width);
      expect(BATTLE_BUTTON.y + i.height).toBeLessThanOrEqual(BOTTOM_AT.y + bar.height);
    }
    // веб: правая часть нижней полосы (от разреза fopanel3.raw) и сдвиг кнопок (barShift — от даты) сдвигают кнопку одинаково
    expect(BATTLE_BUTTON.x).toBeGreaterThanOrEqual(WIDE_CHROME.bottom.cut);
    expect(BATTLE_BUTTON.x).toBeGreaterThanOrEqual(DATE_BOX.x);
  }, 60_000);

  it('hk69-battle: место картинки = регион щелчка, на нижней полосе справа — классика и веб-режим (800, 1066, 1422, 1440 — предел); щелчок — то же состояние', async () => {
    const st = await BUILT_STATES.find(b => b.id === 'hk69-battle')!.build(await initEntry.load(src), await buildEnv(files));
    const sims: string[] = [];
    for (const w of [null, 800, 1066, 1422, 1440]) { // число: классика; веб — окно 4:3, 16:9, 2,37:1, предел ширины кадра (web-mode.ts)
      const app = await open(structuredClone(st), w);
      const fw = app.frameWidth(), dx = fw - 800; // число: ширина кадра оригинала
      expect(fw).toBe(w ?? 800);
      if (SHOTS) writeFileSync(`${SHOTS}/battle-${w ?? 'classic'}.png`, framePng(app.render()));
      const { on, off } = frames(app);
      const img = app.res.image(BATTLE_BUTTON.img);
      const want = { x: BATTLE_BUTTON.x + dx, y: BATTLE_BUTTON.y, w: img.width, h: img.height };
      expect(diffBox(on, off), `кадр ${fw}`).toEqual(want); // только кнопка, только на нижней полосе; верхняя полоса не тронута
      expect(want.x + want.w).toBe(fw - (800 - BATTLE_BUTTON.x - img.width)); // от правого края — как у оригинала
      const r = regionsOf(app.shell, app.lay, hit(app)).find(x => x.id === 'prov-battle')!;
      expect(r.rect, `регион ${fw}`).toEqual(want);
      // щелчок по середине картинки: камера к клетке раненого (cVOProvince::Notify 0xc4 → FUN_081e74d0)
      const c = app.shell.prov!, mv = cycleScroll(c.battle!, c.view, camWindow(c), c.viewId !== 0, NEAR, FAR);
      const p = { x: want.x + (want.w >> 1), y: want.y + (want.h >> 1) };
      app.input({ kind: 'move', ...p }); app.tick(0);
      expect(app.hoverHelp(), `подсказка ${fw}`).toMatchObject({ id: BATTLE_HELP }); // строка кнопки +0x50 (FUN_080c1690)
      expect(app.hoverHelp()!.text).toBe(app.res.str(BATTLE_HELP));
      expect(app.hoverHelp()!.text.length).toBeGreaterThan(0);
      { // кнопки нет в дереве — то же место: строка полосы сообщений (HTLE_MessageBar, «NULL»)
        const sc = app.provinceScreen()!;
        const hs = { province: sc.province, view: sc.view, viewId: sc.viewId, panel: sc.panel, mana: sc.top.mana, fw };
        expect(provinceHelp(app.res, { ...hs, battle: false }, null, p)?.id).toBe('HTLE_MessageBar');
        expect(provinceHelp(app.res, { ...hs, battle: true }, null, p)?.id).toBe(BATTLE_HELP);
      }
      app.input({ kind: 'down', ...p, button: 0 }); app.tick(0); app.input({ kind: 'up', ...p, button: 0 });
      expect(app.shell.prov!.input?.mv, `щелчок ${fw}`).toEqual(mv);
      // старое место (верхняя полоса, этап 69) — не кнопка боя
      expect(regionsOf(app.shell, app.lay, hit(app)).some(x => x.id === 'prov-battle' && x.rect.y < 30)).toBe(false); // число: высота верхней полосы
      sims.push(JSON.stringify(app.game!.state, (k, v: unknown) => ['viewX', 'viewY', 'enterView', 'panelToggle'].includes(k) ? undefined : v));
    }
    for (const s of sims.slice(1)) expect(s === sims[0], 'тот же ввод — то же состояние партии').toBe(true);
  }, 600_000);
  it('захват курсора (полный экран): виртуальный курсор доходит до каждой точки кнопки и до угла кадра — кадры 800…1440, масштаб страницы 0.75…2.4', () => {
    for (const W of [800, 1066, 1422, 1440]) for (const k of [0.75, 1, 1.2, 1.8, 2.4]) { // число: кадры веб-режима и масштабы окна
      const a = lockArea(W, true), x0 = BATTLE_BUTTON.x + barShift(BATTLE_BUTTON.x, W - 800); // число: кадр оригинала
      expect(a).toEqual({ x0: 0, x1: W, h: 600 }); // число: провинция — весь кадр W×600
      for (const [tx, ty] of [[x0, BATTLE_BUTTON.y], [x0 + 24, BATTLE_BUTTON.y + 16], [x0 + 12, BATTLE_BUTTON.y + 8]]) { // число: углы и середина 25×17
        const s = createPointerLock();
        lockAcquired(s, { x: W >> 1, y: 300 }); // число: середина кадра
        lockMove(s, -1e5, -1e5, k, a); // число: далеко в угол
        let p = { x: 0, y: 0 };
        for (let n = 0; n < 40; n++) p = lockMove(s, ((tx + 0.5) * k) / 40, ((ty + 0.5) * k) / 40, k, a); // число: мелкими шагами
        expect(p, `W=${W} k=${k}`).toEqual({ x: tx, y: ty });
      }
      const s = createPointerLock();
      lockAcquired(s, { x: 0, y: 0 });
      expect(lockMove(s, 1e5, 1e5, k, a)).toEqual({ x: W - 1, y: 599 }); // число: прижат к последней точке кадра
    }
  });
});
