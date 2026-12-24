// Этап 97: экран выбора урока туториала — ввод и состояние (FUN_08067640, cBaseScenarioVO; stages/97-tutorial/out/research.md §2–§3).
// Чистый код без DOM. Вид — view/tutorial/select.ts, связка с оболочкой — AppSession (session.ts), ролик — video-page.ts.
//
//   • вход (пункт Tutorials меню) и возврат после ролика — урок 1 выбран (Notify с id 10: CreateDPal, +0xb5 = 1, новый свиток);
//   • кнопки уроков — сообщение при нажатии (аргумент 1 конструктора); выбранная «недоступна» (+0xb5 = 1, cVOAButton::Process
//     её не нажимает) — повторный щелчок по выбранному уроку ничего не делает ✅ (A08: «LINES» в журнале нет);
//   • Exit (Escape) — в меню, Start (Return) — ролик выбранного урока; прочие клавиши — ничего ✅ (A11: Down, 2, пробел);
//   • описание — свиток cScrollTextVO, 10 пикс/с (DAT_084c80bc), с момента выбора урока ✅ (A01: 2,5 с → 25 пикс).
import { buttonsFrame, buttonsIdle, buttonsInput, pressedOf, type ButtonsState, type InputEvent, type Region } from '../input/index.ts';
import { scrollStart, scrollTick, scrollPeriodUs, type Frame, type Resources, type ScrollState } from '../view/index.ts';
import { buttonRect, DESC_PIXELS_PER_SEC, DESC_RECT, lessonOf, lessonId, tutorialDesc, tutorialLayout, TUTORIAL_LESSONS,
  type TutorialLayout, type TutorialSelectView } from '../view/tutorial/select.ts';

/** Пункт главного меню (view/menu.ts, name 'tutorial', id 10). */
export const MENU_TUTORIAL = 'tutorial';

export interface Tutorial {
  lesson: number;
  buttons: ButtonsState;
  scroll: ScrollState;
  desc: { text: Frame; scrollEnd: number };
  /** Ролика урока нет (своё порта, out/differences.md): какой — подпись на экране до следующего нажатия; null — нет. */
  missing: number | null;
}

/** Имя ролика урока i (0…6) в наборе роликов: movie/tutorial/tutorial<i+1>.mpg (FUN_08145710: "tutorial/tutorial%d.mpg", i + 1). */
export const tutorialVideo = (i: number): string => `tutorial${i + 1}`;
/** Ролики всех уроков (страница опрашивает их готовность вместе с роликами Prophecy). */
export const TUTORIAL_VIDEOS: readonly string[] = Array.from({ length: TUTORIAL_LESSONS }, (_, i) => tutorialVideo(i));
/** Урок по имени ролика; не ролик урока — null. */
export function lessonOfVideo(name: string | null): number | null {
  const m = name === null ? null : /^tutorial([1-9])$/.exec(name);
  const i = m ? Number(m[1]) - 1 : -1;
  return i >= 0 && i < TUTORIAL_LESSONS ? i : null;
}

/** Выбрать урок (Notify, id 10 + i): новое описание, свиток с начала. */
export const tutorialSelect = (t: Tutorial, lesson: number, res: Resources): Tutorial =>
  ({ ...t, lesson, desc: tutorialDesc(res, lesson), scroll: scrollStart(DESC_RECT.h), missing: null });

/** Экран выбора: урок 1 выбран, свиток с начала. */
export function tutorialStart(res: Resources): Tutorial {
  return { lesson: 0, buttons: buttonsIdle(), scroll: scrollStart(DESC_RECT.h), desc: tutorialDesc(res, 0), missing: null };
}

/** Кнопки для ввода: выбранный урок недоступен (+0xb5) — его нет; но нажатый и ещё не отпущенный остаётся нажатым (A09:
 *  cVOAButton::Process недоступной кнопки фокус не пересчитывает). */
function regions(t: Tutorial, lay: TutorialLayout, res: Resources): Region[] {
  return lay.buttons.filter(b => lessonOf(b.id) !== t.lesson || t.buttons.armed === b.id).map(b => ({ id: b.id, rect: buttonRect(res, b), onPress: b.onPress,
    ...(b.hotkey ? { hotkey: b.hotkey, hotkeyQualifier: 0 } : {}) }));
}

export type TutorialOut = 'exit' | 'start' | null;

/** Событие ввода → новое состояние и выход: 'exit' — в меню, 'start' — ролик урока t.lesson. */
export function tutorialInput(t: Tutorial, e: InputEvent, lay: TutorialLayout, res: Resources): { t: Tutorial; out: TutorialOut } {
  const rs = regions(t, lay, res);
  const b0 = e.kind === 'move' ? buttonsFrame(t.buttons, e.x, e.y, rs) : t.buttons; // фокус — по курсору (у оригинала — раз в кадр, tutorialFrame)
  const r = buttonsInput(b0, e, rs);
  let n: Tutorial = { ...t, buttons: r.state };
  let out: TutorialOut = null;
  for (const id of r.fired) {
    const i = lessonOf(id);
    if (i !== null) n = tutorialSelect(n, i, res);
    else if (id === 'exit') out = 'exit';
    else if (id === 'start') out = 'start';
  }
  if (r.fired.length && n.missing !== null) n = { ...n, missing: null };
  return { t: n, out };
}

/** Кадр экрана: фокус по курсору (сообщение 0x40), свиток описания. */
export function tutorialFrame(t: Tutorial, dtUs: number, x: number, y: number, lay: TutorialLayout, res: Resources): Tutorial {
  const buttons = buttonsFrame(t.buttons, x, y, regions(t, lay, res));
  const scroll = scrollTick(t.scroll, dtUs, scrollPeriodUs(DESC_PIXELS_PER_SEC), t.desc.scrollEnd);
  return buttons === t.buttons && scroll.scroll === t.scroll.scroll && scroll.running === t.scroll.running && scroll.accUs === t.scroll.accUs ? t : { ...t, buttons, scroll };
}

/** Нажатая кнопка (звук нажатия — при переходе в нажатое). */
export const tutorialPressed = (t: Tutorial): string | null => pressedOf(t.buttons);

/** Вид экрана (view/tutorial/select.ts). */
export function tutorialView(t: Tutorial): TutorialSelectView {
  return { lesson: t.lesson, pressed: pressedOf(t.buttons), focus: t.buttons.focus, scroll: t.scroll, desc: t.desc, missing: t.missing };
}

/** После ролика урока (или когда его нет) — новый экран выбора: урок 1 (FUN_08145710 создаёт экран заново). */
export function tutorialBack(res: Resources, missing: number | null = null): Tutorial {
  return { ...tutorialStart(res), missing };
}

export { tutorialLayout, lessonId };
