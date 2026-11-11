// .map «MP4» — карта провинции (тактический уровень): сетка клеток, объекты, цепочки (стены/дороги ❓).
// Разобрано по коду theocracy.real (📖) и проверено на всех 81 файлах data/.
//
// Заголовок (20 байт):
//   0x00 "MP4\0"   движок принимает «MP<цифра>\0»; ветка для '3' (старый формат, 0x81d7090) и '4'; в данных только MP4
//   0x04 u32 offGrid     = 0x14 (смещение блока сетки)
//   0x08 u32 offExtra    смещение 12-байтового блока ❓ (= offObjects − 12)
//   0x0C u32 offChains   смещение блока цепочек
//   0x10 u32 offObjects  смещение блока объектов
// Сетка (offGrid):
//   u16 width, u16 height     внутренний размер карты в клетках
//   (width+12)·(height+12) клеток по 10 байт, по строкам; рамка 6 клеток со всех сторон
//   клетка: u16 tile (номер тайла/спрайта), u8 terrain (2..11), u8 unknown3 ❓ (0, 255, 30, 225, 120… — похоже на битовую маску),
//           u32 occupancy (во всех файлах 0; движок ставит флаг клетки, если не 0), u8 unknown8 ❓ (0..4), u8 unknown9 ❓ (0..4)
// Extra (offExtra): 12 байт ❓ — во всех файлах нули, кроме байтов 4 и 6 (0/1); движок их не читает (не найдено чтения).
// Объекты (offObjects): u32 count, затем count × 17 байт:
//   u16 type, u8 unknown2 ❓ (всегда 5), i32 x, i32 y, u8 flagB, u8 unknown12 ❓ (всегда 0), u8 flagD, u8 unknown14 ❓ (0), u16 param
//   (движок: type 2/53/54/55 — особые точки (0/2/1/3), x,y → координаты ×3; иначе объект типа type в (x,y);
//    flagB||flagD → флаг 2; param → виртуальный метод объекта (+0xdc) ❓ напр. запас/направление)
// Цепочки (offChains): если первый байт == 4 — цепочек нет (1 байт). Иначе группы записей по 10 байт:
//   голова: u8 flags (бит 0 — есть ещё группа, бит 1 — за головой идёт цепочка), u8 type, u8 unknown2 ❓ (5),
//           i16 x, i16 y, u8 f7, u8 f8, u8 f9 (любой ≠ 0 → флаг 1 объекта)
//   звено:  u8 flags (бит 0 — есть ещё звено), u8 type, u8 unknown2 ❓ (5), i16 x, i16 y, u8 ×3 (не читаются движком, нули)
//   звенья соединяются друг с другом/с головой (0x80a7470) — похоже на стены/частоколы ❓.
// Хвост: u32 = 0 ❓ (последние 4 байта всех файлов; движок не читает).
//
// Родные загрузчики (theocracy.real, символов нет):
//   cMap::SetupMap     0x8077ad0 — cFile::Load; сигнатура; размеры карты (W, H) = (width−1, height) (+0x40044/+0x40048);
//                     массив клеток по 15 байт (+0x40040): [0] terrain, [1] = (occupancy ≠ 0), [2..3] tile, [4..14] нули;
//                     из файла берутся строки 6..6+H−1, в каждой клетки с колонки 6: W штук в чётной строке, W+1 — в нечётной
//                     (шахматная/изометрическая сетка ❓); рамка и лишняя клетка чётных строк движком не читаются
//   cProvince::LoadFull 0x81d6a90 — объекты (offObjects) и цепочки (offChains)
//   путь: «%s%s» = каталог кампании + таблица 0x84ca380 («/map/realm/mapNN.map»), объект провинции 0x40f80 байт (0x81f5f8e)
// Уровень 2: сравнить (а) массив клеток cMap (+0x40040, по 15 байт: terrain и tile) с `cells`; (б) объекты провинции
// (список +0x40b4c и созданные объекты с координатами) с `objects`.

import { ByteReader, FormatError, parseStrict } from '../reader.ts';

export const MAP_BORDER = 6;

export interface MapCell { tile: number; terrain: number; unknown3: number; occupancy: number; unknown8: number; unknown9: number }
export interface MapObject { type: number; unknown2: number; x: number; y: number; flagB: number; unknown12: number; flagD: number; unknown14: number; param: number }
export interface MapChainLink { flags: number; type: number; unknown2: number; x: number; y: number; f7: number; f8: number; f9: number }
export interface MapChain { head: MapChainLink; links: MapChainLink[] }
export interface GameMap {
  version: number;                // 4
  width: number; height: number;  // внутренний размер
  gridWidth: number; gridHeight: number; // с рамкой: width+12, height+12
  cells: MapCell[];               // gridWidth*gridHeight, по строкам
  tiles: Uint16Array; terrain: Uint8Array; // те же поля плоскими массивами
  extra: Uint8Array;              // 12 байт ❓
  objects: MapObject[];
  chains: MapChain[];
  tail: number;                   // u32 в конце ❓ (0)
}

