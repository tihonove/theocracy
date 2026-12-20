// Экран Realm — цикл Realm FUN_081a67a0 (theocracy.real): что на экране и в каком порядке. Чистый код.
//
// Раскладка (точки — экранные, экран 800×600):
//  • верхняя полоса cRealmMenu (конструктор 0x8190620) — картинка data/realm/ff.raw в (0,0) (DAT_085bf860, PutBitmap_I)
//    и её дети (cVObject, не пересекаются):
//      cVOTime (FUN_081ae4d0, создаёт cRealm 0x81fb920 в +0x62c: (0x10a, 0), 0xe6 × высота ff.raw; cRealmMenu
//        ставит его в (0x100, 0)):
//        кнопка паузы cVOAButton (11, 3): data/realm/6.raw / 6b.raw (нажата);
//        ползунок шкалы времени cVOSlider (0x2a, 0): data/realm/slider.raw, бегунок cVODragBox data/realm/sliderhez.raw,
//          пределы 1..100 (FUN_082cf1b0);
//        дата cVOTime::vslot1 0x81af530: «%04d/%02d/%02d» (FUN_081a2290) шрифтом small_black.mft (DAT_085bebe0)
//          в (x+0x96, y+10);
//      5 кувшинов маны cVOManaJug (0x29a + 0x18·i, 3), 25 × 24 — см. paintManaJug;
//      казна cVOJewelAmount (0x208, 0): «%d» драгоценностей племени игрока (FUN_0815b150 → Tribe+1) шрифтом
//        small_black.mft (DAT_085bfb60) в (x+0x1c, y+7) — cVOJewelAmount::vslot1 0x81afbc0;
//      кнопки-картинки cVOAButton: (0x53,3) exit.raw/exitb.raw — выход; (0x6c,3) 2.raw/2b.raw — Save;
//        (0x85,3) 3.raw/3b.raw; (0xaf,3) 5.raw/5b.raw; (0xc8,3) 4.raw/4b.raw; (0xe1,3) 1.raw/1b.raw
//        (data/realm/, загрузка FUN_08192f00 в cRealmMenu.c).
//  • карта cBigMap (0, высота ff.raw, 800, 600 − ff.raw − fopanel3.raw) — cBigMap::vslot1 0x81a8000:
//      битовая карта cMapBitmap (map.ts) PutBitmap_I со сдвигом прокрутки (+0x4f5/+0x4f9; в Prophecy 0 — карта
//      ровно с экран); подсветка провинций (FUN_081d6140, Add); отряды Realm (FUN_0812cc80); рамка поверх
//      PutBitmapAMask_I: data/panel/f1.raw (0, 0x1e), dd2.raw (0, 0x23b), d1.raw (0, 0x209), d2.raw (0x300, 0x209).
//  • нижняя полоса data/panel/fopanel3.raw в (0, 600 − её высота) — сам cRealm (cVOProvMsgBar, FUN_081fc4b0); текст полосы
//    (подсказка под курсором) рисует оболочка поверх — RealmView.bar (этап 40, app/realm-help.ts).
//  • курсор data/pointer/move.spn (в Realm, ✅ этап 2 refs.md).
// Вид ничего не меняет: всё берёт из RealmView (realmViewOf — из состояния ядра).

import { CASTES, DOING_GHOST, formatDay, timerLocked, type GameState, type Man, type ManList } from '../../core/index.ts';
import { blit, rgb565, type Frame, type Rect } from '../frame.ts';
import type { Resources } from '../resources.ts';
import { putText } from '../text.ts';
import { buildProvinceMask, composeMap, paintHighlight, realmPulseRgb, REALM_MAP, REALM_MASK, TOWN_IMAGE, type MapProvince, type ProvinceMask, type ProvPalEfx } from './map.ts';

export const REALM_TOPBAR = 'data/realm/ff.raw';
export const REALM_BOTTOM = 'data/panel/fopanel3.raw';
export const REALM_FONT = 'data/fonts/small_black.mft';
export const REALM_POINTER = 'data/pointer/move.spn';
export const SCREEN_PALETTE = 'data/8/pointer.raw'; // палитра экрана — беспалитровые спрайты (этап 2, formats.md «Экран»)

