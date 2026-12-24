// Экран справки (этап 96): состояние и ввод 📖 — FUN_08131400 и его объекты (stages/96-help-screen/out/research.md). Свой цикл
// оригинала: партия стоит, музыка — прежняя. Состояние: выбранный раздел (cVOPrimaryMenu), подменю и страница (cVOTopicFrame),
// прокрутка (cVOTextField, ползунок cVOSlider), история BACK / FWD (cState). Вид — view/help. Чистый код.
//   пункты меню — переключатели «сообщение при нажатии» (cVOAButton +0xb2 = +0xb3 = 1), повторный щелчок отжимает;
//   BACK, FWD, Exit — обычные кнопки (при отпускании), клавиши ← → Escape без модификаторов — сразу и без звука;
//   ↑ ↓ — 10 пикселей, PageUp / PageDown — высота поля − 30, с любыми модификаторами (cVOTextField::vslot2);
//   бегунок тащат (cVODragBox), щелчок по дорожке — ничего; колеса у оригинала нет (в порте — веб-режим, session.ts wheel).

import { buttonsFrame, buttonsIdle, buttonsInput, pressedOf, type ButtonsState, type InputEvent, type Region } from '../input/index.ts';
import type { Rect, Resources } from '../view/index.ts';
import { inRect } from '../view/index.ts';
import { HELP_BUTTONS, HELP_FIELD, HELP_GFX, HELP_SLIDER, helpConfigPath, helpField, helpKnobY, helpMenu, helpPage, helpSliderRange, helpSub, type HelpCommand, type HelpView } from '../view/help/index.ts';

/** Узел истории (cState): что показано. */
interface Node { menu: number | null; sub: string | null; subSel: number | null; page: string | null; y: number }
export interface Help extends Node {
  buttons: ButtonsState;
  /** Точка взятия бегунка по y (null — не взят). */
  grab: number | null;
  value: number;
  hist: readonly Node[];
  /** Переход по ссылке к метке страницы, которая ещё грузится. */
  label: string | null;
  /** Текущий узел; hist.length — новый (создастся следующим кадром). */
  cur: number;
}

const BLANK: Node = { menu: null, sub: null, subSel: null, page: null, y: 0 };
export const helpStart = (): Help => ({ ...BLANK, buttons: buttonsIdle(), grab: null, value: 0, label: null, hist: [BLANK], cur: 0 });

const KEY_DOWN = 0x34, KEY_UP = 0x32, KEY_PGUP = 0x5f, KEY_PGDN = 0x60; // число: eKeyCode (cVOTextField::vslot2)
const STEP = 10, PAGE = HELP_FIELD.h - 30; // число: cVOTextField::vslot2 — 10 пикселей, высота − 0x1e
const FULL = 0xffff; // число: 16-битная доля бегунка (cVODragBox::GetYY)

const nodeOf = (h: Node): Node => ({ menu: h.menu, sub: h.sub, subSel: h.subSel, page: h.page, y: h.y });
const pageH = (h: Node, res: Resources): number => helpPage(res, h.page)?.h ?? HELP_FIELD.h;
const clampY = (y: number, h: Node, res: Resources): number => Math.min(0, Math.max(HELP_FIELD.h - pageH(h, res), Math.trunc(y))) || 0;

/** Значение ползунка по прокрутке (cVOTopicFrame::vslot2, каждый кадр). */
function valueOf(h: Node, res: Resources): number {
  const low = HELP_FIELD.h - pageH(h, res);
  return low >= 0 || !h.y ? 0 : Math.trunc((helpSliderRange(res) * h.y) / low);
}
/** Кадр экрана: ползунок по прокрутке, текущий узел истории := показанное (FUN_08133490). */
function settle(h: Help, res: Resources): Help {
  const hist = [...h.hist];
  hist[h.cur] = nodeOf(h);
  return { ...h, value: valueOf(h, res), hist };
}
/** «helphistory»: узлы после текущего — прочь, следующий кадр — новый узел. */
const branch = (h: Help): Help => ({ ...h, hist: h.hist.slice(0, h.cur + 1), cur: h.cur + 1 });

function back(h: Help): Help {
  return h.cur > 0 ? { ...h, ...h.hist[h.cur - 1]!, cur: h.cur - 1 } : { ...h, ...BLANK }; // FUN_08133520: первого узла прошлое — пусто
}
const forward = (h: Help): Help => (h.cur + 1 < h.hist.length ? { ...h, ...h.hist[h.cur + 1]!, cur: h.cur + 1 } : h); // FUN_08133590

function followLink(h: Help, l: Extract<HelpCommand, { type: 'link' }>, res: Resources): Help { // FUN_081331e0
  const m = helpMenu(res)[l.menu];
  return toLabel({ ...branch(h), menu: m ? l.menu : null, sub: m ? helpConfigPath(m.file) : null, subSel: l.sub, page: helpConfigPath(l.file), y: 0, label: l.to }, res);
}
/** FUN_08136ab0: метка — наверх поля. Страница ещё не загружена — ждёт helpLoaded. */
function toLabel(h: Help, res: Resources): Help {
  const pg = h.label === null ? null : helpPage(res, h.page);
  if (!pg) return h;
  const to = pg.elements.find(e => e.kind === 'label' && e.name === h.label);
  return { ...h, label: null, ...(to ? { y: clampY(-to.y, h, res) } : {}) };
}
/** Файлы раздела или страницы догрузились. */
export const helpLoaded = (h: Help, res: Resources): Help => settle(toLabel(h, res), res);

