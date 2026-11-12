// Люди (cMan и подклассы по касте): cManList::Load FUN_08147540, фабрика FUN_081bece0.
import { FormatError } from '../../reader.ts';
import { SaveReader } from './sreader.ts';

export interface ManList { groups: { leader: Man; members: Man[] }[]; singles: Man[] }

/** FUN_08147540: u32 n × (человек + u32 m × человек) — отряды; затем u32 k × человек — одиночки. */
export function readManList(s: SaveReader): ManList {
  const n = s.u32();
  s.check(n < 100000, `manList: n ${n}`);
  const groups = [];
  for (let i = 0; i < n; i++) {
    const leader = readMan(s);
    const m = s.u32();
    s.check(m < 100000, `manList: m ${m}`);
    const members = [];
    for (let j = 0; j < m; j++) members.push(readMan(s));
    groups.push({ leader, members });
  }
  const k = s.u32();
  s.check(k < 100000, `manList: k ${k}`);
  const singles = [];
  for (let i = 0; i < k; i++) singles.push(readMan(s));
  return { groups, singles };
}

/** Названия каст (класс по фабрике из таблицы 0x84c9ee0; 9, 11, 12 — фабрик нет). */
export const CASTES: (string | null)[] = [
  'JudasPriest', 'Spearman', 'Jaguar', 'Shadow', 'Stonewarrior', 'MitemObj', 'Archer', 'Governor', 'Builder', null,
  'Comm1', null, null, 'Cortes', 'Kezmuves', 'Farmer', 'Agyus', 'Lovas', 'Musketas', 'Woodc',
  'Miner', 'JudasPriest2', 'JudasPriest3', 'JudasPriest4', 'JudasPriest5', 'Slave', 'Swordsman', 'ChPriest', 'Lama', 'MoJaguar',
  'LamaDriver', 'Spy', 'Trader', 'Swordsman_Hero', 'Spearman_Hero', 'Archer_Hero', 'MainKnight', 'MainMusketeer', 'Vampire', 'BigVampire',
  'Dragonkiller', 'Dog',
];
/** Что читает подкласс после cMan: '' ничего; 'worker' — cWorker 0x80b2ec0 (u16 +0x20c); 'priest' — cWorker(flag 0) + u8 +0x210;
 *  'leader' — cFormationLeader 0x80aeb10 (u8 +0x20c); 'hero' — leader + u8 +0x27c (cHero 0x80b22c0, Comm1); 'mitem' — cMitemObj 0x82420b0. */
const EXTRA: Record<number, string> = {
  0: 'priest', 21: 'priest', 22: 'priest', 23: 'priest', 24: 'priest',
  8: 'worker', 14: 'worker', 15: 'worker', 19: 'worker', 20: 'worker', 25: 'worker', 29: 'worker', 30: 'worker',
  13: 'leader', 36: 'leader', 37: 'leader',
  10: 'hero', 33: 'hero', 34: 'hero', 35: 'hero',
  5: 'mitem',
};

/** Магический предмет FUN_0820dbb0: u8 тип (1..0x32), FUN_081fd100: u8 bool +2, u16 handle. */
export interface MagicItem { type: number; flag: number; handle: number }
function readItem(s: SaveReader): MagicItem {
  const type = s.u8();
  s.check(type >= 1 && type <= 0x32, `магический предмет: тип ${type}`);
  return { type, flag: s.x8(), handle: s.u16() };
}

