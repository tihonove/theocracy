// Transportation Panel — cTradeVOCore (этап 14, кусок Б). Чистый код. Разбор — stages/14-panels/src/notes/realm-trade.md.
//
// Построитель FUN_08196c70(pos, unit, province) (printf "StartTradeReq::Prov:%x"): боковая часть («Tharm») по отряду —
//   +0x4e (грузоподъёмность, Σ лам) = 0 → режим 0 cTradeVOTharm0 (ablak.raw);
//   иначе province = 0 или unit+0xc = 0 → режим 1 cTradeVOTharm1 (ablak2.raw); иначе → режим 2 cTradeVOTharm2 (ablak1.raw).
// Ядро cTradeVOCore (panel.raw, AMask; MoveToCenter) и его дети в порядке вставки: 4 × c1NumberVO (запас еды в днях),
// Exit (cVOAButton с текстом, сообщение 1), Tharm, cVOSumLine (здоровье), cVOSlider (+ cVODragBox), cTradeVOCore::cClient
// (люди отряда по кастам). Paint ядра 0x82d4ab0: фон, заголовок Trade_Title, «Health» (Trade_Healt), «Food supply» (Trade_Food).
// Время: построитель запирает (FUN_081f93f0), ~cTradeVOCore 0x82d5070 отпирает (FUN_081f9430).
// Числа еды — cTradeVOCore::Process 0x82d48a0 (событие 0x40): «--», пока счётчик отряда 0 (c1NumberVO +0x78 = 1).

import type { GameState, Man } from '../../../core/index.ts';
import { blit, fill, intersect, rgb565, type BlitMode, type Frame, type Rect } from '../../frame.ts';
import type { Resources } from '../../resources.ts';
import { putText, textLength } from '../../text.ts';
import type { Element, Panel, PanelCtx } from '../panel.ts';
import { BIG_BLACK, centered, SMALL_BLACK } from './common.ts';
import { KEY_ESCAPE } from './settings.ts';
import { paintNumber, storedOf, storesFreeOf } from './storage.ts';

declare module '../../../core/command.ts' {
  interface TribeCommands {
    /** Груз отряда: ящик cVOValueBox строки Tharm1 сдвинут на delta (▲ +1 / ▼ −1, Notify 0x80806a0; в пределах ящика);
     *  Process 0x82d67b0 переносит разницу между отрядом и провинцией отряда — исполняет realm (этап 16). */
    caravanCargo: { tribe: number; unit: number; resource: number; delta: number };
    /** Выбросить груз ресурса (cTradeVOTharm1::Notify 0x82d61e0, кнопка 0x6f + i) — исполняет realm (этап 16). */
    caravanDump: { tribe: number; unit: number; resource: number };
    /** Маршрут торговли (~cTradeVOTharm2: флаги +0x28[6] / +0x2e[6] / +0x3c / +0x3d, +0x34 = subject, +0x38 = destination,
     *  команды cUCMDTrade(subject), cUCMDTrade(destination), cUnitCMDLast) — заготовка ❓ имя; исполнит этап 10. */
    caravanTrade: { tribe: number; unit: number; from: number; to: number; loadHere: boolean[]; loadThere: boolean[]; feedHere: boolean; feedThere: boolean };
  }
}

// ---------------------------------------------------------------- ресурсы (FUN_0819b… — cData_Bitmap / cLocaleEntry)
const P = 'data/realm/panel/';
export const TRADE_BG = `${P}panel.raw`; // DAT_08647900
const THARM_BG = [`${P}ablak.raw`, `${P}ablak2.raw`, `${P}ablak1.raw`] as const; // DAT_08647a20, DAT_086479c0, DAT_08647960
const TRACK = `${P}alsoab~1.raw`; // DAT_086478a0 — фактура ползунка и бегунка
const CLIENT_BG = `${P}alsoab~2.raw`; // DAT_08647840 — фон области людей
const EXIT = ['data/panel/gombkia.raw', 'data/panel/gombbea.raw'] as const; // DAT_08647780 / DAT_086477e0
const PINFO = [`${P}gomb1k.raw`, `${P}gomb1b.raw`] as const; // DAT_086476a0 / DAT_08647700
const PINFO2 = [`${P}gombk2.raw`, `${P}gombb2.raw`] as const;
const PRICE1 = [`${P}gombk3.raw`, `${P}gombb3.raw`] as const;
const PRICE2 = [`${P}gombk4.raw`, `${P}gombb4.raw`] as const;
const EAT1 = [`${P}bal_ki.raw`, `${P}bal_be.raw`] as const;
const EAT2 = [`${P}jobb_ki.raw`, `${P}jobb_be.raw`] as const;
const DUMP = [`${P}gomb2k.raw`, `${P}gomb2b.raw`] as const;
const LOAD = [`${P}gomb6k.raw`, `${P}gomb6b.raw`] as const; // переключатели «грузить» и «кормить» — AMask (✅ кадры Tharm2)
const PLUS = ['data/provinfo/plus0.raw', 'data/provinfo/plus1.raw'] as const; // cVOValueBox FUN_08080160 (как storage.ts)
const MINUS = ['data/provinfo/minus0.raw', 'data/provinfo/minus1.raw'] as const;
/** Портрет человека по касте: массив cData_Bitmap DAT_085a9ae0 (шаг 0x4c), 42 касты — cClient::vslot1 0x82d5390. */
export const CLIENT_ICONS: readonly string[] = ['pap4', 'dardas', 'jaguar', 'shadow', 'stone', 'mitemobj', 'ijasz', 'boss', 'epito', 'kem',
  'szazad1', 'szazad2', 'szazad3', 'cortes', 'kezmuves', 'farmer', 'agyus', 'lovas', 'pusketas', 'favago', 'banyasz', 'pap2', 'pap3',
  'pap1', 'polg', 'slave', 'kardos', 'keresztpap', 'lama', 'szazad2', 'kpap', 'kem', 'kereskedo', 'hero/hero7', 'hero/hero1',
  'hero/hero12', 'lovas', 'muskfk', 'kem', 'kem', 'katik', 'kem'].map(n => `data/icon/${n}.raw`);

