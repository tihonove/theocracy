// Опорные картинки (уровень 4, критерий 5): ресурс → где он на кадре эталона. Чистый код (годится и для просмотрщика).
// Позиции найдены поиском (stages/2-resources/src/refs/find.ts) и здесь зафиксированы. Сверка — tests/refs.test.ts,
// отчёт — stages/2-resources/out/refs.md. Кадры — PNG эталона в work/2-resources/refs/frames/<frame>.png
// (их копирует stages/2-resources/src/refs/make, хеши — out/manifest-refs.sha256).

import { parseMft } from './formats/mft.ts';
import { parseMhwanh } from './formats/mhwanh.ts';
import { parseSdb, sdbText } from './formats/sdb.ts';
import { parseSprite } from './formats/sprite.ts';
import { frameToRgba, mhwanhToRgba, type Rgba } from './render.ts';
import { compareAt, toScreen565, type Compare } from './screen.ts';
import { textToRgba } from './text.ts';

/** Прямоугольник в координатах ресурса, который не сравнивается (его закрывает другое), с причиной. */
export interface Hole { x: number; y: number; w: number; h: number; why: string }

export interface RefSpec {
  id: string;
  file: string;              // путь ресурса от каталога игры
  format: string;            // формат реестра
  subtype: string;           // подвид (mhwanh 8 бит, SPN, SPR1, шрифт v1…)
  frame: string;             // имя кадра эталона (refs/frames/<frame>.png)
  x: number; y: number;      // куда на кадре попадает левый верх картинки ресурса
  kind: 'image' | 'sprite' | 'text';
  spriteFrame?: number;      // спрайт: номер кадра
  palette?: number | string; // спрайт: номер своей палитры или путь mhwanh, чья палитра берётся
  key?: number;              // картинка: индекс цветового ключа (прозрачный)
  text?: string;             // текст: строка или ключ .sdb (`sdb:<ключ>`)
  textPalette?: number;
  clipRows?: number;         // текст: сколько строк глифа видно (остальное обрезано рамкой кнопки)
  holes?: Hole[];
  /** Сравнивать только пиксели, где у картинки-маски (тот же размер) индекс = `index` (остальное перекрашивает игра). */
  maskBy?: { file: string; index: number; margin?: number; why: string };
  what: string;              // что это на экране
}

export const REF_SDB = 'data/locale/english.sdb';

// Пункты меню: menu.cfg «имя x y» → текст menu_text_<имя> из english.sdb шрифтом menu.mft в (x+4, y−1);
// видны 21 строка из 22 (нижняя строка глифов обрезана рамкой кнопки ✅ — у «p», «y» хвосты срезаны на кадре).
const MENU_ITEMS: [string, number, number][] = [
  ['tutorial', 20, 190], ['scenario', 20, 220], ['single', 20, 250], ['load', 20, 280], ['multi', 20, 350],
  ['help', 20, 420], ['credits', 20, 450], ['intro', 20, 480], ['exit', 20, 550],
];

