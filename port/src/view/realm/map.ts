// Карта Realm (cMapBitmap, theocracy.real) — пергамент, провинции цветом владельца, города. Чистый код.
//
// Источник — код оригинала (адреса theocracy.real):
//  1. Какой пиксель чьей провинции. Маска data/campaign/realm/realm.raw (800×546, cWorldData_Bitmap 0x81f75d0):
//     пиксель [0] — «город» (255), пиксель [1] — «дорога/граница» (254), остальное — цвет области; вода — свой цвет.
//     Загрузка партии FUN_081fb170 (Realm при загрузке, флаг +0x5b4):
//       FUN_081f5930 — построчный проход от индекса W+1: на каждом пикселе-«городе» самый частый цвет вокруг
//         (8 направлений × расстояния 1..3, без «города», «дороги» и 0xff; ничья — меньший цвет) получает номер
//         провинции по порядку встречи;
//       FUN_081f6ba0 + FUN_081f8900 — дороги: от каждого перекрёстка (cCross/cTown, x, y) по 8 направлениям, где
//         пиксель — «дорога», идём по ней: пиксель заменяется самым частым цветом вокруг, следующий — первый из
//         8 соседей, кто ещё «дорога» (на месте, по ходу дороги);
//       FUN_081f5b30 — оставшиеся «город»/«дорога» тем же правилом, построчно, на месте;
//       FUN_081f70d0 / FUN_081f7f10 — строки в серии (цвет → провинция); строка 0 = строка 1 (цикл с 1).
//     ✅ так собранная карта совпадает с кадрами эталона на всей карте (tests/realm-view.test.ts).
//  2. Цвет. Палитра Realm +0x1428 (FUN_081f9aa0): индекс i+1 — цвет владельца провинции i (таблица племён
//     DAT_085a1fc0, 3 байта на племя, заполняет 0x81d6300-статик), владелец 0xff — чёрный 0,0,0.
//     cProvince::MakeBitmap (FUN_081d4f60): битовая карта провинции, пиксели = i+1.
//  3. Сборка cMapBitmap FUN_081a7720: terkep.raw (PutBitmap_I, без прозрачности) → по провинциям по порядку:
//     битовая карта провинции PutBitmapAlfa_I (vtable +0x20: (экран+источник)>>1, индекс 0 прозрачный), затем
//     её город cTown: data/realm/kisvaros.raw (FUN_08128fb0, у всех городов одна картинка) в (x−13, y−20)
//     (FUN_08128c00: +4/+8 минус точка привязки 13, 20) тоже PutBitmapAlfa_I.
//     Условие рисования провинции: +0x40a30 ≠ 0 или DAT_084c9d8e или cGameInfo+0x50 — в Prophecy эталон рисует все
//     44 (✅ кадры), поэтому рисуем все (❓ какой из флагов включён — assumptions.md).

import { blendAdd, blendAlfa, blit, rgb565, type Frame } from '../frame.ts';
import type { Resources } from '../resources.ts';

export const REALM_MASK = 'data/campaign/realm/realm.raw';
export const REALM_MAP = 'data/campaign/realm/terkep.raw';
export const TOWN_IMAGE = 'data/realm/kisvaros.raw';
/** Точка привязки города (FUN_08128fb0: DAT_085bd108 = 0xd, DAT_085bd10c = 0x14). */
export const TOWN_HOTSPOT = { x: 13, y: 20 }; // число: FUN_08128fb0

/** Цвета племён RGB — DAT_085a1fc0 (статик 0x81d6300, по 3 байта на племя 0..15). */
export const TRIBE_RGB: readonly (readonly [number, number, number])[] = [
  [0x3b, 0x6b, 0xeb], [0x8b, 0x17, 0x9f], [0xd3, 0xa3, 0x00], [0x57, 0xab, 0x17], // число: DAT_085a1fc0 (племена 0..3)
  [0xbb, 0x00, 0x00], [0x6f, 0xaf, 0xa3], [0x4f, 0x4f, 0x4f], [0x97, 0x97, 0x97], // число: DAT_085a1fc0 (племена 4..7)
  [0x00, 0x1f, 0x6f], [0x4b, 0x17, 0x53], [0x5b, 0x3b, 0x00], [0x07, 0x4b, 0x00], // число: DAT_085a1fc0 (племена 8..11)
  [0x00, 0x13, 0x3f], [0x43, 0x00, 0x00], [0x00, 0x3b, 0x3b], [0x3b, 0x3b, 0x3b], // число: DAT_085a1fc0 (племена 12..15)
];
/** Ничья провинция (владелец 0xff): цвет палитры 0,0,0 (FUN_081f9aa0 пропускает её — нули из очистки). */
export const NO_OWNER = 0xff; // число: u8 «нет владельца»

