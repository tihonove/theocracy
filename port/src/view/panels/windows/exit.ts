// Окна выхода (этап 14, кусок В): cVOExit (Realm), cVOProvExit (провинция), cConfirmVO (общее «да/нет»: главное меню,
// подтверждения провинции). Чистый код. Разбор — stages/14-panels/src/notes/windows-exit.md.
//
// Общее (📖, ✅ кадры quit / provexit-escape / provexit-confirm-escape / menu-exit):
//   фон data/panel/exit/alap.raw (266×116; у cVOProvExit — alapprov.raw 333×116), PutBitmapAMask (ключ 0);
//   кнопки cVOAButton data/panel/exit/gomb.raw / gombb.raw (55×25), надпись small_black.mft по центру (PaintText 0x465d0);
//   горячие клавиши (+0xbc): «да» — Return (0x48), «нет/отмена» — Escape (1);
//   текст — cTextBox (0x19, 0x1e) small_black.mft, по центру (FUN_0816d6b0(…, 0)).
// Окна модальные (+0x6e = 1): пока открыто, ввод — только его кнопкам.

import type { Panel, Element, PanelCtx } from '../panel.ts';
import { paintTextBox, SMALL_BLACK } from '../realm/common.ts';
import { centered } from '../realm/common.ts';

declare module '../../../core/command.ts' {
  interface CommandMap {
    /** Бегство из провинции (cVOProvExit, Yes подтверждения 0x7c0): MissionList_FailAll + Province_EmulatedEscape 0x81eb0f0 —
     *  исполнит модуль боя (заготовка). */
    provinceEscape: { tribe: number; province: number };
    /** Эмуляция боя (Yes подтверждения 0x7bc): Province_EmulatedBattle 0x81eb450 — исполнит модуль боя (заготовка). */
    provinceEmulate: { tribe: number; province: number };
  }
}

const DIR = 'data/panel/exit/';
export const EXIT_BG = `${DIR}alap.raw`;
export const EXIT_BG_PROV = `${DIR}alapprov.raw`;
export const EXIT_BTN = `${DIR}gomb.raw`;
export const EXIT_BTN_DOWN = `${DIR}gombb.raw`;
const KEY_RETURN = 0x48; // число: eKeyCode Return (KeyTableConvert)
const KEY_ESC = 1; // число: eKeyCode Escape

/** Место окон выхода: cVOExit / cVOProvExit (0x10b, 0xf2); cConfirmVO меню — MoveToCenter(266×116) = то же ✅ кадры. */
export const EXIT_AT = { x: 0x10b, y: 0xf2 }; // число: cRealmMenu::Notify 0x458, FUN_081e72f0
/** Подтверждения провинции (cVOProvExit::Notify 0x823c0d0): (300, 0x13b) ✅ кадр provexit-confirm-escape. */
export const CONFIRM_PROV_AT = { x: 300, y: 0x13b }; // число: cVOProvExit::Notify (300, 0x13b)
const SIZE = { w: 0x10a, h: 0x74 }; // число: alap.raw 266×116 (cVOExit, cConfirmVO)
const SIZE_PROV = { w: 0x14d, h: 0x74 }; // число: alapprov.raw 333×116 (cVOProvExit)
const TEXT = { x: 0x19, y: 0x1e, h: 0x28 }; // число: cTextBox (0x19, 0x1e, w, 0x28)
const TEXT_W = 0xd8, TEXT_W_PROV = 0x125; // число: ширина cTextBox — cVOExit/cConfirmVO, cVOProvExit
const BTN_Y = 0x4e; // число: y кнопок (0x4e)
const BTN_X = [0x48, 0x8b, 0xce] as const; // число: x кнопок — первая, вторая, третья (cVOExit, cVOProvExit, cConfirmVO)

/** Кнопка окна выхода: cVOAButton gomb/gombb с надписью (строка .sdb). */
function btn(id: string, x: number, key: string, msg: number, hotkey: number, disabled?: (c: PanelCtx) => boolean): Element {
  return { kind: 'button', id, x, y: BTN_Y, img: EXIT_BTN, pressedImg: EXIT_BTN_DOWN, msg, hotkey, ui: id, disabled,
    label: { font: SMALL_BLACK, text: c => c.res.str(key) } };
}
/** Текст cTextBox по центру. */
function text(key: string, w: number): Element {
  return { kind: 'custom', files: () => [SMALL_BLACK],
    paint: (f, c, at) => paintTextBox(f, c.res.font(SMALL_BLACK), c.res.str(key), { x: at.x + TEXT.x, y: at.y + TEXT.y, w, h: TEXT.h }, 0) };
}

