// Главное меню — по FUN_0812e980 (theocracy.real, @0812e980; зовёт cApplication::Start 0x8144650 в цикле).
// Порядок отрисовки: фон cVOMainBitmap (data/menu/menubg.raw, грузит 0x814xxxx: cData_Bitmap(&DAT_085bf8c0,…) в
// _other/08140000) в 0,0 во весь размер картинки, PutBitmap_I (без прозрачности ✅ этап 2) → кнопки cVOAButton
// (порядок создания ниже; не пересекаются) → курсор.
// Кнопка: точка (x, y) — из data/menu/menu.cfg по имени (FUN_0812e750: строки, не начинающиеся с пробела/таба/#,
// strtok " ", совпало имя → strtol x, y; совпадений несколько — побеждает последнее; нет — 0,0), размер —
// FUN_0812e930: (GetTextLength + 8) × 20; текст — строка menu_text_<имя> из english.sdb, шрифт data/fonts/menu.mft
// (DAT_085bd5e0); смещение текста нажатой кнопки 2,2. Номер кнопки (id сообщения) — третий с конца аргумент
// конструктора cVOAButton в FUN_0812e980; цикл меню: 7 (exit) → окно «Are you sure…» (cConfirmVO), 1…11 — выход
// из меню с этим номером → cApplication::Start: 1 «Single Player» (Prophecy), 2 Multiplayer, 3 Intro, 4 Load,
// 5 Credits, 6 Help, 10 и 11 — туториал и сценарии.

import { paintButton, type TextButton } from './button.ts';
import type { Frame } from './frame.ts';
import { blit } from './frame.ts';
import type { Resources } from './resources.ts';
import { textLength, type Font } from './text.ts';
import { gameLines } from '@loaders/formats/rsa4096.ts';

export const MENU_BG = 'data/menu/menubg.raw';
export const MENU_CFG = 'data/menu/menu.cfg';
export const MENU_FONT = 'data/fonts/menu.mft';

/** Пункты в порядке создания в FUN_0812e980: имя в menu.cfg, номер сообщения, горячая клавиша (eKeyCode) и модификатор. */
export const MENU_ITEMS: readonly { name: string; id: number; hotkey: number; qualifier: number }[] = [
  { name: 'single', id: 1, hotkey: 0, qualifier: 0 },
  { name: 'multi', id: 2, hotkey: 0, qualifier: 0 }, // число: номер сообщения кнопки (FUN_0812e980)
  { name: 'intro', id: 3, hotkey: 0, qualifier: 0 }, // число: то же
  { name: 'load', id: 4, hotkey: 0, qualifier: 0 }, // число: то же
  { name: 'credits', id: 5, hotkey: 0, qualifier: 0 }, // число: то же
  { name: 'help', id: 6, hotkey: 0x13, qualifier: 1 }, // число: id; горячая клавиша +0xbc = 0x13 ('h' по KeyTableConvert), +0xc0 = 1
  { name: 'exit', id: 7, hotkey: 0, qualifier: 0 }, // число: то же
  { name: 'tutorial', id: 10, hotkey: 0, qualifier: 0 }, // число: то же
  { name: 'scenario', id: 11, hotkey: 0, qualifier: 0 }, // число: то же
];

/** Пункт Prophecy («Single Player» в cApplication::Start). */
export const MENU_PROPHECY = 'single';

const BTN_PAD = 8; // число: FUN_0812e930 — ширина = GetTextLength + 8
const BTN_H = 20; // число: FUN_0812e930 — высота 0x14
const PRESS = { x: 2, y: 2 }; // число: смещение текста нажатой кнопки в FUN_0812e980

export const menuResources = (): string[] => [MENU_BG, MENU_CFG, MENU_FONT];

/** Точка кнопки из menu.cfg — как FUN_0812e750 (последнее совпадение; нет — 0,0). */
export function menuCfgPoint(data: Uint8Array, name: string): { x: number; y: number } {
  let p = { x: 0, y: 0 };
  for (const line of gameLines(data)) {
    const c = line[0];
    if (c === undefined || c === ' ' || c === '#' || c === '\t') continue;
    const t = line.split(' ').filter(Boolean); // strtok(" ") пропускает пустые
    if (t[0] !== name) continue;
    p = t.length >= 3 ? { x: Number.parseInt(t[1], 10) || 0, y: Number.parseInt(t[2], 10) || 0 } : { x: 0, y: 0 }; // число: strtok: имя, x, y; strtol по основанию 10
  }
  return p;
}

export interface MenuLayout {
  bg: string; buttons: TextButton[];
  /** Этап 60 (веб-режим, замечание 28): неактивные пункты — рисуются шрифтом font (серым), ввода у них нет (shell.ts regionsOf).
   *  У оригинала такого вида нет: пункты меню — кнопки-надписи без картинки, PaintText флаг Disable не читает 📖. */
  disabled?: { ids: ReadonlySet<string>; font: Font };
}

/** Этап 60: серый вариант шрифта — каждый цвет палитры заменён серым той же яркости (Rec. 601), умноженной на k. */
export function grayFont(font: Font, k: number): Font {
  const gray = (p: number): number => {
    const r = (p >> 11) * 255 / 31, g = ((p >> 5) & 63) * 255 / 63, b = (p & 31) * 255 / 31; // число: каналы 565
    const y = Math.min(255, (0.299 * r + 0.587 * g + 0.114 * b) * k); // число: веса яркости Rec. 601; предел канала
    return (Math.round(y * 31 / 255) << 11) | (Math.round(y * 63 / 255) << 5) | Math.round(y * 31 / 255); // число: 565
  };
  return { mft: font.mft, pal: font.pal.map(pal => pal.map(gray)) };
}

export function menuLayout(res: Resources): MenuLayout {
  const font = res.font(MENU_FONT), cfg = res.text(MENU_CFG);
  const buttons = MENU_ITEMS.map(it => {
    const text = res.str(`menu_text_${it.name}`);
    const p = menuCfgPoint(cfg, it.name);
    return { id: it.name, rect: { x: p.x, y: p.y, w: textLength(font, text) + BTN_PAD, h: BTN_H }, text, font, pressOffset: PRESS, hotkey: it.hotkey, hotkeyQualifier: it.qualifier } satisfies TextButton;
  });
  return { bg: MENU_BG, buttons };
}

export function paintMenu(f: Frame, res: Resources, layout: MenuLayout, pressed: string | null): void {
  const bg = res.image(layout.bg);
  blit(f, bg, 0, 0, bg.pal, 'copy');
  const off = layout.disabled;
  for (const b of layout.buttons) paintButton(f, off?.ids.has(b.id) ? { ...b, font: off.font } : b, b.id === pressed);
}

/** Номер сообщения пункта меню (для журнала и автомата экранов). */
export const menuItemId = (name: string): number | undefined => MENU_ITEMS.find(i => i.name === name)?.id;
