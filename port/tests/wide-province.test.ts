// Этап 53, кусок 2 (stages/53-wide-screen/out/design.md §2–3, §8): широкая провинция веб-режима — окно карты на всю ширину W,
// боковая панель и правая часть полос — у правого края (dx = W − 800), вид 2 и окна — по центру (cx = dx/2), края прокрутки —
// столбцы 0 и W − 1, за краем мира — чёрное. Сравнение с классикой: при той же камере левая часть карты — пиксель в пиксель,
// панель справа — классическая панель со сдвигом dx; кнопки и окна — те же действия на новых местах.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { regionsOf, shellInput, shellToProvince, type ShellHit, type ShellState } from '../src/app/shell.ts';
import { centerShift, WIDE_CHROME } from '../src/app/web-mode.ts';
import { provinceHelp, type HelpScreen } from '../src/app/hover-help.ts';
import { soundListenerOf } from '../src/app/sound.ts';
import { patrolCommandAt } from '../src/app/panels/patrol.ts';
import { provincePointerOf } from '../src/app/panels/cursors.ts';
import { combatPose } from '../src/app/combat-view.ts';
import { camWindow } from '../src/app/province-input.ts';
import { settingsKnobAt } from '../src/view/panels/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { framePng } from '../src/view/node/png.ts';
import { createFrame, LOCALE_SDB, type Frame } from '../src/view/index.ts';
import {
  barShift, boundView, DATE_BOX, FAR, JUG_X0, mapPath, mapWindow, paintProvinceScreen, sceneMap, screenFromState, TOP_BUTTONS, VIEW_FAR, worldPx,
} from '../src/view/province/index.ts';
import { defaultParams } from '../src/core/index.ts';
import { workDir } from './lib/data.ts';

const files = diskFiles();
type Pt = { x: number; y: number };
const ENTER = 0x48, ESC = 1, F1 = 0x26, F2 = 0x27, F3 = 0x28, SPACE = 0x51, KEY_B = 0xd, RIGHT = 2; // число: eKeyCode, правая кнопка
const DT = 16667; // число: кадр 60 Гц
const center = (r: { x: number; y: number; w: number; h: number }): Pt => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
const hit = (app: AppSession): ShellHit => (app as unknown as { hit(): ShellHit }).hit();
const regions = (app: AppSession) => regionsOf(app.shell, app.lay, hit(app));
const OUT = join(workDir(), '53-wide-screen');
/** PNG для глаз (не в git). */
function png(name: string, f: Frame): void { if (!existsSync(OUT)) mkdirSync(OUT, { recursive: true }); writeFileSync(join(OUT, `${name}.png`), framePng(f)); }
const hash = (f: Frame): string => createHash('sha256').update(Buffer.from(f.px.buffer, f.px.byteOffset, f.px.byteLength)).digest('hex').slice(0, 16); // число: 64 бита хэша

function click(app: AppSession, p: Pt, button = 0): void {
  app.input({ kind: 'move', ...p }); app.tick(0);
  app.input({ kind: 'down', ...p, button }); app.tick(0);
  app.input({ kind: 'up', ...p, button }); app.tick(0);
}
const key = (app: AppSession, code: number, qualifier = 0) => { app.input({ kind: 'key', code, qualifier }); app.tick(0); };
const ticks = (app: AppSession, n: number) => { for (let i = 0; i < n; i++) app.tick(DT); };

/** Сессия: классика (w не задан) или веб шириной w; партия Prophecy, провинция 25, мышь посреди карты. */
async function session(w?: number, modules?: Parameters<typeof AppSession.open>[1]): Promise<AppSession> {
  const app = await AppSession.open(files, modules ?? {}, {}, undefined, undefined, { mode: w ? 'web' : 'classic' });
  if (w) app.resize(w);
  const cx = centerShift(app.frameWidth());
  const r = center(app.lay.menu.buttons.find(b => b.id === 'single')!.rect);
  click(app, { x: r.x + cx, y: r.y });
  key(app, ENTER); await app.settled(); app.tick(0);
  app.input({ kind: 'move', x: 400, y: 300 }); app.tick(0); // число: середина карты
  return app;
}
/** Камера провинции (тест ставит её прямо — вид, не правила). */
const setView = (app: AppSession, view: Pt) => { app.shell = { ...app.shell, prov: { ...app.shell.prov!, view } }; app.tick(0); };
/** Панель — до покоя (выезд — кадры провинции). */
const rest = (app: AppSession) => { for (let i = 0; i < 60 && app.shell.prov?.slide; i++) app.tick(DT); }; // число: 1 с

/** Число разных пикселей прямоугольника `a` (с x0a) и `b` (с x0b), строки [y0, y1), ширина w. */
function diff(a: Frame, x0a: number, b: Frame, x0b: number, y0: number, y1: number, w: number): number {
  let n = 0;
  for (let y = y0; y < y1; y++) for (let x = 0; x < w; x++) if (a.px[y * a.width + x0a + x] !== b.px[y * b.width + x0b + x]) n++;
  return n;
}
const copy = (f: Frame): Frame => ({ width: f.width, height: f.height, px: Uint16Array.from(f.px) });

describe('кадр широкой провинции против классики (та же камера)', () => {
  for (const W of [1066, 1422]) { // число: W окон 1280×720 и 2560×1080
    it(`W ${W}: ближний — карта слева, полосы по разрезу, панель справа = классика; дальний; вид 2 по центру`, async () => {
      const c = await session(), w = await session(W);
      const dx = W - 800, cx = dx / 2; // число: половина
      expect(w.layoutOf()).toBe('province');
      expect(w.shell.prov!.fw).toBe(W);
      expect(c.shell.prov!.fw).toBeUndefined();
      expect(w.shell.prov!.view).toEqual(c.shell.prov!.view);
      // ближний, панель закрыта: окно карты на всю ширину
      let cf = copy(c.render()), wf = w.render();
      expect(wf.width).toBe(W);
      expect(diff(wf, 0, cf, 0, 30, 571, 760)).toBe(0); // число: карта до украшений d2 (768) и dd2 (571)
      expect(diff(wf, 0, cf, 0, 0, 30, DATE_BOX.x)).toBe(0); // верхняя полоса: левая часть
      expect(diff(wf, WIDE_CHROME.top.cut + dx, cf, WIDE_CHROME.top.cut, 0, 30, 800 - WIDE_CHROME.top.cut)).toBe(0); // число: правая часть
      expect(diff(wf, 0, cf, 0, 576, 600, WIDE_CHROME.bottom.cut)).toBe(0); // число: нижняя полоса (576…600)
      expect(diff(wf, WIDE_CHROME.bottom.cut + dx, cf, WIDE_CHROME.bottom.cut, 576, 600, 800 - WIDE_CHROME.bottom.cut)).toBe(0); // число: то же
      // щель полос — повтор столбцов [from, to): первый повтор = исходные столбцы
      const t = WIDE_CHROME.top;
      expect(diff(wf, t.cut, cf, t.from, 0, 3, t.to - t.from)).toBe(0); // число: строки над кнопками и датой
      // в щели нет мусора карты: правее 800 полосы — картинка полосы
      expect(diff(wf, t.cut + (t.to - t.from), cf, t.from, 0, 3, t.to - t.from)).toBe(0); // число: второй повтор
      png(`w53-near-closed-${W}`, wf);
      // панель открыта
      key(c, SPACE); key(w, SPACE); rest(c); rest(w);
      expect(w.shell.prov!.panel).toBe(true);
      cf = copy(c.render()); wf = w.render();
      expect(diff(wf, 640 + dx, cf, 640, 30, 576, 160)).toBe(0); // число: панель 0xa0 × 0x222 у правого края
      expect(diff(wf, 0, cf, 0, 30, 571, 640)).toBe(0); // число: карта слева
      png(`w53-near-open-${W}`, wf);
      // дальний вид: камера — от ширины окна (центр тот же, граница мира ближе) — сравнение со сдвигом камер
      key(c, F2); key(w, F2);
      const o = c.shell.prov!.view.x - w.shell.prov!.view.x;
      expect(w.shell.prov!.viewId).toBe(VIEW_FAR);
      expect(w.shell.prov!.view.y).toBe(c.shell.prov!.view.y);
      expect(o).toBeGreaterThanOrEqual(0);
      c.input({ kind: 'move', x: 400, y: 300 }); w.input({ kind: 'move', x: 400 + o, y: 300 }); ticks(c, 6); ticks(w, 6); // число: та же точка мира под курсором (портрет в панели)
      cf = copy(c.render()); wf = w.render();
      expect(diff(wf, o + 40, cf, 40, 30, 571, 600)).toBe(0); // число: карта классики (без украшений f1, d1 у левого края) — внутри широкой
      expect(diff(wf, 640 + dx, cf, 640, 30, 576, 160)).toBe(0); // число: панель
      // вид 2: пергамент 800×546 по центру, бока чёрные
      key(c, F3); key(w, F3);
      c.input({ kind: 'move', x: 400, y: 300 }); w.input({ kind: 'move', x: 400 + cx, y: 300 }); c.tick(0); w.tick(0); // число: курсор — в ту же точку пергамента
      cf = copy(c.render()); wf = w.render();
      expect(diff(wf, cx, cf, 0, 30, 576, 800)).toBe(0); // число: окно радара
      let side = 0;
      for (let y = 30; y < 576; y++) for (let x = 0; x < W; x++) if ((x < cx || x >= cx + 800) && wf.px[y * W + x]) side++; // число: то же
      expect(side).toBe(0);
      expect(diff(wf, 0, cf, 0, 0, 30, DATE_BOX.x)).toBe(0); // полосы — широкие
      png(`w53-map-${W}`, wf);
    }, 120_000);
  }
});

