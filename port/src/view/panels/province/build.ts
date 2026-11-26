// Панель построек провинции (сетка 3×7 + строка) — BuildPanel_Create 0x80d6f20 (класс cVOBuildings), ребёнок боковой
// панели cVOSidePanel (+0x5480) в (6, 6) её прямоугольника 0xa0×0x21c. Открывается кнопкой «build» верхней полосы
// (0x168, 3; сообщение 0xb8, горячая клавиша b — eKeyCode 0xd, FUN_080bc060) — cVOProvince::Notify 0x80c0460:
// закрыта — открыть (FUN_080fd5d0; боковая панель закрыта — открыть её, FUN_080bf160); открыта — закрыть (FUN_080fd4f0).
//
// Раскладка (📖, сверка — кадры build этапа 6 ✅):
//   cVOBuildingQueue (0, 0, 0x160×0x169) — контейнер рамок; 24 рамки cVOBuildingFrame 0x32×0x2d: x += 0x32, после
//     x > 100 — новая строка, y += 0x2d (BuildPanel_Create, цикл local_25d < 0x18) → 3 столбца × 8 строк;
//     рамка рисует data/panel/build/okeret.raw (cVOBuildingFrame::vslot1 0x80de6f0, PutBitmapAMask_I — ключ 0) с отсечением
//     по своему прямоугольнику 0x32×0x2d (картинка больше — ✅ кадры: без отсечения не сходились 967 пикс.);
//   кнопка постройки cVOAButton (4, 4) в своей рамке: картинка / «…b» нажатая (переключатель cVOBuildingSwitch);
//     какая кнопка в какой рамке — FUN_080dcf10 по странице (+0x70: 0 — постройки, 1 — пирамиды); кнопка есть, только
//     если постройка разрешена: FUN_080de8b0 → DAT_0865a760[тип] (таблица 0x3a байт; в .tsg — Province.globalTable,
//     cProvince 39630: читается в глобальную таблицу при загрузке провинции);
//   переключатель страниц (0, 0x17c): data/panel/gug.raw / gugb.raw с текстом BLDTEXT_gPyramids (страница 0) или
//     BLDTEXT_gBuildings (страница 1), шрифт small_black.mft (BuildPanel_Create, +0x2858 / +0x2948).
// Нажатие кнопки постройки (сообщения 0x71…0x98) — выбор постройки для установки (cVOBuildings::Notify 0x80da9e0);
// саму постройку ставит клик по карте → команда ядра build (её поля уточнит этап 7) — в порте: выбранный тип в
// PanelUi.pressed, команда — по клику на карту (app/panels.ts).

import { BUILDING_TYPES } from '../../../core/index.ts';
import type { ButtonElement, Element, Panel, PanelCtx } from '../panel.ts';
import { BLD_CLASSES, BLD_NAME_KEYS, BUILD_BUTTONS, BUILD_PAGES } from './tables.gen.ts';
import { helpArea } from './help.ts';
import { SIDE_RECT } from './side.ts';

export const BUILD_AT = { x: SIDE_RECT.x + 6, y: SIDE_RECT.y + 6 }; // число: BuildPanel_Create(this + 0x5480, {6, 6, 0xa0, 0x21c}) — cVOSidePanel ctor
export const FRAME_IMG = 'data/panel/build/okeret.raw';
export const FRAME_W = 0x32, FRAME_H = 0x2d, FRAMES = 0x18, FRAME_COLS = 3; // число: BuildPanel_Create — рамка 0x32×0x2d, 0x18 рамок, x > 100 → новая строка
const GRID_HELP_H = 0x170; // число: ❓ высота области «Buildings» (память эталона: 0x168 < h ≤ 0x174)
export const BUTTON_IN_FRAME = 4; // число: cVOAButton(…, {4, 4}, …) кнопок построек
export const SWITCH_AT = { x: 0, y: 0x17c }; // число: BuildPanel_Create — переключатель страниц (0, 0x17c)
export const SWITCH_IMG = 'data/panel/gug.raw', SWITCH_PRESSED = 'data/panel/gugb.raw';
export const SWITCH_TEXT = ['BLDTEXT_gPyramids', 'BLDTEXT_gBuildings'];
export const PANEL_FONT = 'data/fonts/small_black.mft';
const FONT = PANEL_FONT;
export const BUILD_HOTKEY = 0xd; // число: eKeyCode b — DAT_085a75fc (кнопка build, FUN_080bc060)

/** Страница пирамид (cVOBuildings::Notify 0x80da9e0, сообщение 0x99): рамки создаются заново — 10 шт., после x > 0x32 —
 *  новая строка (2 столбца) ✅ кадры build-pyr. */
export const PYR_FRAMES = 10, PYR_COLS = 2; // число: cVOBuildings::Notify — local_49 < 10; x > 0x32 → новая строка

/** Рамка i → место в панели (страница 0 — 3 столбца, 1 — 2). */
export const framePos = (i: number, page = 0) => {
  const cols = page ? PYR_COLS : FRAME_COLS;
  return { x: (i % cols) * FRAME_W, y: Math.trunc(i / cols) * FRAME_H };
};

