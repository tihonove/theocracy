// Окно миссии cVOMissionInfo (этап 12): брифинг, окно активации М3, окно миссии при входе в провинцию, итог миссии, окно первой
// высадки испанцев — **то же окно**, что заставка Prophecy (view/intro.ts) и конец партии (view/gameover.ts): меняются текст
// (ключ english.sdb — его значение есть имя файла data/mission/text/english/…), фон и накладка (data/mission/<имя>.raw) 📖
// stages/12-missions/out/formulas.md §7.1. Кто показывает: MissionInfo_Show(text, bg, overlay, 0) 0x820e7f0 и FUN_0820f500
// (handler, text, bg, overlay) — у миссий кнопки Back нет (4-й аргумент 0) 📖: Ok (426,515), Pause (500,515), Replay (580,515).
// Фон — PutBitmap_I в (0,0), накладка — PutBitmapAMask_I в (0,0) (cVOMissionInfo::vslot1 0x8211990); свиток — как у заставки.
// Какой фон у какого текста — таблица модуля миссий (src/missions/windows.ts: windowOf) приходит в событии missionInfo.
// Кадры эталона ✅ — tests/missions-windows-frames.test.ts (stages/12-missions/out/layout.md).

import { blit, blit16, fill, type Frame } from '../frame.ts';
import { INTRO_FONT, introLayout, paintIntro, SCROLL_FONT, SCROLL_RECT, type IntroLayout, type ScrollState } from '../intro.ts';
import { paintButton } from '../button.ts';
import type { Resources } from '../resources.ts';

/** Каталог картинок окон миссий (FUN_0820f500: «data/mission/» + имя + «.raw»). */
export const MISSION_DIR = 'data/mission/';
/** Путь картинки по имени из события ('' — нет картинки ❓: не разобрано в коде). */
export const missionImage = (name: string): string => (name ? `${MISSION_DIR}${name}.raw` : '');

/** Окно миссии на экране: текст (ключ .sdb), фон и накладка (пути), раскладка, свиток, нажатая кнопка. */
export interface MissionInfoWin {
  mission: number;
  text: string;
  images: readonly [string, string];
  layout: IntroLayout;
  scroll: ScrollState;
  pressed: string | null;
}

/** Файлы окна: картинки, шрифты и файл текста (значение ключа .sdb — нужен загруженный LOCALE_SDB). */
export function missionInfoFiles(res: Resources, text: string, images: readonly [string, string]): string[] {
  return [...images.filter(Boolean), INTRO_FONT, SCROLL_FONT, res.str(text)];
}

/** Раскладка окна миссии: без Back (MissionInfo_Show(…, 0) у миссий, FUN_0820f500) 📖 §7.1. */
export const missionInfoLayout = (res: Resources, text: string): IntroLayout => introLayout(res, text, false);

/** Кадр окна миссии (cVOMissionInfo::vslot1). Нет картинки ('') — чёрный фон / без накладки ❓. */
export function paintMissionInfo(f: Frame, res: Resources, w: Pick<MissionInfoWin, 'images' | 'layout' | 'scroll' | 'pressed'>): void {
  const [bg, ov] = w.images;
  if (bg && ov) { paintIntro(f, res, w.layout, w.scroll, w.pressed, [bg, ov]); return; }
  fill(f, 0); // нет фона — чёрный экран ❓
  if (bg) { const i = res.image(bg); blit(f, i, 0, 0, i.pal, 'copy'); }
  if (ov) { const i = res.image(ov); blit(f, i, 0, 0, i.pal, 'key'); }
  for (const b of w.layout.buttons) paintButton(f, b, b.id === w.pressed);
  blit16(f, w.layout.text, SCROLL_RECT.x, SCROLL_RECT.y - w.scroll.scroll, SCROLL_RECT);
}
