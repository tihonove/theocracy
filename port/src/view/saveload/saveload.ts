// Экраны «Load Game» / «Save Game» — FUN_0819ea00 (theocracy.real; cVOLoadSaveReq.c). Чистый код.
//
// FUN_0819ea00(путь, имя): свой экран 800×600, курсор cSprClick DAT_086456a0; подписи 10 слотов — первые 64 байта
//   save/save%02d.tsg (имя позиции, до \0) или строка «Empty» (english.sdb: «Empty slot.»), если файла нет.
//   Дерево: фон cVOBitmap data/save/bg.raw в (0,0) (PutBitmap_I) → окно cVOLoadSaveReq (0x819e370) с центром (400, 300):
//     картинка data/save/lspanel.raw (AMask) в центр − половина размера; заголовок (cVOLoadSaveReq::vslot1 0x819e730)
//     строкой «Save» («Save Game») или, если имя не задано (загрузка), «Load» («Load Game») шрифтом small_black.mft с
//     серединой в (x+0xcb, y+0x11) (сдвиг на половину ширины текста ✅ кадры); список cVOListReq (libmvos Const3 0x48a80) в (0x39, 0x2e): 10 кнопок cVOAButton друг под
//     другом через 9 пикс. (y = (9 + высота ленты)·i), картинка data/save/ribbonk.raw / ribbonb.raw (нажата), текст
//     подписи — выравнивание «по краю» (PaintText 0x465d0, +0xac ≠ 0: x = y = (высота − высота текста)/2), сдвиг
//     нажатой 1,1;
//     кнопка Cancel cVOAButton (0xb0, 0x172) от окна: data/save/btnk.raw / btnb.raw, текст «Cancel» по центру.
//   Окно имени (сохранение, FUN_0819d6e0 0x819d6e0): data/save/namepnl.raw с центром (400, 300); строка ввода
//     (0x16, 0x2c) 0x126 × 0x16 шрифтом small_black.mft (cVOEditRow libmvos: рамка и курсор — не разобраны ❓);
//     надпись «SaveName» серединой в (0xa8, 0x16) (cVOInputString::vslot1 0x819e040); кнопки Ok (0x6a, 0x4e) и Cancel (0xad, 0x4e) — btnk/btnb.

import { blit, type Frame, type Rect } from '../frame.ts';
import type { Resources } from '../resources.ts';
import { fontHeight, putText, textLength, type Font } from '../text.ts';

export const SAVE_BG = 'data/save/bg.raw';
export const SAVE_PANEL = 'data/save/lspanel.raw';
export const SAVE_RIBBON = 'data/save/ribbonk.raw';
export const SAVE_RIBBON_DOWN = 'data/save/ribbonb.raw';
export const SAVE_BTN = 'data/save/btnk.raw';
export const SAVE_BTN_DOWN = 'data/save/btnb.raw';
export const SAVE_NAME_PANEL = 'data/save/namepnl.raw';
export const SAVE_FONT = 'data/fonts/small_black.mft';