/** Кнопки верхней полосы: id, точка, картинки (обычная, нажатая) — cRealmMenu 0x8190620. */
export const REALM_BUTTONS: readonly { id: string; x: number; y: number; img: string; down: string }[] = [
  { id: 'exit', x: 0x53, y: 3, img: 'data/realm/exit.raw', down: 'data/realm/exitb.raw' }, // число: cRealmMenu 0x8190620
  { id: 'save', x: 0x6c, y: 3, img: 'data/realm/2.raw', down: 'data/realm/2b.raw' }, // число: то же
  { id: 'settings', x: 0x85, y: 3, img: 'data/realm/3.raw', down: 'data/realm/3b.raw' }, // число: то же
  { id: 'info', x: 0xaf, y: 3, img: 'data/realm/5.raw', down: 'data/realm/5b.raw' }, // число: то же
  { id: 'storage', x: 0xc8, y: 3, img: 'data/realm/4.raw', down: 'data/realm/4b.raw' }, // число: то же
  { id: 'diplomacy', x: 0xe1, y: 3, img: 'data/realm/1.raw', down: 'data/realm/1b.raw' }, // число: то же
];

/** cVOTime: создаётся в (0x10a, 0) (cRealm 0x81fb920), но конструктор cRealmMenu 0x8190620 переставляет его в
 *  (0x100, 0) (запись в Realm+0x654 = +0x62c+0x28, «if (pos != {0x100, 0}) pos = {0x100, 0}») ✅ кадры. */
export const TIME_AT = { x: 0x100, y: 0 }; // число: cRealm 0x81fb920 (local_14)
export const PAUSE_BUTTON = { id: 'pause', x: TIME_AT.x + 0xb, y: TIME_AT.y + 3, img: 'data/realm/6.raw', down: 'data/realm/6b.raw' }; // число: FUN_081ae4d0
export const SLIDER = { x: TIME_AT.x + 0x2a, y: TIME_AT.y, img: 'data/realm/slider.raw', knob: 'data/realm/sliderhez.raw', min: 1, max: 100 }; // число: FUN_081ae4d0, FUN_082cf1b0(1, 100)
export const DATE_AT = { x: TIME_AT.x + 0x96, y: TIME_AT.y + 10 }; // число: cVOTime::vslot1 0x81af530
export const JEWEL_AT = { x: 0x208 + 0x1c, y: 7 }; // число: cRealmMenu (0x208, 0) + cVOJewelAmount::vslot1 (+0x1c, +7)

/** Кувшины маны: (0x29a + 0x18·i, 3), 25×24; сферы Sun, Moon, Stars, Nature, Soul — p/k/s/z/l.sp0. */
export const MANA_JUG = { x: 0x29a, y: 3, step: 0x18, glass: 'data/panel/manajug/uveg.raw' }; // число: cRealmMenu 0x8190620
export const MANA_SPRITES = ['p', 'k', 's', 'z', 'l'].map(s => `data/panel/manajug/${s}.sp0`); // FUN_081a1c70
/** Уровней заполнения: FUN_0815a0a0(…, 0xb) — 0..11, кадр 10 − n в (x+1, y + 0x12 − n) (cVOManaJug::vslot1 0x81a1380). */
export const JUG_LEVELS = 0xb; // число: cVOManaJug::vslot1 0x81a1380
const JUG_TOP_FRAME = 10; // число: то же («10 − n»)
const JUG_BOTTOM = 0x12; // число: то же («0x12 − n»)

/** Рамка карты поверх (cBigMap::vslot1): картинка и точка (PutBitmapAMask_I). */
export const MAP_FRAME: readonly { img: string; x: number; y: number }[] = [
  { img: 'data/panel/f1.raw', x: 0, y: 0x1e }, // число: cBigMap::vslot1 0x81a8000
  { img: 'data/panel/dd2.raw', x: 0, y: 0x23b }, // число: то же
  { img: 'data/panel/d1.raw', x: 0, y: 0x209 }, // число: то же
  { img: 'data/panel/d2.raw', x: 0x300, y: 0x209 }, // число: то же
];

