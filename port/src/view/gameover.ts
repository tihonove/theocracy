// Конец партии Prophecy (этап 8, критерий 9) — окно cVOMissionInfo, как у заставки (view/intro.ts), но со своим текстом и
// картинками. Кто показывает 📖: Realm_CheckGameEnd 0x81fa4f0 (ядро, core/gameend.ts) → обработчик миссий vslot +0x18 =
// cMissionHandler::vslot4 0x8217bc0 (код исхода) → FUN_0820f500(обработчик, текст, картинка, картинка) → cVOMissionInfo
// без кнопки Back (5-й аргумент 0) — Ok, Pause, Replay. Тексты и картинки — статическая инициализация (cMission_WallChecker.c):
//   код 1 GAME OVER (AZTEC) — gameover_2, data/mission/gameover_3.raw + gameover_3b.raw (objdump 0x8217c27: 0x8662d40, 0x8662c20);
//   код 0 GAME OVER (SPAIN) — gameover_1, gameover_2.raw + gameover_2b.raw (0x8217c00: 0x8662da0, 0x8662c80);
//   код 2 YOU WIN — gameover_0, gameover_1.raw + gameover_1b.raw (0x8217c55: 0x8662e00, 0x8662ce0); затем ролик end.mpg
//     (не проигрываем), титры FUN_08145920 (этап 30: view/credits.ts) и главное меню.
// Кадры ✅ work/8-combat/gameover/rep1/g-18*.png (tests/combat-gameover-frames.test.ts).

import type { Frame } from './frame.ts';
import { INTRO_FONT, introLayout, paintIntro, SCROLL_FONT, type IntroLayout, type ScrollState } from './intro.ts';
import type { Resources } from './resources.ts';

/** Код исхода обработчику миссий (core GAME_END): 0 SPAIN, 1 AZTEC, 2 WIN. */
export const GAME_OVER_SCREENS: Readonly<Record<number, { text: string; images: readonly [string, string] }>> = {
  0: { text: 'gameover_1', images: ['data/mission/gameover_2.raw', 'data/mission/gameover_2b.raw'] }, // число: код 0
  1: { text: 'gameover_2', images: ['data/mission/gameover_3.raw', 'data/mission/gameover_3b.raw'] }, // число: код 1
  2: { text: 'gameover_0', images: ['data/mission/gameover_1.raw', 'data/mission/gameover_1b.raw'] }, // число: код 2
};

const screenOf = (code: number) => GAME_OVER_SCREENS[code] ?? GAME_OVER_SCREENS[1];

/** Файлы окна (текст — по строке .sdb: нужен загруженный LOCALE_SDB). */
export function gameOverFiles(res: Resources, code: number): string[] {
  const s = screenOf(code);
  return [...s.images, INTRO_FONT, SCROLL_FONT, res.str(s.text)];
}

export const gameOverLayout = (res: Resources, code: number): IntroLayout => introLayout(res, screenOf(code).text, false);

/** Кадр окна конца партии (свиток — как у заставки: scrollStart/scrollTick/scrollPause/scrollReplay). */
export function paintGameOver(f: Frame, res: Resources, code: number, layout: IntroLayout, scroll: ScrollState, pressed: string | null): void {
  paintIntro(f, res, layout, scroll, pressed, screenOf(code).images);
}