export interface ManBase {
  unknownFc: number; handle100: number;          // FUN_080aa8a0
  flags189: number[]; bytes18b: Uint8Array;      // FUN_080936e0: u8 bool, u8, 8+8 байт
  index: number;                                 // u16 +0x96 — индекс в cManIndexArray
  unknown1b8: number;
  rects: number[][];                             // 4× FUN_080b7ed0 (4×u32) +0x40..+0x7f ❓ прямоугольники/координаты
  anim: number[];                                // FUN_080b7fc0 +0x80: u32,u16,u8,u8,5×u16,u8,u8 ❓
  fields: number[];                              // u8 +0xb2, u32 +0x1a0, u8 +0xb3, u8 +0xb1, u8 +0xf7, u8 +0x11c
  stats: number[];                               // 7×u16 +0xb4 ❓ характеристики
  items: MagicItem[];                            // u16 n (≤2) × предмет
  more: number[];                                // u16 +0xda, u16 +0xdc, u8 +0xde, u8 +0xdf, u16 handle +0xe9, 4×u16 (+0xeb,+0xed,+0xf8,+0xfa), u8 +0x1bc, u8 +0x1bd
  pairs: number[];                               // 4×(u32,u32) +0x1be
  unknown28: number; bytes1fe: Uint8Array;
  grids?: { w: number; h: number; cells: number[][]; tail: number[] }; // FUN_081903c0 — 4 сетки W×H u16 ❓ локальная карта
}

/** cMan::cMan(stream) 0x8094730 (196 байт без предметов и сеток). */
function readManBase(s: SaveReader): ManBase {
  const unknownFc = s.x8(); const handle100 = s.u16();
  const flags189 = [s.x8(), s.x8()];
  // 16 байт игра читает двумя Read по 8 (+0x18b, +0x194; ✅ уровень 2, трасса живой загрузки, 0x809373f/0x809374b)
  const b18a = s.xbytes(8), b18b = s.xbytes(8); const bytes18b = new Uint8Array([...b18a, ...b18b]);
  const index = s.u16();
  const unknown1b8 = s.x8();
  const rects = [s.x32s(4), s.x32s(4), s.x32s(4), s.x32s(4)];
  const anim = [s.x32(), s.x16(), s.x8(), s.x8(), s.x16(), s.x16(), s.x16(), s.x16(), s.x16(), s.x8(), s.x8()];
  const fields = [s.x8(), s.x32(), s.x8(), s.x8(), s.x8(), s.x8()];
  const stats = [0, 0, 0, 0, 0, 0, 0].map(() => s.x16());
  const ni = s.u16();
  s.check(ni <= 2, `человек: предметов ${ni}`);
  const items = Array.from({ length: ni }, () => readItem(s));
  const more = [s.x16(), s.x16(), s.x8(), s.x8(), s.u16(), s.x16(), s.x16(), s.x16(), s.x16(), s.x8(), s.x8()];
  const pairs = s.x32s(8);
  const unknown28 = s.x32(); const bytes1fe = s.xbytes(8);
  const b: ManBase = { unknownFc, handle100, flags189, bytes18b, index, unknown1b8, rects, anim, fields, stats, items, more, pairs, unknown28, bytes1fe };
  if (s.u8()) {
    const w = s.u32(), h = s.u32();
    s.check(w * h <= 0x10000, `сетка человека ${w}×${h}`);
    const cells: number[][] = []; const tail: number[] = [];
    for (let g = 0; g < 4; g++) { // FUN_08190160: W×H u16 (внешний цикл по W), затем u32
      const c: number[] = []; for (let i = 0; i < w * h; i++) c.push(s.x16());
      cells.push(c); tail.push(s.x32());
    }
    b.grids = { w, h, cells, tail };
  }
  return b;
}

export interface Man { caste: number; cls: string; base: ManBase; extra: number[]; item?: MagicItem }

/** FUN_081bece0: u8 каста (0..0x29), затем конструктор класса касты из потока: cMan + добавка подкласса. */
export function readMan(s: SaveReader): Man {
  const at = s.pos;
  const caste = s.u8();
  const cls = CASTES[caste];
  if (!cls) throw new FormatError(`savestate: неизвестная каста ${caste}`, at);
  const base = readManBase(s);
  const extra: number[] = [];
  let item: MagicItem | undefined;
  switch (EXTRA[caste] ?? '') {
    case 'worker': extra.push(s.u16()); break;
    case 'priest': extra.push(s.x8()); break;
    case 'leader': extra.push(s.x8()); break;
    case 'hero': extra.push(s.x8(), s.x8()); break;
    case 'mitem': extra.push(s.x32()); if (s.u8()) item = readItem(s); break;
  }
  const m: Man = { caste, cls, base, extra };
  if (item) m.item = item;
  return m;
}
