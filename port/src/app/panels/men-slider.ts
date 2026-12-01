// Ползунок блока значков каст группы (этап 16, кусок В1; этап 38 — прокрутка; этап 40 — правило подключения). Чистый код.
// Источник — FUN_080cd200 0x80cd200 📖 (cVOManPanel.c), вызов каждый кадр (0x40) из cVOManPanel::vslot2 → FUN_080cfd60 только у
// панели группы (выделено ≥ 2): каст − 3 ≥ 1 — ползунок (cVOManBar +0x70) подключается к бару; иначе помечается к снятию
// (+0xbc), и cScreen::EndRefresh того же кадра (cVObject::RemoveTree libmvos 0x9cdd0 — обход дерева экрана от корня, а панель
// людей — в нём: родители cVOManBar → … → корень экрана провинции ✅ память эталона) его снимает. Конструктор FUN_080cbc40
// (каждый вход) ползунок не подключает. Итог ✅ память эталона (stages/40-shell-tails-3/out/part-c-scroll.md, e40-s6, e40-gone):
// ползунок виден ровно тогда, когда в группе больше 3 каст. Прежнее правило этапов 14/16/31 («помечен при входе, снимается
// консолью / Province Info / показом панели», PanelUi.menSliderGone) выведено из кадров, где за левым краем блока пряталась
// четвёртая каста (значение 1 при входе) — выделения тех кадров сняты из памяти эталона заново (e40-r14-*).

import type { InputEvent } from '../../input/index.ts';
import { MEN_SLIDER_AT, menScrollRange, menScrollValue, menThumbAt, menThumbBound, menThumbOf, menThumbSpan, selectedCastes, selectedMen, type PanelCtx } from '../../view/panels/index.ts';
import type { PanelsState } from './input.ts';

/** attached — ползунок в дереве (каст > 3 у последней показанной группы); value — значение ползунка (cVOManBar +0xf4), thumb —
 *  x бегунка в ползунке (cVODragBox +0x28), drag — точка взятия бегунка (+0x8a; null — не взят) — этап 38, строка 19.
 *  Нет полей — как при входе. */
export interface MenSlider { attached: boolean; kind: 'none' | 'one' | 'group'; value?: number; thumb?: number; drag?: number | null }
/** При входе (конструктор FUN_080cbc40): ползунок не подключён ✅ память эталона (родитель +0xc = 0); значение — 1
 *  (+0xf4 = 1; панель людей создаётся при каждом входе): первая группа после входа с каст > 3 прокручена на 1 значок при
 *  бегунке у левого края ✅ эталон e38-slider, e38-reentry, e38-newload; s6-year ✅ память (e40-s6). */
const MEN_SLIDER_ENTRY: MenSlider = { attached: false, kind: 'none' };
export const MEN_ENTRY_VALUE = 1; // число: FUN_080cbc40 — cVOManBar +0xf4 = 1 (конструктор)
const SLIDER_CASTES = 3; // число: FUN_080cd200 — каст − 3 < 1: снять

/** Ползунок блока значков (FUN_080cd200): панель группы при каст > 3 — подключён, при ≤ 3 — снят (в том же кадре); без панели
 *  группы (0 или 1 выделенный) состояние не меняется. Значение больше диапазона — прижать, бегунок по значению. */
export function menSliderStep(p: PanelsState, c: PanelCtx, selected: readonly number[]): PanelsState {
  let s = p.menSlider ?? MEN_SLIDER_ENTRY;
  const men = selectedMen({ ...c, ui: { ...c.ui, selectedMen: selected } });
  const kind = men.length === 0 ? 'none' : men.length === 1 ? 'one' : 'group';
  if (kind === 'group') {
    const n = selectedCastes(men).length;
    // этап 38: подключение панели группы (cVOManPanel::vslot2, +0x42e0) — бегунок к левому краю (+0x70 границ), значение то же
    if (s.kind !== 'group') s = { ...s, thumb: 0 };
    s = { ...s, attached: n > SLIDER_CASTES };
    // FUN_080cd200: значение больше диапазона — значение = диапазон, бегунок по значению
    const range = menScrollRange(n), v = s.value ?? MEN_ENTRY_VALUE;
    s = v > range ? { ...s, value: range, thumb: menThumbOf(range, range, menThumbSpan(c)) } : { ...s, value: v };
  } else if (s.drag !== undefined && s.drag !== null) s = { ...s, drag: null }; // панели группы нет — бегунок не взять
  s = { ...s, kind };
  const o = p.menSlider;
  return o && o.attached === s.attached && o.kind === s.kind && o.value === s.value && o.thumb === s.thumb && o.drag === s.drag ? p : { ...p, menSlider: s };
}

const LEFT = 0; // число: левая кнопка мыши (MouseEvent.button)

/** Перетаскивание бегунка блока значков (этап 38, строка 19; cVODragBox::Process, cVOSlider::Notify — view men.ts):
 *  нажатие левой на видимой части бегунка — взять; движение взятого — x бегунка и значение ползунка; отпускание — отпустить.
 *  `shown` — панель людей в дереве (боковая панель открыта, ребёнок — люди). */
export function menSliderInput(p: PanelsState, c: PanelCtx, e: InputEvent, shown: boolean): PanelsState {
  const s = p.menSlider ?? MEN_SLIDER_ENTRY;
  if (e.kind === 'down' && e.button === LEFT) {
    const k = shown ? menThumbAt({ ...c, ui: { ...c.ui, menScroll: { value: s.value ?? MEN_ENTRY_VALUE, thumb: s.thumb ?? 0 } } }, e.x, e.y) : null;
    return k ? { ...p, menSlider: { ...s, drag: k.grab } } : p;
  }
  if (s.drag === undefined || s.drag === null) return p;
  if (e.kind === 'up' && e.button === LEFT) return { ...p, menSlider: { ...s, drag: null } };
  if (e.kind !== 'move') return p;
  const span = menThumbSpan(c);
  const thumb = menThumbBound(e.x - MEN_SLIDER_AT.x - s.drag, span);
  const value = menScrollValue(thumb, menScrollRange(selectedCastes(selectedMen(c)).length), span);
  return thumb === s.thumb && value === s.value ? p : { ...p, menSlider: { ...s, thumb, value } };
}
