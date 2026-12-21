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
import { abuttonFrame, REPEAT_SPECS, valueBoxFrame, valueBoxIdle, type RepeatKind, type ValueBoxHold } from './repeat.ts';

export interface Region { id: string; rect: { x: number; y: number; w: number; h: number }; hotkey?: number; hotkeyQualifier?: number;
  /** Этап 38: сообщение при нажатии (cVOAButton +0xb3 = 1, аргумент 6 конструктора) — при отпускании тогда сообщения нет. */
  onPress?: boolean;
  /** Этап 38: автоповтор М1 (SetRepeatMode + SetRepeatValues; input/repeat.ts) — шаг buttonsRepeatFrame по кадру экрана кнопки. */
  repeat?: RepeatKind;
  /** Этап 38: стрелка ящика cVOValueBox (ключ ящика: ▲ и ▼ одного ящика — один ключ) — разгон М2, шаг buttonsBoxFrame. */
  box?: string;
}

export interface ButtonsState {
  /** Кнопка под курсором (IsInFocus). */
  focus: string | null;
  /** Взведённая кнопка (+0xb8): нажали над ней и ещё не отпустили. */
  armed: string | null;
  /** Этап 38: взведённая кнопка уже послала сообщение при нажатии (+0xb3 = 1) — при отпускании не шлёт. */
  pressFired?: boolean;
  /** Этап 38, М1: кнопка с повтором и её счётчик удержания k (+0xe5); накопитель acc (+0xe9) — по кнопке, живёт с экраном ❓. */
  rep?: { id: string; k: number } | null;
  acc?: Readonly<Record<string, number>>;
  /** Этап 38, М2: ящик с нажатой стрелкой (ключ) и его d (+0x2d0), w (+0x2d4); нет — d, w как в покое. */
  box?: { key: string; d: number; w: number } | null;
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
    case 'down': {
      if (e.button !== LEFT || s.focus === null) return { state: s, fired: [] };
      // этап 38: кнопка «сообщение при нажатии» (+0xb3 = 1) — сообщение сразу (cVOAButton::Process, событие 4, параметр 0)
      const press = regions.some(r => r.id === s.focus && r.onPress);
      return { state: { ...s, armed: s.focus, pressFired: press }, fired: press ? [s.focus] : [] };
    }
    case 'up': {
      if (e.button !== LEFT) return { state: s, fired: [] };
      const fired = s.armed !== null && s.armed === s.focus && !s.pressFired ? [s.armed] : [];
      return { state: { ...s, armed: null, pressFired: false }, fired };
    }
    case 'key': {
      const hit = regions.filter(r => r.hotkey && r.hotkey === e.code && (r.hotkeyQualifier ?? 0) === e.qualifier).map(r => r.id);
      return { state: s, fired: hit };
    }
  }
}

/** Этап 38, М1: кадр экрана кнопок с повтором (cVOAButton::Process, событие 0x40) — нажатая (в фокусе и взведённая) кнопка с
 *  `repeat` шагает abuttonFrame; fired — её id, если на этом кадре сообщение. Остальные — k = 0. */
export function buttonsRepeatFrame(s: ButtonsState, regions: readonly Region[]): { state: ButtonsState; fired: string[] } {
  const id = pressedOf(s), r = id !== null ? regions.find(g => g.id === id && g.repeat) : undefined;
  if (!r || id === null) return { state: s.rep ? { ...s, rep: null } : s, fired: [] };
  const k = s.rep?.id === id ? s.rep.k : 0;
  const o = abuttonFrame({ k, acc: s.acc?.[id] ?? 0 }, true, REPEAT_SPECS[r.repeat!]);
  return { state: { ...s, rep: { id, k: o.st.k }, acc: { ...s.acc, [id]: o.st.acc } }, fired: o.fire > 0 ? [id] : [] };
}

/** Этап 38, М2: кадр экрана ящиков cVOValueBox (vslot2, событие 0x40) — нажатая стрелка ящика шагает valueBoxFrame; step > 0 —
 *  сдвинуть значение ящика кнопкой id на step (направление — у кнопки). Нет нажатой стрелки — ящик в покое.
 *  Этап 83: `frames` кадров за вызов (часы кадров окна — app/session.ts, clockFrames) — шаги складываются в один step (команда
 *  ящика берёт значение + n: несколько команд за такт читали бы одно и то же значение). frames = 0 — нажатый ящик стоит. */
export function buttonsBoxFrame(s: ButtonsState, regions: readonly Region[], frames = 1): { state: ButtonsState; id: string | null; step: number } {
  const id = pressedOf(s), r = id !== null ? regions.find(g => g.id === id && g.box) : undefined;
  if (!r || id === null) return { state: s.box ? { ...s, box: null } : s, id: null, step: 0 };
  if (frames <= 0) return { state: s, id: null, step: 0 };
  const key = r.box!;
  let cur: ValueBoxHold = s.box?.key === key ? s.box : valueBoxIdle(), step = 0;
  for (let k = 0; k < frames; k++) { const o = valueBoxFrame(cur, true); cur = o.st; step += o.step; }
  return { state: { ...s, box: { key, d: cur.d, w: cur.w } }, id, step };
}