export function realmResources(): string[] {
  return [REALM_TOPBAR, REALM_BOTTOM, REALM_FONT, REALM_POINTER, SCREEN_PALETTE, REALM_MASK, REALM_MAP, TOWN_IMAGE,
    ...REALM_BUTTONS.flatMap(b => [b.img, b.down]), PAUSE_BUTTON.img, PAUSE_BUTTON.down, SLIDER.img, SLIDER.knob,
    MANA_JUG.glass, ...MANA_SPRITES, UNIT_SPRITE, ...UNIT_MARKS.map(m => m.img), UNIT_SELECT.img, ...MAP_FRAME.map(m => m.img)];
}

/** Что рисует Realm (из состояния ядра — realmViewOf). */
export interface RealmView {
  /** highlight — состояние FUN_081d6300 (0 — не подсвечена). */
  provinces: (MapProvince & { highlight: ProvPalEfx })[];
  /** Микросекунды системного времени кадра (пульс подсветки FUN_081f8ff0); нет — 0. */
  pulseUs?: number;
  /** Отряды Realm на карте (точка на карте; племя — палитра; marks — номера UNIT_MARKS, только у своих; selected — +0x4d). */
  units: { x: number; y: number; tribe: number; marks?: number[]; selected?: boolean }[];
  crosses: { x: number; y: number }[];
  date: string;
  jewels: number;
  /** Заполнение кувшинов 0..11 (FUN_0815a0a0). */
  jugs: number[];
  paused: boolean;
  /** Положение ползунка шкалы времени 1..100. */
  scale: number;
  /** Нажатая кнопка (id). */
  pressed: string | null;
  /** Кнопка в фокусе (под курсором; пока открыто окно этапа 14 — та, что была в фокусе при открытии): Add BPal (8, 8, 8). */
  focus?: string | null;
  /** Текст полосы cRealm поверх fopanel3.raw (этап 40: подсказка под курсором) — рисует оболочка. */
  bar?: (f: Frame) => void;
}

/**
 * Заполнение кувшина: (1 − G/(G + мана))·11 с отбрасыванием дробной части, G = MANA_GRADIENT (FUN_0815a0a0
 * «Tribe_ManaJugFill»: ROUND = fistp; режим FPU игры — отсечение) ✅ кадры: мана 300 → 2 (не 3, как дало бы округление).
 */
export function jugLevel(mana: number, gradient: number): number {
  return Math.trunc((1 - gradient / (gradient + mana)) * JUG_LEVELS);
}

/**
 * Значение ползунка (cVOSlider +0x84 = cVOTime +0x1f0) по мс на сутки (ядро: msPerDay = ⌊1000/шкала⌋, cVOTime::Notify).
 * cVOTime::vslot2 0x81af620 (каждый кадр): мс/сутки ≠ ⌊1000/значение⌋ — значение := ⌊1000/мс⌋, бегунок по нему; иначе значение
 * остаётся, каким его поставил ползунок (`held` — последнее значение ползунка; этап 82, замечание 51) 📖. `pinned` — бегунок
 * взят: у оригинала мс/сутки ставятся в том же вызове (cVOTime::Notify), у порта команда ждёт такта — значение ползунка не
 * сверяем, чтобы бегунок не дёргался на кадр.
 */
export function scaleOf(msPerDay: number, msAtScale1: number, held?: number | null, pinned = false): number {
  if (held != null && (pinned || Math.floor(msAtScale1 / held) === msPerDay)) return held;
  const v = Math.floor(msAtScale1 / Math.max(1, msPerDay));
  return Math.min(SLIDER.max, Math.max(SLIDER.min, v));
}

/** Точка отряда Realm (+0x52/+0x56 объекта) — поля 10 и 11 записи cRealmUnit ❓ (по кадру s4-console ✅). */
const UNIT_X = 10, UNIT_Y = 11; // число: номера полей записи cRealmUnit (src/core/save, UNIT_FIELDS)
/** Племя отряда — поле 4 (u8) ❓; палитра спрайта = племя ✅ (s4-console: отряд племени 5 — палитра 5). Рисуются все
 *  отряды (в оригинале — свои и видимые, флаг +0x48 ❓). */
const UNIT_TRIBE = 4; // число: номер поля записи cRealmUnit
/** Отряд: data/realm/caravanbabu/nepeseg.spn, привязка (9, 0x11) — FUN_0812e010. */
export const UNIT_SPRITE = 'data/realm/caravanbabu/nepeseg.spn';
export const UNIT_HOTSPOT = { x: 9, y: 0x11 }; // число: FUN_0812e010 (DAT_085bd37c, DAT_085bd380)

