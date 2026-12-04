// Этап 53, кусок 3: клавиши страницы (не игры) — какое нажатие забирает страница до игры (main.ts, до keyCodeOf).
// Сейчас одна: Alt+Enter — полный экран (stages/53-wide-screen/out/design.md §6: у игры Enter без проверки квалификатора —
// Ok заставки, имя сохранения, Storage Limit; Alt+клавиша — выбор по касте; Alt+Enter игре не нужен). Её keyup игре тоже не
// идёт (нажатие было не её). Без DOM: состояние — коды (KeyboardEvent.code) забранных нажатий до их отпускания.

/** Поля KeyboardEvent, которые нужны странице. */
export interface PageKeyEvent { key: string; code: string; altKey: boolean; ctrlKey: boolean; shiftKey: boolean; metaKey: boolean; repeat?: boolean }

/** Забранные страницей клавиши (code), ещё не отпущенные. */
export interface PageKeys { held: Set<string> }

export const createPageKeys = (): PageKeys => ({ held: new Set() });

/** Нажатие: 'fullscreen' — переключить полный экран; 'swallow' — забрать без действия (автоповтор удержанного Alt+Enter);
 *  null — игре, как раньше. Alt+Enter — ровно Alt (без Ctrl, Shift, Meta): Ctrl+Alt+Enter и т. п. остаются игре. */
export function pageKeyDown(s: PageKeys, e: PageKeyEvent): 'fullscreen' | 'swallow' | null {
  if (s.held.has(e.code)) return 'swallow';
  if (e.key !== 'Enter' || !e.altKey || e.ctrlKey || e.shiftKey || e.metaKey) return null;
  s.held.add(e.code);
  return e.repeat ? 'swallow' : 'fullscreen';
}

/** Отпускание: true — нажатие забрала страница, игре не идёт. */
export const pageKeyUp = (s: PageKeys, e: { code: string }): boolean => s.held.delete(e.code);

/** Окно потеряло фокус — отпускание забранных клавиш не придёт (придёт — уйдёт игре, как отпускание без нажатия). */
export function pageKeysBlur(s: PageKeys): void { s.held.clear(); }
