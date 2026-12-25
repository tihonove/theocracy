// Этап 98: нижние кнопки стартового меню — Help, Credits, Intro (stages/98-menu-buttons/out/research.md).
// cApplication::Start 0x8144650 (cApplication.c:4304…): цикл `do { id = FUN_0812e980(); switch (id) … } while (id != 8)` —
//   case 3 «Intro»: FUN_0817bbe0("intro.mpg", 1, 0, …) — ролик, затем снова меню;
//   case 5 «Credits»: FUN_08145920() — титры (тот же экран, что после YOU WIN: app/credits.ts, view/credits.ts), затем меню;
//   case 6 «Help»: FUN_08131400() — экран справки (тот же, что Shift+F1: app/help.ts, view/help), затем меню.
// Меню каждый раз строится заново (FUN_0812e980: новый cScreen и кнопки) — возврат всегда на стартовый экран, кнопка не нажата.
// Здесь — только «пункт → действие» для оболочки (app/shell.ts); исполняет AppSession (app/session.ts).

/** Пункты меню (имена menu.cfg; view/menu.ts MENU_ITEMS: id 6, 5, 3). */
export const MENU_HELP = 'help';
export const MENU_CREDITS = 'credits';
export const MENU_INTRO = 'intro';

/** Ролик пункта Intro: только intro.mpg (case 3: FUN_0817bbe0("intro.mpg", 1, 0, …) ✅ movies-game.tlog), тот же, что третий при запуске. */
export const MENU_INTRO_VIDEO = 'intro';

/** Действие пункта меню: Help — экран справки (то же действие, что Shift+F1); Credits — титры (тот же экран, что после
 *  YOU WIN); Intro — ролик (очередь роликов оболочки, app/video-cues.ts; нет ролика — ничего, как у оригинала без файла). */
export type MenuButtonAction = { type: 'openHelp' } | { type: 'openCredits' } | { type: 'playVideo'; name: string };

/** Пункт меню → действие; null — пункт не из этого модуля. */
export function menuButtonAction(id: string): MenuButtonAction | null {
  if (id === MENU_HELP) return { type: 'openHelp' }; // case 6 → FUN_08131400
  if (id === MENU_CREDITS) return { type: 'openCredits' }; // case 5 → FUN_08145920
  if (id === MENU_INTRO) return { type: 'playVideo', name: MENU_INTRO_VIDEO }; // case 3 → FUN_0817bbe0("intro.mpg")
  return null;
}
