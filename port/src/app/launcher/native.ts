// Этап 102, замечание 66: родные картинки игры на лаунчере и странице игры — только на лету из копии игры, которую игрок уже
// принёс (браузер) или отдаёт дев-сервер. Здесь — чистые функции: разобранные картинки .raw (загрузчик этапа 2) → RGBA того же
// смысла, что свои рисунки (art.ts): лист рамки FRAME_SHEET, плитка камня. В canvas и blob их переводит decor.ts; в git и сборку
// отсюда ничего не попадает — только имя файла. Фон главного экрана не подменяется: обложка cover.webp — та же картинка (замечание 69).
import { parseMhwanh, type Mhwanh } from '@loaders/formats/mhwanh.ts';
import { FRAME_SHEET } from './art.ts';

/** Окно настроек Realm — самое большое окно с резной рамкой и чистым камнем. */
export const NATIVE_WINDOW = 'data/realm/panel/options.raw';

export type Pic = Pick<Mhwanh, 'width' | 'height' | 'pixels' | 'palette'>;
export interface Rgba { width: number; height: number; data: Uint8ClampedArray<ArrayBuffer> }

const rgba = (width: number, height: number): Rgba => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }); // число: байт RGBA

function put(out: Rgba, i: number, p: Pic, x: number, y: number, gain: number, alpha: number): void {
  const c = p.pixels[y * p.width + x] * 3, o = i * 4; // число: RGB палитры, RGBA кадра
  const [r, g, b] = [p.palette[c], p.palette[c + 1], p.palette[c + 2]];
  out.data[o] = r * gain; out.data[o + 1] = g * gain; out.data[o + 2] = b * gain;
  out.data[o + 3] = g > 200 && r < 60 && b < 90 ? 0 : alpha; // число: «зелёный» ключ прозрачности углов окна; канал A
}

/** Окно 563×397: чистый камень правее столбцов и куски рамки без плашки заголовка и кнопки — место на картинке. */
const CUT = { w: 563, h: 397, stone: { x: 398, y: 60, w: 120, h: 276 }, top: 92, side: 110, bottom: 104 }; // число: точки картинки options.raw
/** Средняя яркость (Rec. 601) плиты под чернильным текстом — как у своего камня (art.ts stoneSvg): контраст один и тот же. */
export const STONE_LUMA = 152; // число: канал 0…255

export const nativeWindowOk = (p: Pic): boolean => p.width === CUT.w && p.height === CUT.h && p.palette.length > 0;

/** Во сколько раз осветлить камень окна, чтобы средняя яркость стала STONE_LUMA. */
export function stoneGain(p: Pic): number {
  const { x, y, w, h } = CUT.stone;
  let sum = 0;
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) {
    const c = p.pixels[j * p.width + i] * 3; // число: RGB
    sum += 0.299 * p.palette[c] + 0.587 * p.palette[c + 1] + 0.114 * p.palette[c + 2]; // число: веса Rec. 601
  }
  return sum ? STONE_LUMA * w * h / sum : 1;
}

/** Плитка камня: кусок окна, отражённый по обеим осям, — без швов. */
export function stoneTile(p: Pic): Rgba {
  const { x, y, w, h } = CUT.stone, out = rgba(w * 2, h * 2), k = stoneGain(p);
  for (let j = 0; j < h * 2; j++) for (let i = 0; i < w * 2; i++)
    put(out, j * w * 2 + i, p, x + (i < w ? i : 2 * w - 1 - i), y + (j < h ? j : 2 * h - 1 - j), k, 255); // число: непрозрачно
  return out;
}

/** Лист рамки для border-image (FRAME_SHEET): углы окна и по куску резьбы с каждой стороны; внутренняя часть прозрачна. */
export function frameSheet(p: Pic): Rgba {
  const { w: W, h: H, x: SX, y: SY } = FRAME_SHEET, out = rgba(W, H), k = stoneGain(p);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const left = x < SX, right = x >= W - SX, top = y < SY, bottom = y >= H - SY;
    if (!left && !right && !top && !bottom) continue;
    const px = left ? x : right ? p.width - W + x : (top ? CUT.top : CUT.bottom) + x - SX;
    const py = top ? y : bottom ? p.height - H + y : CUT.side + y - SY;
    // расстояние за внутренний край резьбы: рейка 29 (верх 32), в углах — косой срез по голове змея и ступеням
    const dx = Math.min(x, W - 1 - x), dy = Math.min(y, H - 1 - y), corner = (left || right) && (top || bottom);
    const over = Math.min(dx - 29, dy - (top ? 32 : 30), corner ? (dx + dy - (top ? 80 : 104)) / 1.4 : Infinity); // число: точки картинки
    put(out, y * W + x, p, px, py, k, Math.max(0, Math.min(255, 255 - over * 85))); // число: мягкий край в 3 точки
  }
  return out;
}

export interface NativeSet { frame: Rgba; stone: Rgba }

/** Разобранное окно → набор для decor.ts; картинки нет или размеры не те (другая версия игры) — null, остаются свои рисунки. */
export const nativeSet = (window: Pic | null): NativeSet | null =>
  window && nativeWindowOk(window) ? { frame: frameSheet(window), stone: stoneTile(window) } : null;

/** То же из файла копии игры; файла нет или он не разбирается — null. */
export const readNative = (read: (path: string) => Promise<Uint8Array>): Promise<NativeSet | null> =>
  read(NATIVE_WINDOW).then(b => nativeSet(parseMhwanh(b))).catch(() => null);