/**
 * Значки состава отряда (этап 34, замечание человека 6). cRealmUnit +0xcc..+0xd0 — пять флагов «в отряде есть …»: FUN_0812bfd0
 * обнуляет их и для каждого живого (HP > 0, doing ≠ 2, ≠ 10) лидера, его членов и одиночек зовёт FUN_0812bf60 — switch по касте
 * (cMan +0xb3); зовут его загрузка, конструктор и ежесуточное кормление отряда. FUN_0812cc80 у отряда **своего** племени рисует
 * поверх фигурки картинку каждого поднятого флага (cData_Bitmap DAT_085bd200 + 0x4c·i, FUN_0812e010) в ту же точку (точка −
 * привязка UNIT_HOTSPOT), по порядку флагов. Касты — по именам CASTES (номера — в switch FUN_0812bf60). ✅ кадры эталона
 * (work/10-realm/scenarios/m2-sl-31, m3-l-22: after.png; c1 этапа 13: cmd.png).
 */
export const UNIT_MARKS: readonly { img: string; castes: readonly string[] }[] = [
  { img: 'data/realm/caravanbabu/nepesegp.raw', castes: ['JudasPriest', 'JudasPriest2', 'JudasPriest3', 'JudasPriest4', 'JudasPriest5'] }, // +0xcc: 0, 0x15–0x18
  { img: 'data/realm/caravanbabu/nepesegh.raw', castes: ['Spearman', 'Jaguar', 'Archer', 'Comm1', 'Swordsman', 'Swordsman_Hero', 'Spearman_Hero', 'Archer_Hero', 'Dragonkiller'] }, // +0xcd: 1, 2, 6, 10, 0x1a, 0x21–0x23, 0x28
  { img: 'data/realm/caravanbabu/nepesegl.raw', castes: ['Lama'] }, // +0xce: 0x1c
  { img: 'data/realm/caravanbabu/nepesegs.raw', castes: ['Governor', 'Builder', 'Kezmuves', 'Woodc', 'Miner', 'Slave'] }, // +0xcf: 7, 8, 0xe, 0x13, 0x14, 0x19
  { img: 'data/realm/caravanbabu/nepesegt.raw', castes: ['Trader'] }, // +0xd0: 0x20
];
const MAN_DYING = 2; // число: cMan +0x11c doing «умирает» (FUN_0812bfd0: такие не в счёт)
/** Выделенный отряд (+0x4d): data/8/select.raw в (точка − (0xd, 0x19)) до фигурки (FUN_0812cc80; DAT_085becec/f0 —
 *  FUN_08140… в _other/08140000: 0xd, 0x19). ✅ кадр c1 этапа 13 (cmd.png — выделенный отряд под окном команды). */
export const UNIT_SELECT = { img: 'data/8/select.raw', x: 0xd, y: 0x19 }; // число: DAT_085becec, DAT_085becf0

/** Номера значков UNIT_MARKS у людей отряда (FUN_0812bfd0 + FUN_0812bf60), по возрастанию. */
export function unitMarks(men: ManList): number[] {
  const on = new Set<number>();
  const put = (m: Man) => {
    if (!(m.cur[0] > 0 && m.doing !== MAN_DYING && m.doing !== DOING_GHOST)) return;
    const name = CASTES[m.casteField];
    const i = UNIT_MARKS.findIndex(k => name !== null && name !== undefined && k.castes.includes(name));
    if (i >= 0) on.add(i);
  };
  for (const g of men.groups) { put(g.leader); g.members.forEach(put); }
  men.singles.forEach(put);
  return [...on].sort((a, b) => a - b);
}

export interface RealmViewOpts { manaGradient: number; msAtScale1: number; pressed?: string | null; /** выделенные отряды (номера) */ sel?: readonly number[];
  /** Провинция под курсором с флагом +0x40aac (FUN_081d6300 = 3; app/realm-help.ts) — подсвечивается серым пульсом. */
  lit?: number | null;
  /** Микросекунды системного времени (пульс FUN_081f8ff0). */
  pulseUs?: number;
  /** Последнее значение, поставленное ползунком (cVOTime +0x1f0; scaleOf) — этап 82; нет — по мс на сутки. */
  sliderValue?: number | null;
  /** Бегунок взят (оболочка sliderDrag) — значение ползунка без сверки с мс на сутки (scaleOf pinned). */
  sliderHeld?: boolean }

