// Полосы экрана провинции: верхняя (кнопки, дата, драгоценности, пять кувшинов маны), нижняя (полоса сообщений),
// украшения рамки. Раскладка — конструктор cVOProvince FUN_080bc060 и рисование детей (📖), сверка — кадры провинции ✅.
//
// Верхняя полоса — cVOBitmap data/panel/fopanel1.raw в (0, 0) (800×30), на ней:
//   кнопки cVOAButton (картинка; нажатая — «…b.raw»): выход в Realm map.raw 83 (сообщение 0xbb), sound 108, w1 150 / w2 175 /
//   w3 200 (переключатели вида cVOSwitch: нажат текущий), Province Info data/realm/5.raw 242 (0xb9 — FUN_0807b7e0; этап 14:
//   у этапа 6 было «выход в Realm» — ошибка, исправлено), form 267, mo 292, sator 335, build 360 (все y = 3),
//   sp (623, 0);
//   дата cVODate (413, 7, 72×20) — cTextBox: строка по центру ((w − (ширина + 2)) >> 1) + 1, шрифт small_black.mft;
//   драгоценности cVOJewel (525, 5): PutText(small_black.mft, "%d", казна) в (x + 0x19, y + 2) (cVOJewel::vslot1 0x80beb10);
//   кувшины маны cVOManaJug (666 + 24·сфера, 3, 25×24) — cVOManaJug::vslot1 0x81a1380: data/panel/manajug/uveg.raw
//   (ключ 0), поверх — кадр (10 − уровень) спрайта сферы (p, k, s, z, l .sp0) в (x + 1 + {x}, y + 0x12 − уровень + {y}),
//   уровень = ⌊(1 − MANA_GRADIENT / (MANA_GRADIENT + мана))·11⌋ — с отсечением (FUN_0815a0a0, параметр selap [Man]; jugLevel).
// Нижняя полоса — cVOProvMsgBar FUN_0818c8f0: data/panel/fopanel3.raw в (0, 576), по ней бегут подсказки (по настоящему
//   времени — в порте не рисуются, место — маска тестов BAR_TEXT).
//   Её ребёнок — кнопка боя cVOBattleButton (0x262, 2) от полосы → (610, 578) на экране (этап 81, замечание 52): конструктор
//   FUN_080bc060 только создаёт её (родитель 0), в дерево её вешает cVOProvince::vslot2 (decomp.c ≈ 70305–70318:
//   +0x12e4c := полоса +0x12b8c, CalcAbsCoordTree от абсолютной точки полосы +0x12be2) — libmvos CalcAbsCoordTree 0x9cc40:
//   абсолютная = своя (+0x28, +0x2c) + родителя. Этап 69 принял (0x262, 2) за точку экрана — кнопка была на верхней полосе.
// Украшения рамки (cVOProvinceMap::vslot1 0x80bf8b0, после карты): f1.raw (0, 30), dd2.raw (0, 571), d1.raw (0, 521),
//   d2.raw (768, 521) — ключ 0.

import { formatDay, type Params } from '../../core/index.ts';
import { blit, type Frame, type Rect } from '../frame.ts';
import type { Image, Resources } from '../resources.ts';
import { putText, textLength } from '../text.ts';
import { SCREEN_PALETTE } from './people.ts';

export const TOP_BAR = 'data/panel/fopanel1.raw';
export const BOTTOM_BAR = 'data/panel/fopanel3.raw';
export const FONT_SMALL = 'data/fonts/small_black.mft';
export const JUG_BG = 'data/panel/manajug/uveg.raw';
/** Спрайты маны по сфере (cVOManaJug: 0x8647e40 + сфера·0x5c): Sun p, Moon k, Stars s, Nature z, Soul l. */
export const JUG_SPRITES = ['data/panel/manajug/p.sp0', 'data/panel/manajug/k.sp0', 'data/panel/manajug/s.sp0', 'data/panel/manajug/z.sp0', 'data/panel/manajug/l.sp0'];

