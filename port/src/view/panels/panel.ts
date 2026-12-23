// Каркас панелей (этап 14): панель — дерево cVObject оригинала, сведённое к списку элементов. Чистый код (браузер и node).
//
// В оригинале панель — cVObject с детьми (cVOBitmap, cVOAButton, cTextBox, …): у каждого прямоугольник относительно
// родителя (поля +0x28…+0x34), vslot1 рисует, Notify получает сообщение кнопки (id из конструктора cVOAButton).
// Порт описывает панель данными: место на экране, список элементов в порядке отрисовки (порядок детей = порядок
// вставки в список родителя), у кнопки — id сообщения, горячая клавиша и что она делает:
//   - `command` — команда ядра (TribeCommands/CommandMap; панель её НЕ исполняет — шлёт приложение в такт);
//   - `ui` — действие оболочки (открыть/закрыть панель, страницу и т. п.; партию не меняет).
// Числа, которых в состоянии нет (их считают правила этапов 7–10), — элемент `value` с именем места (PanelValueMap):
// источник — подключаемая функция, по умолчанию заглушка (ничего не рисуется) — см. values.ts и out/panels.md.
//
// Режимы вывода — слоты cGD_LFB16 (libmvos): +0x18 PutBitmap_I → 'copy'; +0x30 PutBitmapAMask_I → 'key';
// +0x20 Alfa, +0x24 Add, +0x28 Sub; +0x48 Fill_I → fill.

import type { Command, GameState, Man, Params } from '../../core/index.ts';
import { blit, fill, rgb565, type BlitMode, type Frame, type Rect } from '../frame.ts';
import type { Resources } from '../resources.ts';
import { fontHeight, putText, textLength } from '../text.ts';
import type { PanelValueName, PanelValues } from './values.ts';

/** Что панели нужно знать, чтобы нарисоваться: состояние партии (только чтение), чья провинция, ресурсы, источники
 *  расчётных чисел, состояние интерфейса панели (выделение, страница, нажатые кнопки). */
export interface PanelCtx {
  state: GameState;
  /** Номер открытой провинции (коллекция Realm). */
  province: number;
  /** Племя игрока. */
  tribe: number;
  res: Resources;
  values: PanelValues;
  ui: PanelUi;
  /** Параметры selap (мест в постройке, цены дворца…): нет — места/доступность не рисуются (заглушка). */
  params?: Params;
}