// ---------------------------------------------------------------- раскладка (FUN_08196c70, Paint 0x82d4ab0 и др.)
/** Размер panel.raw; место — cVObject::MoveToCenter (common.centered). */
export const TRADE_SIZE = { w: 656, h: 509 }; // число: размер data/realm/panel/panel.raw
export const TRADE_AT = centered(TRADE_SIZE.w, TRADE_SIZE.h);
/** Заголовок: PutText(big_black, Trade_Title, (0x145, 0xd), окно (0xe6, 0xc, 0xbf, 0x18), выравнивание 0 — середина). */
const TITLE = { x: 0x145, y: 0xd, clip: { x: 0xe6, y: 0xc, w: 0xbf, h: 0x18 } }; // число: cTradeVOCore::Paint 0x82d4ab0
const HEALTH_LABEL = { x: 0x51, y: 0x3e }; // число: Paint 0x82d4ab0 (Trade_Healt)
const FOOD_LABEL = { x: 0x5f, y: 0x87 }; // число: Paint 0x82d4ab0 (Trade_Food)
/** c1NumberVO 0x44×0x18 в порядке вставки: ламы/кукуруза, ягуары/мясо, люди/кукуруза, люди/мясо (help NVL, NVJ, NVMC, NVMM). */
const FOOD_BOX = { x: 0x73, ys: [0x9c, 0xb8, 0xe9, 0x106], w: 0x44, h: 0x18 }; // число: FUN_08196c70 (rect c1NumberVO)
const NUM_DX = 7, NUM_DY = 4; // число: c1NumberVO::vslot1 0x816c6f0 — PutText(x + w − 7, y + 4, выравнивание 2)
export const TRADE_EXIT = { x: 300, y: 0x1dd, msg: 1 }; // число: cVOAButton (0x12c, 0x1dd), сообщение 1 (cTradeVOCore::Notify 0x82d4a80)
const THARM = { x: 0xf0, y: 0x2f }; // число: FUN_08196c70 (local_15c/158 и т. п.)
const HEALTH = { x: 0x57, y: 0x52, w: 0x2e, h: 3 }; // число: cVOSumLine (0x57, 0x52, 0x2e, 3)
/** Полоса здоровья (cVOSumLine::vslot1 0x8086aa0): три строки Fill_I шириной pct·w/100, цвета байтами (r, g, b). */
const HEALTH_RGB = [[0xe8, 0x87, 0x87], [0xd0, 0x0f, 0x0f], [0x68, 0x07, 0x07]] as const; // число: movb в 0x8086aed…0x8086c7d
const SLIDER = { x: 0x47, y: 0x16f, w: 0x1fd, h: 0xd, view: 0x1fc }; // число: cVOSlider (0x47, 0x16f, 0x1fd, 0xd), видимая ширина +0x2f0 = 0x1fc
const KNOB = { x: 2, y: 2, frame: 2 }; // число: cVODragBox (2, 2, w − 4, h − 4), +0x84 = 2 (ширина рамки cGD::Box)
const BEVEL_RGB = 0x40; // число: cVOSlider +0x2dc…+0x2de и cVODragBox +0x86…+0x88 = 0x40
const CLIENT = { x: 0x48, y: 0x17f, w: 0x1fc, h: 0x56, textDy: 0x43, shadow: 2, tiles: 2 }; // число: cClient (0x48, 0x17f, 0x1fc, 0x56); vslot1 0x82d5390
const CASTES = 0x2a; // число: cClient — 42 счётчика по касте (+0x78[0x2a])
/** Tharm: кнопка Province Info — на 10 пикс. левее имени провинции (Paint Tharm0 0x82d7840), y = 5; имя — y + 8. */
const THARM_NAME = { y: 8, btnY: 5, gap: 10 }; // число: cTradeVOTharm0::Paint 0x82d7840
const ROWS = 6; // число: цикл FUN_08196c70 (i < 6)
const ROW_STEP = 0x1d; // число: FUN_08196c70 (i·0x1d)
/** Tharm1: c1NumberVO (0xab, 0x48 + 29i) 0x31×0x17, ящик FUN_08080160 (0x30, 0x4a + 29i), выбросить (0x12a, 0x4a + 29i). */
const T1 = { num: { x: 0xab, y: 0x48, w: 0x31, h: 0x17 }, box: { x: 0x30, y: 0x4a }, dump: { x: 0x12a, y: 0x4a }, // число: FUN_08196c70 (см. выше)
  sum: [{ x: 0x14, y: 0x117 }, { x: 0x8c, y: 0x117 }], sumW: 0x6c, sumH: 0x16 }; // число: FUN_08196c70, режим 1
/** Tharm2: c1NumberVO (0x30, 0x48 + 29i) 0x30×0x17, «грузить здесь» (0x82, 0x4e + 29i), «там» (0xb2, …), выбросить (0x12a, 0x4a + 29i). */
const T2 = { num: { x: 0x30, y: 0x48, w: 0x30, h: 0x17 }, here: { x: 0x82, y: 0x4e }, there: { x: 0xb2, y: 0x4e }, dump: { x: 0x12a, y: 0x4a }, // число: FUN_08196c70 (см. выше)
  sum: { x: 0x11, y: 0x117 }, price1: { x: 0x78, y: 0x2a }, price2: { x: 0xa8, y: 0x2a }, eat1: { x: 0x11b, y: 0x10d }, eat2: { x: 0x134, y: 0x10c } }; // число: FUN_08196c70, режим 2
const VBOX = { arrows: 0x31, down: 9, numY: 1 }; // число: FUN_08080160 — ▲ (0x31, 0), ▼ (0x31, 9), число (0, 1)
/** Сообщения кнопок (последний аргумент cVOAButton). */
export const TRADE_MSG = { pinfo: 0x2bcc, pinfo2: 0x2bcd, price1: 0x2f5c, price2: 0x2beb, eat1: 0x5674, eat2: 0x56d8, dump: 0x6f, here: 0xde, there: 0x14d, up: 0x2000, down: 0x2001 } as const; // число: FUN_08196c70; ▲/▼ — FUN_08080160

// ---------------------------------------------------------------- поля отряда (cRealmUnit, загрузка 0x812ac60)
/** Индексы RealmUnit.fields по порядку чтения конструктора 0x812ac60 (после списка людей и +0x10 = `id`). */
const F = { subject: 0, lamas: 1, jaguars: 2, men: 3, tribe: 4, capacity: 9, traders: 13 } as const; // число: порядок FLOAD 0x812ac60 (+0x24, +0x1c, +0x18, +0x14, +0x20, …, +0x4e, …, +0xc)
const CARGO_N = 7; // число: груз +0xa4 — 0x1c байт = 7 × u32 (FUN_080b81c0: +4i)
const TAIL_FEED = { here: 2, there: 3 }; // число: хвост 0x812ac60: +0x34, +0x38, +0x3c, +0x3d, +0x3e
const DOING_DEAD = [2, 10]; // число: FUN_082d4570 — не считаются +0x11c = 2 и 10
const PCT = 100; // число: проценты (FUN_08196c70, cVOSumLine::Set)

/** Состояние окна, которое держит оболочка: отряд, режим (тип Tharm выбран при построении — FUN_08196c70), провинция
 *  назначения (аргумент построителя), прокрутка людей, переключатели Tharm2 (cVOAButton — пишутся в отряд деструктором). */
