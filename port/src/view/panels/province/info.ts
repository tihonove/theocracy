// Province Info — отдельный экран 800×600 (построитель FUN_0807b7e0; открывается кнопкой 5.raw верхней полосы провинции
// (0xf2, 3; сообщение 0xb9 — cVOProvince::Notify 0x80c0460) и клавишей i (eKeyCode 0x14, FUN_081e2330 case 0x14);
// в Realm — кнопкой Info, затем клик по провинции). Время Realm на время экрана заперто (FUN_081f93f0).
// Раскладка (📖, относительно экрана):
//   фон cVOBitmapProvinf data/provinfo/alap.raw в (0, 0) (PutBitmap_I);
//   заголовок cVOHeader (0x62, 8): PutText small_black.mft — имя провинции (FUN_081d4ee0; строка provincename_<номер> ❓);
//   кнопки с надписью small_black.mft: OK — data/provinfo/g1.raw / g1b.raw (0x2a1, 2), provinfo_exit; Limit —
//     prizebutton.raw / prizebuttondn.raw (0x1de, 2), provinfo_limit (окно Storage Limit — панели Realm, не здесь ❓);
//   список построек FUN_0808c640 (0x29, 100) → область cVOScrollArea (+0x13, +4; высота 0x87): готовые постройки
//     (+0xb8 = 0, +0xb9 = 0, есть значок +0x68) по местам FUN_0807f6c0 (INFO_BLD_SLOT); элемент cVOScrollItem 0x26 в
//     высоту, 3 в ряд с шагом ширина(hatter.raw)/3 (FUN_0808c020); значок INFO_BLD_ICONS[тип] (AMask) по центру квадрата
//     0x26: (((0x26 − w) >> 1) + 10, (0x26 − h) >> 1) (cVOScrollItem::vslot1 0x808b850); место элемента в области —
//     ((столбец · ширина(hatter)) / 3, ряд · 0x26) (FUN_0808c020); число — cVONumberWindow (0x26, 0xc; 5 цифр по 7 пикс.,
//     справа налево: цифра i в (4 − i)·7) — vslot1 0x8080000;
//   список людей FUN_0808c640 (0x1a1, 100): живые люди владельца (HP > 0, действие ≠ 2, 10) по местам FUN_0807f4a0
//     (INFO_MAN_SLOT); кадр data/teamh/people.spn = vtable+0xac человека (MAN_CLASSES.infoFrame), у верховного жреца —
//     data/teamh/highpriests.spn (INFO_HIGHPRIEST_FRAME); кадр в (0x1d + fx, ((h + 0x26) >> 1) + fy) (vslot1, путь .spn);
//   полоса прокрутки (FUN_0808c640): cVOSlider (+2, +2; ширина scroll2 + 5, высота 0x8c) — cGD::Box плиткой scroll.raw с
//     кольцом FrameAlpha 1 (0x40), внутри обратное кольцо (cVOSlider::vslot1 0x82cef60); бегунок cVODragBox (2, 2;
//     квадрат ширина − 4) — Box плиткой scroll2.raw с кольцом 2 (Paint, +0x84 = 2); список вверху — бегунок вверху.
//   прокрутка (этап 78, замечание 49; stages/78-feedback-16/out/research-49.md): только перетаскиванием бегунка — cVODragBox::Process
//     (libmvos 0x97ed0): нажатие в бегунке — взят, точка взятия; движение взятого — y = указатель − точка взятия, Bound в
//     границах (2, 2, ширина − 4, 0x88), GetYY = (y − 2)·0xffff / (0x88 − высота бегунка) & 0xffff, сообщение ползунку;
//     отпускание — не взят. cVOSlider::Notify 0x82cea60: значение = YY·((высота области − 1) − (0x87 − 1)) / 0xffff (диапазон
//     FUN_082cf1b0(0, высота области − 1), страница +0x88 = 0x87); бегунок за значением не ходит (+0x90 = 0). Изменилось —
//     cVOScrollWindow::Notify 0x808d2f0: область (клиент) в y = −значение. Щелчок по дорожке, клавиши, колесо — ничего
//     (cVOSlider::vslot2 — только звук; у cVOScrollArea vslot2 пуст; колёсико X-драйвер не передаёт — этап 38).
// Не сделано (❓, out/assumptions.md): здоровье (FUN_08086cc0), cVOJobWindow, cVOStatisticPanel, cVOEducation,
//   cVOFoodWindow3, cVOStorePanel, cVOBirthPanel, кнопка губернатора.

