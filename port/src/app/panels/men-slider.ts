// Ползунок блока значков каст панели группы (этап 16, кусок В1). Чистый код. Источник — FUN_080cd200 0x80cd200 📖
// (cVOManPanel.c): при каст ≤ 3 ползунок (cVOManBar +0x70) только помечается к снятию (+0xbc, cVObject::Remove), при > 3 —
// подключается; помеченный снимает cVObject::RemoveTree libmvos (cScreen::BeginRefresh / EndRefresh, ghidra-out libmvos.so
// 0x9cdd0). Когда именно до него доходит обход — по кадрам эталона (правило ниже), механизм обхода в провинции не разобран.

import type { InputEvent } from '../../input/index.ts';
import { MEN_SLIDER_AT, menScrollRange, menScrollValue, menThumbAt, menThumbBound, menThumbOf, menThumbSpan, selectedCastes, selectedMen, type PanelCtx } from '../../view/panels/index.ts';
import type { PanelsState } from './input.ts';

/** value — значение ползунка (cVOManBar +0xf4), thumb — x бегунка в ползунке (cVODragBox +0x28), drag — точка взятия бегунка
 *  (+0x8a; null — не взят) — этап 38, строка 19. Нет полей — как при входе. */
export interface MenSlider { attached: boolean; flagged: boolean; kind: 'none' | 'one' | 'group'; value?: number; thumb?: number; drag?: number | null }
/** При входе: ползунок подключён конструктором и помечен ❓ (FUN_080cd200 с пустым выделением — так объясняются кадры: виден
 *  у первой группы после входа, не виден после консоли). Значение — 1 (FUN_080cbc40: +0xf4 = 1; панель людей создаётся при
 *  каждом входе): первая группа после входа с каст > 3 прокручена на 1 значок при бегунке у левого края ✅ эталон e38-slider,
 *  e38-reentry (вход ×3), e38-newload. */
const MEN_SLIDER_ENTRY: MenSlider = { attached: true, flagged: true, kind: 'none' };
export const MEN_ENTRY_VALUE = 1; // число: FUN_080cbc40 — cVOManBar +0xf4 = 1 (конструктор)
const SLIDER_CASTES = 3; // число: FUN_080cd200 — каст − 3 < 1: снять

/** Ползунок блока значков (FUN_080cd200 0x80cd200 📖; когда снимается помеченный — по кадрам ✅, механизм RemoveTree libmvos):
 *  панель группы при каст > 3 — подключить; при ≤ 3 — пометить (если подключён); помеченный снимается (1) при модальном окне
 *  (консоль, Province Info — кадры a5 этапа 14) и (2) когда панель группы подключается заново после панели одного (кадры
 *  v1-new ms-a, ms-b; men.ts этапа 14 — «группа после одиночки»), (3) когда боковая панель показывается (пробел / кнопка sp:
 *  подключение дерева панели) ❓ — этап 31, кусок Г1: после входа со скрытой панелью, пробела и Alt + клавиши ползунка нет ✅
 *  4 кадра keysel (1…3 касты). `infoOpened` — Province Info открылся этим событием, `sideOpened` — боковая панель показана. */
export function menSliderStep(p: PanelsState, c: PanelCtx, selected: readonly number[], infoOpened: boolean, sideOpened = false): PanelsState {
  let s = p.menSlider ?? MEN_SLIDER_ENTRY;
  const remove = (x: MenSlider): MenSlider => (x.flagged ? { ...x, attached: false, flagged: false } : x);
  if (infoOpened || sideOpened) s = remove(s);
  const men = selectedMen({ ...c, ui: { ...c.ui, selectedMen: selected } });
  const kind = men.length === 0 ? 'none' : men.length === 1 ? 'one' : 'group';
  if (kind === 'group') {
    const n = selectedCastes(men).length;
    // этап 38: подключение панели группы (cVOManPanel::vslot2, +0x42e0) — бегунок к левому краю (+0x70 границ), значение то же
    if (s.kind !== 'group') s = { ...s, thumb: 0 };
    s = n > SLIDER_CASTES ? { ...s, attached: true, flagged: false } : s.attached ? { ...s, flagged: true } : s;
    if (s.kind === 'one') s = remove(s);
    // FUN_080cd200: значение больше диапазона — значение = диапазон, бегунок по значению
    const range = menScrollRange(n), v = s.value ?? MEN_ENTRY_VALUE;
    s = v > range ? { ...s, value: range, thumb: menThumbOf(range, range, menThumbSpan(c)) } : { ...s, value: v };
  } else if (s.drag !== undefined && s.drag !== null) s = { ...s, drag: null }; // панели группы нет — бегунок не взять
  s = { ...s, kind };
  const o = p.menSlider;
  return o && o.attached === s.attached && o.flagged === s.flagged && o.kind === s.kind && o.value === s.value && o.thumb === s.thumb && o.drag === s.drag ? p : { ...p, menSlider: s };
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
