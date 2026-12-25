// Этап 97: экран выбора урока туториала — FUN_08067640 (theocracy.real), вид cBaseScenarioVO (stages/97-tutorial/out/research.md §3).
// Чистый код. Раскладка (FUN_08067640, статический инициализатор _other/08060000):
//   фон data/scenario/panel/scenario.raw (0, 0) — cBaseScenarioVO::Paint 0x82ce000: +0x74 = 1 → PutBitmapAMask_I (индекс 0 прозрачный)
//     поверх чёрного экрана (cMasterVO);
//   заголовок TutorialTitle — PutText(big_black DAT_085bfaa0, 400, 12, выравнивание 0 — середина, палитра 0);
//   7 кнопок уроков cVOAButton (64, 120 + 47·i), картинки gombki.raw / gombbe.raw (нажатая), подпись TutorialText<i> шрифтом big_black
//     (DAT_085bf9e0), смещение нажатой (2, 2), сообщение 10 + i при нажатии (аргумент 1); цвет DPal +0x9b…+0x9d = (0, 0x14, 0x14) —
//     выбранная (+0xb5 = 1, CreateDPal) рисуется вычитанием этого цвета (cVOAButton::Paint 0x46710) — красноватая;
//   Exit (154, 551) и Start (539, 551) — scntutbut.raw / scntutbutb.raw, подписи menu_text_exit и HTLE_GS_Start, смещение (2, 2),
//     клавиши +0xbc: Exit — 1 (Escape), Start — 0x48 (Return); сообщения 1 и 2;
//   картинка урока data/tutorial/panel/tutorialbm<i+1>.raw — Paint: (427, 80), отсечение 289×223, PutBitmapAMask_I;
//   описание — cScrollTextVO(файл TutorialFN<i>, окно (441, 343, 283, 134), палитра 8), скорость FUN_081f4990(DAT_084c80bc = 10 пикс/с
//     — значение .data бинарника, не selap).
// Курсор — move.spn (DAT_086456a0) рисует приложение.

import { blit, blit16, fill, rgb565, type Frame, type Rect } from '../frame.ts';
import type { Resources } from '../resources.ts';
import { fontHeight, putText, textLength } from '../text.ts';
import { scrollText, type ScrollState } from '../intro.ts';
import { putTextCentered, subtitleFile, SUBTITLE_PALETTE } from './subtitles.ts';

export const TUTORIAL_BG = 'data/scenario/panel/scenario.raw';
export const TUTORIAL_BTN = 'data/scenario/panel/gombki.raw';
export const TUTORIAL_BTN_DOWN = 'data/scenario/panel/gombbe.raw';
export const TUTORIAL_EXIT = 'data/scenario/panel/scntutbut.raw';
export const TUTORIAL_EXIT_DOWN = 'data/scenario/panel/scntutbutb.raw';
export const TUTORIAL_FONT = 'data/fonts/big_black.mft';
export const DESC_FONT = 'data/fonts/small_1pix.mft';
/** Уроков на экране: кнопок создаётся 7 (8-я запись статического инициализатора не используется). */
export const TUTORIAL_LESSONS = 7; // число: FUN_08067640 — цикл кнопок до 7
export const tutorialPicture = (i: number): string => `data/tutorial/panel/tutorialbm${i + 1}.raw`;

const BTN_X = 0x40, BTN_Y = 0x78, BTN_STEP = 0x2f; // число: FUN_08067640 — (0x40, 0x78 + 0x2f·i)
export const LESSON_MSG = 10; // число: сообщение кнопки урока 10 + i (cBaseScenarioVO::Notify)
const PRESS = { x: 2, y: 2 }; // число: смещение текста нажатой (аргументы 2, 2 конструкторов)
export const EXIT_HOTKEY = 1, START_HOTKEY = 0x48; // число: +0xbc — eKeyCode Escape и Return
const EXIT_AT = { x: 0x9a, y: 0x227 }, START_AT = { x: 0x21b, y: 0x227 }; // число: FUN_08067640 — (154, 551), (539, 551)
const TITLE = { x: 400, y: 0xc }; // число: cBaseScenarioVO::Paint — PutText(…, 400, 0xc)
export const PICTURE_RECT: Rect = { x: 0x1ab, y: 0x50, w: 0x121, h: 0xdf }; // число: cBaseScenarioVO::Paint — (0x1ab, 0x50), 0x121×0xdf
export const DESC_RECT: Rect = { x: 0x1b9, y: 0x157, w: 0x11b, h: 0x86 }; // число: FUN_08067640 — окно свитка
const DESC_PALETTE = 8; // число: cScrollTextVO(…, 8)
/** Скорость описания, пикс/с: FUN_081f4990(DAT_084c80bc) — значение .data (не selap): 10. */
export const DESC_PIXELS_PER_SEC = 10; // число: DAT_084c80bc = 10 (theocracy.real .data)
const DPAL_LESSON = rgb565(0, 0x14, 0x14); // число: +0x9b = 0x1400, +0x9d = 0x14 — цвет DPal кнопок уроков
const DPAL_DEFAULT = rgb565(0x60, 0x60, 0x60); // число: +0x9b…+0x9d = 0x60 конструктора cVOAButton (view/panels/panel.ts)
const FOCUS_RGB = rgb565(8, 8, 8); // число: BPal +0x98…+0x9a (view/panels/panel.ts) — подсветка фокуса