export interface TradeUi extends TradeLive {
  /** Индекс отряда в realm.realmUnits. */
  unit: number;
  mode: 0 | 1 | 2; // число: режимы Tharm 0/1/2 (FUN_08196c70)
  /** Провинция назначения (аргумент построителя; −1 — нет). */
  province: number;
  /** CORNSTRENGTH / MEATSTRENGTH (selap.txt) — дни корма. */
  strength: { CORNSTRENGTH: number; MEATSTRENGTH: number };
  /** Прокрутка области людей (cClient +0x74 = значение ползунка +0x84; сообщение 0x2a — cClient::Notify 0x82d6000) — пикс. */
  scroll: number;
  /** Этап 80, замечание 50: x бегунка cVODragBox от левой границы хода (+0x28 − 2); бегунок за значением не ходит (+0x90 = 0). */
  thumb: number;
  /** Бегунок взят (cVODragBox +0x89): точка взятия по x (+0x8a); null — не взят. */
  grab?: number | null;
  loadHere: boolean[]; loadThere: boolean[]; feedHere: boolean; feedThere: boolean;
}
/** Числа окна, которые Process ядра и Tharm пересчитывают каждый кадр (событие 0x40) — из состояния партии. */
export interface TradeLive {
  /** Племя отряда (+0x20). */
  tribe: number;
  /** Subject-провинция отряда (FUN_0812c490 = +0x24; −1 — «on road»). */
  subject: number;
  /** Отряд стоит в городе (+0x10 ≠ 0): ящики Tharm1 доступны (FUN_08080a50 — серые, если 0). */
  inTown: boolean;
  /** Здоровье (cVOSumLine +0x70): Σ текущих HP / Σ максимумов, %. */
  health: number;
  /** Запас еды в днях — 4 c1NumberVO по порядку FOOD_BOX; null — «--». */
  food: (number | null)[];
  /** Люди отряда: каста → число (cClient, по возрастанию касты). */
  clients: { caste: number; count: number }[];
  /** Груз (+0xa4, 7 × u32) и вместимость (+0x4e = FUN_0812cbb0). */
  cargo: number[];
  capacity: number;
}

const u32le = (b: readonly number[], i: number) => ((b[4 * i] ?? 0) | ((b[4 * i + 1] ?? 0) << 8) | ((b[4 * i + 2] ?? 0) << 16) | ((b[4 * i + 3] ?? 0) << 24)) >>> 0; // число: u32 little-endian
const ptr = (v: number) => v - 1; // указатель на провинцию в .tsg — номер + 1, 0 — нет ❓ (✅ кадр unit-click2: 1 → provincename_0)

/** Живой человек отряда (FUN_082d4570): HP > 0 и +0x11c ∉ {2, 10}. Группа: вожак, затем подчинённые — если вожак жив. */
function aliveMen(s: GameState, unit: number): Man[] {
  const u = s.save.game.realm.realmUnits.items[unit];
  if (!u) return [];
  const alive = (m: Man) => m.cur[0] > 0 && !DOING_DEAD.includes(m.doing);
  const out: Man[] = [];
  for (const g of u.men.groups) if (alive(g.leader)) { out.push(g.leader); for (const m of g.members) if (alive(m)) out.push(m); }
  for (const m of u.men.singles) if (alive(m)) out.push(m);
  return out;
}

/** Числа окна по состоянию (cTradeVOCore::Process 0x82d48a0, Tharm Paint/Process). */
export function tradeLive(s: GameState, unit: number, strength: { CORNSTRENGTH: number; MEATSTRENGTH: number }): TradeLive {
  const u = s.save.game.realm.realmUnits.items[unit];
  const f = u?.fields ?? [];
  const cargo = Array.from({ length: CARGO_N }, (_, i) => u32le(u?.unkA4 ?? [], i));
  const men = f[F.men] ?? 0, jag = f[F.jaguars] ?? 0, lam = f[F.lamas] ?? 0;
  // cTradeVOCore::Process 0x82d48a0: груз·STRENGTH / (едоки) — беззнаковое деление
  const days = (n: number, food: number, k: number, eaters: number) => n === 0 ? null : Math.floor((Math.imul(food, k) >>> 0) / (eaters >>> 0));
  const food = [
    days(lam, cargo[0], strength.CORNSTRENGTH, men + lam),
    days(jag, cargo[1], strength.MEATSTRENGTH, men + jag),
    days(men, cargo[0], strength.CORNSTRENGTH, lam + men),
    days(men, cargo[1], strength.MEATSTRENGTH, jag + men),
  ];
  const ms = aliveMen(s, unit);
  let hp = 0, max = 0;
  const count = new Array<number>(CASTES).fill(0);
  for (const m of ms) { hp += m.cur[0]; max += m.max[0]; count[m.casteField] = (count[m.casteField] ?? 0) + 1; }
  if (max === 0) max = hp + 1; // FUN_082d5020 «W!!!:MAXHEALTH==0»
  return {
    tribe: f[F.tribe] ?? 0, subject: ptr(f[F.subject] ?? 0), inTown: !!u?.id,
    health: Math.floor((hp * PCT) / max) & 0xff, // число: (byte) — cVOSumLine::Set
    food, clients: count.flatMap((n, caste) => n ? [{ caste, count: n }] : []), cargo, capacity: f[F.capacity] ?? 0,
  };
}

/** Состояние окна при открытии (FUN_08196c70 + первый Process). strength — CORNSTRENGTH / MEATSTRENGTH (selap.txt). */
export function tradeUiOf(s: GameState, unit: number, strength: { CORNSTRENGTH: number; MEATSTRENGTH: number }, province = -1): TradeUi {
  const u = s.save.game.realm.realmUnits.items[unit];
  const f = u?.fields ?? [];
  const cap = f[F.capacity] ?? 0, traders = f[F.traders] ?? 0;
  const mode = cap === 0 ? 0 : province < 0 || traders === 0 ? 1 : 2; // число: режимы Tharm 0/1/2 (FUN_08196c70: FUN_0812cbb0, FUN_0812db50 = +0xc)
  const t = u?.tail ?? [];
  return {
    ...tradeLive(s, unit, strength), unit, mode, province, strength, scroll: 0, thumb: 0, grab: null, // FUN_08196c70: значение 0, бегунок у левого края
    loadHere: (u?.unk28 ?? []).map(Boolean), loadThere: (u?.unk2e ?? []).map(Boolean),
    feedHere: !!t[TAIL_FEED.here], feedThere: !!t[TAIL_FEED.there],
  };
}