/** Цвет владельца в 565. */
export function ownerColor(owner: number): number {
  const c = TRIBE_RGB[owner];
  return owner === NO_OWNER || !c ? 0 : rgb565(c[0], c[1], c[2]);
}

const NONE = 0xff; // число: «не провинция» в таблице цвет → провинция (+0x70, cWorldData_Bitmap: 0xff)
const RADIUS = 3; // число: расстояния 1..3 в FUN_081f5930/5b30/8900 («while (d < 4)»)

export interface ProvinceMask {
  width: number; height: number;
  /** Номер провинции каждого пикселя карты (0xff — не провинция). */
  prov: Uint8Array;
  /** Пиксели каждой провинции (индексы в карте) — для вывода по порядку провинций. */
  pixels: Uint32Array[];
}

/**
 * Номера провинций по маске — FUN_081fb170 (см. шапку). `crosses` — перекрёстки Realm (x, y) в порядке коллекции
 * (+0x1490): от них трассируются дороги. `count` — сколько провинций.
 */
export function buildProvinceMask(mask: { width: number; height: number; pixels: Uint8Array },
  crosses: readonly { x: number; y: number }[], count: number): ProvinceMask {
  const W = mask.width, buf = Uint8Array.from(mask.pixels);
  const MK = buf[0], RD = buf[1];
  // смещения +0x4c…+0x68 (конструктор cWorldData_Bitmap 0x81f75d0): −W, 1−W, 1, W+1, W, W−1, −1, −W−1
  const OFF = [-W, 1 - W, 1, W + 1, W, W - 1, -1, -W - 1];
  const cnt = new Uint16Array(256); // число: цвета 8 бит
  const best = (i: number): number => {
    cnt.fill(0);
    for (let d = 1; d <= RADIUS; d++) for (const o of OFF) {
      const v = buf[i + d * o];
      if (v !== undefined && v !== MK && v !== NONE && v !== RD) cnt[v]++;
    }
    let b = 0;
    for (let j = 0; j < cnt.length; j++) if (cnt[b] < cnt[j]) b = j;
    return b;
  };
  const table = new Uint8Array(256).fill(NONE); // число: цвета 8 бит
  let k = 0;
  for (let i = W + 1; i < buf.length; i++) if (buf[i] === MK) table[best(i)] = k++;
  for (const c of crosses) {
    const at = c.y * W + c.x;
    for (const o of OFF) {
      let q = at + o;
      if (buf[q] !== RD) continue;
      for (;;) {
        buf[q] = best(q);
        let next = -1;
        for (const o2 of OFF) if (buf[q + o2] === RD) { next = q + o2; break; }
        if (next < 0) break;
        q = next;
      }
    }
  }
  for (let i = W + 1; i < buf.length; i++) if (buf[i] === MK || buf[i] === RD) buf[i] = best(i);
  const prov = new Uint8Array(buf.length);
  for (let i = 0; i < buf.length; i++) prov[i] = table[buf[i]];
  prov.copyWithin(0, W, 2 * W); // число: строка 0 — серии строки 1 (FUN_081f70d0)
  const lists: number[][] = Array.from({ length: count }, () => []);
  for (let i = 0; i < prov.length; i++) if (prov[i] < count) lists[prov[i]].push(i);
  return { width: W, height: mask.height, prov, pixels: lists.map(l => Uint32Array.from(l)) };
}

export interface MapProvince { owner: number; town: { x: number; y: number } | null }

