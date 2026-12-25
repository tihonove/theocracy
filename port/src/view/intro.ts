// Заставка Prophecy — окно cVOMissionInfo со свитком cScrollTextVO (theocracy.real).
// Кто показывает: cScenarioCampaign::vslot1 @082297b0 → MissionInfo_Show @0820e7f0 (текст mission00_text_s0 — имя файла
// data/mission/text/english/misi000s.txt, картинки data/mission/s1.raw и s1b.raw — FUN_08229b10, кнопка Back есть: 4-й
// аргумент 1). Результат: Ok (сообщение 0x29a) → 1 → вход в провинцию №25 (FUN_081fa470); Back (0x309) → 0 → в меню.
//
// cVOMissionInfo::cVOMissionInfo @082110e0 (окно 0,0 800×600):
//   кнопки cVOAButton (шрифт data/fonts/play.mft, строки mission_info_* — FUN в cMissionTimer.c: cLocaleEntry):
//     Ok (426,515, 76×45), горячая клавиша 0x48; Back (350,515, 76×45), клавиша 1 — только если 4-й аргумент;
//     Pause (500,515, 76×45), клавиша 0x36; Replay (580,515, 84×45), клавиша 0x51; смещение текста нажатой — 1,1;
//   свиток cScrollTextVO (405,104, 280×356), палитра шрифта 8.
// cVOMissionInfo::vslot1 @08211990 (рисование): картинка 1 (s1.raw) в 0,0 — PutBitmap_I (без прозрачности);
//   картинка 2 (s1b.raw) в (+0x438, +0x43c) = 0,0 — PutBitmapAMask_I (индекс 0 прозрачный); затем дети (кнопки, свиток).
// cVOMissionInfo::Notify @08211ca0: Ok → 0x29a, Back → 0x309, Pause → FUN_081f4af0 (пауза свитка — переключить),
//   Replay → FUN_081f4ac0 (свиток с начала).
//
// cScrollTextVO::cScrollTextVO @081f4090: шрифт data/fonts/small_1pix.mft (FUN_081f51b0); n = CountLines;
//   высота строки L = высота глифа 'g' (кадр 103: смещение 0x678+4 от таблицы кадров); читает n+1 строк ReadLine(60);
//   картинка свитка 16 бит: ширина окна × H, H = 5n + 30 + (n+1)·L + высота окна; залита 0; строка i — PutText в
//   (0, 15 + i·(L+5)) палитрой 8 шрифта. Скорость — 1e6 / INFO_SCROLL_PIXEL_PER_SEC мкс на пиксель (selap, 15).
// cScrollTextVO::vslot1 @081f4b80: картинка в (x, y − scroll) окна, PutBitmapAMask_I (0 — прозрачный), отсечение окном.
// cScrollTextVO::vslot2 @081f4ea0 (каждый кадр): прошедшее время → целое число периодов (остаток переносится);
//   если идёт — по пикселю за период, пока scroll < H − высота окна (дошёл — стоп, «StopScroll»).
// FUN_081f4ac0 (старт/повтор): scroll = 20 − высота окна, идёт. FUN_081f4af0 (пауза): идёт ^= 1.

import { paintButton, type TextButton } from './button.ts';
import { blit, blit16, createFrame, type Frame, type Rect } from './frame.ts';
import type { Resources } from './resources.ts';
import { glyphHeight, putText } from './text.ts';
import { gameLines } from '@loaders/formats/rsa4096.ts';

export const INTRO_TEXT_KEY = 'mission00_text_s0';
export const INTRO_BG = 'data/mission/s1.raw';
export const INTRO_OVERLAY = 'data/mission/s1b.raw';
export const INTRO_FONT = 'data/fonts/play.mft';
export const SCROLL_FONT = 'data/fonts/small_1pix.mft';

export const SCROLL_RECT: Rect = { x: 0x195, y: 0x68, w: 0x118, h: 0x164 }; // число: cVOMissionInfo 0x82110e0
const SCROLL_PALETTE = 8; // число: cScrollTextVO(…, 8) в cVOMissionInfo
const LINE_GLYPH = 0x67; // число: 'g' — высота строки (cScrollTextVO 0x81f4090)
const LINE_GAP = 5; // число: шаг строк L + 5
const FIRST_LINE_Y = 0xf; // число: первая строка в 15
const EXTRA_H = 0x1e; // число: H = 5n + 30 + …
const READLINE_MAX = 0x3c; // число: ReadLine(buf, 60)
const START_GAP = 0x14; // число: FUN_081f4ac0 — scroll = 20 − высота окна
const US_PER_S = 1000000; // число: мкс в секунде (cDayTime::Set(0, 1e6 / скорость))

/** Кнопки заставки: id, прямоугольник, ключ строки, горячая клавиша (eKeyCode). */
export const INTRO_BUTTONS: readonly { id: 'ok' | 'back' | 'pause' | 'replay'; rect: Rect; key: string; hotkey: number }[] = [
  { id: 'back', rect: { x: 0x15e, y: 0x203, w: 0x4c, h: 0x2d }, key: 'mission_info_back', hotkey: 1 }, // число: cVOMissionInfo 0x82110e0
  { id: 'ok', rect: { x: 0x1aa, y: 0x203, w: 0x4c, h: 0x2d }, key: 'mission_info_ok', hotkey: 0x48 }, // число: то же
  { id: 'pause', rect: { x: 500, y: 0x203, w: 0x4c, h: 0x2d }, key: 'mission_info_pause', hotkey: 0x36 }, // число: то же
  { id: 'replay', rect: { x: 0x244, y: 0x203, w: 0x54, h: 0x2d }, key: 'mission_info_reply', hotkey: 0x51 }, // число: то же
];
const PRESS = { x: 1, y: 1 }; // число: смещение текста нажатой (+0x131/+0x135 и т. д. = 1)