function readLink(r: ByteReader): MapChainLink {
  return { flags: r.u8(), type: r.u8(), unknown2: r.u8(), x: r.i16(), y: r.i16(), f7: r.u8(), f8: r.u8(), f9: r.u8() };
}

export function readMap(r: ByteReader): GameMap {
  r.expectMagic('MP');
  const v = r.u8();
  if (v !== 0x34) throw new FormatError(`версия карты «${String.fromCharCode(v)}», поддержана только MP4`, 2);
  r.zeros(1);
  const offGrid = r.u32(), offExtra = r.u32(), offChains = r.u32(), offObjects = r.u32();
  if (offGrid !== 0x14) throw new FormatError(`offGrid=${offGrid}, ожидалось 20`, 4);

  r.seek(offGrid);
  const width = r.u16(), height = r.u16();
  const gw = width + 2 * MAP_BORDER, gh = height + 2 * MAP_BORDER, n = gw * gh;
  if (offGrid + 4 + n * 10 !== offExtra) throw new FormatError(`сетка ${gw}×${gh}×10 не сходится с offExtra=${offExtra}`, offGrid);
  const cells: MapCell[] = new Array(n);
  const tiles = new Uint16Array(n), terrain = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const c = { tile: r.u16(), terrain: r.u8(), unknown3: r.u8(), occupancy: r.u32(), unknown8: r.u8(), unknown9: r.u8() };
    cells[i] = c; tiles[i] = c.tile; terrain[i] = c.terrain;
  }

  if (offExtra + 12 !== offObjects) throw new FormatError(`offExtra+12 ≠ offObjects (${offExtra}, ${offObjects})`, 8);
  const extra = r.take(12);

  const count = r.u32();
  if (offObjects + 4 + count * 17 !== offChains) throw new FormatError(`объекты: ${count}×17 не сходятся с offChains=${offChains}`, offObjects);
  const objects: MapObject[] = [];
  for (let i = 0; i < count; i++)
    objects.push({ type: r.u16(), unknown2: r.u8(), x: r.i32(), y: r.i32(), flagB: r.u8(), unknown12: r.u8(), flagD: r.u8(), unknown14: r.u8(), param: r.u16() });

  const chains: MapChain[] = [];
  if (r.bytes[r.pos] === 4) r.u8();
  else for (;;) {
    if (r.remaining < 10 + 4) throw new FormatError('цепочки обрываются', r.pos);
    const head = readLink(r);
    if (head.flags & ~3) throw new FormatError(`флаги головы цепочки ${head.flags}`, r.pos - 10);
    const links: MapChainLink[] = [];
    if (head.flags & 2) for (;;) {
      if (r.remaining < 10 + 4) throw new FormatError('звенья обрываются', r.pos);
      const l = readLink(r);
      if (l.flags & ~1) throw new FormatError(`флаги звена ${l.flags}`, r.pos - 10);
      links.push(l);
      if (!(l.flags & 1)) break;
    }
    chains.push({ head, links });
    if (!(head.flags & 1)) break;
  }
  const tail = r.u32();
  r.expectEnd();
  return { version: 4, width, height, gridWidth: gw, gridHeight: gh, cells, tiles, terrain, extra, objects, chains, tail };
}

export function parseMap(bytes: Uint8Array): GameMap { return parseStrict(bytes, readMap, '.map'); }

/** Массив клеток, как его строит cMap::SetupMap (+0x40040): по 15 байт, H строк по W (чётные) / W+1 (нечётные). Для уровня 2. */
export function mapEngineCells(m: GameMap): Uint8Array {
  const W = m.width - 1, H = m.height;
  const out = new Uint8Array((W * H + (H >> 1)) * 15);
  let p = 0;
  for (let row = 0; row < H; row++) {
    const n = W + (row & 1);
    for (let col = 0; col < n; col++) {
      const c = m.cells[(row + MAP_BORDER) * m.gridWidth + col + MAP_BORDER];
      out[p] = c.terrain; out[p + 1] = c.occupancy ? 1 : 0; out[p + 2] = c.tile & 0xff; out[p + 3] = c.tile >> 8;
      p += 15;
    }
  }
  return out;
}