/** `dim` — недоступная кнопка темнеет (cVOAButton +0xb4, аргумент конструктора; cVOAButton::Paint libmvos 0x46710
 *  вычитает DPal только при +0xb5 «недоступна» и +0xb4); у «sp» флага нет ✅ кадр карты провинции. */
export interface PanelButton { id: string; x: number; y: number; img: string; pressedImg: string; dim?: false; hotkey?: number }
const U = 'data/panel/upper/';
export const TOP_BUTTONS: PanelButton[] = [
  { id: 'exit', x: 0x53, y: 3, img: `${U}map.raw`, pressedImg: `${U}mapb.raw` }, // число: FUN_080bc060 (0x53, 3); сообщение 0xbb — выход (FUN_081e72f0)
  { id: 'sound', x: 0x6c, y: 3, img: `${U}sound.raw`, pressedImg: `${U}soundb.raw`, hotkey: 0x1a }, // число: (0x6c, 3); сообщение 0xba — Game Settings; клавиша o (+0x12798 = 0x1a, FUN_080bc060)
  { id: 'near', x: 0x96, y: 3, img: `${U}w1.raw`, pressedImg: `${U}w1b.raw` }, // число: (0x96, 3) cVOSwitch вид 0
  { id: 'far', x: 0xaf, y: 3, img: `${U}w2.raw`, pressedImg: `${U}w2b.raw` }, // число: (0xaf, 3) вид 1
  { id: 'provmap', x: 200, y: 3, img: `${U}w3.raw`, pressedImg: `${U}w3b.raw` }, // число: (200, 3) вид 2
  { id: 'info', x: 0xf2, y: 3, img: 'data/realm/5.raw', pressedImg: 'data/realm/5b.raw' }, // число: (0xf2, 3); сообщение 0xb9 — Province Info (FUN_0807b7e0)
  { id: 'form', x: 0x10b, y: 3, img: `${U}form.raw`, pressedImg: `${U}formb.raw` }, // число: (0x10b, 3)
  { id: 'mo', x: 0x124, y: 3, img: `${U}mo.raw`, pressedImg: `${U}mob.raw` }, // число: (0x124, 3)
  { id: 'sator', x: 0x14f, y: 3, img: `${U}sator.raw`, pressedImg: `${U}satorb.raw`, hotkey: 0x17 }, // число: FUN_08111… (0x14f, 3); сообщение 0xc5 — лагерь Caravan Camp; клавиша l (DAT_085a76fc = 0x17)
  { id: 'build', x: 0x168, y: 3, img: `${U}build.raw`, pressedImg: `${U}buildb.raw`, hotkey: 0xd }, // число: (0x168, 3) — refs.md ✅ (360, 3); клавиша b (DAT_085a75fc = 0xd)
  { id: 'sp', x: 0x26f, y: 0, img: `${U}sp.raw`, pressedImg: `${U}spb.raw`, dim: false, hotkey: 0x51 }, // число: (0x26f, 0); +0xb4 = 0; пробел (+0x130f0 = 0x51)
];
export const BOTTOM_AT = { x: 0, y: 0x240 }; // число: cVOProvMsgBar (0, 0x240)
/** Кнопка боя от нижней полосы (её родителя). */
export const BATTLE_IN_BAR = { x: 0x262, y: 2 }; // число: FUN_080bc060 (0x262, 2) — точка от родителя (cVOProvince::vslot2: родитель — полоса +0x12b8c)
/** Этап 69: кнопка боя cVOBattleButton, сообщение 0xc4, клавиша w (+0x12efc = 0x22) — в дереве, только пока идёт счётчик после
 *  урона человеку игрока (app/battle-button.ts); рисуется мигая. Этап 81: ребёнок нижней полосы — x, y здесь экранные (610, 578). */