/** c2NumberVO Tharm1/Tharm2 (Process 0x82d67b0 / 0x82d7400): Sum1 = (FUN_0812cbb0 − FUN_080b8150, FUN_0812cbb0) — занято /
 *  вместимость (предел склада +0xc4 = +0x4e); Sum2 (Tharm1) = (Σ запаса 0…5, Σ запаса + FUN_081d4510(prov, 1)) — склады
 *  провинции: запас / (запас + свободно). */
export function tradeSums(s: GameState, l: TradeLive): { unit: [number, number]; province: [number, number] } {
  let used = 0, stored = 0;
  for (let i = 0; i < ROWS; i++) { used += l.cargo[i]; stored += storedOf(s, l.subject, i); }
  return { unit: [Math.min(used, l.capacity), l.capacity], province: [stored, stored + storesFreeOf(s, l.subject)] };
}

// ---------------------------------------------------------------- libmvos: cGD::Box / Tile / FrameAlpha
/** Линия FrameAlpha с отсечением (cGD::FrameAlpha 0x86940): длина режется по clip, причём дошедшая до правого/нижнего края
 *  clip — на 1 короче (iVar9 = край − (начало + 1)). */
function line(f: Frame, x: number, y: number, len: number, vertical: boolean, c: number, mode: BlitMode, clip: Rect): void {
  const [p, q, c0, cl, d0, dl] = vertical ? [y, x, clip.y, clip.h, clip.x, clip.w] : [x, y, clip.x, clip.w, clip.y, clip.h];
  if (!(c0 < len + p && p < c0 + cl && d0 <= q && q < d0 + dl)) return;
  let s = p, n = len;
  if (s < c0) { n -= c0 - s; s = c0; }
  if (c0 + cl <= n + s) n = c0 + cl - (s + 1);
  if (n <= 0) return;
  fill(f, c, vertical ? { x: q, y: s, w: 1, h: n } : { x: s, y: q, w: n, h: 1 }, mode);
}
/** cGD::FrameAlpha(rect, n, цвет, inv, clip): n колец; обычная — верх/лево Add, низ/право Sub; inv — наоборот. */
export function frameAlpha(f: Frame, r: Rect, n: number, rgb: number, inv: boolean, clip: Rect): void {
  const c = rgb565(rgb, rgb, rgb), lt: BlitMode = inv ? 'sub' : 'add', rb: BlitMode = inv ? 'add' : 'sub';
  for (let i = 0; i < n; i++) {
    line(f, r.x + i, r.y + i, r.w - 2 * i, false, c, lt, clip); // число: кольцо i: длина − 2i (cGD::FrameAlpha 0x86940)
    line(f, r.x + i, r.y + i, r.h - 2 * i, true, c, lt, clip); // число: кольцо i: длина − 2i (cGD::FrameAlpha 0x86940)
    line(f, r.x + i, r.y + r.h - 1 - i, r.w - 2 * i, false, c, rb, clip); // число: кольцо i: длина − 2i (cGD::FrameAlpha 0x86940)
    line(f, r.x + r.w - 1 - i, r.y + i, r.h - 2 * i, true, c, rb, clip); // число: кольцо i: длина − 2i (cGD::FrameAlpha 0x86940)
  }
}
/** cGD::Box 0x86740: Tile (PutBitmap_I картинкой с угла rect, отсечение rect ∩ clip) + FrameAlpha. */
function box(f: Frame, res: Resources, img: string, r: Rect, n: number, clip: Rect): void {
  const i = res.image(img), cl = intersect(r, clip);
  for (let y = r.y; y < r.y + r.h; y += i.height) for (let x = r.x; x < r.x + r.w; x += i.width) blit(f, i, x, y, i.pal, 'copy', cl);
  frameAlpha(f, r, n, BEVEL_RGB, false, clip);
}

// ---------------------------------------------------------------- элементы
const at = (o: { x: number; y: number }, r: Rect): Rect => ({ x: o.x + r.x, y: o.y + r.y, w: r.w, h: r.h });
/** c1NumberVO::vslot1: «%d» или «--» (флаг +0x78) — small_black, вправо к x + w − 7, y + 4. */
function number1(r: Rect, v: (c: PanelCtx) => number | null): Element {
  return { kind: 'custom', files: () => [SMALL_BLACK], paint: (f, c, o) => {
    const font = c.res.font(SMALL_BLACK), n = v(c), s = n === null ? '--' : String(n), a = at(o, r);
    putText(f, font, s, a.x + a.w - NUM_DX - textLength(font, s), a.y + NUM_DY, a);
  } };
}
/** c2NumberVO::vslot1: «%d/%d» — small_black, середина в x + w/2, y + 4. */
function number2(r: Rect, v: () => [number, number] | null): Element {
  return { kind: 'custom', files: () => [SMALL_BLACK], paint: (f, c, o) => {
    const p = v();
    if (!p) return; // нет отряда / провинции в состоянии — нечего рисовать (числа Sum1/Sum2 — tradeSums, ✅ кадры trade-c0)
    const font = c.res.font(SMALL_BLACK), s = `${p[0]}/${p[1]}`, a = at(o, r);
    putText(f, font, s, a.x + (a.w >> 1) - Math.floor(textLength(font, s) / 2), a.y + NUM_DY, a); // число: середина: w/2, длина/2 (c2NumberVO::vslot1, PutText выравнивание 0)
  } };
}
const provName = (c: PanelCtx, p: number): string => p < 0 ? 'on road' : c.res.str(`provincename_${p}`); // литерал Paint Tharm 0x82d7840

/** Имя subject-провинции по центру Tharm (y + 8); кнопка 0x2bcc — в 10 пикс. левее имени (Paint Tharm0/1/2 двигает её). */
function tharmName(c: PanelCtx, u: TradeUi, bg: string): { els: Element[]; nameX: number; len: number } {
  const name = provName(c, u.subject), len = textLength(c.res.font(SMALL_BLACK), name);
  const nameX = (c.res.image(bg).width >> 1) - (len >> 1);
  const btnX = nameX - (c.res.image(PINFO[0]).width + THARM_NAME.gap);
  return { nameX, len, els: [
    { kind: 'text', x: THARM.x + nameX, y: THARM.y + THARM_NAME.y, font: SMALL_BLACK, text: () => name },
    { kind: 'button', id: 'trade-pinfo', x: THARM.x + btnX, y: THARM.y + THARM_NAME.btnY, img: PINFO[0], pressedImg: PINFO[1], msg: TRADE_MSG.pinfo, ui: 'trade-pinfo',
      disabled: () => u.subject < 0 }, // FUN_0812c490(unit) = 0 → CreateDPal, +0x135 = 1
  ] };
}