/** cMapBitmap FUN_081a7720: карта 800×546 в 565. */
export function composeMap(res: Resources, mask: ProvinceMask, provs: readonly MapProvince[]): Frame {
  const t = res.image(REALM_MAP), town = res.image(TOWN_IMAGE);
  const f: Frame = { width: t.width, height: t.height, px: new Uint16Array(t.width * t.height) };
  blit(f, t, 0, 0, t.pal, 'copy');
  provs.forEach((p, i) => {
    const c = ownerColor(p.owner);
    const list = mask.pixels[i];
    if (list) for (const j of list) f.px[j] = blendAlfa(f.px[j], c);
    if (p.town) blit(f, town, p.town.x - TOWN_HOTSPOT.x, p.town.y - TOWN_HOTSPOT.y, town.pal, 'alfa');
  });
  return f;
}

/**
 * Подсветка провинции поверх карты — cBigMap::vslot1 0x81a8000 → FUN_081d6140: битовая карта провинции (пиксели i + 1)
 * PutBitmapAdd_I (vtable +0x24) с палитрой Realm (cPaletteFull realm+0x1454 → cPalette realm+0x1428), если состояние провинции
 * FUN_081d6300 ≠ 0. Цвет записи i + 1 к этому кадру ставит FUN_081f8ff0 (каждый кадр цикла Realm, этап 40) — пульс по
 * состоянию (realmPulseRgb), а не цвет владельца. Рисуется в кадр со смещением карты (ox, oy); `color` — 565.
 */
export function paintHighlight(f: Frame, mask: ProvinceMask, index: number, color: number, ox: number, oy: number): void {
  const c = color, list = mask.pixels[index];
  if (!list) return;
  for (const j of list) {
    const x = ox + (j % mask.width), y = oy + Math.floor(j / mask.width);
    if (x < 0 || y < 0 || x >= f.width || y >= f.height) continue;
    const k = y * f.width + x;
    f.px[k] = blendAdd(f.px[k], c);
  }
}

/** Состояние провинции FUN_081d6300: +0x40a31 → 2, иначе +0x40aa8 → 1, иначе +0x40aac (под курсором) → 3, иначе 0. */
export type ProvPalEfx = 0 | 1 | 2 | 3; // число: eProvPalEfx (FUN_081d6300)
const US_PER_S = 1000000; // число: cDayTime::SetBySys — микросекунды секунды (tv_usec)
/** Треугольник пульса: v = (мкс mod период) / шаг [>> 1]; v < mid → mid − v, иначе v + add (байт). FUN_081f8ff0. */
const PULSE = {
  red: { period: 0x51615, step: 0x281, half: true, mid: 0x82, add: 0x7e }, // число: FUN_081f8ff0 — local_19 (состояние 2)
  blue: { period: US_PER_S, step: 0xd05, half: false, mid: 0x96, add: 0x6a }, // число: то же — local_1a (состояние 1)
  gray: { period: 500000, step: 0x30d4, half: false, mid: 0x14, add: -0x14 }, // число: то же — local_1b (состояние 3)
} as const;
const BYTE = 0xff; // число: char
function pulse(us: number, k: typeof PULSE[keyof typeof PULSE]): number {
  let v = Math.trunc((us % k.period) / k.step);
  if (k.half) v >>= 1;
  return (v < k.mid ? k.mid - v : v + k.add) & BYTE;
}
/** Цвет записи i + 1 палитры Realm в кадре (FUN_081f8ff0): 1 — (0, 0, синий), 2 — (красный, 0, 0), 3 — серый (g, g, g);
 *  us — микросекунды системного времени (cDayTime::SetBySys). */
export function realmPulseRgb(state: ProvPalEfx, us: number): [number, number, number] {
  const t = ((us % US_PER_S) + US_PER_S) % US_PER_S;
  if (state === 1) return [0, 0, pulse(t, PULSE.blue)]; // число: состояние 1 (+0x40aa8) — синий
  if (state === 2) return [pulse(t, PULSE.red), 0, 0]; // число: состояние 2 (+0x40a31) — красный
  const g = pulse(t, PULSE.gray);
  return [g, g, g];
}

/** Провинция под точкой карты (x, y от левого верхнего угла карты) или null. */
export function provinceAtMap(mask: ProvinceMask, x: number, y: number): number | null {
  if (x < 0 || y < 0 || x >= mask.width || y >= mask.height) return null;
  const p = mask.prov[y * mask.width + x];
  return p === NONE ? null : p;
}