import { buildingsByType, menOf, type Man } from '../../../core/index.ts';
import { frameAlpha } from '../realm/trade.ts';
import type { Rect } from '../../frame.ts';
import { putText } from '../../text.ts';
import { INFO_HIGHPRIEST_FRAME, INFO_MAN_SLOT, MAN_CLASSES } from './tables.gen.ts';
import { blit, type Frame } from '../../frame.ts';
import { BOTTOM_AT, BOTTOM_BAR } from '../../province/panel.ts';
import type { Element, Panel, PanelCtx } from '../panel.ts';
import { INFO_BLD_ICONS, INFO_BLD_SLOT } from './tables.gen.ts';
import { infoWindowFiles, infoWindows } from './info-windows.ts';

export const INFO_BG = 'data/provinfo/alap.raw';
export const INFO_FONT = 'data/fonts/small_black.mft';
export const INFO_ITEM_BG = 'data/provinfo/hatter.raw';
export const INFO_HOTKEY = 0x14; // число: eKeyCode i (FUN_081e2330 case 0x14 → FUN_0807b7e0)
/** Клавиши закрытия Province Info: цикл FUN_0807b7e0 — Return, Escape, i. */
export const INFO_CLOSE_KEYS: readonly number[] = [0x48, 1, INFO_HOTKEY]; // число: eKeyCode Return, Escape
const HEADER = { x: 0x62, y: 8 }; // число: cVOHeader (0x62, 8, 200, 0x2d) в FUN_0807b7e0
const BLD_LIST = { x: 0x29 + 0x13, y: 100 + 4 }; // число: FUN_0808c640(…, 0x29, 100) и его область (+0x13, +4)
const MEN_LIST = { x: 0x1a1 + 0x13, y: 100 + 4 }; // число: FUN_0808c640(…, 0x1a1, 100) — список людей
export const INFO_SCROLL = 'data/provinfo/scroll2.raw', INFO_TRACK = 'data/provinfo/scroll.raw';
export const INFO_PEOPLE = 'data/teamh/people.spn', INFO_HIGHPRIESTS = 'data/teamh/highpriests.spn';
const LISTS = [{ x: 0x29, y: 100 }, { x: 0x1a1, y: 100 }]; // число: FUN_0808c640(…, 0x29, 100) / (…, 0x1a1, 100)
const AREA = { dx: 0x13, dy: 4 }, SLIDER = { dx: 2, dy: 2, extraW: 5, h: 0x8c }, KNOB = 2, BEVEL = 0x40; // число: FUN_0808c640 — область (0x13, 4), cVOSlider (2, 2, scroll2 + 5, 0x8c), cVODragBox (2, 2), цвет 0x40
const AREA_PAD = 10; // число: FUN_0808c020 — высота области = ряды · 0x26 + 10
const MAN_ICON = { dx: 0x1d }; // число: cVOScrollItem::vslot1 — кадр .spn в (x + 0x1d, …)
const NUM = { dx: 0x26, dy: 0xc, cw: 7, digits: 5 }; // число: cVONumberWindow(0x26, 0xc, 7, 0xc, 5)
const GHOST = 10, DYING = 2, NO_MAN_SLOT = 0x2a; // число: Man.doing 10/2 не считаются; FUN_0807f4a0 default 0x2a
const LIST_H = 0x87; // число: FUN_0808c640 — высота области (+0xa4 = 0x87)
const ITEM_H = 0x26, ICON_DX = 10, COLS = 3; // число: cVOScrollItem — высота 0x26; значок + 10; FUN_0808c020 — 3 в ряд
const NO_SLOT = 0x3a; // число: FUN_0807f6c0 — default 0x3a (не показывать)
/** Раскладка списков (этап 31, кусок Б — объекты подсказок info-help.ts): места FUN_0808c640, область, высота, элемент. */
export const INFO_LIST_LAYOUT = { lists: LISTS, area: AREA, listH: LIST_H, itemH: ITEM_H, cols: COLS, noSlot: NO_SLOT, noManSlot: NO_MAN_SLOT } as const;