/** Боковая часть по режиму (дети Tharm в порядке вставки FUN_08196c70). Координаты — от панели. u — с живыми числами. */
function tharm(c0: PanelCtx, u: TradeUi): Element[] {
  const bg = THARM_BG[u.mode], X = THARM.x, Y = THARM.y, nm = tharmName(c0, u, bg);
  const out: Element[] = [{ kind: 'image', x: X, y: Y, img: bg, mode: 'key' }, ...nm.els];
  const tribe = (c: PanelCtx) => c.tribe;
  const sums = tradeSums(c0.state, u);
  if (u.mode === 1) {
    out.push(number2({ x: X + T1.sum[0].x, y: Y + T1.sum[0].y, w: T1.sumW, h: T1.sumH }, () => sums.unit)); // TradeTharm1Sum1: Process 0x82d67b0 (+0x1e0/+0x1e4)
    out.push(number2({ x: X + T1.sum[1].x, y: Y + T1.sum[1].y, w: T1.sumW, h: T1.sumH }, () => sums.province)); // TradeTharm1Sum2: (+0x25c/+0x260)
    const grey = () => !u.inTown; // FUN_08080a50: отряд на дороге (+0x10 = 0) — стрелки ящиков серые
    for (let i = 0; i < ROWS; i++) {
      const dy = ROW_STEP * i;
      out.push(number1({ x: X + T1.num.x, y: Y + T1.num.y + dy, w: T1.num.w, h: T1.num.h }, c => storedOf(c.state, u.subject, i))); // Process 0x82d67b0: FUN_081d45c0(prov, i, 1)
      const bx = X + T1.box.x, by = Y + T1.box.y + dy;
      // ящик cVOValueBox: ▲ / ▼ (Notify 0x80806a0: v ± 1 в пределах) — перенос делает Process (caravanCargo, исполнитель realm)
      out.push({ kind: 'button', id: `trade-up-${i}`, x: bx + VBOX.arrows, y: by, img: PLUS[0], pressedImg: PLUS[1], msg: TRADE_MSG.up, disabled: grey, box: `trade-${i}`, // этап 38: разгон зажатой стрелки — шаг n (vslot2)
        command: (c, n = 1) => ({ type: 'caravanCargo', tribe: tribe(c), unit: u.unit, resource: i, delta: n }) });
      out.push({ kind: 'button', id: `trade-down-${i}`, x: bx + VBOX.arrows, y: by + VBOX.down, img: MINUS[0], pressedImg: MINUS[1], msg: TRADE_MSG.down, disabled: grey, box: `trade-${i}`,
        command: (c, n = 1) => ({ type: 'caravanCargo', tribe: tribe(c), unit: u.unit, resource: i, delta: -n }) });
      out.push({ kind: 'custom', paint: (f, c, o) => paintNumber(f, c.res, u.cargo[i], o.x + bx, o.y + by + VBOX.numY) }); // значение ящика = груз (Process)
      out.push({ kind: 'button', id: `trade-dump-${i}`, x: X + T1.dump.x, y: Y + T1.dump.y + dy, img: DUMP[0], pressedImg: DUMP[1], msg: TRADE_MSG.dump + i,
        command: c => ({ type: 'caravanDump', tribe: tribe(c), unit: u.unit, resource: i }) });
    }
  } else if (u.mode === 2) { // число: режим 2 (cTradeVOTharm2)
    out.push(number2({ x: X + T2.sum.x, y: Y + T2.sum.y, w: T1.sumW, h: T1.sumH }, () => sums.unit)); // TradeTharm2Sum1: Process 0x82d7400 (+0x1e0/+0x1e4)
    const noSubject = () => u.subject < 0, noDest = () => u.province < 0;
    // Paint Tharm2: кнопка 0x2bcd — справа от имени: (w/2 + len/2 + 10, 5)
    out.push({ kind: 'button', id: 'trade-pinfo2', x: X + (c0.res.image(bg).width >> 1) + (nm.len >> 1) + THARM_NAME.gap, y: Y + THARM_NAME.btnY,
      img: PINFO2[0], pressedImg: PINFO2[1], msg: TRADE_MSG.pinfo2, ui: 'trade-pinfo2', disabled: noDest });
    out.push({ kind: 'button', id: 'trade-price1', x: X + T2.price1.x, y: Y + T2.price1.y, img: PRICE1[0], pressedImg: PRICE1[1], msg: TRADE_MSG.price1, ui: 'trade-price1', disabled: noSubject });
    out.push({ kind: 'button', id: 'trade-price2', x: X + T2.price2.x, y: Y + T2.price2.y, img: PRICE2[0], pressedImg: PRICE2[1], msg: TRADE_MSG.price2, ui: 'trade-price2', disabled: noDest });
    out.push({ kind: 'button', id: 'trade-eat1', x: X + T2.eat1.x, y: Y + T2.eat1.y, img: EAT1[0], pressedImg: EAT1[1], msg: TRADE_MSG.eat1, toggle: true, mode: 'key', ui: 'trade-click', disabled: noSubject });
    out.push({ kind: 'button', id: 'trade-eat2', x: X + T2.eat2.x, y: Y + T2.eat2.y, img: EAT2[0], pressedImg: EAT2[1], msg: TRADE_MSG.eat2, toggle: true, mode: 'key', ui: 'trade-click', disabled: noDest });
    for (let i = 0; i < ROWS; i++) {
      const dy = ROW_STEP * i;
      out.push(number1({ x: X + T2.num.x, y: Y + T2.num.y + dy, w: T2.num.w, h: T2.num.h }, () => u.cargo[i])); // Process 0x82d7400: FUN_080b81c0(груз, i)
      out.push({ kind: 'button', id: `trade-here-${i}`, x: X + T2.here.x, y: Y + T2.here.y + dy, img: LOAD[0], pressedImg: LOAD[1], msg: TRADE_MSG.here + i, toggle: true, mode: 'key', ui: 'trade-click' });
      out.push({ kind: 'button', id: `trade-there-${i}`, x: X + T2.there.x, y: Y + T2.there.y + dy, img: LOAD[0], pressedImg: LOAD[1], msg: TRADE_MSG.there + i, toggle: true, mode: 'key', ui: 'trade-click' });
      // «выбросить» в Tharm2 есть (FUN_08196c70), но cTradeVOTharm2::Notify 0x82d6cd0 сообщение 0x6f + i не обрабатывает — ничего
      out.push({ kind: 'button', id: `trade-dump-${i}`, x: X + T2.dump.x, y: Y + T2.dump.y + dy, img: DUMP[0], pressedImg: DUMP[1], msg: TRADE_MSG.dump + i });
    }
  }
  return out;
}