/** Состояние интерфейса панелей провинции (часть состояния оболочки, сериализуемое; в .tsg не попадает). */
export interface PanelUi {
  /** Выделенные люди (Man.index) и постройка (Building.index). */
  selectedMen: readonly number[];
  selectedBuilding: number | null;
  /** Этап 84, замечание 55: под курсором — человек (cProvince +0x40e44) или, если его нет, постройка (+0x40e48): блок сведений
   *  в (0, 0) панели людей (cVOManPanel::vslot2 0x80c18a0: +0x70 cVOManInfo / +0x498 cVOBuildingInfo). Нет — блока нет. */
  hover?: { man: number | null; building: number | null };
  /** Прокрутка блока значков каст (этап 38, строка 19): значение ползунка cVOSlider (+0x84 = cVOManBar +0xf4 — очередь в
   *  (−значение·0x2c, 0x29)) и x бегунка cVODragBox в ползунке (+0x28). Нет — 0 и 0. */
  menScroll?: { value: number; thumb: number };
  /** Нажатые кнопки-переключатели (id элемента). */
  pressed: readonly string[];
  /** Кнопка под нажатой мышью (cVOAButton +0xb6, «взведена и в фокусе»). */
  down: string | null;
  /** Страница панели построек: 0 — постройки, 1 — пирамиды (BuildPanel +0x70). */
  buildPage: number;
  /** Постройка «в руке» (тип; cProvince +0x40998) — панель выбора касты cVOBuildingSelection раскладывается по нему (этап 31, Г2). */
  placing?: number | null;
  /** Кнопка в фокусе (под курсором; IsInFocus): светлее — Add палитры BPal (+0x98…+0x9a = 8, 8, 8) ✅ кадры Realm. Нет — без подсветки. */
  focus?: string | null;
  /** Панель людей постройки cVOBldMen открыта (кнопка emp, cVOBldPanel::Notify 0xd9) — страница (+0x3b8: 0, 9, 18…);
   *  нет / null — закрыта (этап 16). */
  bldMenPage?: number | null;
  /** Province Info: запертые ползунки окна работ (cVOLittleSlider +0x10c — вид; этап 16, В1) — номера работ. */
  jobLocked?: readonly number[];
  /** Province Info: значения Trash по работам 0…8 (cVOValueBox +0x2c0 окна строки, +0x828; этап 16, В2). Нет — нули. */
  trash?: readonly number[];
  /** Province Info: прокрутка списков построек и людей (этап 78, замечание 49; province/info.ts InfoScroll). Нет — вверху. */
  infoScroll?: readonly [{ readonly value: number; readonly thumb: number }, { readonly value: number; readonly thumb: number }];
  /** Этап 85: открыто окно Character Info человека `man` — панель одного рисует его числа (полосы) и кнопки предметов такими, какими
   *  они были на открытии окна: дети панели обновляются на событии 0x40 (cVOMagicItemPanel::vslot2 0x80d2a20 и т. п.), а его под
   *  модальным окном получает только окно ✅ K09 (маска снята — полоса Def и кнопка маски прежние), K13 (окно закрыто — по
   *  состоянию). Нет — по состоянию. */
  frozenMan?: FrozenMan;
}

/** Снимок человека для панели одного под окном Character Info: числа (+0x60…+0x80) и флаги «надет» предметов. */
export interface FrozenMan { man: number; cur: readonly number[]; max: readonly number[]; xp: number; flags: readonly number[] }
/** Человек, каким его рисует панель одного: под окном Character Info — со снимком чисел и флагов (PanelUi.frozenMan). */
export function frozenView(m: Man, f: FrozenMan | undefined): Man {
  if (!f || f.man !== m.index) return m;
  return { ...m, cur: [...f.cur], max: [...f.max], xp: f.xp, items: m.items.map((it, k) => ({ ...it, flag: f.flags[k] ?? it.flag })) };
}

export const panelUiIdle = (): PanelUi => ({ selectedMen: [], selectedBuilding: null, pressed: [], down: null, buildPage: 0 });

export type Rgb = readonly [number, number, number];
/** Выравнивание текста: left — от x; center — в поле w как cTextBox; right — к x + w; mid — середина строки в x. */
export type Align = 'left' | 'center' | 'right' | 'mid';

/** Элемент панели (координаты — относительно левого верхнего угла панели). `when` — рисовать ли (по умолчанию да). */
export type Element =
  /** Картинка; `clip` — прямоугольник объекта cVObject (относительно панели): vslot1 отсекает картинку по нему. */
  | { kind: 'image'; x: number; y: number; img: string; mode?: BlitMode; clip?: Rect; when?: (c: PanelCtx) => boolean }
  | { kind: 'fill'; rect: Rect; rgb: Rgb | ((c: PanelCtx) => Rgb); when?: (c: PanelCtx) => boolean }
  /** Текст: `align` center — середина строки в `x + w/2` (cTextBox: ((w − (ширина + 2)) >> 1) + 1). */
  | { kind: 'text'; x: number; y: number; w?: number; align?: Align; font: string; text: (c: PanelCtx) => string | null; when?: (c: PanelCtx) => boolean }
  /** Расчётное число (правила этапов 7–10): место с именем; нет источника — не рисуется. */
  | { kind: 'value'; name: PanelValueName; x: number; y: number; w?: number; align?: Align; font: string; format?: (v: number | string) => string; when?: (c: PanelCtx) => boolean }
  | ButtonElement
  /** Подсказка объекта без своей картинки в порте (поле, значок, блок): прямоугольник объекта cVObject и строка его
   *  GetHelpText (+0x50) — полоса сообщений провинции под курсором (этап 24, кусок В2: app/hover-help.ts). Не рисуется. */
  | { kind: 'help'; rect: Rect | ((c: PanelCtx) => Rect); text: (c: PanelCtx) => string | null; when?: (c: PanelCtx) => boolean }
  /** Своя отрисовка (сложные элементы: сетка, полоса здоровья по данным). */
  | { kind: 'custom'; paint: (f: Frame, c: PanelCtx, at: { x: number; y: number }) => void; files?: (c: PanelCtx) => string[]; when?: (c: PanelCtx) => boolean };

