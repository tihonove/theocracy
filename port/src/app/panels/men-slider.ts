// Ползунок блока значков каст панели группы (этап 16, кусок В1). Чистый код. Источник — FUN_080cd200 0x80cd200 📖
// (cVOManPanel.c): при каст ≤ 3 ползунок (cVOManBar +0x70) только помечается к снятию (+0xbc, cVObject::Remove), при > 3 —
// подключается; помеченный снимает cVObject::RemoveTree libmvos (cScreen::BeginRefresh / EndRefresh, ghidra-out libmvos.so
// 0x9cdd0). Когда именно до него доходит обход — по кадрам эталона (правило ниже), механизм обхода в провинции не разобран.

import { selectedCastes, selectedMen, type PanelCtx } from '../../view/panels/index.ts';
import type { PanelsState } from './input.ts';

export interface MenSlider { attached: boolean; flagged: boolean; kind: 'none' | 'one' | 'group' }
/** При входе: ползунок подключён конструктором и помечен ❓ (FUN_080cd200 с пустым выделением — так объясняются кадры: виден
 *  у первой группы после входа, не виден после консоли). */
const MEN_SLIDER_ENTRY: MenSlider = { attached: true, flagged: true, kind: 'none' };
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
    s = n > SLIDER_CASTES ? { ...s, attached: true, flagged: false } : s.attached ? { ...s, flagged: true } : s;
    if (s.kind === 'one') s = remove(s);
  }
  s = { ...s, kind };
  const o = p.menSlider;
  return o && o.attached === s.attached && o.flagged === s.flagged && o.kind === s.kind ? p : { ...p, menSlider: s };
}