/** Кнопка экрана: id, место, картинки, подпись, клавиша, сообщение при нажатии. */
export interface TutorialButton { id: string; x: number; y: number; img: string; down: string; text: string; hotkey: number; onPress: boolean; dpal: number;
  /** Выравнивание подписи (+0xac, аргумент конструктора): 0 — середина, иначе влево с отступом x = отступу по y (PaintText 0x465d0). */
  left: boolean }

export const lessonId = (i: number): string => `lesson${i}`;
export const lessonOf = (id: string): number | null => (/^lesson\d$/.test(id) ? Number(id.slice(6)) : null); // число: длина «lesson»

/** Файлы экрана без описаний (строки .sdb — для имён файлов описаний — уже загружены). */
export function tutorialFiles(res: Resources): string[] {
  const fixed = [TUTORIAL_BG, TUTORIAL_BTN, TUTORIAL_BTN_DOWN, TUTORIAL_EXIT, TUTORIAL_EXIT_DOWN, TUTORIAL_FONT, DESC_FONT];
  const per = Array.from({ length: TUTORIAL_LESSONS }, (_, i) => [tutorialPicture(i), descFile(res, i), subtitleFile(k => res.str(k), i)]).flat(); // и субтитры роликов
  return [...fixed, ...per];
}
/** Основа экрана: без неё экран не открывается (картинки и описания уроков — по месту, без них урок рисуется без них). */
export const tutorialBaseFiles = (): string[] => [TUTORIAL_BG, TUTORIAL_BTN, TUTORIAL_BTN_DOWN, TUTORIAL_EXIT, TUTORIAL_EXIT_DOWN, TUTORIAL_FONT, DESC_FONT];
/** Файл описания урока i — строка TutorialFN<i> (имя файла). */
export const descFile = (res: Resources, i: number): string => res.str(`TutorialFN${i}`);

export interface TutorialLayout { title: string; buttons: TutorialButton[] }

export function tutorialLayout(res: Resources): TutorialLayout {
  const lessons = Array.from({ length: TUTORIAL_LESSONS }, (_, i): TutorialButton => ({ id: lessonId(i), x: BTN_X, y: BTN_Y + BTN_STEP * i,
    img: TUTORIAL_BTN, down: TUTORIAL_BTN_DOWN, text: res.str(`TutorialText${i}`), hotkey: 0, onPress: true, dpal: DPAL_LESSON, left: true }));
  return { title: res.str('TutorialTitle'), buttons: [...lessons,
    { id: 'exit', ...EXIT_AT, img: TUTORIAL_EXIT, down: TUTORIAL_EXIT_DOWN, text: res.str('menu_text_exit'), hotkey: EXIT_HOTKEY, onPress: false, dpal: DPAL_DEFAULT, left: false },
    { id: 'start', ...START_AT, img: TUTORIAL_EXIT, down: TUTORIAL_EXIT_DOWN, text: res.str('HTLE_GS_Start'), hotkey: START_HOTKEY, onPress: false, dpal: DPAL_DEFAULT, left: false }] };
}

/** Прямоугольник кнопки — по картинке. */
export function buttonRect(res: Resources, b: TutorialButton): Rect {
  const i = res.image(b.img);
  return { x: b.x, y: b.y, w: i.width, h: i.height };
}

/** Описание урока: картинка свитка и предел прокрутки. Нет файла — пустое описание (как текст из 0 строк). */
export function tutorialDesc(res: Resources, i: number): { text: Frame; scrollEnd: number } {
  const f = descFile(res, i);
  return scrollText(res.font(DESC_FONT), res.has(f) ? res.text(f) : new Uint8Array(), DESC_RECT, DESC_PALETTE);
}