describe('регрессионные снимки широких кадров (хэши)', () => {
  // ближний / дальний / вид 2 × панель закрыта / середина выезда / открыта × W 1066 / 1422 — стоящая партия (заглушки модулей)
  // Этап 84 (замечание 55): near-slide / near-open обновлены — мышь сессии в (400, 300) стоит над храмом 25 (Bossbld 477): у
  // оригинала при наведении на постройку в (0, 0) панели людей — шапка cVOBuildingInfo ✅ кадр A5 oracle55. Без наведения кадры
  // этих хэшей = прежним (eaa52ed0…, cbe624d2…); отличие — только блок 0xa0×0x89 вверху панели, 18480 пикс., ровно столько же,
  // сколько в кадре A5 эталона отличается от кадра без наведения (analysis.txt). Дальний вид: под (400, 300) постройки нет.
  const EXPECT: Record<string, string> = { // число: хэши кадров (снимок 2026-12-03, near-slide/near-open — 2026-12-21; PNG — work/53-wide-screen/w53-*.png)
    'near-closed-1066': '208e5c97a1ab086c', 'near-slide-1066': '79f9332ab53c184b', 'near-open-1066': '80a95a9981201168',
    'far-open-1066': 'b39e6c420af1fa9c', 'far-slide-1066': '76e66447766d65a3', 'far-closed-1066': 'd1bcfe9da405bd0e',
    'map-closed-1066': '12d42c566f66a740', 'map-open-1066': '12d42c566f66a740',
    'near-closed-1422': '2b5253a827557ae0', 'near-slide-1422': '9b4b33529bccc5b9', 'near-open-1422': 'e36c618fd40c9307',
    'far-open-1422': '8f57648f7f5395c5', 'far-slide-1422': 'fd972abbd0b3c2b2', 'far-closed-1422': 'ae253132e8901e4c',
    'map-closed-1422': 'e1562d8403768d3d', 'map-open-1422': 'e1562d8403768d3d',
  };
  it('хэши', async () => {
    const got: Record<string, string> = {};
    for (const W of [1066, 1422]) { // число: W
      const w = await session(W);
      const snap = (name: string) => { const f = w.render(); got[`${name}-${W}`] = hash(f); png(`w53-${name}-${W}`, f); };
      const state = () => (w.shell.prov!.panel ? 'open' : 'closed');
      /** Середина выезда: панель едет и сдвиг строго между 0 и 0xa0 (нет — переключить ещё раз). */
      const mid = () => {
        for (let k = 0; k < 2; k++) { // число: две попытки
          key(w, SPACE);
          for (let i = 0; i < 40; i++) { const o = w.shell.prov!.slide?.off ?? 0; if (o > 0 && o < 160) return; w.tick(DT); } // число: путь 0xa0
        }
        throw new Error('панель не выезжает');
      };
      expect(state()).toBe('closed');
      snap('near-closed');
      mid(); snap('near-slide'); rest(w); expect(state()).toBe('open'); snap('near-open');
      key(w, F2); expect(w.shell.prov!.viewId).toBe(VIEW_FAR); snap('far-open');
      mid(); snap('far-slide'); rest(w); expect(state()).toBe('closed'); snap('far-closed');
      key(w, F3); snap('map-closed'); key(w, SPACE); rest(w); snap(`map-${state()}`);
    }
    expect(got).toEqual(EXPECT);
  }, 120_000);
});

/** Свои люди провинции 25 (племя 0). */
const ownMen = (app: AppSession) => { const p = app.game!.state.save.game.realm.provinces.items[25]!; return [...p.men[0]!.groups.flatMap(g => [g.leader, ...g.members]), ...p.men[0]!.singles]; }; // число: провинция 25, племя игрока
/** Команды ядра из журнала (действия command). */
const commands = (app: AppSession) => app.log.filter(a => a.type === 'command').map(a => JSON.stringify((a as { command: unknown }).command));
const drag = (app: AppSession, a: Pt, b: Pt) => {
  app.input({ kind: 'move', ...a }); app.tick(0); app.input({ kind: 'down', ...a, button: 0 }); app.tick(0);
  app.input({ kind: 'move', ...b }); app.tick(0);
};

