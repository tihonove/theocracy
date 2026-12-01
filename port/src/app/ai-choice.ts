// Переключатель ИИ новой партии на /play.html (этап 43; этап 44 — вынесено из main.ts для теста, опция — через Option,
// без разбора HTML). Выбор действует на New → Prophecy (AppSession.aiForNewGame); не трогали — ИИ набора модулей страницы.

import { parseModuleSpec } from '../core/index.ts';

export interface AiChoice {
  /** ИИ набора модулей страницы (`?modules=` или PLAY_MODULES); нет в наборе — заглушка. */
  pageAi: string;
  /** Опция «<ИИ> (набор страницы)», если такой нет в списке; null — есть. */
  extra: { value: string; text: string } | null;
  /** Выбор `?ai=` (известная реализация) — сразу для новой партии; null — не задан или неизвестен. */
  chosen: string | null;
  /** Предупреждение в консоль о неизвестном `?ai=`; null — нет. */
  warning: string | null;
}

/** Что показать: `modules` — набор страницы, `aiParam` — `?ai=`, `impls` — реализации ИИ реестра, `options` — значения списка. */
export function aiChoice(modules: string, aiParam: string | null, impls: readonly string[], options: readonly string[]): AiChoice {
  const pageAi = parseModuleSpec(modules).ai ?? 'stub';
  const extra = options.includes(pageAi) ? null : { value: pageAi, text: `${pageAi} (набор страницы)` };
  if (aiParam === null) return { pageAi, extra, chosen: null, warning: null };
  if (impls.includes(aiParam)) return { pageAi, extra, chosen: aiParam, warning: null };
  return { pageAi, extra, chosen: null, warning: `?ai=${aiParam}: нет такой реализации ИИ (есть: ${impls.join(', ')})` };
}

/** Применить к списку `sel`: опция набора страницы (Option — текст не разбирается как HTML), значение, предупреждение.
 *  Возвращает выбор `?ai=` (или null). */
export function applyAiChoice(sel: HTMLSelectElement, c: AiChoice, warn: (msg: string) => void, option: (text: string, value: string) => HTMLOptionElement): string | null {
  if (c.extra) sel.add(option(c.extra.text, c.extra.value));
  sel.value = c.chosen ?? c.pageAi;
  if (c.warning) warn(c.warning);
  return c.chosen;
}