/** Слотов: save/save00…save09.tsg (FUN_0819ea00: «while (i < 10)»). */
export const SAVE_SLOTS = 10; // число: FUN_0819ea00
/** Имя позиции — первые 0x40 байт файла (cFile::Read(…, 0x40)). */
export const SAVE_TITLE_BYTES = 0x40; // число: FUN_0819ea00
const CENTER = { x: 400, y: 300 }; // число: FUN_0819ea00 (local_c8 = 400, local_c4 = 300)
const TITLE_AT = { x: 0xcb, y: 0x11 }; // число: cVOLoadSaveReq::vslot1 0x819e730
const LIST_AT = { x: 0x39, y: 0x2e }; // число: cVOLoadSaveReq 0x819e370 (local_24, local_20)
const LIST_GAP = 9; // число: cVOListReq(…, 9, …) в cVOLoadSaveReq 0x819e370
const CANCEL_AT = { x: 0xb0, y: 0x172 }; // число: FUN_0819ea00 (local_e0, local_dc)
const TEXT_PRESS = { x: 1, y: 1 }; // число: cVOAButton(…, &{1,1}, …) в Const3 и FUN_0819ea00
const MIN_TEXT_X = 2; // число: PaintText 0x465d0 «if (x < 2) x = 2»
const NAME_ROW = { x: 0x16, y: 0x2c, w: 0x126, h: 0x16 }; // число: FUN_0819d6e0
const NAME_LABEL = { x: 0xa8, y: 0x16 }; // число: cVOInputString::vslot1 0x819e040
/** Текст строки ввода: сдвиг (1, 2) — подобран по кадру save-name ❓ (cVOEditRow::Paint не разобран). */
const NAME_TEXT = { x: 1, y: 2 }; // число: подбор по кадру эталона (assumptions.md)
const NAME_OK = { x: 0x6a, y: 0x4e }; // число: FUN_0819d6e0
const NAME_CANCEL = { x: 0xad, y: 0x4e }; // число: FUN_0819d6e0

export function saveLoadResources(): string[] {
  return [SAVE_BG, SAVE_PANEL, SAVE_RIBBON, SAVE_RIBBON_DOWN, SAVE_BTN, SAVE_BTN_DOWN, SAVE_NAME_PANEL, SAVE_FONT];
}

/** Подпись слота из начала файла: байты до \0 (latin1), как строка C. Файла нет — null (подпись «Empty»). */
export function slotTitle(file: Uint8Array | null): string | null {
  if (!file) return null;
  const n = Math.min(SAVE_TITLE_BYTES, file.length);
  let s = '';
  for (let i = 0; i < n && file[i] !== 0; i++) s += String.fromCharCode(file[i]);
  return s;
}

export interface SaveLoadView {
  mode: 'load' | 'save';
  /** Подписи 10 слотов (null — пусто, «Empty»). */
  slots: (string | null)[];
  /** Нажатая кнопка: 'slot0'…'slot9', 'cancel', 'name-ok', 'name-cancel'. */
  pressed: string | null;
  /** Окно имени (сохранение): текст строки ввода; null — окна нет. */
  name: string | null;
  /** Строка ввода cVOEditRow (этап 14: рамка, курсор, прокрутка — view/panels/windows/editrow.ts); нет — лента и текст. */
  paintName?: (f: Frame, row: Rect) => void;
  /** Этап 60 (веб-режим): сдвиг фона bg.raw по y (оригинал — 0). Отрицательный — нижние строки дорисованы отражением. */
  bgY?: number;
}

export interface SaveLoadLayout {
  panel: { x: number; y: number };
  slots: Rect[];
  cancel: Rect;
  namePanel: { x: number; y: number };
  nameRow: Rect; nameOk: Rect; nameCancel: Rect;
}

export function saveLoadLayout(res: Resources): SaveLoadLayout {
  const p = res.image(SAVE_PANEL), r = res.image(SAVE_RIBBON), b = res.image(SAVE_BTN), n = res.image(SAVE_NAME_PANEL);
  const panel = { x: CENTER.x - (p.width >> 1), y: CENTER.y - (p.height >> 1) };
  const slots = Array.from({ length: SAVE_SLOTS }, (_, i) =>
    ({ x: panel.x + LIST_AT.x, y: panel.y + LIST_AT.y + (LIST_GAP + r.height) * i, w: r.width, h: r.height }));
  const namePanel = { x: CENTER.x - (n.width >> 1), y: CENTER.y - (n.height >> 1) };
  return {
    panel, slots, cancel: { x: panel.x + CANCEL_AT.x, y: panel.y + CANCEL_AT.y, w: b.width, h: b.height },
    namePanel,
    nameRow: { x: namePanel.x + NAME_ROW.x, y: namePanel.y + NAME_ROW.y, w: NAME_ROW.w, h: NAME_ROW.h },
    nameOk: { x: namePanel.x + NAME_OK.x, y: namePanel.y + NAME_OK.y, w: b.width, h: b.height },
    nameCancel: { x: namePanel.x + NAME_CANCEL.x, y: namePanel.y + NAME_CANCEL.y, w: b.width, h: b.height },
  };
}