describe('ввод в добавленной области (x > 800): рамка, приказ, постройка, подсказка, курсор', () => {
  it('W 1422: рамка выделения и приказ правой кнопкой справа от 800 — то же, что классика в той же точке мира', async () => {
    const c = await session(), w = await session(1422); // число: W 2560×1080
    const S = 760; // число: камера широкой — левее на 760: точка классики x ↔ x + 760 широкой
    setView(w, { x: c.shell.prov!.view.x - S, y: c.shell.prov!.view.y });
    // подсказка и курсор над человеком справа от 800
    const m = ownMen(c).map(x => ({ x: x.x * 32 - (x.y & 1 ? 16 : 0) + 16 - c.shell.prov!.view.x, y: x.y * 10 - c.shell.prov!.view.y + 30 })) // число: клетка людей 32×20
      .find(p => p.x > 60 && p.x < 300 && p.y > 200 && p.y < 360)!; // число: левая группа
    c.input({ kind: 'move', x: m.x, y: m.y - 10 }); w.input({ kind: 'move', x: m.x + S, y: m.y - 10 }); ticks(c, 6); ticks(w, 6); // число: чуть выше точки ног; кадры провинции
    expect(w.hoverHelp()).toEqual(c.hoverHelp());
    expect(w.hoverHelp()?.id).not.toBe('HTLE_ProvinceMap');
    // рамка: (40, 180) → (320, 370) классики = (800, 180) → (1080, 370) широкой
    drag(c, { x: 40, y: 180 }, { x: 320, y: 370 }); drag(w, { x: 40 + S, y: 180 }, { x: 320 + S, y: 370 }); // число: прямоугольник рамки
    const cf = copy(c.render()), wf = w.render();
    expect(diff(wf, 40 + S, cf, 40, 180, 371, 281)).toBe(0); // число: рамка нарисована на том же месте мира (и люди под ней)
    expect(diff(wf, 40 + S, wf, 41 + S, 180, 181, 279)).toBe(0); // число: верхняя сторона рамки — одного цвета
    c.input({ kind: 'up', x: 320, y: 370, button: 0 }); w.input({ kind: 'up', x: 320 + S, y: 370, button: 0 }); c.tick(0); w.tick(0); // число: то же
    expect(c.shell.prov!.selectedMen.length).toBeGreaterThan(3); // число: группа
    expect(w.shell.prov!.selectedMen).toEqual(c.shell.prov!.selectedMen);
    rest(c); rest(w);
    expect(w.provPointerOf(w.shell)).toBe(c.provPointerOf(c.shell)); // курсор над картой справа (окно карты на всю ширину)
    // приказ правой кнопкой: (450, 250) классики ↔ (1210, 250)
    click(c, { x: 450, y: 250 }, RIGHT); click(w, { x: 450 + S, y: 250 }, RIGHT); // число: точка приказа
    ticks(c, 6); ticks(w, 6); // число: труба — в кадр провинции
    const cc = commands(c);
    expect(cc.some(x => x.includes('"manToBuilding"'))).toBe(true); // приказ: в храм под точкой
    expect(commands(w)).toEqual(cc);
    expect(w.provPointerOf(w.shell)).toBe(c.provPointerOf(c.shell));
  }, 60_000);

  it('W 1422: постройка «в руке» — призрак и щелчок справа от 800 ставят ту же клетку, что классика', async () => {
    const c = await session(), w = await session(1422); // число: W
    const S = 760; // число: сдвиг камеры
    setView(w, { x: c.shell.prov!.view.x - S, y: c.shell.prov!.view.y });
    key(c, KEY_B); key(w, KEY_B); rest(c); rest(w);
    const rc = regions(c).filter(r => /^build-\d+$/.test(r.id)), rw = regions(w);
    expect(rc.length).toBeGreaterThan(0);
    const b = rc[0]!, bw = rw.find(r => r.id === b.id)!;
    expect(bw.rect).toEqual({ ...b.rect, x: b.rect.x + 622 }); // число: dx = 1422 − 800
    click(c, center(b.rect)); click(w, center(bw.rect));
    expect(w.shell.prov!.panels!.placing).not.toBeNull();
    expect(w.shell.prov!.panels!.placing).toBe(c.shell.prov!.panels!.placing);
    c.input({ kind: 'move', x: 300, y: 300 }); w.input({ kind: 'move', x: 300 + S, y: 300 }); c.tick(0); w.tick(0); // число: точка постройки
    const gc = c.provinceScreen()!.ghost, gw = w.provinceScreen()!.ghost;
    expect(gw).toEqual(gc);
    expect(gw).not.toBeNull();
    click(c, { x: 300, y: 300 }); click(w, { x: 300 + S, y: 300 }); // число: то же
    const bc = commands(c).filter(x => x.includes('"build"'));
    expect(bc.length).toBe(1);
    expect(commands(w).filter(x => x.includes('"build"'))).toEqual(bc);
  }, 60_000);
});

describe('кнопки верхней полосы и боковой панели — на новых местах', () => {
  it('W 1066: каждая кнопка (полоса, панель людей, построек) — тот же прямоугольник со сдвигом и тот же фокус', async () => {
    const W = 1066, dx = W - 800; // число: W окна 1280×720
    const c = await session(), w = await session(W);
    const all = ownMen(c).map(m => m.index);
    const check = (what: string) => {
      const rc = regions(c), rw = regions(w);
      expect(rw.map(r => r.id).sort(), what).toEqual(rc.map(r => r.id).sort());
      for (const r of rc) {
        const q = rw.find(x => x.id === r.id)!, top = r.id.startsWith('prov-');
        expect(q.rect, r.id).toEqual({ ...r.rect, x: r.rect.x + (top ? barShift(r.rect.x, dx) : dx) });
        if (top && r.id === 'prov-sp') expect(q.rect.x).toBe(r.rect.x + dx);
        if (top && r.id === 'prov-build') expect(q.rect.x).toBe(r.rect.x);
        c.input({ kind: 'move', ...center(r.rect) }); w.input({ kind: 'move', ...center(q.rect) }); c.tick(0); w.tick(0);
        expect(w.shell.buttons.focus, r.id).toBe(c.shell.buttons.focus);
      }
      return rc.length;
    };
    for (const a of [c, w]) { a.shell = { ...a.shell, prov: { ...a.shell.prov!, selectedMen: all, selSlots: all } }; key(a, SPACE); rest(a); }
    expect(check('панель людей')).toBeGreaterThan(15); // число: полоса и панель
    // щелчок по портрету касты справа — правая кнопка «только эта каста» (panelRightUp)
    const cast = regions(c).find(r => /^men-caste-\d+$/.test(r.id))!;
    for (const [a, x] of [[c, 0], [w, dx]] as const) {
      const p = { x: center(cast.rect).x + x, y: center(cast.rect).y };
      a.input({ kind: 'move', ...p }); a.tick(0); a.input({ kind: 'down', ...p, button: RIGHT }); a.tick(0); a.input({ kind: 'up', ...p, button: RIGHT }); a.tick(0);
    }
    expect(w.shell.prov!.selectedMen).toEqual(c.shell.prov!.selectedMen);
    expect(c.shell.prov!.selectedMen.length).toBeLessThan(all.length);
    key(c, KEY_B); key(w, KEY_B); rest(c); rest(w);
    expect(check('панель построек')).toBeGreaterThan(15); // число: то же
    // кнопка sp у правого края — щелчок прячет панель
    const sp = regions(w).find(r => r.id === 'prov-sp')!;
    expect(sp.rect.x).toBe(0x26f + dx); // число: кнопка sp (0x26f, 0)
    click(w, center(sp.rect)); rest(w);
    expect(w.shell.prov!.panel).toBe(false);
    // кнопки видов и Info — на месте
    click(w, center(regions(w).find(r => r.id === 'prov-far')!.rect));
    expect(w.shell.prov!.viewId).toBe(VIEW_FAR);
    click(w, center(regions(w).find(r => r.id === 'prov-info')!.rect));
    expect(w.shell.prov!.panels!.info).toBe(true);
    expect(w.layoutOf()).toBe('center'); // Province Info — картинка 800×600 по центру
  }, 60_000);

  it('W 1066: бегунок блока каст (больше трёх каст) тянется у правого края так же, как в классике', async () => {
    const W = 1066, dx = W - 800; // число: W
    const c = await session(), w = await session(W);
    const all = ownMen(c).map(m => m.index);
    for (const a of [c, w]) { a.shell = { ...a.shell, prov: { ...a.shell.prov!, selectedMen: all, selSlots: all } }; key(a, SPACE); rest(a); }
    const { menThumbAt } = await import('../src/view/panels/province/men.ts');
    let k: Pt | null = null;
    const pc = c.panelCtx()!;
    for (let y = 30; y < 576 && !k; y++) for (let x = 640; x < 800 && !k; x++) if (menThumbAt(pc, x, y)) k = { x, y }; // число: панель
    expect(k).not.toBeNull();
    for (const [a, x] of [[c, 0], [w, dx]] as const) {
      const p = { x: k!.x + x, y: k!.y };
      a.input({ kind: 'move', ...p }); a.tick(0); a.input({ kind: 'down', ...p, button: 0 }); a.tick(0);
      a.input({ kind: 'move', x: p.x + 20, y: p.y }); a.tick(0); a.input({ kind: 'up', x: p.x + 20, y: p.y, button: 0 }); a.tick(0); // число: протяжка
    }
    expect(c.shell.prov!.panels!.menSlider?.thumb).toBeGreaterThan(0);
    expect(w.shell.prov!.panels!.menSlider).toEqual(c.shell.prov!.panels!.menSlider);
  }, 60_000);
});

