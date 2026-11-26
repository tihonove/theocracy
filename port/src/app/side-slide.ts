// Выезд боковой панели провинции (этап 24, кусок Д; разбор — stages/24-ui-tails/out/scenarios.md «Кусок Д»).
//
// Оригинал 📖: панель cVOSidePanel (cVOProvince +0x4d8) и окно карты cVOProvinceMap (cVOProvince +0x12210) едут вместе,
// каждый своим vslot2 на сообщение кадра 0x40, одним шагом:
//   - сдвиг панели +0x11d32 (место x = 0x280 + сдвиг) и прибавка к ширине окна карты +0x7e (ширина = 0x280 + прибавка) —
//     0 (панель видна) … 0xa0 (уехала), флаг «едет» +0x11d2c / +0x78, направление +0x11d2d / +0x79 (1 — уезжает);
//   - кадр (cVOSidePanel::vslot2 0x080fd1e0, cVOProvinceMap::vslot2 0x080bfff0): едет — уезжает: сдвиг < ширины →
//     +15, но не дальше ширины; иначе — приехала (сдвиг = ширина, флаг снят); приезжает: сдвиг < 1 → приехала (0, флаг снят),
//     иначе −15, но не меньше 0. Окно карты сразу после шага зовёт прокрутку FUN_081e76e0 (камера в границах нового окна).
//   - звук (только у панели, событие 15 slider3, громкость 100/100): в каждом кадре выезда — PlayLoop, если петля не звучит
//     (FUN_081a3110 / FUN_081a3070); в первом кадре (сдвиг ещё на начальном месте: 0xa0 при въезде, 0 при уезде) — PlayLoop
//     ещё раз (тот же cAO — на новый канал, ✅ build-1: два loop в кадре нажатия, was=4); приехала — Stop (FUN_081a30b0).
//   - переключение FUN_080bf160 (кнопка sp/пробел 0xc0, кнопка build 0xb8 при скрытой панели, щелчок по своей постройке —
//     FUN_080bf1b0): направление ^= 1, флаг «едет» = 1, +0x400f9 (Province.panelToggle) = видна. С середины выезда едет
//     назад с того же места (звук не перезапускается: петля звучит, сдвиг не на начальном месте).
//   - мгновенно (без выезда, со Stop петли): FUN_080bf130 (FUN_080fcfd0 + FUN_080bf710 — на месте) и FUN_080bf100
//     (FUN_080fd0e0 + FUN_080bf7e0 — уехала). Зовут: вход в провинцию FUN_080bb590 (видна — на место), кнопка текущего вида
//     FUN_080befe0 (сообщение 0x2d: смена вида, F1–F3, открытие сетки построек FUN_080fd5d0, постановка постройки 0x2c):
//     вид 0/1 и видна — на место, вид 2 — уехала; конструкторы (уехала).
// Порт: сдвиг — `ProvCam.slide` (нет — на месте по `panel`); шаг — в кадре прокрутки оболочки до кадра ядра (как 0x40 —
// до cProvince::Do: ✅ build-1, loop в кадре нажатия pf 104, громкость фона pf 105 — по окну 785).

import { sideOffset, VIEW_MAP } from '../view/province/index.ts';

/** Ширина панели = путь выезда (cVOSidePanel +0x11d2e = ширина прямоугольника 0xa0; cVOProvinceMap +0x7a = 800 − 0x280). */
export const SLIDE_PATH = sideOffset(false);
/** Шаг выезда за кадр (vslot2 0x080fd1e0 / 0x080bfff0: ±0xf). */
export const SLIDE_STEP = 0xf; // число: пикс. за кадр — cVOSidePanel::vslot2 0x080fd1e0 (iVar3 ± 0xf)

/** Выезд: сдвиг и флаг «едет» (+0x11d2c). Направление — `panel` камеры (видна → приезжает). */
export interface SideSlide { off: number; anim: boolean }

/** Звук выезда: ensure — PlayLoop, если не звучит (FUN_081a3110 + FUN_081a3070); play — PlayLoop (FUN_081a3070); stop —
 *  Stop (FUN_081a30b0). */
export type SlideSound = 'ensure' | 'play' | 'stop';

export interface SlideCam { panel: boolean; slide?: SideSlide }

/** Текущий сдвиг панели (0 — на месте, SLIDE_PATH — уехала). */
export const slideOff = (c: SlideCam): number => c.slide?.off ?? sideOffset(c.panel);

/** Едет ли панель. */
export const sliding = (c: SlideCam): boolean => !!c.slide?.anim;

/** Переключение (FUN_080bf160): видна ↔ скрыта, выезд с текущего места. */
export function slideToggle<T extends SlideCam>(c: T, panel: boolean): T {
  if (panel === c.panel) return c;
  return { ...c, panel, slide: { off: slideOff(c), anim: true } };
}

/** Мгновенно на конечное место по `panel` (FUN_080bf130 / FUN_080bf100): выезда нет, петля — Stop. */
export function slideInstant<T extends SlideCam>(c: T): { cam: T; sound: SlideSound[] } {
  if (c.slide === undefined) return { cam: c, sound: ['stop'] };
  const { slide: _drop, ...rest } = c;
  void _drop;
  return { cam: rest as T, sound: ['stop'] };
}

/** Кадр выезда (сообщение 0x40: cVOSidePanel::vslot2 0x080fd1e0 и cVOProvinceMap::vslot2 0x080bfff0). */
export function slideFrame<T extends SlideCam>(c: T): { cam: T; sound: SlideSound[] } {
  const s = c.slide;
  if (!s?.anim) return { cam: c, sound: [] };
  const sound: SlideSound[] = ['ensure'];
  let off = s.off, anim = true;
  if (c.panel) { // приезжает (+0x11d2d = 0)
    if (off === SLIDE_PATH) sound.push('play');
    if (off < 1) { off = 0; anim = false; } else off = Math.max(off - SLIDE_STEP, 0);
  } else { // уезжает
    if (off === 0) sound.push('play');
    if (off < SLIDE_PATH) off = Math.min(off + SLIDE_STEP, SLIDE_PATH); else { off = SLIDE_PATH; anim = false; }
  }
  if (!anim) sound.push('stop');
  // приехала — сдвиг на конечном месте, оно же по `panel`: состояние без выезда
  if (!anim) { const { slide: _drop, ...rest } = c; void _drop; return { cam: rest as T, sound }; }
  return { cam: { ...c, slide: { off, anim } }, sound };
}

/** Сообщение 0x2d (FUN_080befe0 0x80befe0: кнопка текущего вида) после ввода: вид 2 — FUN_080bf100 (уехала мгновенно;
 *  в порте у вида 2 окна карты нет — панель по `panel`), вид 0/1 и панель была видна (+0x400f9 до ввода, `wasPanel`) —
 *  FUN_080bf130 (на место мгновенно). Если тем же вводом панель скрыли — уезжает с места (FUN_080bf160 после 0x2d). */
export function slideViewMessage<T extends SlideCam & { viewId: number }>(wasPanel: boolean, c: T): { cam: T; sound: SlideSound[] } {
  if (c.viewId === VIEW_MAP) return slideInstant(c);
  if (!wasPanel) return { cam: c, sound: [] };
  if (c.panel) return slideInstant(c);
  return { cam: { ...c, slide: { off: 0, anim: true } }, sound: ['stop'] };
}