/** Кнопка cVOAButton с картинкой (Paint libmvos 0x46710: нажатая — картинка «…b», недоступная — вычитание DPal). */
export interface ButtonElement {
  kind: 'button';
  /** id элемента (уникален в панели; ввод отдаёт его как «сработавшую кнопку»). */
  id: string;
  x: number; y: number;
  img: string; pressedImg: string;
  /** Режим вывода картинки (по умолчанию copy = PutBitmap_I); key — PutBitmapAMask_I (кнопки-кружки cVORadioB, флажки). */
  mode?: BlitMode;
  /** Сообщение кнопки в оригинале (последний аргумент конструктора cVOAButton) — для ссылок и тестов. */
  msg?: number;
  /** Горячая клавиша (eKeyCode, cVOAButton +0xbc) и модификатор (+0xc0). */
  hotkey?: number; hotkeyQualifier?: number;
  /** Ещё клавиши того же действия (цикл экрана ловит несколько клавиш, у cVOAButton — одна). */
  extraHotkeys?: readonly number[];
  /** Переключатель (cVOSwitch / cVOBuildingSwitch): нажатость — в PanelUi.pressed. */
  toggle?: boolean;
  /** Подпись поверх картинки (cVOAButton с текстом: середина по ширине и высоте). */
  label?: { font: string; text: (c: PanelCtx) => string };
  disabled?: (c: PanelCtx) => boolean;
  /** Без подсветки под курсором: cTextButton::Paint (0x816ea00) фокус не рисует 📖 ✅ ok/ok-hover.png (этап 90). */
  plain?: boolean;
  /** Команда ядра по нажатию (не исполняется здесь). n — шаг ящика cVOValueBox за кадр разгона (этап 38, М2; щелчок — 1). */
  command?: (c: PanelCtx, n?: number) => Command | null;
  /** Этап 38, М1: автоповтор cVOAButton (SetRepeatMode; сообщение при нажатии, +0xb3 = 1): bld — SetRepeatValues(5, 750, 40, 3000),
   *  icon — значения конструктора (4, 50, 20, 10000); input/repeat.ts. */
  repeat?: 'bld' | 'icon';
  /** Этап 38, М2: стрелка ящика cVOValueBox — ключ ящика (▲ и ▼ одного ящика — один); разгон vslot2 0x8080740 (input/repeat.ts). */
  box?: string;
  /** Действие оболочки по нажатию (имя — его разбирает приложение). */
  ui?: string;
  /** Подсказка кнопки (cVObject::GetHelpText — строка +0x50, её пишет конструктор или vslot6 панели): что покажет полоса
   *  сообщений провинции под курсором (этап 24, кусок В: app/hover-help.ts). Нет — как у фона панели («NULL»). */
  help?: (c: PanelCtx) => string | null;
  /** Этап 85: кнопка без своей отрисовки (рисует её другой элемент — портрет cVOManPicOb со своим Paint 0x80d6a60): только место
   *  для ввода (фокус, нажатие, клавиша); фокус Add не рисуется. */
  hidden?: boolean;
  when?: (c: PanelCtx) => boolean;
}

export interface Panel {
  id: string;
  /** Место на экране. */
  rect: Rect;
  /** Источник раскладки в оригинале (адрес функции/класс) — для документа и тестов. */
  source: string;
  elements: (c: PanelCtx) => Element[];
}