/** cVOExit (0x823acd0): «Are you sure you want to quit?» — Yes 0x7b6 (Return), No 0x7b8 (Escape). */
export function realmExitPanel(): Panel {
  return {
    id: 'exit-realm', rect: { ...EXIT_AT, ...SIZE }, source: 'cVOExit 0x823acd0 (vslot1 0x823b250, Notify 0x823b400)',
    elements: () => [
      { kind: 'image', x: 0, y: 0, img: EXIT_BG, mode: 'key' },
      btn('exit-yes', BTN_X[0], 'exitvo_yes', 0x7b6, KEY_RETURN), // число: id кнопки Yes
      btn('exit-no', BTN_X[1], 'exitvo_no', 0x7b8, KEY_ESC), // число: id кнопки No
      text('exitvo_realm', TEXT_W),
    ],
  };
}

/** cVOProvExit (FUN_081e72f0 → 0x823…): одиночная игра — Escape 0x7be (Return), Emulate 0x7ba (выключена — emulateOff),
 *  Cancel 0x7c2 (Escape). Сетевые Exit 0x7c4 и пустая — не нужны (мультиплеера нет). */
export function provExitPanel(emulateOff: boolean): Panel {
  return {
    id: 'exit-prov', rect: { ...EXIT_AT, ...SIZE_PROV }, source: 'cVOProvExit (FUN_081e72f0; Notify 0x823c0d0)',
    elements: () => [
      { kind: 'image', x: 0, y: 0, img: EXIT_BG_PROV, mode: 'key' },
      btn('pexit-escape', BTN_X[0], 'exitvo_escape', 0x7be, KEY_RETURN), // число: id Escape
      // этап 24, кусок В2: выключенной Emulate конструктор ставит +0x2a4 (+0x50 кнопки +0x254) = exitvo_mission (0x823b… стр. 225)
      { ...btn('pexit-emulate', BTN_X[1], 'exitvo_emulate', 0x7ba, 0, () => emulateOff), help: c => (emulateOff ? c.res.str('exitvo_mission') : null) } as Element, // число: id Emulate (горячей клавиши нет)
      btn('pexit-cancel', BTN_X[2], 'exitvo_cancel', 0x7c2, KEY_ESC), // число: id Cancel
      text('exitvo_prov', TEXT_W_PROV),
    ],
  };
}

/** Что подтверждает cConfirmVO: выход из меню (menu_text_confirmexit), бегство, эмуляция боя, снос постройки
 *  (cVOBldPanel::Notify 0x80fab50, сообщение 0xc3 кнопки dem: cConfirmVO(BLDTEXT_DemConfirm, 0x29a, 0xc4), MoveToCenter). */
/** Понизить (этап 16, В1): cVOSelectedMan::Notify 0x80c8c00 / cVOSelectedMen::Notify 0x80cfb10, сообщение 0xe —
 *  cConfirmVO(BLDTEXT_DemoteConfirm / BLDTEXT_DemoteConfirm2, ответ 0x29a → 0xf), MoveToCenter; Yes — труба 0x24. */
export type ConfirmKind = 'menu' | 'escape' | 'emulate' | 'demolish' | 'demote' | 'demote2';
const CONFIRM_TEXT: Readonly<Record<ConfirmKind, string>> = {
  menu: 'menu_text_confirmexit', escape: 'exitvo_confirm_escape', emulate: 'exitvo_confirm_emulate', demolish: 'BLDTEXT_DemConfirm',
  demote: 'BLDTEXT_DemoteConfirm', demote2: 'BLDTEXT_DemoteConfirm2',
};

/** cConfirmVO 0x823cda0: Yes 0xa6a (Return), No 0xa6b (Escape). Место: меню и снос — MoveToCenter, бегство/эмуляция — (300, 315). */
export function confirmPanel(kind: ConfirmKind): Panel {
  const at = kind === 'escape' || kind === 'emulate' ? CONFIRM_PROV_AT : centered(SIZE.w, SIZE.h);
  return {
    id: `confirm-${kind}`, rect: { ...at, ...SIZE }, source: 'cConfirmVO 0x823cda0 (Notify 0x823d4b0)',
    elements: () => [
      { kind: 'image', x: 0, y: 0, img: EXIT_BG, mode: 'key' },
      btn('confirm-yes', BTN_X[0], 'confirmvo_yes', 0xa6a, KEY_RETURN), // число: id Yes
      btn('confirm-no', BTN_X[1], 'confirmvo_no', 0xa6b, KEY_ESC), // число: id No
      text(CONFIRM_TEXT[kind], TEXT_W),
    ],
  };
}

export const exitFiles = (): string[] => [EXIT_BG, EXIT_BG_PROV, EXIT_BTN, EXIT_BTN_DOWN, SMALL_BLACK];