export interface TutorialSelectView {
  lesson: number;
  /** Нажатая кнопка (+0xb6), кнопка под курсором (фокус). */
  pressed: string | null;
  focus: string | null;
  scroll: ScrollState;
  desc: { text: Frame } | null;
  /** Своё порта (out/differences.md): ролика урока `missing` нет — подпись внизу экрана; null — нет. */
  missing?: number | null;
}

/** Подпись «ролика нет» (своё порта; у оригинала — молча назад, A11): по центру между Exit и Start, шрифт и палитра субтитров. */
export const MISSING_AT = { x: 400, y: 0x22c }; // число: своё — середина кадра; y — строка кнопок Exit / Start (0x227) + 5
const MISSING_PAD = 4; // число: своё — поля плашки подписи, пикс.
export const missingText = (i: number): string => `No video: movie/tutorial/tutorial${i + 1}.mpg`;
/** Плашка подписи «ролика нет» урока i. */
export function missingRect(res: Resources, i: number): Rect {
  const font = res.font(DESC_FONT), w = textLength(font, missingText(i)) + 2 * MISSING_PAD, h = fontHeight(font) + MISSING_PAD; // число: поля с двух сторон
  return { x: MISSING_AT.x - Math.trunc(w / 2), y: MISSING_AT.y - Math.trunc(MISSING_PAD / 2), w, h }; // число: половина — по центру
}

const solid = (c: number) => { const p = new Uint16Array(256).fill(c); p[0] = 0; return p; }; // число: 256 цветов палитры

/** Кнопка cVOAButton с картинкой: картинка (нажатая — «…b»), подпись по центру (x ≥ 2, смещение нажатой), DPal — вычитание поверх
 *  (+0xb5 и +0xb4), фокус — Add BPal, если кнопка не «недоступна» (cVOAButton::Paint 0x46710). */
function paintButton(f: Frame, res: Resources, b: TutorialButton, pressed: boolean, dpal: boolean, focus: boolean): void {
  const img = res.image(pressed ? b.down : b.img), font = res.font(TUTORIAL_FONT);
  blit(f, img, b.x, b.y, img.pal, 'copy');
  const r = { x: b.x, y: b.y, w: img.width, h: img.height };
  let ty = Math.trunc((r.h - fontHeight(font)) / 2), tx = b.left ? ty : Math.trunc((r.w - textLength(font, b.text)) / 2); // число: PaintText — середина (idiv на 2)
  if (pressed) { tx += PRESS.x; ty += PRESS.y; }
  putText(f, font, b.text, r.x + Math.max(2, tx), r.y + ty, r); // число: PaintText — x не меньше 2
  if (dpal) blit(f, res.image(b.img), b.x, b.y, solid(b.dpal), 'sub');
  else if (focus) blit(f, img, b.x, b.y, solid(FOCUS_RGB), 'add');
}

export function paintTutorialSelect(f: Frame, res: Resources, lay: TutorialLayout, v: TutorialSelectView): void {
  fill(f, 0);
  const bg = res.image(TUTORIAL_BG);
  blit(f, bg, 0, 0, bg.pal, 'key');
  putTextCentered(f, res.font(TUTORIAL_FONT), lay.title, TITLE.x, TITLE.y, { x: 0, y: 0, w: f.width, h: f.height }, 0);
  const pic = tutorialPicture(v.lesson);
  if (res.has(pic)) { const p = res.image(pic); blit(f, p, PICTURE_RECT.x, PICTURE_RECT.y, p.pal, 'key', PICTURE_RECT); }
  for (const b of lay.buttons) {
    const sel = lessonOf(b.id) === v.lesson;
    paintButton(f, res, b, v.pressed === b.id, sel, v.focus === b.id);
  }
  if (v.desc) blit16(f, v.desc.text, DESC_RECT.x, DESC_RECT.y - v.scroll.scroll, DESC_RECT);
  if (v.missing !== undefined && v.missing !== null && res.has(DESC_FONT)) { // чёрная плашка под текстом — читается на камне
    const font = res.font(DESC_FONT);
    fill(f, 0, missingRect(res, v.missing));
    putTextCentered(f, font, missingText(v.missing), MISSING_AT.x, MISSING_AT.y, { x: 0, y: 0, w: f.width, h: f.height }, SUBTITLE_PALETTE);
  }
}