export const introResources = (textFile: string): string[] => [INTRO_BG, INTRO_OVERLAY, INTRO_FONT, SCROLL_FONT, textFile];

/** Строки, как их читает cScrollTextVO: n+1 раз ReadLine(buf, 60) — не больше 59 символов, 60-й теряется; за концом — "". */
export function scrollLines(data: Uint8Array): string[] {
  const n = gameLines(data).length; // = CountLines (этап 2, ✅ уровень 2)
  const out: string[] = [];
  let p = 0;
  for (let i = 0; i <= n; i++) {
    let s = '';
    while (p < data.length) {
      const c = data[p++];
      if (c === 0x0a || s.length >= READLINE_MAX - 1) break; // число: '\n' и предел ReadLine (символ на пределе теряется)
      if (c !== 0x0d) s += String.fromCharCode(c); // число: '\r' выбрасывается
    }
    out.push(s);
  }
  return out;
}

export interface IntroLayout {
  buttons: TextButton[];
  /** Картинка свитка (16 бит). */
  text: Frame;
  /** Предел прокрутки: H − высота окна. */
  scrollEnd: number;
}

/** Раскладка окна cVOMissionInfo: текст `textKey` (строка .sdb — имя файла текста), кнопка Back — если `back` (4-й аргумент
 *  конструктора; у заставки 1, у окна конца партии FUN_0820f500 — 0, этап 8). */
export function introLayout(res: Resources, textKey = INTRO_TEXT_KEY, back = true): IntroLayout {
  const font = res.font(INTRO_FONT), sf = res.font(SCROLL_FONT);
  const buttons = INTRO_BUTTONS.filter(b => back || b.id !== 'back').map(b => ({ id: b.id, rect: b.rect, text: res.str(b.key), font, pressOffset: PRESS, hotkey: b.hotkey, hotkeyQualifier: 0 }));
  return { buttons, ...scrollText(sf, res.text(res.str(textKey)), SCROLL_RECT, SCROLL_PALETTE) };
}

/** Картинка свитка cScrollTextVO (окно `rect`, палитра шрифта `palette`) и предел прокрутки H − высота окна. Этап 97: и описание
 *  урока на экране выбора туториала (FUN_08067640 — тот же класс, своё окно). */
export function scrollText(sf: ReturnType<Resources['font']>, data: Uint8Array, rect: Rect, palette: number): { text: Frame; scrollEnd: number } {
  const lines = scrollLines(data);
  const n = lines.length - 1, L = glyphHeight(sf, LINE_GLYPH);
  const H = n * LINE_GAP + EXTRA_H + (n + 1) * L + rect.h;
  const text = createFrame(rect.w, H);
  lines.forEach((l, i) => putText(text, sf, l, 0, FIRST_LINE_Y + i * (L + LINE_GAP), undefined, palette));
  return { text, scrollEnd: H - rect.h };
}

// ---------------------------------------------------------------- состояние свитка (сериализуемое)
export interface ScrollState { scroll: number; running: boolean; accUs: number }

/** FUN_081f4ac0: scroll = 20 − высота окна (`h` — окно свитка; по умолчанию — заставки). */
export const scrollStart = (h: number = SCROLL_RECT.h): ScrollState => ({ scroll: START_GAP - h, running: true, accUs: 0 });
export const scrollPeriodUs = (pixelsPerSec: number): number => Math.trunc(US_PER_S / pixelsPerSec);

/** Кадр свитка: dt мкс прошло (cScrollTextVO::vslot2). */
export function scrollTick(s: ScrollState, dtUs: number, periodUs: number, scrollEnd: number): ScrollState {
  let acc = s.accUs + dtUs;
  const n = Math.floor(acc / periodUs);
  acc -= n * periodUs;
  let { scroll, running } = s;
  for (let i = 0; i < n && running; i++) {
    if (scrollEnd <= scroll) { running = false; break; }
    scroll++;
  }
  return { scroll, running, accUs: acc };
}
export const scrollPause = (s: ScrollState): ScrollState => ({ ...s, running: !s.running });
export const scrollReplay = (s: ScrollState): ScrollState => ({ ...s, scroll: START_GAP - SCROLL_RECT.h, running: true });

/** cVOMissionInfo::vslot1: картинки окна (+0x430, +0x434) — у заставки s1.raw / s1b.raw, у конца партии — gameover_*.raw (этап 8). */
export function paintIntro(f: Frame, res: Resources, layout: IntroLayout, scroll: ScrollState, pressed: string | null,
  images: readonly [string, string] = [INTRO_BG, INTRO_OVERLAY]): void {
  const bg = res.image(images[0]), ov = res.image(images[1]);
  blit(f, bg, 0, 0, bg.pal, 'copy');
  blit(f, ov, 0, 0, ov.pal, 'key');
  for (const b of layout.buttons) paintButton(f, b, b.id === pressed);
  blit16(f, layout.text, SCROLL_RECT.x, SCROLL_RECT.y - scroll.scroll, SCROLL_RECT);
}