/** Прокрутка списка Province Info (этап 78): значение ползунка cVOSlider (+0x84 — область сдвинута вверх на столько пикс.) и
 *  y бегунка cVODragBox от верхней границы (+0x2c − 2). Списки: 0 — постройки, 1 — люди. */
export interface InfoListScroll { readonly value: number; readonly thumb: number }
export type InfoScroll = readonly [InfoListScroll, InfoListScroll];
export const INFO_SCROLL_IDLE: InfoScroll = [{ value: 0, thumb: 0 }, { value: 0, thumb: 0 }]; // FUN_0808c640: значение 0, бегунок вверху
const WINDOW_H = 0x96; // число: FUN_0808c640 — cVOScrollWindow (x, y, ширина, 0x96)
const YY_MAX = 0xffff; // число: GetYY / cVOSlider::Notify — шкала 0…0xffff

/** Геометрия ползунка списка i (абсолютно, экран Info в (0, 0)): дорожка, бегунок (ширина, высота), ход бегунка, наибольшее значение. */
export function infoSliderGeom(c: PanelCtx, i: number): { x: number; y: number; kw: number; kh: number; travel: number; max: number } {
  const l = LISTS[i]!, w = c.res.image(INFO_SCROLL).width + SLIDER.extraW;
  const n = i === 0 ? infoBuildings(c).length : infoMen(c).length;
  const kw = w - 2 * KNOB, bounds = SLIDER.h - 2 * KNOB, area = areaHeight(n); // число: 2 — кольца с обеих сторон (как paintScroll)
  const kh = Math.min(bounds, Math.max(kw, Math.trunc((bounds * LIST_H) / area)));
  return { x: l.x + SLIDER.dx, y: l.y + SLIDER.dy, kw, kh, travel: bounds - kh, max: Math.max(0, area - LIST_H) }; // число: (высота − 1) − (страница − 1)
}

/** Бегунок под точкой (cVODragBox::Process, sInput 4/0: IsInFocus) → список и точка взятия по y (+0x8e). */
export function infoThumbAt(c: PanelCtx, sc: InfoScroll, x: number, y: number): { list: number; grab: number } | null {
  for (let i = 0; i < LISTS.length; i++) {
    const g = infoSliderGeom(c, i), kx = g.x + KNOB, ky = g.y + KNOB + sc[i]!.thumb;
    if (x >= kx && x < kx + g.kw && y >= ky && y < ky + g.kh) return { list: i, grab: y - ky };
  }
  return null;
}

/** Движение взятого бегунка (cVODragBox::Process, sInput 1 → Bound → GetYY → cVOSlider::Notify): новое место бегунка и значение. */
export function infoDragTo(c: PanelCtx, list: number, grab: number, y: number): InfoListScroll {
  const g = infoSliderGeom(c, list);
  const thumb = Math.min(g.travel, Math.max(0, y - grab - g.y - KNOB)); // Bound: (2, 2) … (2, 2 + 0x88 − высота)
  const yy = g.travel === 0 ? 0 : Math.trunc((thumb * YY_MAX) / g.travel) & YY_MAX; // GetYY: границы = высота — 0
  return { value: Math.trunc((yy * g.max) / YY_MAX), thumb };
}

/** Список под точкой (прямоугольник cVOScrollWindow: (x, y) FUN_0808c640, ширина — до правого края области, высота 0x96) или null. */
export function infoListAt(c: PanelCtx, x: number, y: number): number | null {
  const w = AREA.dx + c.res.image(INFO_ITEM_BG).width;
  const i = LISTS.findIndex(l => x >= l.x && x < l.x + w && y >= l.y && y < l.y + WINDOW_H);
  return i < 0 ? null : i;
}

/** Веб-режим (модификация, stages/78-feedback-16/out/differences-49.md): колесо — сдвиг списка на px пикс. в пределах
 *  [0, наибольшее значение]; бегунок — на место, где перетаскивание дало бы это значение (обратное GetYY · Notify). */