/**
 * Племя игрока для верхней полосы: в Prophecy (scenarioId 0) — 0 (✅ .tsg эталона: +0x2d = 0, казна 450 на старте —
 * у племени 0); в init.dat поле = 7 (значение редактора ❓), где оригинал ставит 0 при старте кампании — не найдено ❓.
 */
export function playerTribeOf(s: GameState): number {
  return s.save.game.scenarioId === 0 ? 0 : s.save.game.playerTribe;
}

export function realmViewOf(s: GameState, o: RealmViewOpts): RealmView {
  const g = s.save.game, r = g.realm, tribe = g.tribes[playerTribeOf(s)];
  const crosses = r.crosses.items.map(c => ({ x: c.fields[0], y: c.fields[1] }));
  return {
    provinces: r.provinces.items.map((p, i) => ({
      owner: p.owner, town: crosses[p.town] ?? null,
      highlight: (p.underAttack !== 0 ? 2 : p.msgCount !== 0 ? 1 : i === o.lit ? 3 : 0) as ProvPalEfx, // число: FUN_081d6300 (+0x40a31 → 2, +0x40aa8 → 1, +0x40aac под курсором → 3, этап 40)
    })),
    units: r.realmUnits.items.map((u, i) => ({
      x: u.fields[UNIT_X], y: u.fields[UNIT_Y], tribe: u.fields[UNIT_TRIBE],
      marks: u.fields[UNIT_TRIBE] === playerTribeOf(s) ? unitMarks(u.men) : [], selected: !!o.sel?.includes(i),
    })),
    crosses, date: formatDay(r.day), jewels: tribe.jewel,
    jugs: tribe.mana.map(m => jugLevel(m, o.manaGradient)),
    paused: timerLocked(s.timer), scale: scaleOf(r.msPerDay, o.msAtScale1, o.sliderValue, o.sliderHeld), pressed: o.pressed ?? null, pulseUs: o.pulseUs ?? 0,
  };
}

// ---------------------------------------------------------------- кэш карты (маска и сборка — дорогие)
interface MapCache { key: string; mask: ProvinceMask; mapKey: string; map: Frame }
const caches = new WeakMap<Resources, MapCache>();

function realmMap(res: Resources, v: RealmView): { mask: ProvinceMask; map: Frame } {
  const key = JSON.stringify(v.crosses) + v.provinces.length;
  let c = caches.get(res);
  if (!c || c.key !== key) {
    const mask = buildProvinceMask(res.image(REALM_MASK), v.crosses, v.provinces.length);
    c = { key, mask, mapKey: '', map: undefined as unknown as Frame };
    caches.set(res, c);
  }
  const mapKey = JSON.stringify(v.provinces.map(p => [p.owner, p.town]));
  if (c.mapKey !== mapKey) { c.map = composeMap(res, c.mask, v.provinces); c.mapKey = mapKey; }
  return c;
}

/** Где карта на экране: (0, высота ff.raw) — FUN_081a67a0. */
export function mapOrigin(res: Resources): { x: number; y: number } {
  return { x: 0, y: res.image(REALM_TOPBAR).height };
}

/**
 * Провинция под точкой экрана (правый клик → вход, подсказка, подсветка) — cProvMap FUN_081f8f40 → FUN_081f8f90: строка карты —
 * серии (конец серии — первый x после неё, FUN_081f7f10), поиск — первая серия с концом ≥ x; значит, x на первом пикселе
 * серии отходит предыдущей серии — провинция пикселя x − 1 (этап 40 ✅ память эталона: сетка c1-map). Вне карты — null.
 */
export function realmProvinceAt(res: Resources, v: RealmView, x: number, y: number): number | null {
  const o = mapOrigin(res), m = realmMap(res, v);
  const bottom = res.image(REALM_BOTTOM).height;
  if (y < o.y || y >= 600 - bottom) return null; // число: высота экрана
  const px = Math.max(0, x - o.x - 1), py = y - o.y;
  if (px < 0 || py < 0 || px >= m.mask.width || py >= m.mask.height) return null;
  const p = m.mask.prov[py * m.mask.width + px];
  return p < v.provinces.length ? p : null;
}

