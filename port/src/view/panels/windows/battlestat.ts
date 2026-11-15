// Окно итогов боя cVOBattleStat (этап 8, критерий 9): ctor 0x80fd8a0 (создаёт FUN_081d81d0 в конце боя), рисование —
// FUN_080fdec0 в свой кадр 800×600 при создании (vslot1 0x80fee00 лишь выводит этот кадр). Чистый код: данные → кадр.
// Раскладка 📖 (theocracy.real cVOBattleStat.c и статическая инициализация 0x8110000…: адреса ниже), кадры ✅
// work/8-combat/battles/*/rep*/summary.png (tests/combat-battlestat-frames.test.ts):
//   окно — весь экран (0, 0, 800, 600), начало раскладки (DAT_085a6adc, DAT_085a6ae0) = (0x78, 0x19);
//   фон: победа (+0x168 ≠ 0) — data/bstat/victory_back.raw, поражение — defeat_back.raw, PutBitmap_I (vslot +0x18) в (0, 0);
//   доска data/bstat/alap.raw — PutBitmapAMask_I (vslot +0x30) в начало раскладки (значки категорий — на доске);
//   заголовок big_black.mft: battlestat_victory / battlestat_defeat в (0x117, 0xb), выравнивание 0;
//   small_black.mft: battlestat_yourpeople (0xf5, 0x27), battlestat_enemypeople (0x1ab, 0x27) — выравнивание 0;
//     battlestat_survivor («Before») в (199, 0x36) и (0x17d, 0x36), battlestat_killed («After») в (0x122, 0x36) и (0x1d8, 0x36);
//   строки категорий (DAT_085a6c80: x 0, y 0x55, 0x79, 0x9c, 0xbf, 0xe2, 0x105, 0x128) — подпись battlestat_<категория> в
//     (0x36, y), выравнивание 1; числа «%d» в столбцах (DAT_085a6cc0: x 0xdc, 0x137, 0x192, 0x1ed), выравнивание 2;
//   строка «People» (DAT_085a6cb8: 0, 0x148) — battlestat_people и суммы столбцов (+0x188 + 0x20·столбец);
//   кнопка cVOAButton (0xfd, 0x183) data/mission/objective/gomb.raw / gombb.raw, надпись vobs_button (small_black),
//     сообщение 8 с кодом 0x48 (Return) или 1 (Escape) → родителю 1 (закрыть окно, cVOBattleStat::vslot2 0x80fef90).
// Выравнивание PutText (последний аргумент cLocaleEntry::PutText / PutText libmvos): 0 — середина строки в x, 1 — от x,
//   2 — конец строки в x ✅ (кадры summary: места надписей и чисел совпали).
// Столбцы чисел: +0x16c игрок «до», +0x18c игрок «после», +0x1ac враги «до», +0x1cc враги «после» (снимки FUN_081c78c0).

import type { Panel, PanelCtx } from '../panel.ts';
import { putText, textLength } from '../../text.ts';
import { BIG_BLACK, SMALL_BLACK } from '../realm/common.ts';

export const BSTAT_DIR = 'data/bstat/';
export const BSTAT_BOARD = `${BSTAT_DIR}alap.raw`;
export const BSTAT_VICTORY_BG = `${BSTAT_DIR}victory_back.raw`;
export const BSTAT_DEFEAT_BG = `${BSTAT_DIR}defeat_back.raw`;
export const BSTAT_BTN = 'data/mission/objective/gomb.raw';
export const BSTAT_BTN_DOWN = 'data/mission/objective/gombb.raw';

/** Начало раскладки (DAT_085a6adc, DAT_085a6ae0). */
export const BSTAT_AT = { x: 0x78, y: 0x19 }; // число: статическая инициализация (0x78, 0x19)
const TITLE = { x: 0x117, y: 0xb }; // число: FUN_080fdec0 — заголовок (0x117, 0xb)
const HEADS = [ // число: FUN_080fdec0 — подписи шапки: ключ, x, y (выравнивание 0)
  ['battlestat_yourpeople', 0xf5, 0x27], ['battlestat_enemypeople', 0x1ab, 0x27], // число: места подписей (FUN_080fdec0)
  ['battlestat_survivor', 199, 0x36], ['battlestat_killed', 0x122, 0x36], ['battlestat_survivor', 0x17d, 0x36], ['battlestat_killed', 0x1d8, 0x36], // число: то же
] as const;
/** Строки категорий (DAT_085a6c80) и подписи (DAT_085a6bc0…, шаг 0x18). */
export const BSTAT_ROWS = [
  ['battlestat_hero', 0x55], ['battlestat_priest', 0x79], ['battlestat_warrior', 0x9c], ['battlestat_worker', 0xbf], // число: y строк
  ['battlestat_slave', 0xe2], ['battlestat_animals', 0x105], ['battlestat_governor', 0x128], // число: y строк
] as const;
const LABEL_X = 0x36; // число: x подписи строки (DAT_085a6adc + 0x36)
const SUM_Y = 0x148; // число: строка «People» (DAT_085a6cbc)
/** x столбцов чисел (DAT_085a6cc0, шаг 8 байт): игрок до/после, враги до/после. */
export const BSTAT_COLS = [0xdc, 0x137, 0x192, 0x1ed]; // число: DAT_085a6cc0…cd8
export const BSTAT_BUTTON_AT = { x: 0xfd, y: 0x183 }; // число: ctor — cVOAButton (0xfd, 0x183)
const MSG_CLOSE = 8, KEY_RETURN = 0x48, KEY_ESC = 1; // число: сообщение 8 и коды 0x48 / 1 (vslot2 0x80fef90)
export const BSTAT_CATS = 7; // число: категорий (cMan vslot 0xb4)