const shown = (e: Element, c: PanelCtx): boolean => !e.when || e.when(c);

/** Файлы, нужные панели (для предзагрузки). */
export function panelFiles(p: Panel, c: PanelCtx): string[] {
  const out = new Set<string>();
  for (const e of p.elements(c)) {
    if (e.kind === 'image') out.add(e.img);
    else if (e.kind === 'button') { out.add(e.img); out.add(e.pressedImg); if (e.label) out.add(e.label.font); }
    else if (e.kind === 'text' || e.kind === 'value') out.add(e.font);
    else if (e.kind === 'custom' && e.files) for (const f of e.files(c)) out.add(f);
  }
  return [...out];
}

/** Цвет недоступной кнопки (cVOAButton +0x9b…+0x9d = 0x60): вычитается поверх картинки (то же в view/province/panel.ts). */
const DISABLED_RGB = 0x60; // число: cVOAButton +0x9b…+0x9d (конструктор, libmvos)
const FOCUS_RGB = 8; // число: cVOAButton +0x98…+0x9a (BPal, подсветка фокуса) ✅ кадр dip-sure: kg.raw + Add (8, 8, 8) — 100 %
const FPAL = (() => { const p = new Uint16Array(256); p.fill(rgb565(FOCUS_RGB, FOCUS_RGB, FOCUS_RGB)); p[0] = 0; return p; })(); // число: 256 цветов палитры
const DPAL = (() => { const p = new Uint16Array(256); p.fill(rgb565(DISABLED_RGB, DISABLED_RGB, DISABLED_RGB)); p[0] = 0; return p; })(); // число: 256 цветов палитры

export const isPressed = (b: ButtonElement, c: PanelCtx): boolean => c.ui.down === b.id || (!!b.toggle && c.ui.pressed.includes(b.id));

/** Строка в x с выравниванием по ширине w (cTextBox::vslot1: по центру — ((w − (ширина + 2)) >> 1) + 1). */
function textX(c: PanelCtx, font: string, s: string, x: number, w: number | undefined, align: Align | undefined): number {
  if (!align || align === 'left') return x;
  const tw = textLength(c.res.font(font), s);
  if (align === 'mid') return x - (tw >> 1);
  if (!w) return x;
  return align === 'center' ? x + ((w - (tw + 2)) >> 1) + 1 : x + w - tw; // число: cTextBox — +2 рамки, +1
}

