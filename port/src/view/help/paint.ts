// Экран справки (этап 96): рисование. Порядок — дерево объектов FUN_08131400: фон чёрный (заливка экрана цветом 0), main.raw,
// заголовок, кнопки, меню, подменю, поле текста (фон textbg.raw замощён по высоте страницы и прокручивается вместе с ней),
// дорожка и бегунок. Сверка с кадрами эталона — tests/help-96-oracle.test.ts.

import { blit, fill, fullRect, intersect, rgb565, type Frame, type Rect } from '../frame.ts';
import { putText } from '../text.ts';
import type { Resources } from '../resources.ts';
import { paintTextBox } from '../panels/realm/common.ts';
import { HELP_BUTTON_TEXT_DY, HELP_BUTTONS, HELP_FIELD, HELP_FONTS, HELP_GFX, HELP_HEADER, HELP_LINK_TEXT_DX, HELP_MAIN, HELP_SLIDER, helpMenu, helpPage, helpSub,
  type HelpPage, type HelpSwitch } from './layout.ts';

export interface HelpView {
  /** Выбранный пункт главного меню / подменю (номер) или null. */
  menu: number | null; subSel: number | null;
  /** Пути .cfg: подменю раздела и страница. */
  sub: string | null; page: string | null;
  /** Прокрутка: y содержимого (≤ 0) и значение ползунка. */
  y: number; value: number;
  /** Нажатая кнопка (HELP_BUTTONS.id). */
  pressed: string | null;
  /** Кнопка под курсором: светлее (cVOAButton +0xaa, BPal). */
  focus?: string | null;
}

const FOCUS_RGB = 8; // число: cVOAButton +0x98…+0x9a (BPal) — подсветка фокуса ✅ кадр A22
const FOCUS_PAL = Uint16Array.from({ length: 256 }, (_, i) => (i ? rgb565(FOCUS_RGB, FOCUS_RGB, FOCUS_RGB) : 0)); // число: цветов палитры

export const helpField = (res: Resources): Rect => ({ x: HELP_FIELD.x, y: HELP_FIELD.y, w: res.image(HELP_GFX.bg).width, h: HELP_FIELD.h });
export const helpSliderRange = (res: Resources): number => res.image(HELP_GFX.track).height - res.image(HELP_GFX.knob).height - 1;
const FULL = 0xffff; // число: 16-битная доля бегунка (cVODragBox)
/** Бегунок: y от верха дорожки по значению (cVOSlider, вертикальный). */
export function helpKnobY(res: Resources, value: number): number {
  const room = res.image(HELP_GFX.track).height - res.image(HELP_GFX.knob).height;
  return Math.floor(((Math.floor((value * FULL) / helpSliderRange(res)) & FULL) * room) / FULL);
}

function paintSwitches(f: Frame, res: Resources, items: readonly HelpSwitch[], sel: number | null): void {
  items.forEach((it, i) => putText(f, res.font(i === sel ? HELP_FONTS.bigWhite : HELP_FONTS.big), it.text, it.rect.x, it.rect.y));
}

function paintPage(f: Frame, res: Resources, page: HelpPage | null, y0: number): void {
  const clip = intersect(helpField(res), fullRect(f)), bg = res.image(HELP_GFX.bg), h = page?.h ?? HELP_FIELD.h;
  const at = (y: number) => HELP_FIELD.y + y0 + y;
  for (let y = 0; y < h; y += bg.height) blit(f, bg, HELP_FIELD.x, at(y), bg.pal, 'copy', clip);
  for (const e of page?.elements ?? []) {
    if (at(e.y) >= clip.y + clip.h || at(e.y + e.h) <= clip.y) continue;
    const x = HELP_FIELD.x + e.x;
    if (e.kind === 'bitmap') { const i = res.image(e.file); blit(f, i, x, at(e.y), i.pal, 'key', clip); }
    else if (e.kind === 'text') {
      const font = res.font(e.font);
      e.lines.forEach((l, n) => {
        let cx = x + l.x;
        for (const w of l.words) { putText(f, font, w.s, cx, at(e.y + n * e.lineH), clip, e.palette); cx += w.w + l.gap; }
      });
    } else if (e.kind === 'link') {
      const i = res.image(HELP_GFX.link);
      blit(f, i, x, at(e.y) + ((e.h - i.height) >> 1), i.pal, 'key', clip); // число: середина строки (cVOLink::vslot1)
      putText(f, res.font(HELP_FONTS.small), e.text, x + HELP_LINK_TEXT_DX, at(e.y), clip);
    }
  }
}

/** Кадр 800×600 экрана справки (без курсора). Базовые файлы должны быть загружены (helpBaseFiles). */
export function paintHelp(f: Frame, res: Resources, v: HelpView): void {
  fill(f, 0);
  const main = res.image(HELP_GFX.main);
  blit(f, main, HELP_MAIN.x, HELP_MAIN.y, main.pal, 'key');
  const big = res.font(HELP_FONTS.big);
  paintTextBox(f, big, res.str('help_header'), HELP_HEADER, 0);
  for (const b of HELP_BUTTONS) {
    const down = v.pressed === b.id, i = res.image(down ? HELP_GFX.pressed : HELP_GFX.button), d = down ? 1 : 0;
    blit(f, i, b.x, b.y, i.pal, 'copy');
    if (v.focus === b.id) blit(f, res.image(HELP_GFX.button), b.x, b.y, FOCUS_PAL, 'add'); // маска — обычная картинка (+0x70)
    paintTextBox(f, big, res.str(b.text), { x: b.x + d, y: b.y + HELP_BUTTON_TEXT_DY + d, w: i.width, h: i.height - HELP_BUTTON_TEXT_DY }, 0);
  }
  paintSwitches(f, res, helpMenu(res), v.menu);
  paintSwitches(f, res, helpSub(res, v.sub), v.subSel);
  paintPage(f, res, helpPage(res, v.page), v.y);
  const t = res.image(HELP_GFX.track), k = res.image(HELP_GFX.knob);
  blit(f, t, HELP_SLIDER.x, HELP_SLIDER.y, t.pal, 'key');
  blit(f, k, HELP_SLIDER.x, HELP_SLIDER.y + helpKnobY(res, v.value), k.pal, 'key');
}
