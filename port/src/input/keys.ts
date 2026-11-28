// Клавиши браузера → eKeyCode игры (libmvos). Таблица KeyTableConvert (libmvos_keyboard_x.so.0.9, .data 0x22a0):
// индекс = eKeyCode, значение = X keysym (выгружена из файла: 100 записей u32). Браузер даёт KeyboardEvent.key —
// переводим его в keysym, затем в eKeyCode по этой таблице. Чего в таблице нет — 0 (нет клавиши).

/** KeyTableConvert: eKeyCode → X keysym (0 — пусто). */
export const KEY_TABLE: readonly number[] = [
  0, 0xff1b, 0x31, 0x32, 0x33, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39, 0x30, // число: KeyTableConvert (Escape, 1…9, 0)
  0x61, 0x62, 0x63, 0x64, 0x65, 0x66, 0x67, 0x68, 0x69, 0x6a, 0x6b, 0x6c, 0x6d, // число: то же (a…m)
  0x6e, 0x6f, 0x70, 0x71, 0x72, 0x73, 0x74, 0x75, 0x76, 0x77, 0x78, 0x79, 0x7a, // число: то же (n…z)
  0xffbe, 0xffbf, 0xffc0, 0xffc1, 0xffc2, 0xffc3, 0xffc4, 0xffc5, 0xffc6, 0xffc7, 0xffc8, 0xffc9, // число: то же (F1…F12)
  0xff52, 0xff53, 0xff54, 0xff51, 0xff08, 0xffe1, 0xffe2, 0xffe3, 0xffe4, 0xffe9, 0xffea, 0xffe5, // число: то же (стрелки, BackSpace, Shift, Ctrl, Alt, Caps)
  0xffe7, 0xffe7, 0xffe8, 0xffe8, 0xff67, 0x2d, 0x3d, 0xff09, 0xff50, 0xff57, 0xff0d, 0x3b, 0x27, // число: то же (Meta, Menu, - =, Tab, Home, End, Return, ; ')
  0x60, 0x5c, 0x2c, 0x2e, 0x2f, 0xffaa, 0x20, 0xff95, 0xff97, 0xff9a, 0xffad, 0xff96, 0xff98, // число: то же (` \ , . /, KP_*, space, KP…)
  0xffab, 0xff9c, 0xff99, 0xff9b, 0xff9e, 0xff9f, 0xff9d, 0xff55, 0xff56, 0xff63, 0xffff, 0xff13, // число: то же (KP…, Prior, Next, Insert, Delete, Pause)
];

/** KeyboardEvent.key (не печатные) → X keysym. */
const NAMED: Readonly<Record<string, number>> = {
  Escape: 0xff1b, Enter: 0xff0d, Backspace: 0xff08, Tab: 0xff09, ' ': 0x20, // число: X keysym
  ArrowUp: 0xff52, ArrowRight: 0xff53, ArrowDown: 0xff54, ArrowLeft: 0xff51, Home: 0xff50, End: 0xff57, // число: то же
  PageUp: 0xff55, PageDown: 0xff56, Insert: 0xff63, Delete: 0xffff, Pause: 0xff13, ContextMenu: 0xff67, CapsLock: 0xffe5, // число: то же
  F1: 0xffbe, F2: 0xffbf, F3: 0xffc0, F4: 0xffc1, F5: 0xffc2, F6: 0xffc3, F7: 0xffc4, F8: 0xffc5, // число: то же
  F9: 0xffc6, F10: 0xffc7, F11: 0xffc8, F12: 0xffc9, // число: то же
};
/** Модификаторы — по KeyboardEvent.code (левый/правый). */
const BY_CODE: Readonly<Record<string, number>> = {
  ShiftLeft: 0xffe1, ShiftRight: 0xffe2, ControlLeft: 0xffe3, ControlRight: 0xffe4, AltLeft: 0xffe9, AltRight: 0xffea, // число: X keysym
  MetaLeft: 0xffe7, MetaRight: 0xffe8, // число: то же
};

/**
 * Буквы и цифры верхнего ряда — по KeyboardEvent.code (место клавиши), не по key (символу): при русской раскладке key = «ш»
 * вместо «i», с Option на macOS — «ƒ» вместо «f», с Shift — «!» вместо «1»; таких keysym в KeyTableConvert нет, и клавиша
 * молчала (этап 34, замечания человека 4, 5, 8). Своё порта: в оригинале (X) keysym зависит от раскладки ❓ — порт берёт место
 * клавиши, как у английской раскладки, под которую игра и сделана (подсказки «(I)», «(L)» … — латиница).
 */
const CODE_KEYSYM = /^(?:Key([A-Z])|Digit([0-9]))$/;

export function keysymOf(key: string, code = ''): number {
  if (BY_CODE[code] !== undefined) return BY_CODE[code];
  const c = CODE_KEYSYM.exec(code);
  if (c) return (c[1] ?? c[2]).toLowerCase().charCodeAt(0);
  if (NAMED[key] !== undefined) return NAMED[key];
  if (key.length === 1) return key.toLowerCase().charCodeAt(0);
  return 0;
}

/** KeyboardEvent → eKeyCode (0 — клавиши нет в таблице игры). */
export function keyCodeOf(key: string, code = ''): number {
  const s = keysymOf(key, code);
  if (!s) return 0;
  const i = KEY_TABLE.indexOf(s);
  return i < 0 ? 0 : i;
}

/** Модификаторы — cIntuition::SetQualifierState 0x8d590: Shift 1, Alt 2, Ctrl 4, Meta 8 (по матрице клавиш 55/56, 59/60, 57/58, 62/64). */
export function qualifierOf(m: { shiftKey?: boolean; altKey?: boolean; ctrlKey?: boolean; metaKey?: boolean }): number {
  return (m.shiftKey ? 1 : 0) | (m.altKey ? 2 : 0) | (m.ctrlKey ? 4 : 0) | (m.metaKey ? 8 : 0); // число: биты +0xb0 cIntuition
}
