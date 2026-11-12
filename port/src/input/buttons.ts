// Кнопки cVOAButton (libmvos) — как они отвечают на ввод: cVOAButton::Process 0x472f0. Чистый код: состояние кнопок
// + событие → новое состояние + какие кнопки «сработали» (сообщение родителю). Обычная кнопка (не переключатель,
// сообщение при отпускании — так создаются кнопки меню FUN_0812e980 и заставки cVOMissionInfo 0x82110e0):
//   нажатие мыши (тип 4, параметр 0) над кнопкой в фокусе → Press (+0xb6 = 1), «взведена» (+0xb8 = 1);
//   отпускание (тип 4, параметр 1): кнопка в фокусе и взведена → сообщение (сработала); нажата → Release; взвод снят;
//   кадр (тип 0x40 — раз в кадр экрана, не на каждое движение мыши): фокус пересчитывается по позиции курсора;
//     сменился — взведённая при входе нажимается, при выходе отпускается (не взведённая и нажатая — отпускается).
//     Поэтому нажатие сразу после перемещения, в том же кадре, достаётся кнопке, где курсор был в прошлом кадре
//     ✅ (кадр ok-pressed эталона: move и down без паузы — надпись Ok не сдвинулась);
//   клавиша (тип 8): код = горячая клавиша и модификатор = требуемому → сообщение сразу (не переключатель).
// Фокус — кнопка под курсором (прямоугольник; кнопки не пересекаются).

import type { InputEvent } from './events.ts';

export interface Region { id: string; rect: { x: number; y: number; w: number; h: number }; hotkey?: number; hotkeyQualifier?: number }

export interface ButtonsState {
  /** Кнопка под курсором (IsInFocus). */
  focus: string | null;
  /** Взведённая кнопка (+0xb8): нажали над ней и ещё не отпустили. */
  armed: string | null;
}

export const buttonsIdle = (): ButtonsState => ({ focus: null, armed: null });

/** Нажатая (+0xb6) — взведённая и в фокусе. */
export const pressedOf = (s: ButtonsState): string | null => (s.armed !== null && s.armed === s.focus ? s.armed : null);

export function hitTest(regions: readonly Region[], x: number, y: number): string | null {
  for (const r of regions) if (x >= r.rect.x && y >= r.rect.y && x < r.rect.x + r.rect.w && y < r.rect.y + r.rect.h) return r.id;
  return null;
}

const LEFT = 0; // число: левая кнопка мыши (MouseEvent.button)

/** Кадр экрана (сообщение 0x40): фокус — кнопка под курсором. */
export function buttonsFrame(s: ButtonsState, x: number, y: number, regions: readonly Region[]): ButtonsState {
  const focus = hitTest(regions, x, y);
  return focus === s.focus ? s : { ...s, focus };
}

export function buttonsInput(s: ButtonsState, e: InputEvent, regions: readonly Region[]): { state: ButtonsState; fired: string[] } {
  switch (e.kind) {
    case 'move': case 'keyup': return { state: s, fired: [] };
    case 'down':
      return { state: { ...s, armed: e.button === LEFT && s.focus !== null ? s.focus : s.armed }, fired: [] };
    case 'up': {
      if (e.button !== LEFT) return { state: s, fired: [] };
      const fired = s.armed !== null && s.armed === s.focus ? [s.armed] : [];
      return { state: { ...s, armed: null }, fired };
    }
    case 'key': {
      const hit = regions.filter(r => r.hotkey && r.hotkey === e.code && (r.hotkeyQualifier ?? 0) === e.qualifier).map(r => r.id);
      return { state: s, fired: hit };
    }
  }
}