export const REFS: RefSpec[] = [
  { id: 'menubg', file: 'data/menu/menubg.raw', format: 'mhwanh', subtype: '800×600, 256 цветов', frame: 'menu', x: 0, y: 0, kind: 'image',
    what: 'фон главного меню (поверх — пункты меню и курсор, их пиксели сверяют свои записи)' },
  { id: 'arrow', file: 'data/pointer/arrow.spn', format: 'sprite', subtype: 'SPN, своя палитра', frame: 'menu', x: 0, y: 0, kind: 'sprite',
    spriteFrame: 0, palette: 0, what: 'курсор игры (рука) в 0,0 — мышь не двигали' },
  ...MENU_ITEMS.map(([name, x, y]): RefSpec => ({
    id: `menu-${name}`, file: 'data/fonts/menu.mft', format: 'mft', subtype: 'шрифт v1', frame: 'menu', x: x + 4, y: y - 1, kind: 'text',
    text: `sdb:menu_text_${name}`, clipRows: 21, what: `пункт меню «${name}» (menu.cfg ${x} ${y})`,
  })),
  { id: 'temple', file: 'data/builds/boss-c.spn', format: 'sprite', subtype: 'SPN постройка, палитра игрока 0 из 17', frame: 'province', x: 291, y: 32,
    kind: 'sprite', spriteFrame: 0, palette: 0, what: 'главный храм-пирамида в своей провинции',
    holes: [{ x: 6, y: 230, w: 13, h: 9, why: 'тень воина, стоящего левее храма, ложится на травяной край спрайта (40 пикс.; воин рисуется после храма)' }] },
  { id: 'slave', file: 'data/mananim/slave_stand.spn', format: 'sprite', subtype: 'SPN человек, палитра игрока 0 из 8', frame: 'province', x: 718, y: 269,
    kind: 'sprite', spriteFrame: 153, palette: 0, what: 'раб (стоит) в правой группе у храма, кадр 153' },
  { id: 'bird', file: 'data/8/bird2.sp1', format: 'sprite', subtype: 'SPR1 без своей палитры → палитра экрана (8/pointer.raw)', frame: 'province', x: 734, y: 187,
    kind: 'sprite', spriteFrame: 0, palette: 'data/8/pointer.raw', what: 'птица над провинцией справа (кадр 0)' },
  { id: 'date', file: 'data/fonts/small_black.mft', format: 'mft', subtype: 'шрифт v1', frame: 'province', x: 420, y: 7, kind: 'text',
    text: '1419/07/04', what: 'дата партии на верхней полосе (строка — из состояния игры)' },
  { id: 'cursor-move', file: 'data/pointer/move.spn', format: 'sprite', subtype: 'SPN, своя палитра', frame: 'province', x: 464, y: 537, kind: 'sprite',
    spriteFrame: 0, palette: 0, what: 'курсор провинции («move», не «arrow»: у arrow 16 пикселей другие)' },
  { id: 'bottompanel', file: 'data/panel/fopanel3.raw', format: 'mhwanh', subtype: '804×24', frame: 'province', x: 0, y: 576, kind: 'image',
    what: 'нижняя полоса провинции (4 столбца справа за краем экрана)' },
  { id: 'btn-build', file: 'data/panel/upper/build.raw', format: 'mhwanh', subtype: '23×23', frame: 'province', x: 360, y: 3, kind: 'image',
    what: 'кнопка «Building Panel (B)» на верхней полосе' },
  { id: 'realm-map', file: 'data/campaign/realm/terkep.raw', format: 'mhwanh', subtype: '800×546', frame: 'realm', x: 0, y: 30, kind: 'image',
    maskBy: { file: 'data/campaign/realm/realm.raw', index: 209, margin: 8, why: 'суша (провинции по realm.raw) игра перекрашивает цветом владельца и ставит на ней значки городов, которые заходят на море до 8 пикс., — сверяем море/пергамент (индекс 209 в realm.raw) дальше 8 пикс. от суши' },
    what: 'карта Realm (пергамент)' },
  { id: 'realm-bottom', file: 'data/panel/fopanel3.raw', format: 'mhwanh', subtype: '804×24', frame: 'realm', x: 0, y: 576, kind: 'image',
    what: 'нижняя полоса Realm (та же, что в провинции)' },
  { id: 'realm-dd2', file: 'data/panel/dd2.raw', format: 'mhwanh', subtype: '800×5, ключ 0 (пурпурный)', frame: 'realm', x: 0, y: 571, kind: 'image',
    key: 0, what: 'кромка над нижней полосой' },
  { id: 'realm-corner-tl', file: 'data/panel/f1.raw', format: 'mhwanh', subtype: '31×75, цветовой ключ — индекс 0 (зелёный)', frame: 'realm', x: 0, y: 30, kind: 'image',
    key: 0, what: 'украшение рамки слева вверху' },
  { id: 'realm-corner-bl', file: 'data/panel/d1.raw', format: 'mhwanh', subtype: '32×50, ключ 0', frame: 'realm', x: 0, y: 521, kind: 'image',
    key: 0, what: 'украшение рамки слева внизу' },
  { id: 'realm-corner-br', file: 'data/panel/d2.raw', format: 'mhwanh', subtype: '32×50, ключ 0', frame: 'realm', x: 768, y: 521, kind: 'image',
    key: 0, what: 'украшение рамки справа внизу' },
  { id: 'realm-cursor', file: 'data/pointer/move.spn', format: 'sprite', subtype: 'SPN, своя палитра', frame: 'realm', x: 760, y: 300, kind: 'sprite',
    spriteFrame: 0, palette: 0, what: 'курсор на карте Realm' },
  { id: 'realm-exit', file: 'data/realm/exit.raw', format: 'mhwanh', subtype: '23×23', frame: 'realm', x: 83, y: 3, kind: 'image',
    what: 'кнопка выхода на верхней полосе Realm' },
];

export type FileReader = (path: string) => Uint8Array;