export function infoWheel(c: PanelCtx, sc: InfoListScroll, list: number, px: number): InfoListScroll {
  const g = infoSliderGeom(c, list);
  const value = Math.min(g.max, Math.max(0, sc.value + px));
  return { value, thumb: g.max === 0 ? 0 : Math.round((value * g.travel) / g.max) };
}

export const INFO_BUTTONS = [
  { id: 'info-ok', x: 0x2a1, y: 2, img: 'data/provinfo/g1.raw', pressedImg: 'data/provinfo/g1b.raw', key: 'provinfo_exit', ui: 'info-close', hotkeys: INFO_CLOSE_KEYS }, // число: FUN_0807b7e0 (0x2a1, 2); выход — Enter, Escape, i (notes/realm-info.md 📖)
  { id: 'info-limit', x: 0x1de, y: 2, img: 'data/provinfo/prizebutton.raw', pressedImg: 'data/provinfo/prizebuttondn.raw', key: 'provinfo_limit', ui: 'info-limit', hotkeys: [] as readonly number[] }, // число: (0x1de, 2)
] as const;

/** Постройки списка: место → [тип, число] (готовые, со значком). */
export function infoBuildings(c: PanelCtx): { slot: number; type: number; count: number }[] {
  const p = c.state.save.game.realm.provinces.items[c.province];
  if (!p) return [];
  const out: { slot: number; type: number; count: number }[] = [];
  for (const [type, count] of buildingsByType(p)) {
    const slot = INFO_BLD_SLOT[type] ?? NO_SLOT;
    if (slot >= NO_SLOT || !INFO_BLD_ICONS[type]) continue;
    const have = out.find(x => x.slot === slot);
    if (have) have.count += count; else out.push({ slot, type, count });
  }
  return out.sort((a, b) => a.slot - b.slot);
}