export const BATTLE_BUTTON: PanelButton = { id: 'battle', x: BOTTOM_AT.x + BATTLE_IN_BAR.x, y: BOTTOM_AT.y + BATTLE_IN_BAR.y, img: 'data/panel/battle0.raw', pressedImg: 'data/panel/battle1.raw', dim: false, hotkey: 0x22 }; // число: клавиша w — eKeyCode +0x12efc = 0x22
export const VIEW_BUTTONS = ['near', 'far', 'provmap'] as const;
export const DATE_BOX: Rect = { x: 0x19d, y: 7, w: 0x48, h: 0x14 }; // число: cVODate (0x19d, 7), cTextBox 0x48×0x14
export const JEWEL_AT = { x: 0x20d + 0x19, y: 5 + 2 }; // число: cVOJewel (0x20d, 5) + PutText (+0x19, +2)
export const JUG_X0 = 0x29a, JUG_DX = 0x18, JUG_Y = 3; // число: cVOManaJug 0x29a, 0x2b2… (шаг 0x18), y = 3
const JUG_TOP = 0x12, JUG_LEVELS = 11, JUG_LAST_FRAME = 10; // число: cVOManaJug::vslot1 — y + 0x12 − уровень, кадр 10 − уровень; FUN_0815a0a0(…, 0xb)
/** Где бегут подсказки нижней полосы (текст по настоящему времени) — маска тестов. */
export const BAR_TEXT: Rect = { x: 0x9a, y: 0x241, w: 0x1e6, h: 0x16 }; // число: внутренность полосы между украшениями (по кадру fopanel3.raw) ❓
/** Украшение над нижней полосой во всю ширину (800×5). */
const LINE = 'data/panel/dd2.raw';
export const CORNERS = [
  { img: 'data/panel/f1.raw', x: 0, y: 0x1e }, // число: cVOProvinceMap::vslot1 — (0, 0x1e)
  { img: LINE, x: 0, y: 0x23b }, // число: (0, 0x23b)
  { img: 'data/panel/d1.raw', x: 0, y: 0x209 }, // число: (0, 0x209)
  { img: 'data/panel/d2.raw', x: 0x300, y: 0x209 }, // число: (0x300, 0x209)
];

/** Этап 53 (веб, широкая провинция — stages/53-wide-screen/out/design.md §3): картинка полосы режется по столбцу `cut` —
 *  [0, cut) на месте, [cut, ширина) со сдвигом dx к правому краю кадра, щель [cut, cut + dx) — повтор столбцов [from, to)
 *  той же картинки. Числа подбирает приложение (app/web-mode.ts), вид их получает параметром. */
export interface Strip { cut: number; from: number; to: number }
/** Разрезы верхней полосы (fopanel1.raw), нижней (fopanel3.raw) и украшения над нижней (dd2.raw). */
export interface WideChrome { top: Strip; bottom: Strip; line: Strip }
/** Широкий кадр: сдвиг правой части dx = W − 800 и разрезы. Нет — кадр оригинала. */
export interface WideBars { dx: number; chrome: WideChrome }

/** Этап 53: что на полосах правее начала даты (дата, Jewel, кнопка sp, кувшины; украшение d2) — к правому краю (+dx), левее
 *  (кнопки выхода, звука, видов, Info, form, mo, sator, build; украшения f1, d1) — на месте. */
export const barShift = (x: number, dx: number): number => (x >= DATE_BOX.x ? dx : 0);

/** Картинка полосы с разрезом (Strip) в широкий кадр. */
function blitStrip(f: Frame, img: Image, x: number, y: number, mode: 'copy' | 'key', dx: number, s: Strip): void {
  const h = img.height, t = s.to - s.from;
  blit(f, img, x, y, img.pal, mode, { x, y, w: s.cut, h });
  for (let p = s.cut; p < s.cut + dx; p += t) blit(f, img, x + p - s.from, y, img.pal, mode, { x: x + p, y, w: Math.min(t, s.cut + dx - p), h });
  blit(f, img, x + dx, y, img.pal, mode, { x: x + s.cut + dx, y, w: img.width - s.cut, h });
}