/** Нажатые переключатели Tharm2 (cVOAButton::Press по флагам отряда — FUN_08196c70). */
export function tradePressed(u: TradeUi): string[] {
  if (u.mode !== 2) return []; // число: режим 2 (cTradeVOTharm2)
  const out: string[] = [];
  if (u.feedHere) out.push('trade-eat1');
  if (u.feedThere) out.push('trade-eat2');
  for (let i = 0; i < ROWS; i++) { if (u.loadHere[i]) out.push(`trade-here-${i}`); if (u.loadThere[i]) out.push(`trade-there-${i}`); }
  return out;
}

/** Нажата кнопка окна → новое состояние (null — не её кнопка). */
export function tradeClick(u: TradeUi, id: string): TradeUi | null {
  const m = /^trade-(here|there)-(\d)$/.exec(id);
  if (m) { const k = m[1] === 'here' ? 'loadHere' : 'loadThere', a = [...u[k]]; a[Number(m[2])] = !a[Number(m[2])]; return { ...u, [k]: a }; }
  if (id === 'trade-eat1') return { ...u, feedHere: !u.feedHere };
  if (id === 'trade-eat2') return { ...u, feedThere: !u.feedThere };
  return null;
}

/** Команда при закрытии (~cTradeVOTharm2 0x82d6..: только режим 2 и есть subject) — маршрут торговли; иначе null. */
export function tradeCloseCommand(u: TradeUi, tribe: number) {
  if (u.mode !== 2 || u.province < 0 || u.subject < 0) return null; // число: режим 2 (cTradeVOTharm2)
  return { type: 'caravanTrade' as const, tribe, unit: u.unit, from: u.subject, to: u.province, loadHere: [...u.loadHere], loadThere: [...u.loadThere], feedHere: u.feedHere, feedThere: u.feedThere };
}

export function tradePanel(u0: TradeUi): Panel {
  return {
    id: 'trade',
    rect: { ...TRADE_AT, ...TRADE_SIZE },
    source: 'cTradeVOCore: FUN_08196c70 (построитель), Paint 0x82d4ab0, Process 0x82d48a0, Notify 0x82d4a80; cTradeVOTharm0/1/2; c1NumberVO 0x816c6f0; cVOSumLine 0x8086aa0; cVOSlider 0x82cef60; cVODragBox 0x82cf9a0; cClient 0x82d5390',
    elements: (c0: PanelCtx) => {
      const u = { ...u0, ...tradeLive(c0.state, u0.unit, u0.strength) }; // Process ядра и Tharm — каждый кадр (событие 0x40)
      const out: Element[] = [{ kind: 'image', x: 0, y: 0, img: TRADE_BG, mode: 'key' }];
      // Paint ядра: заголовок (big_black, середина, окно), «Health», «Food supply»
      out.push({ kind: 'custom', files: () => [BIG_BLACK], paint: (f, c, o) => {
        const font = c.res.font(BIG_BLACK), s = c.res.str('Trade_Title');
        putText(f, font, s, o.x + TITLE.x - Math.floor(textLength(font, s) / 2), o.y + TITLE.y, at(o, TITLE.clip)); // число: длина/2; PutText 0x58b40: выравнивание 0 → x − длина/2
      } });
      out.push({ kind: 'text', ...HEALTH_LABEL, font: SMALL_BLACK, text: c => c.res.str('Trade_Healt') });
      out.push({ kind: 'text', ...FOOD_LABEL, font: SMALL_BLACK, text: c => c.res.str('Trade_Food') });
      // дети в порядке вставки
      FOOD_BOX.ys.forEach((y, i) => out.push(number1({ x: FOOD_BOX.x, y, w: FOOD_BOX.w, h: FOOD_BOX.h }, () => u.food[i] ?? null)));
      out.push({ kind: 'button', id: 'trade-exit', x: TRADE_EXIT.x, y: TRADE_EXIT.y, img: EXIT[0], pressedImg: EXIT[1], msg: TRADE_EXIT.msg, ui: 'trade-exit',
        hotkey: KEY_ESCAPE, // этап 89, замечание 58: +0x308 + 0xbc = 1 (Escape), модификатор +0xc0 = 0 (FUN_08196c70); Return и прочих нет
        label: { font: SMALL_BLACK, text: c => c.res.str('menu_text_exit') }, command: c => tradeCloseCommand(u, c.tribe) });
      out.push(...tharm(c0, u));
      out.push({ kind: 'custom', paint: (f, _c, o) => {
        const w = Math.floor((u.health * HEALTH.w) / PCT);
        HEALTH_RGB.forEach(([r, g, b], k) => fill(f, rgb565(r, g, b), { x: o.x + HEALTH.x, y: o.y + HEALTH.y + k, w, h: 1 }));
      } });
      out.push({ kind: 'custom', files: () => [TRACK], paint: (f, c, o) => paintSlider(f, c, u, o) });
      out.push({ kind: 'custom', files: () => [CLIENT_BG, SMALL_BLACK, CLIENT_ICONS[0], ...u.clients.map(k => CLIENT_ICONS[k.caste])], paint: (f, c, o) => paintClient(f, c, u, o) });
      return out;
    },
  };
}

/** Ползунок: cVOSlider::vslot1 (+0x8d = 0): Box(rect, фактура, 1) + FrameAlpha(rect − 1, 1, inv); бегунок cVODragBox::Paint:
 *  Box(rect, фактура, 2). Ширина бегунка — FUN_08196c70: людей нет → вся (w − 4), иначе (w − 4)·0x1fc / (n·W + 1), не меньше h − 4. */
function paintSlider(f: Frame, c: PanelCtx, u: TradeUi, o: { x: number; y: number }): void {
  const panel = { x: o.x, y: o.y, w: TRADE_SIZE.w, h: TRADE_SIZE.h };
  const r = at(o, SLIDER), clip = intersect(r, panel);
  box(f, c.res, TRACK, r, 1, clip);
  frameAlpha(f, { x: r.x + 1, y: r.y + 1, w: r.w - 2, h: r.h - 2 }, 1, BEVEL_RGB, true, clip); // число: rect − 1 с каждой стороны (cVOSlider::vslot1 0x82cef60)
  const g = sliderGeom(c.res, u.clients.length);
  const k = { x: r.x + KNOB.x + Math.min(g.travel, Math.max(0, u.thumb)), y: r.y + KNOB.y, w: g.kw, h: g.kh }; // этап 80: бегунок в +2 + место
  box(f, c.res, TRACK, k, KNOB.frame, intersect(k, clip));
}