/** Нарисовать панель: элементы по порядку (порядок детей cVObject). */
export function paintPanel(f: Frame, p: Panel, c: PanelCtx): void {
  const X = p.rect.x, Y = p.rect.y;
  for (const e of p.elements(c)) {
    if (!shown(e, c)) continue;
    switch (e.kind) {
      case 'image': {
        const i = c.res.image(e.img);
        blit(f, i, X + e.x, Y + e.y, i.pal, e.mode ?? 'copy', e.clip ? { x: X + e.clip.x, y: Y + e.clip.y, w: e.clip.w, h: e.clip.h } : undefined);
        break;
      }
      case 'fill': { const [r, g, b] = typeof e.rgb === 'function' ? e.rgb(c) : e.rgb; fill(f, rgb565(r, g, b), { x: X + e.rect.x, y: Y + e.rect.y, w: e.rect.w, h: e.rect.h }); break; }
      case 'text': {
        const s = e.text(c);
        if (s !== null) putText(f, c.res.font(e.font), s, textX(c, e.font, s, X + e.x, e.w, e.align), Y + e.y);
        break;
      }
      case 'value': {
        const src = c.values[e.name];
        const v = src ? src(c) : null;
        if (v === null || v === undefined) break;
        const s = e.format ? e.format(v) : String(v);
        putText(f, c.res.font(e.font), s, textX(c, e.font, s, X + e.x, e.w, e.align), Y + e.y);
        break;
      }
      case 'button': {
        if (e.hidden) break;
        const img = c.res.image(isPressed(e, c) ? e.pressedImg : e.img);
        blit(f, img, X + e.x, Y + e.y, img.pal, e.mode ?? 'copy');
        if (e.label) {
          const font = c.res.font(e.label.font), s = e.label.text(c);
          const w = img.width, h = img.height, fh = fontHeight(font);
          const tx = Math.max(2, Math.trunc((w - textLength(font, s)) / 2)), ty = Math.trunc((h - fh) / 2); // число: PaintText 0x465d0 — x ≥ 2, деление на 2 (view/button.ts)
          putText(f, font, s, X + e.x + tx, Y + e.y + ty, { x: X + e.x, y: Y + e.y, w, h });
        }
        // недоступная — вычитание DPal поверх картинки и надписи (надпись темнеет вместе с кнопкой ✅ кадр пирамиды
        // pyr-empty этапа 16: текст (172, 157, 131) → (74, 60, 32))
        if (e.disabled?.(c)) { const n = c.res.image(e.img); blit(f, n, X + e.x, Y + e.y, DPAL, 'sub'); }
        // фокус — Add поверх картинки и надписи ✅ кадр settings-hover-ok (OK)
        if (!e.plain && !e.disabled?.(c) && c.ui.focus === e.id) blit(f, img, X + e.x, Y + e.y, FPAL, 'add');
        break;
      }
      case 'custom': e.paint(f, c, { x: X, y: Y }); break;
    }
  }
}

/** Кнопка панели на экране — для ввода (input/buttons.ts: Region). */
export interface PanelRegion { id: string; rect: Rect; hotkey?: number; hotkeyQualifier?: number; onPress?: boolean; repeat?: 'bld' | 'icon'; box?: string }

/** Кнопки панели (видимые и доступные) с прямоугольниками на экране — по размеру картинки. */
export function panelRegions(p: Panel, c: PanelCtx): PanelRegion[] {
  const out: PanelRegion[] = [];
  for (const e of p.elements(c)) {
    if (e.kind !== 'button' || !shown(e, c) || e.disabled?.(c)) continue;
    const i = c.res.image(e.img);
    out.push({ id: e.id, rect: { x: p.rect.x + e.x, y: p.rect.y + e.y, w: i.width, h: i.height }, hotkey: e.hotkey, hotkeyQualifier: e.hotkeyQualifier,
      ...(e.repeat ? { repeat: e.repeat, onPress: true } : {}), ...(e.box ? { box: e.box } : {}) }); // этап 38: повтор М1 — у кнопок b3 = 1
    for (const k of e.extraHotkeys ?? []) out.push({ id: e.id, rect: { x: p.rect.x + e.x, y: p.rect.y + e.y, w: 0, h: 0 }, hotkey: k });
  }
  return out;
}

/** Что делает сработавшая кнопка: команда ядра и/или действие оболочки (null — такой кнопки нет). */
export function panelAction(p: Panel, c: PanelCtx, id: string, n = 1): { command: Command | null; ui: string | null; toggle: boolean } | null {
  const e = p.elements(c).find((x): x is ButtonElement => x.kind === 'button' && x.id === id);
  if (!e || !shown(e, c) || e.disabled?.(c)) return null;
  return { command: e.command?.(c, n) ?? null, ui: e.ui ?? null, toggle: !!e.toggle };
}

/** Точка — внутри панели (клик по панели не уходит на карту). */
export const inPanel = (p: Panel, x: number, y: number): boolean => x >= p.rect.x && y >= p.rect.y && x < p.rect.x + p.rect.w && y < p.rect.y + p.rect.h;

/** Расширение панели этапами 7–10: свои элементы в конец (поверх) или после элемента с id. Возвращает новую панель. */
export function extendPanel(p: Panel, extra: (c: PanelCtx) => Element[]): Panel {
  return { ...p, elements: c => [...p.elements(c), ...extra(c)] };
}