/** Кнопка-картинка с текстом (cVOAButton::Paint + PaintText 0x465d0): left — выравнивание «по краю». */
function textButton(f: Frame, res: Resources, r: Rect, img: string, down: string, font: Font, text: string, pressed: boolean, left: boolean): void {
  const im = res.image(pressed ? down : img);
  blit(f, im, r.x, r.y, im.pal, 'copy');
  const th = fontHeight(font);
  let x = left ? Math.trunc((r.h - th) / 2) : Math.trunc((r.w - textLength(font, text)) / 2); // число: середина (idiv 2)
  let y = Math.trunc((r.h - th) / 2); // число: то же
  if (pressed) { x += TEXT_PRESS.x; y += TEXT_PRESS.y; }
  if (x < MIN_TEXT_X) x = MIN_TEXT_X;
  putText(f, font, text, r.x + x, r.y + y, r);
}

export function paintSaveLoad(f: Frame, res: Resources, lay: SaveLoadLayout, v: SaveLoadView): void {
  const bg = res.image(SAVE_BG), p = res.image(SAVE_PANEL), font = res.font(SAVE_FONT);
  const by = v.bgY ?? 0;
  blit(f, bg, 0, by, bg.pal, 'copy');
  for (let y = bg.height + by; y < bg.height; y++) { // этап 60: строки под сдвинутым вверх фоном — отражение его края
    const sy = 2 * bg.height - 1 - (y - by); // число: отражение у нижнего края
    for (let x = 0; x < bg.width; x++) f.px[y * f.width + x] = bg.pal[bg.pixels[sy * bg.width + x]];
  }
  blit(f, p, lay.panel.x, lay.panel.y, p.pal, 'key');
  const title = res.str(v.mode === 'save' ? 'Save' : 'Load');
  putText(f, font, title, lay.panel.x + TITLE_AT.x - (textLength(font, title) >> 1), lay.panel.y + TITLE_AT.y);
  const empty = res.str('Empty');
  lay.slots.forEach((r, i) => textButton(f, res, r, SAVE_RIBBON, SAVE_RIBBON_DOWN, font, v.slots[i] ?? empty, v.pressed === `slot${i}`, true));
  textButton(f, res, lay.cancel, SAVE_BTN, SAVE_BTN_DOWN, font, res.str('Cancel'), v.pressed === 'cancel', false);
  if (v.name !== null) {
    const n = res.image(SAVE_NAME_PANEL);
    blit(f, n, lay.namePanel.x, lay.namePanel.y, n.pal, 'key');
    const label = res.str('SaveName');
    putText(f, font, label, lay.namePanel.x + NAME_LABEL.x - (textLength(font, label) >> 1), lay.namePanel.y + NAME_LABEL.y);
    if (v.paintName) v.paintName(f, lay.nameRow);
    else {
      const rb = res.image(SAVE_RIBBON);
      blit(f, rb, lay.nameRow.x, lay.nameRow.y, rb.pal, 'copy');
      putText(f, font, v.name, lay.nameRow.x + NAME_TEXT.x, lay.nameRow.y + NAME_TEXT.y, lay.nameRow);
    }
    textButton(f, res, lay.nameOk, SAVE_BTN, SAVE_BTN_DOWN, font, res.str('Ok'), v.pressed === 'name-ok', false);
    textButton(f, res, lay.nameCancel, SAVE_BTN, SAVE_BTN_DOWN, font, res.str('Cancel'), v.pressed === 'name-cancel', false);
  }
}