const MENU = 'help-menu-', SUB = 'help-sub-', LINK = 'help-link-';
function regions(h: Help, res: Resources): Region[] {
  const b = res.image(HELP_GFX.button), f = helpField(res);
  const links: Region[] = (helpPage(res, h.page)?.elements ?? []).flatMap((e, i) => {
    if (e.kind !== 'link') return [];
    const y0 = Math.max(f.y, f.y + h.y + e.y), y1 = Math.min(f.y + f.h, f.y + h.y + e.y + e.h);
    return y1 > y0 ? [{ id: `${LINK}${i}`, rect: { x: f.x + e.x, y: y0, w: f.w - e.x, h: y1 - y0 }, onPress: true }] : [];
  });
  return [
    ...HELP_BUTTONS.map(k => ({ id: k.id, rect: { x: k.x, y: k.y, w: b.width, h: b.height }, hotkey: k.key, hotkeyQualifier: 0 })),
    ...helpMenu(res).map((m, i) => ({ id: `${MENU}${i}`, rect: m.rect, onPress: true })),
    ...helpSub(res, h.sub).map((m, i) => ({ id: `${SUB}${i}`, rect: m.rect, onPress: true })),
    ...links,
  ];
}
const knobRect = (h: Help, res: Resources): Rect => { const k = res.image(HELP_GFX.knob); return { x: HELP_SLIDER.x, y: HELP_SLIDER.y + helpKnobY(res, h.value), w: k.width, h: k.height }; };

function fire(h: Help, id: string, res: Resources): Help | null {
  if (id === 'help-exit') return null;
  if (id === 'help-back') return back(h);
  if (id === 'help-forward') return forward(h);
  if (id.startsWith(MENU)) { // cVOPrimaryMenu::Notify → cVOMainFrame::Notify: раздел — его подменю, страницы нет
    const i = Number(id.slice(MENU.length)), on = h.menu !== i;
    return { ...branch(h), ...BLANK, ...(on ? { menu: i, sub: helpConfigPath(helpMenu(res)[i]!.file) } : {}) };
  }
  if (id.startsWith(SUB)) { // cVOTopicFrame::Notify, id 6
    const i = Number(id.slice(SUB.length)), on = h.subSel !== i;
    return { ...branch(h), subSel: on ? i : null, page: on ? helpConfigPath(helpSub(res, h.sub)[i]!.file) : null, y: 0 };
  }
  const e = helpPage(res, h.page)?.elements[Number(id.slice(LINK.length))];
  return e?.kind === 'link' ? followLink(h, e.link, res) : h;
}

/** Сдвиг содержимого на dy пикселей (вниз — отрицательный). */
export const helpScroll = (h: Help, dy: number, res: Resources): Help => settle({ ...h, y: clampY(h.y + dy, h, res) }, res);

/** Колесо (только веб-режим): над страницей или дорожкой — сдвиг на px; иначе null. */
export function helpWheel(h: Help, x: number, y: number, px: number, res: Resources): Help | null {
  const t = res.image(HELP_GFX.track);
  return inRect(helpField(res), x, y) || inRect({ x: HELP_SLIDER.x, y: HELP_SLIDER.y, w: t.width, h: t.height }, x, y) ? helpScroll(h, -px, res) : null;
}

/** Событие ввода (экран 800×600) → новое состояние; null — выход (Exit, Escape). */
export function helpInput(h: Help, e: InputEvent, res: Resources): Help | null {
  let n = h;
  const rs = regions(h, res);
  if (e.kind === 'key') {
    const dy = e.code === KEY_DOWN ? -STEP : e.code === KEY_UP ? STEP : e.code === KEY_PGUP ? PAGE : e.code === KEY_PGDN ? -PAGE : 0;
    if (dy) return helpScroll(h, dy, res);
  } else if (e.kind !== 'keyup') {
    n = { ...n, buttons: buttonsFrame(n.buttons, e.x, e.y, rs) };
    if (e.kind === 'down' && e.button === 0 && inRect(knobRect(h, res), e.x, e.y)) n = { ...n, grab: e.y - knobRect(h, res).y };
    if (e.kind === 'move' && n.grab !== null) { // cVODragBox → cVOSlider::Notify → FUN_08137020
      const room = res.image(HELP_GFX.track).height - res.image(HELP_GFX.knob).height, range = helpSliderRange(res);
      const top = Math.min(room, Math.max(0, e.y - n.grab - HELP_SLIDER.y));
      const v = Math.floor((Math.floor((top * FULL) / room) * range) / FULL);
      if (v !== n.value) n = { ...n, y: clampY(((HELP_FIELD.h - pageH(n, res)) * v) / range - 0.5, n, res) }; // число: 0.5 — FUN_08137020 (0x8337c08), к нулю
    }
    if (e.kind === 'up' && e.button === 0) n = { ...n, grab: null };
  }
  const r = buttonsInput(n.buttons, e, rs);
  n = { ...n, buttons: r.state };
  for (const id of r.fired) {
    const m = fire(n, id, res);
    if (!m) return null;
    n = m;
  }
  return settle(n, res);
}

export const helpView = (h: Help, res: Resources): HelpView => ({ menu: h.menu, subSel: h.subSel, sub: h.sub, page: h.page, y: h.y, value: valueOf(h, res), pressed: pressedOf(h.buttons), focus: h.buttons.focus });
/** Нажатая кнопка панели со звуком (BACK, FWD, Exit); у пунктов меню сервера звука нет. */
export const helpPressed = (h: Help): string | null => { const p = pressedOf(h.buttons); return HELP_BUTTONS.some(b => b.id === p) ? p : null; };
/** Состояние «показано это» без ввода (лаборатория, тесты): прокрутка прижата к границам страницы. */
export const helpAt = (n: Node, res: Resources): Help => settle({ ...helpStart(), ...n, y: clampY(n.y, n, res) }, res);