/** Разрешена ли постройка типа t (DAT_0865a760[t] ≠ 0; таблица — Province.globalTable открытой провинции). */
export function buildingEnabled(c: PanelCtx, type: number): boolean {
  const p = c.state.save.game.realm.provinces.items[c.province];
  return (p?.globalTable[type] ?? 0) !== 0;
}

export const buildButtonId = (type: number) => `build-${type}`;

/** Подсказка кнопки постройки (cVOBuildings 0x80da9e0, стр. ~640: sprintf(bhelptextcore1/2/3, имя, цены) в буфер кнопки):
 *  «%s /Wood:%d/», с камнем — «%s /Wood:%d Stone:%d/», с драгоценностями — «… Jewel:%d builder required/» (выбор формата у
 *  оригинала — по кнопке; здесь — по ценам selap ❓ ✅ память эталона на 31 кнопке). */
export function buildHelp(c: PanelCtx, type: number): string | null {
  const name = BLD_NAME_KEYS[type];
  if (!name || !c.params) return null;
  const cost = (k: number) => { const key = BLD_CLASSES[type]?.cost[k]; const v = key ? (c.params as unknown as Record<string, number>)[key] : undefined; return typeof v === 'number' ? v : 0; };
  const WOOD = 2, STONE = 3, JEWEL = 6; // число: ресурсы цены
  const [w, s, j] = [cost(WOOD), cost(STONE), cost(JEWEL)];
  const fmt = c.res.str(j ? 'bhelptextcore3' : s ? 'bhelptextcore2' : 'bhelptextcore1');
  let i = 0;
  const args: (string | number)[] = [c.res.str(name), w, s, j];
  return fmt.replace(/%[sd]/g, () => String(args[i++]));
}

/** Панель построек: рамки, затем кнопки страницы (только разрешённые), переключатель страниц. */
export const BUILD_PANEL: Panel = {
  id: 'build',
  rect: { x: BUILD_AT.x, y: BUILD_AT.y, w: 0xa0, h: 0x21c }, // число: прямоугольник BuildPanel_Create
  source: 'BuildPanel_Create 0x80d6f20, FUN_080dcf10, cVOBuildingFrame::vslot1 0x80de6f0',
  elements: c => {
    // этап 24, кусок В2: сетка — HTLE_Buildings (BuildPanel_Create +0xc8), рамки — HTLE_BuildingFrame («NULL»); высота области сетки
    // ❓ — между 0x168 и 0x174 по памяти эталона (ниже — фон «NULL»)
    const out: Element[] = [helpArea({ x: 0, y: 0, w: 0xa0, h: GRID_HELP_H }, 'HTLE_Buildings')]; // число: ширина панели 0xa0
    const pg = c.ui.buildPage ? 1 : 0;
    for (let i = 0; i < (pg ? PYR_FRAMES : FRAMES); i++) {
      const p = framePos(i, pg);
      out.push({ kind: 'image', x: p.x, y: p.y, img: FRAME_IMG, mode: 'key', clip: { x: p.x, y: p.y, w: FRAME_W, h: FRAME_H } });
      out.push(helpArea({ x: p.x, y: p.y, w: FRAME_W, h: FRAME_H }, 'HTLE_BuildingFrame'));
    }
    const page = BUILD_PAGES[c.ui.buildPage] ?? BUILD_PAGES[0];
    for (const [off, slot] of page) {
      const d = BUILD_BUTTONS.find(b => b.off === off)!;
      const p = framePos(slot, pg);
      const b: ButtonElement = {
        kind: 'button', id: buildButtonId(d.type), x: p.x + BUTTON_IN_FRAME, y: p.y + BUTTON_IN_FRAME, img: d.img, pressedImg: d.pressedImg,
        msg: d.msg, toggle: true, ui: `place:${d.type}`, when: x => buildingEnabled(x, d.type), help: x => buildHelp(x, d.type),
      };
      out.push(b);
    }
    out.push({
      kind: 'button', id: 'build-page', x: SWITCH_AT.x, y: SWITCH_AT.y, img: SWITCH_IMG, pressedImg: SWITCH_PRESSED, msg: 0x99, ui: 'build-page', help: (x: PanelCtx) => x.res.str('HTLE_BuildingChangeSwitch'), /* этап 24, кусок В2: FUN_080d6f20 +0x28a8 / +0x2998 */ // число: сообщение 0x99 переключателя (BuildPanel_Create)
      label: { font: FONT, text: x => x.res.str(SWITCH_TEXT[x.ui.buildPage] ?? SWITCH_TEXT[0]) },
    });
    return out;
  },
};

/** Все файлы панели построек (обе страницы) — для предзагрузки. */
export const BUILD_FILES: readonly string[] = [FRAME_IMG, SWITCH_IMG, SWITCH_PRESSED, FONT, ...BUILD_BUTTONS.flatMap(b => [b.img, b.pressedImg])];

/** Имя типа постройки (BUILDING_TYPES загрузчика этапа 2) — для подписей в лаборатории. */
export const buildTypeName = (t: number): string => BUILDING_TYPES[t] ?? `bld${t}`;
