// Этап 53, кусок 2 (stages/53-wide-screen/out/design.md §2–3, §8): широкая провинция веб-режима — окно карты на всю ширину W,
// боковая панель и правая часть полос — у правого края (dx = W − 800), вид 2 и окна — по центру (cx = dx/2), края прокрутки —
// столбцы 0 и W − 1, за краем мира — чёрное. Сравнение с классикой: при той же камере левая часть карты — пиксель в пиксель,
// панель справа — классическая панель со сдвигом dx; кнопки и окна — те же действия на новых местах.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { regionsOf, shellToProvince, type ShellHit, type ShellState } from '../src/app/shell.ts';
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
import { createFrame, type Frame } from '../src/view/index.ts';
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
  const EXPECT: Record<string, string> = { // число: хэши кадров (снимок 2026-12-03; PNG — work/53-wide-screen/w53-*.png)
    'near-closed-1066': '208e5c97a1ab086c', 'near-slide-1066': 'bb8d5cb554f64608', 'near-open-1066': 'eaa52ed068eb7825',
    'far-open-1066': 'b39e6c420af1fa9c', 'far-slide-1066': '76e66447766d65a3', 'far-closed-1066': 'd1bcfe9da405bd0e',
    'map-closed-1066': '12d42c566f66a740', 'map-open-1066': '12d42c566f66a740',
    'near-closed-1422': '2b5253a827557ae0', 'near-slide-1422': 'b7e1ad94be728aa1', 'near-open-1422': 'cbe624d2f62b6273',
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