/** Картинка ресурса так, как она легла бы на экран (RGB565, расширено как в кадре эталона); прозрачное — альфа 0. */
export function renderRef(spec: RefSpec, read: FileReader): Rgba {
  let img: Rgba;
  if (spec.kind === 'image') {
    const m = parseMhwanh(read(spec.file));
    img = mhwanhToRgba(m, m.palette, spec.key ?? null);
  } else if (spec.kind === 'sprite') {
    const s = parseSprite(read(spec.file));
    const pal = typeof spec.palette === 'string' ? parseMhwanh(read(spec.palette)).palette : s.palettes[spec.palette ?? 0];
    if (!pal) throw new Error(`${spec.file}: нет палитры ${spec.palette}`);
    img = frameToRgba(s.frames[spec.spriteFrame ?? 0], pal);
  } else {
    const font = parseMft(read(spec.file));
    img = textToRgba(font, refText(spec, read), spec.textPalette ?? 0);
    if (spec.clipRows !== undefined) img.rgba.fill(0, spec.clipRows * img.width * 4);
  }
  img = toScreen565(img);
  if (spec.maskBy) {
    const m = parseMhwanh(read(spec.maskBy.file));
    if (m.width !== img.width || m.height !== img.height) throw new Error(`${spec.maskBy.file}: размер не как у ${spec.file}`);
    const d = spec.maskBy.margin ?? 0, w = m.width, h = m.height;
    // отступ: пиксель сравнивается, только если в квадрате ±margin все пиксели маски = index
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let ok = true;
      for (let yy = Math.max(0, y - d); ok && yy <= Math.min(h - 1, y + d); yy++)
        for (let xx = Math.max(0, x - d); xx <= Math.min(w - 1, x + d); xx++) if (m.pixels[yy * w + xx] !== spec.maskBy.index) { ok = false; break; }
      if (!ok) img.rgba[(y * w + x) * 4 + 3] = 0;
    }
  }
  for (const h of spec.holes ?? []) for (let y = h.y; y < h.y + h.h; y++) for (let x = h.x; x < h.x + h.w; x++)
    if (x >= 0 && y >= 0 && x < img.width && y < img.height) img.rgba[(y * img.width + x) * 4 + 3] = 0;
  return img;
}

export function refText(spec: RefSpec, read: FileReader): string {
  const t = spec.text ?? '';
  if (!t.startsWith('sdb:')) return t;
  const v = sdbText(parseSdb(read(REF_SDB)), t.slice(4));
  if (v === undefined) throw new Error(`${REF_SDB}: нет ключа ${t.slice(4)}`);
  return v;
}

export interface RefResult { spec: RefSpec; img: Rgba; mask: (ix: number, iy: number) => boolean; result: Compare; occluded: number }

/**
 * Сверить все опорные записи одного кадра. Порядок записей в REFS — порядок рисования: пиксели записи, закрытые
 * непрозрачными пикселями более поздних записей того же кадра, не сравниваются (считаются в `occluded`).
 */
export function compareFrame(frame: Rgba, specs: RefSpec[], read: FileReader): RefResult[] {
  const imgs = specs.map(s => renderRef(s, read));
  const cover = new Uint8Array(frame.width * frame.height); // номер+1 последней записи, закрывшей пиксель
  imgs.forEach((img, k) => {
    for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) {
      const fx = specs[k].x + x, fy = specs[k].y + y;
      if (img.rgba[(y * img.width + x) * 4 + 3] && fx >= 0 && fy >= 0 && fx < frame.width && fy < frame.height) cover[fy * frame.width + fx] = k + 1;
    }
  });
  return specs.map((spec, k) => {
    const img = imgs[k];
    let occluded = 0;
    const mask = (ix: number, iy: number) => {
      const fx = spec.x + ix, fy = spec.y + iy;
      if (fx < 0 || fy < 0 || fx >= frame.width || fy >= frame.height) return true;
      return cover[fy * frame.width + fx] === k + 1;
    };
    for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) if (img.rgba[(y * img.width + x) * 4 + 3] && !mask(x, y)) occluded++;
    return { spec, img, mask, result: compareAt(frame, img, spec.x, spec.y, mask), occluded };
  });
}

/** Сколько пикселей кадра закрыто опорными записями и сколько из них совпало (для «кадр собран целиком»). */
export function frameCoverage(frame: Rgba, results: RefResult[]): { covered: number; matched: number; total: number } {
  let covered = 0, matched = 0;
  for (const r of results) { covered += r.result.total; matched += r.result.matched; }
  return { covered, matched, total: frame.width * frame.height };
}