export const INFO_PANEL: Panel = {
  id: 'info',
  rect: { x: 0, y: 0, w: 800, h: 600 }, // число: экран 800×600 (FUN_0807b7e0: local_18f4 = 800, 600)
  source: 'FUN_0807b7e0, cVOHeader::vslot1 0x8086a20, FUN_0808c640, FUN_0808c020, cVOScrollItem::vslot1 0x808b850, FUN_0807f6c0',
  elements: c => {
    const out: Element[] = [{ kind: 'image', x: 0, y: 0, img: INFO_BG, mode: 'copy' }];
    // полоса сообщений внизу (FUN_0818c8f0 в FUN_0807b7e0 — та же cVOProvMsgBar, что у провинции): fopanel3.raw (0, 0x240)
    out.push({ kind: 'image', x: BOTTOM_AT.x, y: BOTTOM_AT.y, img: BOTTOM_BAR, mode: 'copy' });
    out.push({ kind: 'text', x: HEADER.x, y: HEADER.y, font: INFO_FONT, text: x => { try { return x.res.str(`provincename_${x.province}`); } catch { return null; } } });
    out.push(...infoWindows(c)); // окна построителя (info-windows.ts)
    for (const b of INFO_BUTTONS) {
      out.push({ kind: 'button', id: b.id, x: b.x, y: b.y, img: b.img, pressedImg: b.pressedImg, ui: b.ui, hotkey: b.hotkeys[0], extraHotkeys: b.hotkeys.slice(1),
        label: { font: INFO_FONT, text: x => x.res.str(b.key) } });
    }
    // фон области списка — hatter.raw (cVOScrollArea::vslot1 0x808c3a0: PutBitmapAMask_I в (x, y + k·высота − 5), пока
    // k·высота < 2·высота + высота области), отсечение областью 0x87 (FUN_0808c640)
    // высота области — ряды · 0x26 + 10 (FUN_0808c020): по ней — сколько плиток; отсечение — окном 0x87
    const bg = c.res.image(INFO_ITEM_BG);
    const sc = c.ui.infoScroll ?? INFO_SCROLL_IDLE; // этап 78: область — в y = −значение (cVOScrollWindow::Notify)
    const lists = [{ l: BLD_LIST, n: infoBuildings(c).length, dy: -sc[0].value }, { l: MEN_LIST, n: infoMen(c).length, dy: -sc[1].value }];
    for (const { l, n, dy } of lists) {
      const h = areaHeight(n);
      for (let t = 0; t < 2 * bg.height + h; t += bg.height - 1) // число: vslot1 — шаг высота − 1 (local_30 = local_30 − 1 + высота), пока t < 2·высота + высота области
        out.push({ kind: 'image', x: l.x, y: l.y + dy + t - 5, img: INFO_ITEM_BG, mode: 'key', clip: { x: l.x, y: l.y, w: bg.width, h: LIST_H } }); // число: − 5 (vslot1: local_30 − 5)
    }
    const colX = (i: number) => Math.trunc(((i % COLS) * bg.width) / COLS); // число: FUN_0808c020 — (столбец · ширина) / 3
    const counts = [infoBuildings(c).length, infoMen(c).length];
    LISTS.forEach((l, i) => out.push({ kind: 'custom', files: () => [INFO_TRACK, INFO_SCROLL], paint: (f, x, a) => paintScroll(f, x, a.x + l.x, a.y + l.y, counts[i]!, sc[i]!.thumb) }));
    // элементы списка — дети области cVOScrollArea: отсекаются ею (0x87 по высоте; четвёртый ряд виден частично ✅ кадр a5 gov-info)
    const listClip = (l: { x: number; y: number }): Rect => ({ x: l.x, y: l.y, w: bg.width, h: LIST_H });
    infoBuildings(c).forEach((it, i) => {
      const ix = BLD_LIST.x + colX(i), iy = BLD_LIST.y - sc[0].value + Math.trunc(i / COLS) * ITEM_H;
      const icon = INFO_BLD_ICONS[it.type]!;
      out.push({ kind: 'custom', files: () => [icon], paint: (f, x) => {
        const im = x.res.image(icon);
        blit(f, im, ix + ((ITEM_H - im.width) >> 1) + ICON_DX, iy + ((ITEM_H - im.height) >> 1), im.pal, 'key', listClip(BLD_LIST));
      } });
      out.push(numberWindow(ix, iy, it.count, listClip(BLD_LIST)));
    });
    infoMen(c).forEach((it, i) => {
      const ix = MEN_LIST.x + colX(i), iy = MEN_LIST.y - sc[1].value + Math.trunc(i / COLS) * ITEM_H;
      out.push({ kind: 'custom', files: () => [it.sprite], paint: (f, x) => {
        const s = x.res.sprite(it.sprite), fr = s.sprite.frames[it.frame];
        if (fr) blit(f, fr, ix + MAN_ICON.dx + fr.x, iy + ((fr.height + ITEM_H) >> 1) + fr.y, s.pal[0], 'key', listClip(MEN_LIST));
      } });
      out.push(numberWindow(ix, iy, it.count, listClip(MEN_LIST)));
    });
    return out;
  },
};

/** cVONumberWindow::vslot1 0x8080000: цифры справа налево, цифра i в x + (5 − 1 − i)·7, y. */
function numberWindow(ix: number, iy: number, n: number, clip?: Rect): Element {
  return { kind: 'custom', files: () => [INFO_FONT], paint: (f, c) => {
    const font = c.res.font(INFO_FONT);
    let v = Math.max(0, n), i = 0;
    do { putText(f, font, String(v % 10), ix + NUM.dx + (NUM.digits - 1 - i) * NUM.cw, iy + NUM.dy, clip); v = Math.trunc(v / 10); i++; } // число: основание 10
    while (v !== 0 && i < NUM.digits);
  } };
}

/** Высота области списка (FUN_0808c020): ряды · 0x26 + 10. */
const areaHeight = (items: number): number => Math.ceil(items / COLS) * ITEM_H + AREA_PAD;