export function panelFiles(): string[] {
  return [SCREEN_PALETTE, TOP_BAR, BOTTOM_BAR, FONT_SMALL, JUG_BG, ...JUG_SPRITES, ...[...TOP_BUTTONS, BATTLE_BUTTON].flatMap(b => [b.img, b.pressedImg]), ...CORNERS.map(c => c.img)];
}

/** Уровень кувшина 0…11: FUN_0815a0a0 = (1 − G/(G + мана))·11, G = MANA_GRADIENT; приведение к целому — отбрасыванием
 *  дробной части (gcc 2.95: fistp при режиме округления «к нулю») ✅ кадр province-s6-year (с округлением — на 1 выше). */
export function jugLevel(mana: number, gradient: number): number {
  return Math.trunc((1 - gradient / (gradient + mana)) * JUG_LEVELS);
}

export interface TopBarData {
  day: number; jewel: number; mana: readonly number[];
  /** Текущий вид: 0 ближний, 1 дальний, 2 карта провинции. */
  view: number;
  /** Нажатые кнопки (по id) — кроме переключателей вида. */
  pressed?: ReadonlySet<string>;
  /** Недоступные кнопки (cVOAButton::CreateDPal): по умолчанию — «mo» (кнопка миссий: в кампании доступна, только
   *  если у обработчика миссий есть что показать, FUN_0820f1f0 — ❓ в порте не считается; ✅ в кадрах — недоступна). */
  disabled?: ReadonlySet<string>;
  /** Этап 69: кнопка боя видна в этом кадре (в дереве и мигание «вкл»). */
  battle?: boolean;
}

/** Цвет недоступной кнопки cVOAButton (+0x9b = 0x60, 0x60, 0x60): картинка поверх вычитается этим цветом
 *  (cVOAButton::Paint: PutBitmapSub с палитрой DPal — индекс 0 чёрный, остальные — этот цвет). */
const DISABLED_RGB = 0x60; // число: cVOAButton +0x9b…+0x9d = 0x60 (конструктор, libmvos)
const DPAL = (() => { const p = new Uint16Array(256); p.fill(((DISABLED_RGB >> 3) << 11) | ((DISABLED_RGB >> 2) << 5) | (DISABLED_RGB >> 3)); p[0] = 0; return p; })(); // число: 256 цветов, RGB → 565
export const DEFAULT_DISABLED: ReadonlySet<string> = new Set(['mo']);

const VIEW_MAP = 2; // число: вид 2 — карта провинции (cProvince+0x40b30)

/** Состояние кнопок по виду и нажатым (cVOProvince::vslot2 0x80bed00): в виде 2 «build» недоступна, «sp» (боковая панель,
 *  +0x13034) нажата и недоступна; «sator» (DAT_085a7640) недоступна, пока нажата «build» (DAT_085a7540 +0xb6), и наоборот. */
export function topButtonsState(d: TopBarData): { pressed: Set<string>; disabled: Set<string> } {
  const pressed = new Set(d.pressed ?? []), disabled = new Set(d.disabled ?? DEFAULT_DISABLED);
  if (d.view === VIEW_MAP) { disabled.add('build'); disabled.add('sp'); pressed.add('sp'); }
  if (pressed.has('build')) disabled.add('sator');
  if (pressed.has('sator')) disabled.add('build');
  return { pressed, disabled };
}