/** Данные окна: победа (+0x168) и 4 столбца × 7 категорий (игрок до, игрок после, враги до, враги после). */
export interface BattleStatData {
  victory: boolean;
  /** [столбец][категория]. */
  cols: readonly (readonly number[])[];
}

type Align = 0 | 1 | 2; // число: выравнивание PutText — середина, от x, конец
function text(f: Parameters<typeof putText>[0], c: PanelCtx, font: string, s: string, x: number, y: number, a: Align): void {
  const fn = c.res.font(font), w = textLength(fn, s);
  putText(f, fn, s, a === 0 ? x - (w >> 1) : a === 2 ? x - w : x, y); // число: выравнивание 2 — конец строки в x
}

/** Суммы столбцов (+0x188 + 0x20·столбец: FUN_080fdec0 складывает при выводе строк). */
export const bstatSums = (d: BattleStatData): number[] => d.cols.map(c => c.reduce((a, b) => a + b, 0));

/** Окно итогов: Panel этапа 14 на весь экран; `onClose` — id кнопки для ввода. */
export function battleStatPanel(d: BattleStatData): Panel {
  const A = BSTAT_AT;
  return {
    id: 'battle-stat', rect: { x: 0, y: 0, w: 800, h: 600 }, source: 'cVOBattleStat 0x80fd8a0 (FUN_080fdec0, vslot2 0x80fef90)', // число: окно — весь экран
    elements: () => [
      { kind: 'image', x: 0, y: 0, img: d.victory ? BSTAT_VICTORY_BG : BSTAT_DEFEAT_BG, mode: 'copy' },
      { kind: 'image', x: A.x, y: A.y, img: BSTAT_BOARD, mode: 'key' },
      { kind: 'custom', files: () => [BIG_BLACK, SMALL_BLACK], paint: (f, c) => {
        text(f, c, BIG_BLACK, c.res.str(d.victory ? 'battlestat_victory' : 'battlestat_defeat'), A.x + TITLE.x, A.y + TITLE.y, 0);
        for (const [k, x, y] of HEADS) text(f, c, SMALL_BLACK, c.res.str(k), A.x + x, A.y + y, 0);
        BSTAT_ROWS.forEach(([k, y], cat) => {
          text(f, c, SMALL_BLACK, c.res.str(k), A.x + LABEL_X, A.y + y, 1);
          BSTAT_COLS.forEach((x, col) => text(f, c, SMALL_BLACK, String(d.cols[col]?.[cat] ?? 0), A.x + x, A.y + y, 2)); // число: выравнивание 2
        });
        text(f, c, SMALL_BLACK, c.res.str('battlestat_people'), A.x + LABEL_X, A.y + SUM_Y, 1);
        bstatSums(d).forEach((n, col) => text(f, c, SMALL_BLACK, String(n), A.x + BSTAT_COLS[col], A.y + SUM_Y, 2)); // число: выравнивание 2
      } },
      { kind: 'button', id: 'bstat-ok', x: A.x + BSTAT_BUTTON_AT.x, y: A.y + BSTAT_BUTTON_AT.y, img: BSTAT_BTN, pressedImg: BSTAT_BTN_DOWN,
        msg: MSG_CLOSE, hotkey: KEY_RETURN, extraHotkeys: [KEY_ESC], ui: 'bstat-close', label: { font: SMALL_BLACK, text: c => c.res.str('vobs_button') } },
    ],
  };
}

export const battleStatFiles = (): string[] => [BSTAT_BOARD, BSTAT_VICTORY_BG, BSTAT_DEFEAT_BG, BSTAT_BTN, BSTAT_BTN_DOWN, BIG_BLACK, SMALL_BLACK];