/** Щелчок оболочки (чистая shellInput): нажатие и отпускание в точке → итог и действия. */
function shellClick(app: AppSession, s: ShellState, p: Pt): { state: ShellState; actions: unknown[] } {
  const h = hit(app);
  const d = shellInput(s, { kind: 'down', ...p, button: 0 }, app.lay, app.frames, h);
  const u = shellInput(d.state, { kind: 'up', ...p, button: 0 }, app.lay, app.frames, h);
  return { state: u.state, actions: [...d.actions, ...u.actions] };
}

describe('окна поверх провинции — по центру (регионы +cx, событие окну −cx)', () => {
  it('W 1422: Settings, ProvExit (и подтверждение), снос — каждая кнопка на новом месте даёт то же, что в классике; щелчок мимо — как в классике', async () => {
    const W = 1422, cx = (W - 800) / 2; // число: W; половина
    const c = await session(), w = await session(W);
    const bld = c.game!.state.save.game.realm.provinces.items[25]!.buildings[0]!.index; // число: провинция 25
    const cases: [string, ShellState['windows']][] = [
      ['settings', { settings: c.shell.windows?.settings ?? null }],
      ['provExit', { provExit: { confirm: null, emulateOff: false } }],
      ['provExit-emulateOff', { provExit: { confirm: null, emulateOff: true } }],
      ['provExit-escape', { provExit: { confirm: 'escape', emulateOff: false } }],
      ['confirm', { confirm: { kind: 'demolish', command: { type: 'demolish', tribe: 0, province: 25, building: bld } as never } }], // число: провинция 25
    ];
    // Settings — открыть кнопкой sound (на месте), чтобы окно было как у игры (громкость музыки и т. п.)
    click(c, center(regions(c).find(r => r.id === 'prov-sound')!.rect)); click(w, center(regions(w).find(r => r.id === 'prov-sound')!.rect));
    expect(w.shell.windows?.settings).toEqual(c.shell.windows?.settings);
    cases[0]![1] = { settings: c.shell.windows!.settings };
    for (const [name, win] of cases) {
      const sc: ShellState = { ...c.shell, windows: win }, sw: ShellState = { ...w.shell, windows: win };
      const rc = regionsOf(sc, c.lay, hit(c)), rw = regionsOf(sw, w.lay, hit(w));
      expect(rc.length, name).toBeGreaterThan(0);
      expect(rw, name).toEqual(rc.map(r => ({ ...r, rect: { ...r.rect, x: r.rect.x + cx } })));
      for (const r of rc) {
        const a = shellClick(c, sc, center(r.rect)), b = shellClick(w, sw, { x: center(r.rect).x + cx, y: center(r.rect).y });
        expect(JSON.stringify(b.state.windows ?? null), `${name} ${r.id}`).toBe(JSON.stringify(a.state.windows ?? null));
        expect(JSON.stringify(b.actions), `${name} ${r.id}`).toBe(JSON.stringify(a.actions));
        expect(b.state.screen, `${name} ${r.id}`).toBe(a.state.screen);
      }
      // мимо окна: левый край кадра и правый (широкий) — окно на месте, действий нет
      for (const p of [{ x: 3, y: 300 }, { x: W - 3, y: 300 }]) { // число: края
        const b = shellClick(w, sw, p);
        expect(JSON.stringify(b.state.windows ?? null), name).toBe(JSON.stringify(win));
        expect(b.actions, name).toEqual(shellClick(c, sc, { x: 3, y: 300 }).actions); // число: то же в классике
      }
    }
  }, 60_000);

  it('W 1422: Settings — бегунок тянется на новом месте (как в классике); окно рисуется по центру поверх живой провинции', async () => {
    const W = 1422, cx = (W - 800) / 2; // число: W; половина
    const c = await session(), w = await session(W);
    setView(w, { x: c.shell.prov!.view.x - cx, y: c.shell.prov!.view.y }); // середина широкого кадра = кадр классики
    for (const a of [c, w]) click(a, center(regions(a).find(r => r.id === 'prov-sound')!.rect));
    const ui = c.shell.windows!.settings!, pc = c.panelCtx()!;
    let k: Pt | null = null;
    for (let y = 0; y < 600 && !k; y++) for (let x = 0; x < 800 && !k; x++) if (settingsKnobAt(pc, ui, x, y)) k = { x, y }; // число: кадр 800×600
    expect(k).not.toBeNull();
    for (const [a, x] of [[c, 0], [w, cx]] as const) {
      const p = { x: k!.x + x, y: k!.y };
      a.input({ kind: 'move', ...p }); a.tick(0); a.input({ kind: 'down', ...p, button: 0 }); a.tick(0);
      a.input({ kind: 'move', x: p.x - 40, y: p.y }); a.tick(0); a.input({ kind: 'up', x: p.x - 40, y: p.y, button: 0 }); a.tick(0); // число: протяжка
    }
    expect(c.shell.windows!.settings).not.toEqual(ui);
    expect(w.shell.windows!.settings).toEqual(c.shell.windows!.settings);
    c.input({ kind: 'move', x: 400, y: 300 }); w.input({ kind: 'move', x: 400 + cx, y: 300 }); c.tick(0); w.tick(0); // число: курсор — в ту же точку
    const cf = copy(c.render()), wf = w.render();
    expect(diff(wf, cx + 40, cf, 40, 40, 560, 720)).toBe(0); // число: окно и провинция под ним (без украшений рамки)
  }, 60_000);

  it('W 1422: окно итогов боя над провинцией — слой center: картинка 800×600 (провинция оригинала под окном) = классика, по бокам чёрное', async () => {
    const W = 1422, cx = (W - 800) / 2; // число: W; половина
    const c = await session(), w = await session(W);
    const { battleStatFiles } = await import('../src/view/panels/windows/index.ts');
    setView(w, c.shell.prov!.view);
    const bs = { victory: true, cols: [[1, 2, 3, 4], [5, 6, 7, 8]] }; // число: любые итоги
    for (const a of [c, w]) { await a.res.load(battleStatFiles()); a.shell = { ...a.shell, windows: { battleStat: bs } }; a.tick(0); }
    expect(w.layoutOf()).toBe('center');
    expect(w.provinceScreen()!.wide).toBeUndefined();
    // подсказка под окном (и щелчок мимо него) — по точке картинки: у правого края кадра оригинала, над панелью
    for (const x of [400, 700, 790]) { // число: середина, панель, край
      c.input({ kind: 'move', x, y: 300 }); w.input({ kind: 'move', x: x + cx, y: 300 }); c.tick(0); w.tick(0); // число: строка
      expect(w.hoverHelp(), String(x)).toEqual(c.hoverHelp());
    }
    c.input({ kind: 'move', x: 400, y: 300 }); w.input({ kind: 'move', x: 400 + cx, y: 300 }); c.tick(0); w.tick(0); // число: курсор — в ту же точку картинки
    const cf = copy(c.render()), wf = w.render();
    expect(diff(wf, cx, cf, 0, 0, 600, 800)).toBe(0); // число: кадр оригинала
    let side = 0;
    for (let y = 0; y < 600; y++) for (let x = 0; x < W; x++) if ((x < cx || x >= cx + 800) && wf.px[y * W + x]) side++; // число: то же
    expect(side).toBe(0);
  }, 60_000);

  it('W 1422: слой кадра — по текущему состоянию: окно итогов, открытое внутри такта (до пересчёта слоя), рисуется слоем center сразу', async () => {
    const w = await session(1422); // число: W
    const { battleStatFiles } = await import('../src/view/panels/windows/index.ts');
    await w.res.load(battleStatFiles());
    const bs = { victory: true, cols: [[1, 2, 3, 4], [5, 6, 7, 8]] }; // число: любые итоги
    w.shell = { ...w.shell, windows: { battleStat: bs } }; // как событие конца боя внутри tick — слой ещё province
    expect(w.layoutOf()).toBe('center');
    const f = w.render(), cx = (1422 - 800) / 2; // число: W; половина
    let side = 0;
    for (let y = 0; y < 600; y++) for (let x = 0; x < 1422; x++) if ((x < cx || x >= cx + 800) && f.px[y * 1422 + x]) side++; // число: кадр
    expect(side).toBe(0); // заполнитель по бокам — чёрный (слой center), не широкая провинция
  }, 60_000);

  it('W 1066: окно целей миссии — кнопка на новом месте закрывает; щелчок мимо — нет', async () => {
    const W = 1066, cx = (W - 800) / 2; // число: W; половина
    const c = await session(), w = await session(W);
    const { objectivesFiles } = await import('../src/view/missions/index.ts');
    // у провинции 25 целей нет (миссии — заглушка): окно с данными М8 (missions-app.test.ts) — вид, не правила
    for (const a of [c, w]) {
      await a.res.load([LOCALE_SDB, ...objectivesFiles()]);
      a.missionWins.objectives = { name: 'mission_name_08', items: [{ text: 'mission08_obj_0', done: false }] };
      a.tick(0);
    }
    expect(w.missionWins.objectives).not.toBeNull();
    expect(w.layoutOf()).toBe('province');
    // картинка: окно нарисовано по центру широкого кадра — рамка изменённых им пикселей = классика + cx
    const box = (a: AppSession) => {
      const on = copy(a.render()), keep = a.missionWins.objectives;
      a.missionWins.objectives = null; const off = a.render(); a.missionWins.objectives = keep;
      let x0 = Infinity, x1 = -1, y0 = Infinity, y1 = -1;
      for (let i = 0; i < on.px.length; i++) if (on.px[i] !== off.px[i]) { const x = i % on.width, y = (i / on.width) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      return { x0, x1, y0, y1 };
    };
    const bc = box(c);
    expect(bc.x1).toBeGreaterThan(bc.x0);
    expect(box(w)).toEqual({ ...bc, x0: bc.x0 + cx, x1: bc.x1 + cx });
    const r = c.missionWins.regions(c.res);
    expect(r.length).toBeGreaterThan(0);
    click(w, { x: 3, y: 300 }); // число: мимо окна
    expect(w.missionWins.objectives).not.toBeNull();
    click(w, center(r[0]!.rect)); // без сдвига — мимо кнопки (окно по центру)
    expect(w.missionWins.objectives).not.toBeNull();
    click(c, center(r[0]!.rect)); click(w, { x: center(r[0]!.rect).x + cx, y: center(r[0]!.rect).y });
    expect(c.missionWins.objectives).toBeNull();
    expect(w.missionWins.objectives).toBeNull();
  }, 60_000);
});

describe('прокрутка у края, слой и смена размера', () => {
  it('W 1066: столбец W − 1 прокручивает вправо, 799 — нет, 0 — влево (веб, плавная камера)', async () => {
    const W = 1066; // число: W
    const w = await session(W);
    const x0 = w.shell.prov!.view.x;
    w.input({ kind: 'move', x: 799, y: 300 }); ticks(w, 20); // число: бывший край кадра оригинала; 20 кадров
    expect(w.shell.prov!.view.x).toBe(x0);
    w.input({ kind: 'move', x: W - 1, y: 300 }); ticks(w, 20); // число: то же
    const x1 = w.shell.prov!.view.x;
    expect(x1).toBeGreaterThan(x0);
    w.input({ kind: 'move', x: W - 2, y: 300 }); ticks(w, 60); // число: затухание
    const x2 = w.shell.prov!.view.x;
    ticks(w, 20); // число: то же
    expect(w.shell.prov!.view.x).toBe(x2);
    w.input({ kind: 'move', x: 0, y: 300 }); ticks(w, 20); // число: то же
    expect(w.shell.prov!.view.x).toBeLessThan(x2);
  }, 60_000);

  it('provScrollFrame (классический шаг) — край fw − 1 у камеры шириной fw', async () => {
    const { provScrollFrame, provInputIdle } = await import('../src/app/province-input.ts');
    const w = await session(1066); // число: W
    const pc = w.provinceCtx()!, cam = { ...w.shell.prov!, input: provInputIdle() };
    expect(provScrollFrame(cam, { x: 1065, y: 300 }, pc).input!.mv.x).toBeGreaterThan(0); // число: W − 1
    expect(provScrollFrame(cam, { x: 799, y: 300 }, pc).input!.mv.x).toBe(0); // число: 800 − 1
    expect(provScrollFrame({ ...cam, fw: undefined }, { x: 799, y: 300 }, pc).input!.mv.x).toBeGreaterThan(0); // число: кадр оригинала
  }, 60_000);

  it('вход в провинцию с мышью в заполнителе — камера стоит (точка игры — по сырой точке слоя province)', async () => {
    const W = 1066, cx = (W - 800) / 2; // число: W; половина
    const w = await session(W);
    key(w, ESC); await w.settled(); w.tick(0);
    expect(w.shell.screen).toBe('realm');
    expect(w.layoutOf()).toBe('center');
    click(w, { x: 421 + cx, y: 352 }, RIGHT); // число: своя провинция на карте Realm (OWN_PROVINCE_AT)
    w.input({ kind: 'move', x: 5, y: 300 }); // число: заполнитель слева
    expect(w.shell.pointer).toEqual({ x: 0, y: 300 }); // число: center — прижата к краю картинки
    await w.settled(); w.tick(0);
    expect(w.layoutOf()).toBe('province');
    expect(w.shell.pointer).toEqual({ x: 5, y: 300 }); // число: province — сырая точка
    const v = w.shell.prov!.view;
    ticks(w, 30); // число: полсекунды
    expect(w.shell.prov!.view).toEqual(v);
    // обратно: мышь у правого края широкого кадра → Realm — точка прижата к краю картинки
    w.input({ kind: 'move', x: W - 1, y: 300 }); // число: то же
    key(w, ESC); await w.settled(); w.tick(0);
    expect(w.layoutOf()).toBe('center');
    expect(w.shell.pointer).toEqual({ x: 799, y: 300 }); // число: край картинки
  }, 60_000);

  it('смена размера в провинции — центр окна тот же (view.x − половина прибавки), затем границы вида; классика без поля fw', async () => {
    const c = await session(), w = await session(1066); // число: W
    expect(JSON.stringify(c.shell)).not.toContain('"fw"');
    const v = w.shell.prov!.view;
    w.resize(1422); // число: W
    expect(w.shell.prov!.fw).toBe(1422); // число: то же
    expect(w.shell.prov!.view).toEqual({ x: v.x - 178, y: v.y }); // число: (1422 − 1066)/2
    w.resize(800); // число: кадр оригинала
    expect(w.shell.prov!.fw).toBeUndefined();
    expect(w.shell.prov!.view).toEqual({ x: v.x + 133, y: v.y }); // число: (1066 − 800)/2
    expect(w.layoutOf()).toBe('province');
    w.resize(1066); // число: W
    expect(w.shell.prov!.view).toEqual(v);
    // у края мира — граница вида: камера не уходит левее минимума
    const min = boundView({ x: -1e6, y: v.y }, camWindow(w.shell.prov!), worldPx(w.provinceCtx()!.grid, false), false); // число: далеко влево
    setView(w, min);
    w.resize(1422); // число: W
    expect(w.shell.prov!.view.x).toBe(min.x);
  }, 60_000);
});

describe('край мира: окно шире мира (дальний вид малых карт)', () => {
  it('map13, дальний вид, W 1422, после Realm: столбцы вне мира — чёрные, мусора прошлого кадра нет', async () => {
    const W = 1422; // число: W
    const w = await session(W);
    const items = w.game!.state.save.game.realm.provinces.items;
    const i = items.findIndex(p => /map13\.map$/i.test(mapPath(p)));
    expect(i).toBeGreaterThanOrEqual(0);
    key(w, ESC); await w.settled(); w.tick(0);
    const f = w.render();
    expect(f.width).toBe(W);
    w.shell = shellToProvince(w.shell, i, w.frames);
    (w as unknown as { enterScreen(p: number, send: boolean): void }).enterScreen(i, false);
    await w.settled(); w.tick(0);
    key(w, F2);
    expect(w.shell.prov!.viewId).toBe(VIEW_FAR);
    const MARK = 0xf81f; // число: пурпурный — «прошлый кадр»
    w.render().px.fill(MARK);
    const g = w.render();
    expect(g).toBe(f);
    const win = camWindow(w.shell.prov!), world = worldPx(sceneMap(w.res, items[i]!).grid, true), v = w.shell.prov!.view;
    expect(win.w).toBeGreaterThan(world.w); // окно шире мира
    const E = 40; // число: украшения углов (f1, d1 и правые) заходят на окно карты у краёв кадра — их не считаем
    const rows = win.h - 5; // число: нижние строки окна — линия dd2 и нижние углы
    let mark = 0, blackL = 0, blackR = 0;
    for (let y = win.y; y < win.y + win.h; y++) for (let x = win.x; x < win.x + win.w; x++) {
      const px = g.px[y * W + x], wx = x - win.x + v.x;
      if (px === MARK) mark++;
      if (x < win.x + E || x >= win.x + win.w - E || y >= win.y + rows) continue;
      if (wx < -FAR.cw && px === 0) blackL++; // клетки края мира — пилой, до клетки за край (их рисует ландшафт)
      if (wx >= world.w + FAR.cw && px === 0) blackR++;
    }
    png('w53-map13-far-1422', g);
    expect(mark).toBe(0);
    const left = -v.x, right = win.w - (world.w - v.x);
    expect(left).toBeGreaterThan(E + 40); // число: ~95 пикс. по бокам (design.md §1)
    expect(right).toBeGreaterThan(E + 40); // число: то же
    expect(blackL).toBe((left - FAR.cw - E) * rows);
    expect(blackR).toBe((right - FAR.cw - E) * rows);
    // по высоте окно в мире: строки 0…h окна — внутри [0, высота мира)
    expect(v.y).toBeGreaterThanOrEqual(0);
    expect(v.y + win.h).toBeLessThanOrEqual(world.h);
  }, 60_000);

  it('вид: paintProvinceScreen в широкий кадр с мусором — за краем мира чёрное, в кадре оригинала — не трогает', async () => {
    const w = await session(1422); // число: W
    const st = w.game!.state, items = st.save.game.realm.provinces.items;
    const i = items.findIndex(p => /map13\.map$/i.test(mapPath(p)));
    await w.res.load((await import('../src/view/province/index.ts')).screenFiles(items[i]!));
    const sc0 = screenFromState(st, i, {}, defaultParams()), grid = sceneMap(w.res, items[i]!).grid;
    for (const fw of [1422, 1300]) { // число: шире мира — оба
      const win = mapWindow(false, undefined, fw);
      const view = boundView({ x: 0, y: 300 }, win, worldPx(grid, true), true); // число: любая — граница сдвинет
      const f = createFrame(fw, 600); f.px.fill(0xf81f); // число: мусор
      paintProvinceScreen(f, w.res, { ...sc0, viewId: VIEW_FAR, view, panel: false, wide: { fw, chrome: WIDE_CHROME } }, { MANA_GRADIENT: 1 });
      let mark = 0;
      for (let y = win.y; y < win.y + win.h; y++) for (let x = 0; x < fw; x++) if (f.px[y * fw + x] === 0xf81f) mark++; // число: то же
      expect(mark, String(fw)).toBe(0);
    }
    expect(FAR.cw).toBe(0x12); // число: клетка дальнего вида
  }, 60_000);
});

describe('подсказки, курсор, патруль, звук — от ширины кадра', () => {
  it('подсказка полосы: дата, драгоценности, кувшины, sp — справа (+dx); кнопки слева — на месте; окно — по центру', async () => {
    const W = 1422, dx = W - 800, cx = dx / 2; // число: W; половина
    const w = await session(W);
    const p = w.game!.state.save.game.realm.provinces.items[25]!; // число: провинция 25
    const s: HelpScreen = { province: p, view: w.shell.prov!.view, viewId: 0, panel: false, mana: [1, 2, 3, 4, 5], fw: W }; // число: мана сфер
    const cls: HelpScreen = { ...s, fw: undefined };
    const at = (q: HelpScreen, x: number, y: number) => provinceHelp(w.res, q, null, { x, y })?.id;
    const date = { x: DATE_BOX.x + 10, y: DATE_BOX.y + 5 }; // число: внутри рамки даты
    expect(at(cls, date.x, date.y)).toBe('HTLE_DateDisplay');
    expect(at(s, date.x + dx, date.y)).toBe('HTLE_DateDisplay');
    expect(at(s, date.x, date.y)).not.toBe('HTLE_DateDisplay');
    expect(at(s, 0x20d + 10 + dx, 10)).toBe('HTLE_JewelDisplay'); // число: cVOJewel (0x20d, 5)
    expect(at(s, JUG_X0 + 5 + dx, 10)).toBe('manajug:0'); // число: первый кувшин
    expect(at(s, JUG_X0 + 5, 10)).not.toBe('manajug:0'); // число: то же
    const sp = TOP_BUTTONS.find(b => b.id === 'sp')!, build = TOP_BUTTONS.find(b => b.id === 'build')!;
    expect(at(s, sp.x + 5 + dx, sp.y + 5)).toBe(at(cls, sp.x + 5, sp.y + 5)); // число: внутри кнопки
    expect(at(s, build.x + 5, build.y + 5)).toBe(at(cls, build.x + 5, build.y + 5)); // число: то же
    expect(at(s, sp.x + 5, sp.y + 5)).not.toBe(at(cls, sp.x + 5, sp.y + 5)); // число: то же
    // окно провинции (выход, Emulate выключена — у него есть строка): подсказка — по центру
    const c = await session();
    for (const a of [c, w]) { a.shell = { ...a.shell, windows: { provExit: { confirm: null, emulateOff: true } } }; a.tick(0); }
    let found: Pt | null = null;
    for (let y = 100; y < 500 && !found; y += 2) for (let x = 100; x < 700 && !found; x += 2) { // число: шаг сетки поиска
      c.input({ kind: 'move', x, y });
      const h = c.hoverHelp();
      if (h && h.text !== '' && h.id !== 'HTLE_ProvinceMap' && !h.id.startsWith('HTLE_')) found = { x, y };
    }
    expect(found).not.toBeNull();
    c.input({ kind: 'move', ...found! }); w.input({ kind: 'move', x: found!.x + cx, y: found!.y });
    expect(w.hoverHelp()).toEqual(c.hoverHelp());
    w.input({ kind: 'move', ...found! });
    expect(w.hoverHelp()).not.toEqual(c.hoverHelp());
  }, 60_000);

  it('патруль, слушатель звука, указатель — окно карты шириной кадра', async () => {
    const W = 1422; // число: W
    const w = await session(W);
    const cam = { ...w.shell.prov!, selectedMen: [1] }; // число: любой
    expect(patrolCommandAt(cam, { x: 1000, y: 300 }, { tribe: 0, province: 25 })).not.toBeNull(); // число: справа от 800; провинция 25
    expect(patrolCommandAt({ ...cam, fw: undefined }, { x: 1000, y: 300 }, { tribe: 0, province: 25 })).toBeNull(); // число: то же
    expect(soundListenerOf(w.shell)).toMatchObject({ w: W, h: 0x222 }); // число: окно карты 546
    key(w, SPACE); rest(w);
    expect(soundListenerOf(w.shell)).toMatchObject({ w: W - 160 }); // число: панель 0xa0
    // указатель над картой справа от 800 — не «вне окна»
    const all = ownMen(w).map(m => m.index);
    w.shell = { ...w.shell, prov: { ...w.shell.prov!, selectedMen: all, selSlots: all } };
    const sc = { ...w.provinceScreen()!, people: { ...w.provinceScreen()!.people, pose: combatPose } };
    const ptr = (x: number) => provincePointerOf(w.res, { screen: sc, pointer: { x, y: 300 }, selected: all, mouse: 0, drag: null, state: w.game!.state }); // число: строка
    expect(ptr(1000)).not.toBe('move'); // число: справа от 800, в окне карты
    expect(ptr(W - 100)).toBe('move'); // число: над панелью — вне окна карты
  }, 60_000);

  it('Ctrl+Tab: камера скользит так, что выделенный — посреди широкого окна', async () => {
    const W = 1422; // число: W
    const w = await session(W);
    const m = ownMen(w)[0]!;
    w.shell = { ...w.shell, prov: { ...w.shell.prov!, selectedMen: [m.index], selSlots: [m.index] } };
    setView(w, { x: w.shell.prov!.view.x + 2000, y: w.shell.prov!.view.y }); // число: камера далеко
    key(w, 0x45, 4); ticks(w, 120); // число: Tab, Ctrl; 2 с
    const win = camWindow(w.shell.prov!), sx = m.x * 32 - (m.y & 1 ? 16 : 0) + 16 - w.shell.prov!.view.x; // число: клетка людей 32
    expect(Math.abs(sx - (win.w >> 1))).toBeLessThan(64); // число: две клетки
  }, 60_000);
});

describe('слои и ввод: окно построений, итоги боя, патруль, снять постройку, портрет, switchView', () => {
  it('W 1422: окно построений (t) — слой center: картинка 800×600 = классика, кнопки окна — без сдвига полосы', async () => {
    const W = 1422, cx = (W - 800) / 2; // число: W; половина
    const c = await session(), w = await session(W);
    const hero = ownMen(c).find(m => m.index === 768)!.index; // число: герой провинции 25 (team-window.test.ts)
    for (const a of [c, w]) { a.shell = { ...a.shell, prov: { ...a.shell.prov!, selectedMen: [hero], selSlots: [hero] } }; key(a, 0x1f); await a.settled(); a.tick(0); } // число: t
    expect(w.shell.team).toBeTruthy();
    expect(w.layoutOf()).toBe('center');
    c.input({ kind: 'move', x: 400, y: 300 }); w.input({ kind: 'move', x: 400 + cx, y: 300 }); c.tick(0); w.tick(0); // число: та же точка картинки
    const cf = copy(c.render()), wf = w.render();
    expect(diff(wf, cx, cf, 0, 0, 600, 800)).toBe(0); // число: кадр оригинала
  }, 60_000);

  it('W 1422: итоги боя — кнопки окна на месте картинки (без сдвига слоя провинции), Ok закрывает', async () => {
    const W = 1422, cx = (W - 800) / 2; // число: W; половина
    const c = await session(), w = await session(W);
    const { battleStatFiles } = await import('../src/view/panels/windows/index.ts');
    const bs = { victory: true, cols: [[1, 2, 3, 4], [5, 6, 7, 8]] }; // число: любые итоги
    for (const a of [c, w]) { await a.res.load(battleStatFiles()); a.shell = { ...a.shell, windows: { battleStat: bs } }; a.tick(0); }
    const rc = regions(c);
    expect(regions(w)).toEqual(rc); // точка игры слоя center — уже сдвинута приложением
    const ok = rc.find(r => r.id === 'bstat-ok')!;
    click(w, { x: center(ok.rect).x + cx, y: center(ok.rect).y });
    expect(w.shell.windows?.battleStat ?? null).toBeNull();
  }, 60_000);

  it('W 1422: патруль (mouseState 1) и снятие постройки правой кнопкой — справа от 800 так же, как в классике', async () => {
    const c = await session(), w = await session(1422); // число: W
    const S = 760; // число: сдвиг камеры
    setView(w, { x: c.shell.prov!.view.x - S, y: c.shell.prov!.view.y });
    const all = ownMen(c).map(m => m.index).slice(0, 3); // число: трое
    for (const a of [c, w]) a.shell = { ...a.shell, prov: { ...a.shell.prov!, selectedMen: all, selSlots: all, input: { ...a.shell.prov!.input!, mouse: 1 } } }; // число: MOUSE_PATROL
    click(c, { x: 300, y: 300 }, RIGHT); click(w, { x: 300 + S, y: 300 }, RIGHT); // число: поле
    const pc = commands(c).filter(x => x.includes('"manPatrol"'));
    expect(pc.length).toBe(1);
    expect(commands(w).filter(x => x.includes('"manPatrol"'))).toEqual(pc);
    // постройка в руке — правая кнопка справа от 800 снимает её
    key(w, KEY_B); rest(w);
    click(w, center(regions(w).find(r => /^build-\d+$/.test(r.id))!.rect));
    expect(w.shell.prov!.panels!.placing).not.toBeNull();
    w.input({ kind: 'move', x: 1000, y: 300 }); w.tick(0); // число: справа от 800
    w.input({ kind: 'down', x: 1000, y: 300, button: RIGHT }); w.tick(0); // число: то же
    expect(w.shell.prov!.panels!.placing).toBeNull();
  }, 60_000);

  it('W 1422: портрет (charinfo) над человеком справа от 800 — как в классике над тем же человеком', async () => {
    const c = await session(), w = await session(1422); // число: W
    const S = 760; // число: сдвиг камеры
    setView(w, { x: c.shell.prov!.view.x - S, y: c.shell.prov!.view.y });
    const m = ownMen(c)[0]!;
    for (const a of [c, w]) { a.shell = { ...a.shell, prov: { ...a.shell.prov!, selectedMen: [m.index], selSlots: [m.index] } }; key(a, SPACE); rest(a); }
    const others = ownMen(c).map(x => ({ x: x.x * 32 - (x.y & 1 ? 16 : 0) + 16 - c.shell.prov!.view.x, y: x.y * 10 - c.shell.prov!.view.y + 30, i: x.index })) // число: клетка людей 32×20
      .filter(p => p.i !== m.index && p.x > 60 && p.x < 300 && p.y > 200 && p.y < 500); // число: левая часть окна
    let seen = 0;
    for (const p of others.slice(0, 6)) { // число: несколько людей
      c.input({ kind: 'move', x: p.x, y: p.y - 10 }); w.input({ kind: 'move', x: p.x + S, y: p.y - 10 }); ticks(c, 3); ticks(w, 3); // число: тело; кадры
      const cn = (c as unknown as { charinfo: { name: unknown } }).charinfo.name;
      expect((w as unknown as { charinfo: { name: unknown } }).charinfo.name).toEqual(cn);
      if (cn) seen++;
    }
    expect(seen).toBeGreaterThan(0);
  }, 60_000);

  it('W 1422: под Province Info (слой center, игра идёт) портрет — по окну карты оригинала: человек под панелью картинки не «под курсором»', async () => {
    const W = 1422, cx = (W - 800) / 2; // число: W; половина
    const c = await session(), w = await session(W);
    for (const a of [c, w]) { a.shell = { ...a.shell, prov: { ...a.shell.prov!, selectedMen: [], selSlots: [] } }; if (!a.shell.prov!.panel) key(a, SPACE); rest(a); }
    // имя в панели людей держится до следующего наведения/выделения (charinfoStep) — видно и после закрытия Province Info
    const name = (a: AppSession) => (a as unknown as { charinfo: { name: unknown } }).charinfo.name;
    const info = (a: AppSession, on: boolean) => { a.shell = { ...a.shell, prov: { ...a.shell.prov!, panels: { ...a.shell.prov!.panels!, info: on } } }; a.tick(0); };
    let tried = 0;
    for (const m of ownMen(c).slice(0, 12)) { // число: несколько людей
      const wx = m.x * 32 - (m.y & 1 ? 16 : 0) + 16, wy = m.y * 10; // число: клетка людей 32×20
      for (const a of [c, w]) setView(a, { x: wx - 700, y: wy + 30 - 300 }); // число: человек — в точку (700, 300) картинки
      const v = c.shell.prov!.view, sx = wx - v.x, sy = wy - v.y + 30; // число: полоса сверху 30
      if (sx < 645 || sx > 795 || sy < 60 || sy > 560 || w.shell.prov!.view.x !== v.x || w.shell.prov!.view.y !== v.y) continue; // число: над панелью картинки
      for (const a of [c, w]) info(a, true);
      expect(w.layoutOf()).toBe('center');
      c.input({ kind: 'move', x: sx, y: sy - 10 }); w.input({ kind: 'move', x: sx + cx, y: sy - 10 }); ticks(c, 12); ticks(w, 12); // число: тело; 0,2 с — кадры провинции идут
      expect(name(w), `человек ${m.index}`).toEqual(name(c));
      for (const a of [c, w]) info(a, false);
      tried++;
    }
    expect(tried).toBeGreaterThan(0);
  }, 60_000);

  it('switchView широкого экрана: окно карты шириной кадра (центр ближнего → дальний)', async () => {
    const { switchView, nearToFar } = await import('../src/view/province/index.ts');
    const w = await session(1422); // число: W
    const sc = { ...w.provinceScreen()!, panel: false, slide: undefined };
    const win = mapWindow(false, undefined, 1422), grid = sceneMap(w.res, sc.province).grid; // число: W
    const far = switchView(w.res, sc, VIEW_FAR);
    expect(far.view).toEqual(boundView(nearToFar(sc.view, win), win, worldPx(grid, true), true));
    expect(far.view).not.toEqual(boundView(nearToFar(sc.view, mapWindow(false)), mapWindow(false), worldPx(grid, true), true));
  }, 60_000);
});

describe('слой точки игры: смена без такта', () => {
  it('экраны 800×600 поверх провинции (брифинг, конец партии, титры) — слой center', async () => {
    const w = await session(1066); // число: W
    expect(w.layoutOf()).toBe('province');
    const { creditsStart } = await import('../src/app/credits.ts');
    const set = (k: 'info' | 'gameOver' | 'credits', v: unknown) => {
      if (k === 'info') (w.missionWins as { info: unknown }).info = v; else (w as unknown as Record<string, unknown>)[k] = v;
    };
    for (const [k, v] of [['info', {}], ['gameOver', {}], ['credits', creditsStart()]] as const) {
      set(k, v);
      expect(w.layoutOf(), k).toBe('center');
      set(k, null);
      expect(w.layoutOf(), k).toBe('province');
    }
  }, 60_000);

  it('resize 800 → 1066 в провинции: точка игры — сразу по слою province (слой пересчитан в resize)', async () => {
    const w = await session(800); // число: веб, кадр 800
    expect(w.layoutOf()).toBe('province');
    w.input({ kind: 'move', x: 700, y: 300 }); // число: точка
    w.resize(1066); // число: W
    expect(w.shell.pointer).toEqual({ x: 833, y: 300 }); // число: 700 + (1066 − 800)/2 — сырая держится за центр
  }, 60_000);

  it('клавиша, сменившая слой (Escape → Realm), — точка игры сразу по слою center', async () => {
    const w = await session(1066); // число: W
    w.input({ kind: 'move', x: 5, y: 300 }); w.tick(0); // число: заполнитель слоя center
    expect(w.shell.pointer).toEqual({ x: 5, y: 300 }); // число: то же
    w.input({ kind: 'key', code: ESC, qualifier: 0 });
    expect(w.layoutOf()).toBe('center');
    expect(w.shell.pointer).toEqual({ x: 0, y: 300 }); // число: прижата к краю картинки
  }, 60_000);

  it('щелчок, сменивший слой (Info), — точка игры сразу по слою center', async () => {
    const W = 1066, cx = (W - 800) / 2; // число: W; половина
    const w = await session(W);
    const p = center(regions(w).find(r => r.id === 'prov-info')!.rect);
    w.input({ kind: 'move', ...p }); w.tick(0); w.input({ kind: 'down', ...p, button: 0 }); w.tick(0);
    w.input({ kind: 'up', ...p, button: 0 });
    expect(w.layoutOf()).toBe('center');
    expect(w.shell.pointer).toEqual({ x: Math.max(0, p.x - cx), y: p.y });
  }, 60_000);

  it('вход в провинцию догрузился без такта — нажатие в заполнителе слоя center уже идёт провинции', async () => {
    const W = 1066, cx = (W - 800) / 2; // число: W; половина
    const w = await session(W);
    key(w, ESC); await w.settled(); w.tick(0);
    click(w, { x: 421 + cx, y: 352 }, RIGHT); // число: своя провинция на карте Realm
    await w.settled(); // без такта
    expect(w.layoutOf()).toBe('province');
    w.input({ kind: 'down', x: 5, y: 300, button: 0 }); // число: бывший заполнитель
    expect(w.shell.mouseDown).toBe(true);
    expect(w.shell.pointer).toEqual({ x: 5, y: 300 }); // число: то же
  }, 60_000);
});