/** Прямоугольники кнопок Realm (для ввода): размер — по картинке. */
export function realmButtonRects(res: Resources): { id: string; rect: Rect }[] {
  return [...REALM_BUTTONS, PAUSE_BUTTON].map(b => {
    const im = res.image(b.img);
    return { id: b.id, rect: { x: b.x, y: b.y, w: im.width, h: im.height } };
  });
}

/** Бегунок: x = мин + (значение − мин)·0xffff/(макс − мин) & 0xffff · (ширина − бегунок)/0xffff (cVOTime / cVOSlider). */
export function knobX(res: Resources, value: number): number {
  const track = res.image(SLIDER.img), knob = res.image(SLIDER.knob);
  const t = Math.floor(((value - SLIDER.min) * 0xffff) / (SLIDER.max - SLIDER.min)) & 0xffff; // число: 16-битная доля (FUN_081ae4d0)
  return SLIDER.x + Math.floor((t * (track.width - knob.width)) / 0xffff); // число: то же
}

const FOCUS_RGB = 8; // число: cVOAButton +0x98…+0x9a (BPal) — подсветка фокуса ✅ кадры этапа 14 (settings, dip-sure)
let focusPal: Uint16Array | undefined;
function paintImageButton(f: Frame, res: Resources, b: { x: number; y: number; img: string; down: string }, pressed: boolean, focus = false): void {
  const im = res.image(pressed ? b.down : b.img);
  blit(f, im, b.x, b.y, im.pal, 'copy');
  if (focus) {
    focusPal ??= (() => { const p = new Uint16Array(256).fill(rgb565(FOCUS_RGB, FOCUS_RGB, FOCUS_RGB)); p[0] = 0; return p; })(); // число: 256 цветов
    blit(f, im, b.x, b.y, focusPal, 'add');
  }
}

/** Кувшин маны — cVOManaJug::vslot1 0x81a1380: стекло uveg.raw (AMask) в точке; заполнение — кадр 10 − n спрайта
 *  сферы (своей палитры нет — палитра экрана) в (x + 1, y + 0x12 − n) + смещение кадра. */
function paintManaJug(f: Frame, res: Resources, i: number, level: number): void {
  const x = MANA_JUG.x + MANA_JUG.step * i, y = MANA_JUG.y;
  const glass = res.image(MANA_JUG.glass);
  blit(f, glass, x, y, glass.pal, 'key');
  const s = res.sprite(MANA_SPRITES[i]), fr = s.sprite.frames[JUG_TOP_FRAME - level];
  if (!fr) return;
  const pal = s.pal[0] ?? res.image(SCREEN_PALETTE).pal;
  blit(f, fr, x + 1 + fr.x, y + JUG_BOTTOM - level + fr.y, pal, 'key');
}