// ---------------------------------------------------------------- этап 80, замечание 50: перетаскивание бегунка
// Ползунок людей (FUN_08196c70): cVOSlider горизонтальный (+0x8c = 0), страница +0x88 = 0x1fc, размер бегунка по диапазону
// (+0x8f = 1), бегунок за значением не ходит (+0x90 = 0), значение +0x84 = 0, звука нет (+0x94 = 0); получатель сообщения
// +0x48 = cClient. Диапазон: при сборке FUN_082cf1b0(0, −1) (бегунок во всю ширину), затем в том же построителе — (0, n·W),
// n = FUN_082d6080 (каст в отряде), W = ширина pap4 (DAT_085a9b00), и та же формула ширины бегунка: (w − 4)·0x1fc / (n·W + 1),
// не меньше h − 4, не больше w − 4 (printf «Slider settings: Client.GetNum:%d SVALUE:%d *:%d»). Ввод — только cVODragBox::Process
// (libmvos 0x97ed0): левая нажата в бегунке (IsInFocus) — взят, точка взятия; движение — место = указатель − точка взятия,
// Bound (в рамке (2, 2, w − 4, h − 4)), GetXX = (x − 2)·0xffff / (ход) & 0xffff (ход 0 — 0), сообщение ползунку; отпущена — не
// взят. cVOSlider::Notify 0x82cea60 (горизонтальный — старшее слово): значение = мин + XX·((макс − мин) − (страница − 1)) / 0xffff
// = XX·(n·W − 0x1fb) / 0xffff; изменилось — cClient::Notify (сообщение 0x2a): +0x74 = значение. Щелчок по дорожке
// (cVOSlider::vslot2 0x82ceee0 — только звук), клавиши, колесо — ничего.
const XX_MAX = 0xffff; // число: GetXX / cVOSlider::Notify — шкала 0…0xffff

/** Геометрия ползунка людей при n кастах: ширина и высота бегунка, ход бегунка, наибольшее значение (FUN_08196c70, Notify). */
function sliderGeom(res: Resources, n: number): { kw: number; kh: number; travel: number; max: number } {
  const kw0 = SLIDER.w - 2 * KNOB.x, kh = SLIDER.h - 2 * KNOB.y, total = n * res.image(CLIENT_ICONS[0]).width; // число: отступ бегунка с двух сторон (cVODragBox w − 4)
  const kw = Math.min(kw0, Math.max(kh, total > 0 ? Math.floor((kw0 * SLIDER.view) / (total + 1)) : kw0));
  return { kw, kh, travel: kw0 - kw, max: Math.max(0, total - (SLIDER.view - 1)) }; // число: (макс − мин) − (страница − 1)
}

/** Геометрия ползунка людей окна (экранные координаты): левый верхний угол рамки хода бегунка (+2, +2), бегунок, ход, наибольшее
 *  значение. Касты — по составу отряда сейчас (как кадр). */
export function tradeSliderGeom(c: PanelCtx, u: TradeUi): { x: number; y: number; kw: number; kh: number; travel: number; max: number } {
  const n = tradeLive(c.state, u.unit, u.strength).clients.length;
  return { x: TRADE_AT.x + SLIDER.x + KNOB.x, y: TRADE_AT.y + SLIDER.y + KNOB.y, ...sliderGeom(c.res, n) };
}

/** Бегунок под точкой (cVODragBox::Process, sInput 4/0: IsInFocus) → точка взятия по x (+0x8a); не в бегунке — null. */
export function tradeThumbAt(c: PanelCtx, u: TradeUi, x: number, y: number): number | null {
  const g = tradeSliderGeom(c, u), kx = g.x + Math.min(g.travel, Math.max(0, u.thumb));
  return x >= kx && x < kx + g.kw && y >= g.y && y < g.y + g.kh ? x - kx : null;
}

/** Движение взятого бегунка (sInput 1 → Bound → GetXX → cVOSlider::Notify → cClient::Notify): место бегунка и прокрутка. */
export function tradeDragTo(c: PanelCtx, u: TradeUi, grab: number, x: number): { scroll: number; thumb: number } {
  const g = tradeSliderGeom(c, u);
  const thumb = Math.min(g.travel, Math.max(0, x - grab - g.x)); // Bound: (2, 2) … (2 + ход, 2)
  const xx = g.travel === 0 ? 0 : Math.trunc((thumb * XX_MAX) / g.travel) & XX_MAX; // GetXX: ширина рамки = ширине бегунка — 0
  return { scroll: Math.trunc((xx * g.max) / XX_MAX), thumb };
}

/** Точка над областью людей (cClient) или над ползунком — граница колеса веб-режима (у оригинала колеса нет). */
export function tradeWheelAt(x: number, y: number): boolean {
  const inR = (r: Rect) => x >= TRADE_AT.x + r.x && x < TRADE_AT.x + r.x + r.w && y >= TRADE_AT.y + r.y && y < TRADE_AT.y + r.y + r.h;
  return inR(SLIDER) || inR(CLIENT);
}

/** Шаг колеса веб-режима в пикс. кадра на один портрет: ширина pap4 (DAT_085a9b00). */
export const tradeItemPx = (res: Resources): number => res.image(CLIENT_ICONS[0]).width;

/** Веб-режим (модификация, stages/80-feedback-17/out/differences.md): колесо — сдвиг на px пикс. в пределах [0, наибольшее
 *  значение]; бегунок — на место, где перетаскивание дало бы это значение (обратное GetXX · Notify, округление). */
export function tradeWheel(c: PanelCtx, u: TradeUi, px: number): { scroll: number; thumb: number } {
  const g = tradeSliderGeom(c, u), scroll = Math.min(g.max, Math.max(0, u.scroll + px));
  return { scroll, thumb: g.max === 0 ? 0 : Math.round((scroll * g.travel) / g.max) };
}

/** cClient::vslot1 0x82d5390: два куска фона alsoab~2 (сдвиг ⌊scroll/2⌋ mod ширина), затем люди по кастам: тень (Sub, +2, +2),
 *  портрет (AMask), число (small_black, x + W/2, y + 0x43). Видны от ⌊scroll/W⌋, не больше ⌊0x1fc/W⌋ + 1. W — ширина pap4. */
function paintClient(f: Frame, c: PanelCtx, u: TradeUi, o: { x: number; y: number }): void {
  const r = at(o, CLIENT), bg = c.res.image(CLIENT_BG), W = c.res.image(CLIENT_ICONS[0]).width;
  for (let i = 0; i < CLIENT.tiles; i++) blit(f, bg, r.x - ((u.scroll >> 1) % bg.width) + i * bg.width, r.y, bg.pal, 'copy', r);
  const first = Math.floor(u.scroll / W), last = Math.min(u.clients.length, Math.floor(SLIDER.view / W) + 1 + first);
  const font = c.res.font(SMALL_BLACK);
  for (let k = first; k < last; k++) {
    const g = u.clients[k], img = c.res.image(CLIENT_ICONS[g.caste]), x = r.x + W * (k - first) - (u.scroll % W);
    blit(f, img, x + CLIENT.shadow, r.y + CLIENT.shadow, img.pal, 'sub', r);
    blit(f, img, x, r.y, img.pal, 'key', r);
    putText(f, font, String(g.count), x + (W >> 1), r.y + CLIENT.textDy, r);
  }
}