/** Плитка картинкой с угла прямоугольника (cGD::Box 0x86740 → Tile), отсечение прямоугольником. */
function tile(f: Frame, c: PanelCtx, img: string, r: Rect): void {
  const i = c.res.image(img);
  for (let y = r.y; y < r.y + r.h; y += i.height) for (let x = r.x; x < r.x + r.w; x += i.width) blit(f, i, x, y, i.pal, 'copy', r);
}
/** Полоса прокрутки списка (cVOSlider::vslot1 0x82cef60 + cVODragBox::Paint): дорожка и бегунок (thumb — от верхней границы). */
function paintScroll(f: Frame, c: PanelCtx, x: number, y: number, items: number, thumb: number): void {
  const w = c.res.image(INFO_SCROLL).width + SLIDER.extraW;
  const r: Rect = { x: x + SLIDER.dx, y: y + SLIDER.dy, w, h: SLIDER.h };
  // отсечение — прямоугольник объекта (vslot1 получает его в param_4): у cGD::FrameAlpha линия, дошедшая до края
  // отсечения, на 1 пикс. короче (длина = край − (начало + 1)) — углы кольца ✅ кадры info
  tile(f, c, INFO_TRACK, r); frameAlpha(f, r, 1, BEVEL, false, r);
  frameAlpha(f, { x: r.x + 1, y: r.y + 1, w: r.w - 2, h: r.h - 2 }, 1, BEVEL, true, r); // число: внутреннее кольцо (x + 1, w − 2)
  // высота бегунка (FUN_082cf1b0, вертикальный): границы·видимое / (диапазон + 1), не меньше ширины и не больше границ;
  // диапазон — высота области − 1, высота области = ряды·0x26 + 10 (FUN_0808c020)
  const kw = w - 2 * KNOB, bounds = SLIDER.h - 2 * KNOB, area = areaHeight(items); // число: 2 — кольца с обеих сторон
  const kh = Math.min(bounds, Math.max(kw, Math.trunc((bounds * LIST_H) / area)));
  const k: Rect = { x: r.x + KNOB, y: r.y + KNOB + thumb, w: kw, h: kh };
  tile(f, c, INFO_SCROLL, k); frameAlpha(f, k, KNOB, BEVEL, false, k);
}

/** Люди списка: место FUN_0807f4a0 → [кадр, число] (живые люди владельца провинции). */
export function infoMen(c: PanelCtx): { slot: number; sprite: string; frame: number; count: number }[] {
  const p = c.state.save.game.realm.provinces.items[c.province];
  if (!p) return [];
  const list = p.men[p.owner];
  const out: { slot: number; sprite: string; frame: number; count: number }[] = [];
  for (const m of list ? menOf(list) : [] as Man[]) {
    if (!((m.cur[0] ?? 0) > 0 && m.doing !== DYING && m.doing !== GHOST)) continue;
    const s = INFO_MAN_SLOT[m.caste] ?? NO_MAN_SLOT, high = !!m.isHighPriest;
    const slot = typeof s === 'number' ? s : s[high ? 1 : 0]!;
    if (slot >= NO_MAN_SLOT) continue;
    const have = out.find(x => x.slot === slot);
    if (have) { have.count++; continue; }
    const fr = MAN_CLASSES[m.caste]?.infoFrame;
    const highFrame = INFO_HIGHPRIEST_FRAME[m.caste];
    out.push(high && highFrame !== undefined ? { slot, sprite: INFO_HIGHPRIESTS, frame: highFrame, count: 1 }
      : { slot, sprite: INFO_PEOPLE, frame: typeof fr === 'number' ? fr : (fr?.[0] ?? 0), count: 1 });
  }
  return out.sort((a, b) => a.slot - b.slot);
}

function blitKey(f: Frame, c: PanelCtx, img: string, x: number, y: number): void { const i = c.res.image(img); blit(f, i, x, y, i.pal, 'key'); }

/** Файлы экрана (для предзагрузки): фон, кнопки, все значки построек. */
export function infoFiles(): string[] {
  return [...infoWindowFiles(), INFO_BG, BOTTOM_BAR, INFO_SCROLL, INFO_TRACK, INFO_PEOPLE, INFO_HIGHPRIESTS, INFO_FONT, INFO_ITEM_BG, ...INFO_BUTTONS.flatMap(b => [b.img, b.pressedImg]), ...INFO_BLD_ICONS.filter((x): x is string => !!x)];
}
