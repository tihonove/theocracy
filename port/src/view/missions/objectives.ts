// Окно целей миссии cVOMissionObjective 0x82101b0 (этап 12) — на каркасе панелей этапа 14 (view/panels/panel.ts).
// Раскладка 📖 stages/12-missions/out/formulas.md §7.2 (MissionList_CreateObjectiveVO 0x820f3b0 → cVOMissionObjective):
//   окно (199, 171) 405×258, фон data/mission/objective/alap.raw; заголовок movo_title в (207, 16) окна и имя миссии
//   (mission_name_NN) в (207, 50) — small_black.mft, PutText с выравниванием 0 (середина строки в x — как у cVOBattleStat,
//   view/panels/windows/battlestat.ts ✅); кнопка закрытия (181, 226) gomb.raw / gombb.raw 55×25, надпись movo_button_0;
//   Esc / Return закрывают;
//   до 3 целей (i < objectives): поле 245×40 в (90, 80 + 41i) окна, текст цели (слот 7, ключ .sdb) режется по «\n», строки
//   по вертикали по центру поля: y0 = trunc((40 − (k·h + 4k − 4))·0.5), шаг h + 4, h — высота глифа первого символа;
//   галка: выполнена (слот 8 ≠ 0) — pipa.raw, иначе pipakeret.raw (25×25) в (59, 87 + 41i).
// Содержимое считается один раз при открытии (данные — ObjectivesData от приложения: src/missions objectives()).
// Кадры эталона ✅ — tests/missions-windows-frames.test.ts (enter-*/objectives-enter.png, m3-win/objectives-enter.png).

import type { Frame } from '../frame.ts';
import type { Element, Panel, PanelCtx } from '../panels/panel.ts';
import { SMALL_BLACK } from '../panels/realm/common.ts';
import { glyphHeight, putText } from '../text.ts';

export const OBJ_DIR = 'data/mission/objective/';
export const OBJ_BG = `${OBJ_DIR}alap.raw`;
export const OBJ_BTN = `${OBJ_DIR}gomb.raw`;
export const OBJ_BTN_DOWN = `${OBJ_DIR}gombb.raw`;
export const OBJ_DONE = `${OBJ_DIR}pipa.raw`;
export const OBJ_OPEN = `${OBJ_DIR}pipakeret.raw`;

/** Место и размер окна (cVOMissionObjective 0x82101b0). */
export const OBJECTIVES_RECT = { x: 199, y: 171, w: 405, h: 258 }; // число: cVOMissionObjective (199, 171, 405, 258)
const TITLE = { x: 207, y: 16 }, NAME = { x: 207, y: 50 }; // число: заголовок и имя миссии (207, 16), (207, 50)
const CLOSE = { x: 181, y: 226 }; // число: кнопка закрытия (181, 226)
const FIELD = { x: 90, y: 80, step: 41, h: 40 }; // число: поле цели 245×40 в (90, 80 + 41i)
const TICK = { x: 59, y: 87 }; // число: галка (59, 87 + 41i)
const LINE_GAP = 4; // число: шаг строк h + 4, «k·h + 4k − 4»
export const MAX_OBJECTIVES = 3; // число: до 3 полей
const KEY_RETURN = 0x48, KEY_ESC = 1; // число: eKeyCode Return, Escape

/** Что показывает окно: ключ имени миссии и цели (ключ текста, выполнена). */
export interface ObjectivesData { name: string; items: readonly { text: string; done: boolean }[] }

/** Строки цели: разрез по переводу строки (в .sdb — «\n» буквами или настоящий) 📖 §7.2. */
export const objectiveLines = (s: string): string[] => s.split(/\\n|\n/);

/** y первой строки в поле: trunc((40 − (k·h + 4k − 4))·0.5). */
export const objectiveTop = (k: number, h: number): number => Math.trunc((FIELD.h - (k * h + LINE_GAP * k - LINE_GAP)) * 0.5); // число: 0.5 — середина (§7.2)

/** Цель i: галка и строки текста. */
function item(i: number, it: { text: string; done: boolean }): Element[] {
  const y = FIELD.y + FIELD.step * i;
  return [
    { kind: 'image', x: TICK.x, y: TICK.y + FIELD.step * i, img: it.done ? OBJ_DONE : OBJ_OPEN, mode: 'key' },
    { kind: 'custom', files: () => [SMALL_BLACK], paint: (f: Frame, c: PanelCtx, at) => {
      const font = c.res.font(SMALL_BLACK), lines = objectiveLines(c.res.str(it.text));
      const h = glyphHeight(font, lines[0]?.charCodeAt(0) ?? 0);
      const y0 = objectiveTop(lines.length, h);
      lines.forEach((l, j) => putText(f, font, l, at.x + FIELD.x, at.y + y + y0 + j * (h + LINE_GAP)));
    } },
  ];
}

/** Окно целей. Кнопка закрытия — ui 'mobj-close' (Return, Esc). */
export function objectivesPanel(d: ObjectivesData): Panel {
  return {
    id: 'mission-objectives', rect: OBJECTIVES_RECT, source: 'cVOMissionObjective 0x82101b0 (MissionList_CreateObjectiveVO 0x820f3b0)',
    elements: () => [
      { kind: 'image', x: 0, y: 0, img: OBJ_BG, mode: 'key' },
      { kind: 'text', x: TITLE.x, y: TITLE.y, align: 'mid', font: SMALL_BLACK, text: c => c.res.str('movo_title') },
      { kind: 'text', x: NAME.x, y: NAME.y, align: 'mid', font: SMALL_BLACK, text: c => c.res.str(d.name) },
      ...d.items.slice(0, MAX_OBJECTIVES).flatMap((it, i) => item(i, it)),
      { kind: 'button', id: 'mobj-close', x: CLOSE.x, y: CLOSE.y, img: OBJ_BTN, pressedImg: OBJ_BTN_DOWN, hotkey: KEY_RETURN, extraHotkeys: [KEY_ESC],
        ui: 'mobj-close', label: { font: SMALL_BLACK, text: c => c.res.str('movo_button_0') } },
    ],
  };
}

export const objectivesFiles = (): string[] => [OBJ_BG, OBJ_BTN, OBJ_BTN_DOWN, OBJ_DONE, OBJ_OPEN, SMALL_BLACK];