export const tradeFiles = (u?: TradeUi): string[] => [TRADE_BG, ...THARM_BG, TRACK, CLIENT_BG, ...EXIT, ...PINFO, ...PINFO2, ...PRICE1, ...PRICE2,
  ...EAT1, ...EAT2, ...DUMP, ...LOAD, ...PLUS, ...MINUS, ...(u ? [CLIENT_ICONS[0], ...u.clients.map(k => CLIENT_ICONS[k.caste])] : new Set(CLIENT_ICONS)), BIG_BLACK, SMALL_BLACK]; // без окна — все портреты (люди отряда меняются)

// ---------------------------------------------------------------- этап 40, кусок Б: подсказки окна (строки +0x50 объектов)
/** Объект окна: прямоугольник (от родителя), ключ строки +0x50 (null — строка родителя), дети — верхний первым. */
export interface TradeHelpNode { id: string; rect: Rect; key: string | null; kids?: TradeHelpNode[] }
const FOOD_HELP = ['NVL_help', 'NVJ_help', 'NVMC_help', 'NVMM_help']; // c1NumberVO(…, текст) по FOOD_BOX: ламы, ягуары, люди/кукуруза, люди/мясо
const VBOX_SIZE = { w: 0x3c, h: 0x14 }; // число: FUN_08080160 — cVOValueBox 0x3c×0x14
const THARM_HELP: Readonly<Record<string, string>> = { // FUN_08196c70: строка +0x50 кнопок Tharm (DAT_0859bf00…bfd8)
  'trade-pinfo': 'Trade_PInfo', 'trade-pinfo2': 'Trade_PInfo2', 'trade-price1': 'Trade_Price1', 'trade-price2': 'Trade_Price2',
  'trade-eat1': 'Trade_Eat1', 'trade-eat2': 'Trade_Eat2', here: 'Trade_Inw', there: 'Trade_Outw', dump: 'Trade_hesw',
};

/**
 * Дерево объектов Transportation Panel со строками (FUN_08196c70): ядро cTradeVOCore (+0x50 Trade_erreq) → 4 c1NumberVO
 * (NV*_help — третий аргумент конструктора пишется в +0x50), Exit (Trade_Exit), Tharm (Trade_Tharm) → кнопка Province Info
 * (Trade_PInfo), режим 1: c2NumberVO Sum1/Sum2 (TradeTharm1Sum1/2), по строкам c1NumberVO TradeTharm1Res<i>, ящик cVOValueBox
 * (Trade_xesw; стрелки — без строки), «выбросить» (Trade_hesw); режим 2: Sum1 (TradeTharm2Sum1), PInfo2, Price1/2, Eat1/2, по
 * строкам c1NumberVO TradeTharm2Res<i>, «здесь» (Trade_Inw), «там» (Trade_Outw), «выбросить» (Trade_hesw); cVOSumLine
 * (HTLE_TradeHealt), cVOSlider (Trade_Slider; бегунок — без строки), cClient (Trade_Client). Координаты — экранные у корня.
 */
export function tradeHelpTree(c: PanelCtx, u0: TradeUi): TradeHelpNode {
  const u = { ...u0, ...tradeLive(c.state, u0.unit, u0.strength) };
  const img = (p: string) => (c.res.has(p) ? c.res.image(p) : { width: 0, height: 0 });
  const btn = (e: Element): TradeHelpNode | null => {
    if (e.kind !== 'button') return null;
    const i = img(e.img), k = /^trade-(here|there|dump)-\d$/.exec(e.id)?.[1] ?? e.id;
    return { id: e.id, rect: { x: e.x - THARM.x, y: e.y - THARM.y, w: i.width, h: i.height }, key: THARM_HELP[k] ?? null };
  };
  const th = tharm(c, u), kids: TradeHelpNode[] = [];
  for (const e of th) { const b = btn(e); if (b && !/^trade-(up|down)-/.test(b.id)) kids.push(b); }
  if (u.mode === 1) {
    T1.sum.forEach((s, k) => kids.push({ id: `sum${k}`, rect: { ...s, w: T1.sumW, h: T1.sumH }, key: `TradeTharm1Sum${k + 1}` }));
    for (let i = 0; i < ROWS; i++) {
      const dy = ROW_STEP * i, box = { x: T1.box.x, y: T1.box.y + dy, ...VBOX_SIZE };
      kids.push({ id: `num${i}`, rect: { ...T1.num, y: T1.num.y + dy }, key: `TradeTharm1Res${i}` });
      kids.push({ id: `box${i}`, rect: box, key: 'Trade_xesw' }); // стрелки ▲▼ — дети ящика без строки
    }
  } else if (u.mode === 2) { // число: режим 2 (cTradeVOTharm2)
    kids.push({ id: 'sum', rect: { ...T2.sum, w: T1.sumW, h: T1.sumH }, key: 'TradeTharm2Sum1' });
    for (let i = 0; i < ROWS; i++) kids.push({ id: `num${i}`, rect: { ...T2.num, y: T2.num.y + ROW_STEP * i }, key: `TradeTharm2Res${i}` });
  }
  const bg = img(THARM_BG[u.mode]), ex = img(EXIT[0]);
  return { id: 'trade', rect: { ...TRADE_AT, ...TRADE_SIZE }, key: 'Trade_erreq', kids: [
    ...FOOD_BOX.ys.map((y, i) => ({ id: `food${i}`, rect: { x: FOOD_BOX.x, y, w: FOOD_BOX.w, h: FOOD_BOX.h }, key: FOOD_HELP[i]! })),
    { id: 'exit', rect: { x: TRADE_EXIT.x, y: TRADE_EXIT.y, w: ex.width, h: ex.height }, key: 'Trade_Exit' },
    { id: 'tharm', rect: { x: THARM.x, y: THARM.y, w: bg.width, h: bg.height }, key: 'Trade_Tharm', kids },
    { id: 'health', rect: HEALTH, key: 'HTLE_TradeHealt' },
    { id: 'slider', rect: { x: SLIDER.x, y: SLIDER.y, w: SLIDER.w, h: SLIDER.h }, key: 'Trade_Slider' },
    { id: 'client', rect: { x: CLIENT.x, y: CLIENT.y, w: CLIENT.w, h: CLIENT.h }, key: 'Trade_Client' },
  ] };
}