export function paintRealm(f: Frame, res: Resources, v: RealmView): void {
  // верхняя полоса
  const top = res.image(REALM_TOPBAR);
  blit(f, top, 0, 0, top.pal, 'copy');
  paintImageButton(f, res, PAUSE_BUTTON, v.paused || v.pressed === PAUSE_BUTTON.id, v.focus === PAUSE_BUTTON.id);
  const track = res.image(SLIDER.img), knob = res.image(SLIDER.knob);
  blit(f, track, SLIDER.x, SLIDER.y, track.pal, 'key');
  blit(f, knob, knobX(res, v.scale), SLIDER.y, knob.pal, 'key');
  const font = res.font(REALM_FONT);
  putText(f, font, v.date, DATE_AT.x, DATE_AT.y);
  v.jugs.forEach((n, i) => paintManaJug(f, res, i, n));
  putText(f, font, String(v.jewels), JEWEL_AT.x, JEWEL_AT.y);
  for (const b of REALM_BUTTONS) paintImageButton(f, res, b, v.pressed === b.id, v.focus === b.id);
  // карта
  const o = mapOrigin(res), m = realmMap(res, v);
  f.px.set(m.map.px.subarray(0, Math.min(m.map.px.length, (f.height - o.y) * f.width)), o.y * f.width);
  v.provinces.forEach((p, i) => {
    if (!p.highlight) return;
    const [r, g, b] = realmPulseRgb(p.highlight, v.pulseUs ?? 0); // FUN_081f8ff0: запись i + 1 палитры Realm в этом кадре (565 — как кэш PutBitmapAdd_I)
    paintHighlight(f, m.mask, i, rgb565(r, g, b), o.x, o.y);
  });
  // отряды — FUN_0812cc80: выделение (+0x4d), кадр 0 спрайта отряда (PutAnimBitmap_I) в точке − привязка, значки состава
  const us = res.sprite(UNIT_SPRITE);
  for (const u of v.units) {
    const x = o.x + u.x - UNIT_HOTSPOT.x, y = o.y + u.y - UNIT_HOTSPOT.y;
    if (u.selected) { const im = res.image(UNIT_SELECT.img); blit(f, im, o.x + u.x - UNIT_SELECT.x, o.y + u.y - UNIT_SELECT.y, im.pal, 'key'); }
    const fr = us.sprite.frames[0];
    blit(f, fr, x + fr.x, y + fr.y, us.pal[u.tribe] ?? us.pal[0], 'key');
    for (const k of u.marks ?? []) { const im = res.image(UNIT_MARKS[k].img); blit(f, im, x, y, im.pal, 'key'); }
  }
  for (const d of MAP_FRAME) { const im = res.image(d.img); blit(f, im, d.x, d.y, im.pal, 'key'); }
  // нижняя полоса
  const bottom = res.image(REALM_BOTTOM);
  blit(f, bottom, 0, f.height - bottom.height, bottom.pal, 'copy');
  v.bar?.(f);
}

/** Курсор Realm: move.spn, кадр по cSprClick (как стрелка меню). */
export function paintRealmPointer(f: Frame, res: Resources, x: number, y: number, frame = 0): void {
  const s = res.sprite(REALM_POINTER), fr = s.sprite.frames[frame] ?? s.sprite.frames[0];
  blit(f, fr, x + fr.x, y + fr.y, s.pal[0], 'key');
}

/**
 * Шкала времени (этап 82, замечание 51): ввод — только у бегунка cVODragBox (FUN_081ae4d0: рамка хода (0, 0, ширина дорожки,
 * высота дорожки), бегунок — картинка sliderhez.raw). cVODragBox::Process 0x82cf780: левая нажата в бегунке (IsInFocus) — взят,
 * точка взятия = указатель − бегунок (+0x8a); движение взятого — место = указатель − точка взятия, Bound (0 … ход), GetXX =
 * место·0xffff/ход & 0xffff, сообщение ползунку на каждое движение; отпущена — не взят. cVOSlider::Notify 0x82cea60
 * (горизонтальный — старшее слово): значение = 1 + XX·(100 − 1 − (1 − 1))/0xffff; изменилось — cVOTime::Notify (мс/сутки =
 * 1000/значение); бегунок встаёт по значению (+0x90 = 1, knobX). Щелчок по дорожке (cVOSlider::vslot2 0x82ceee0 — только
 * сообщение 0x40) — ничего 📖.
 */
export function realmSliderTravel(res: Resources): number {
  return res.image(SLIDER.img).width - res.image(SLIDER.knob).width;
}

/** Бегунок под точкой (IsInFocus): точка взятия по x (указатель − левый край бегунка) или null — не в бегунке. */
export function realmKnobAt(res: Resources, scale: number, x: number, y: number): number | null {
  const knob = res.image(SLIDER.knob), kx = knobX(res, scale);
  return x >= kx && x < kx + knob.width && y >= SLIDER.y && y < SLIDER.y + knob.height ? x - kx : null;
}

/** Значение взятого бегунка при указателе в x: Bound → GetXX → cVOSlider::Notify (y не важен: рамка хода по высоте = бегунку). */
export function realmSliderDragTo(res: Resources, grab: number, x: number): number {
  const travel = realmSliderTravel(res);
  const pos = Math.min(travel, Math.max(0, x - grab - SLIDER.x)); // Bound
  const xx = travel === 0 ? 0 : Math.trunc((pos * 0xffff) / travel) & 0xffff; // число: GetXX — шкала 0…0xffff
  return SLIDER.min + Math.trunc((xx * (SLIDER.max - SLIDER.min)) / 0xffff); // число: cVOSlider::Notify — та же шкала
}