/** Верхняя полоса; `wide` — широкий кадр (этап 53): полоса с разрезом, правая часть — +dx. */
export function paintTopBar(f: Frame, res: Resources, d: TopBarData, params: Pick<Params, 'MANA_GRADIENT'>, wide?: WideBars): void {
  const bar = res.image(TOP_BAR), dx = wide?.dx ?? 0;
  if (wide) blitStrip(f, bar, 0, 0, 'copy', dx, wide.chrome.top);
  else blit(f, bar, 0, 0, bar.pal, 'copy');
  const st = topButtonsState(d);
  for (const b of TOP_BUTTONS) {
    const on = VIEW_BUTTONS[d.view] === b.id || st.pressed.has(b.id);
    const img = res.image(on ? b.pressedImg : b.img), x = b.x + barShift(b.x, dx);
    blit(f, img, x, b.y, img.pal, 'copy');
    if (st.disabled.has(b.id) && b.dim !== false) { const n = res.image(b.img); blit(f, n, x, b.y, DPAL, 'sub'); }
  }
  const font = res.font(FONT_SMALL);
  const date = formatDay(d.day);
  putText(f, font, date, DATE_BOX.x + dx + ((DATE_BOX.w - (textLength(font, date) + 2)) >> 1) + 1, DATE_BOX.y); // число: cTextBox::vslot1 — ((w − (ширина + 2)) >> 1) + 1
  putText(f, font, String(d.jewel), JEWEL_AT.x + dx, JEWEL_AT.y);
  const bg = res.image(JUG_BG);
  for (let s = 0; s < JUG_SPRITES.length; s++) {
    const x = JUG_X0 + s * JUG_DX + dx;
    blit(f, bg, x, JUG_Y, bg.pal, 'key');
    const lvl = jugLevel(d.mana[s] ?? 0, params.MANA_GRADIENT);
    const sp = res.sprite(JUG_SPRITES[s]), fr = sp.sprite.frames[JUG_LAST_FRAME - lvl];
    if (fr) blit(f, fr, x + 1 + fr.x, JUG_Y + JUG_TOP - lvl + fr.y, sp.pal[0] ?? res.image(SCREEN_PALETTE).pal, 'key'); // SPR\0 без палитры — палитра экрана (refs.md этапа 2)
  }
}

/** Нижняя полоса; `wide` — с разрезом (этап 53; текст сообщений — на месте). */
export function paintBottomBar(f: Frame, res: Resources, wide?: WideBars): void {
  const bar = res.image(BOTTOM_BAR);
  if (wide) blitStrip(f, bar, BOTTOM_AT.x, BOTTOM_AT.y, 'copy', wide.dx, wide.chrome.bottom);
  else blit(f, bar, BOTTOM_AT.x, BOTTOM_AT.y, bar.pal, 'copy');
}

/** Этап 81: кнопка боя — ребёнок нижней полосы: рисуется после полосы и её текста (PaintTree libmvos 0x9caf0: сначала сам объект, потом
 *  дети), в границах полосы (CalcAbsCoordTree режет по прямоугольнику родителя). Видна — `d.battle` (в дереве и мигание «вкл»);
 *  нажата — `d.pressed` 'battle'. Широкий кадр: правая часть полосы — со сдвигом dx (x = 610 ≥ разреза fopanel3.raw), кнопка — с ней. */
export function paintBattleButton(f: Frame, res: Resources, d: Pick<TopBarData, 'battle' | 'pressed'>, wide?: WideBars): void {
  if (!d.battle || !res.has(BATTLE_BUTTON.img)) return;
  const img = res.image(d.pressed?.has(BATTLE_BUTTON.id) ? BATTLE_BUTTON.pressedImg : BATTLE_BUTTON.img);
  blit(f, img, BATTLE_BUTTON.x + barShift(BATTLE_BUTTON.x, wide?.dx ?? 0), BATTLE_BUTTON.y, img.pal, 'copy');
}

/** Украшения рамки; `wide` — d2 к правому краю, dd2 (во всю ширину) — с разрезом (этап 53). */
export function paintCorners(f: Frame, res: Resources, wide?: WideBars): void {
  for (const c of CORNERS) {
    const img = res.image(c.img);
    if (wide && c.img === LINE) blitStrip(f, img, c.x, c.y, 'key', wide.dx, wide.chrome.line);
    else blit(f, img, c.x + barShift(c.x, wide?.dx ?? 0), c.y, img.pal, 'key');
  }
}
