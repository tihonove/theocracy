// Люди без места при входе в провинцию: FUN_081ca040 (зовёт cProvince::vslot1 0x81c81d0 после AIPlaceWorkers и маны ИИ)
// и «поставить человека» FUN_081cd500 с поиском свободной клетки FUN_08151160 / FUN_08151490 (cRouteSearch).
// Источник — псевдокод theocracy.real (stages/4-balance/out/readable/theocracy.real/cProvince.c, _other/08150000-0815ffff.c)
// и машинный код там, где Ghidra не разобрала таблицу переходов (одиночки: jmp *0x8389274 — случай 0 по адресу 0x81cbaf7
// проверен objdump: тот же код, что у лидеров отрядов). Пометки: ✅ эталон, 📖 код, ❓ предположение.
//
// Что делает оригинал (📖), по племенам 0…10, у каждого — 6 проходов k = 0…5 по кастам:
//   k=0 рабы (0x19); k=1 касты 0, 21…24; k=2 — 1, 6, 10, 26, 33, 34, 35; k=3 — 31, 32, 40; k=4 — 8, 14, 15, 19, 20;
//   k=5 — все прочие. Начальная клетка прохода — «особая клетка» карты (тайл 0x2aa, иначе 0x299; ищется в vslot1),
//   у k=1…4 — сдвинутая по направлению 7, 1, 3, 5 (шаг по клетке людей, не меньше 3 шагов — до свободной клетки).
//   Человек прохода без места (x = y = 0xffff), если причина ≠ 2 («из постройки») и клетка есть: место := клетка,
//   подклетка (cMan+0xf8, младшие 4 бита) по таблице 0x865a360, причина := 3, +0x100 := 0. Затем FUN_081cd500 — каждому
//   человеку прохода: если клетка занята человеком или туда нельзя встать — ближайшая свободная (поиск по клеткам людей,
//   стоимость 1 у диагоналей 7, 5, 3, 1 и 2 у прямых 6, 4, 2, 0, до 45); Man_PlaceOnMap — человек занимает клетку.
//
// Что в порте упрощено (❓, stages/7-economy/out/assumptions.md):
//   - матрица людей (cManDiamond, байт типа + номер человека) не разобрана: кто пишет её байт типа, не найдено (создаётся
//     с типом 2 — FUN_081495c0). Порт берёт тип клетки людей = байт [0] клетки карты под ней (тип земли, 0xb под
//     анимацией карты, флаги 0x40 постройка, 0x80 край мира). ✅ s3-built: двух рабов без места оригинал ставит на
//     (110, 209) и (110, 211) — их место в кадре эталона province-s3-built и в сохранении s6-year (стоят там через год);
//     порт с этой моделью даёт ровно это: особая клетка (112, 210) и всё кольцо 1 вокруг — под статуей (тип 0xb) →
//     начало поиска сдвигается на кольцо 2 (110, 210) (FUN_081508e0) → первые свободные соседи — 7 (СЗ) и 5 (ЮЗ);
//   - люди С местом — командиры отрядов и одиночки — встают по очереди тем же FUN_081cd500 и при занятой клетке ищут
//     свободную (этап 36 ✅ b36-march-reenter); матрица людей в начале пуста — никто не «стоит заранее» (этап 39);
//   - выселение из построек (+0xe9) — у всех людей племени, работников потом возвращают проходы работников (этап 39):
//     FUN_081b78e0 (не раб) и Building_CanTakeWorker (раб: внутрь по квоте носильщиков или носильщиком на путь — FUN_081b7c40,
//     ГСЧ) — шов EconomyModule.takeWorker; подчинённые — FUN_081cdb20 PlaceInferior (строй у командира — BattleOps.formPos,
//     путь FUN_0814fd20 — BattleOps.menReach); в конце — prov.vslot35 командиров-работников и подчинённых командира в постройке.
//     ✅ place-s3-built R 112 из 112, place-s6-year R 98 из 98 (по постройке, по клетке и подклетке), ✅ rndshim этапа 39
//     (work/39-province-enter/a/s3: кадр 0 — все 112 по клетке, носильщики и ГСЧ = эталону). Причина 2 («из постройки»,
//     FUN_081ce810 — у постройки) — этап 35 ✅ b35-tent-own2, этап 37 ✅ place-s3-built R;
//   - проходы k = 1…5 у одиночек — по коду лидеров (таблица переходов проверена только для k = 0).

import type { Building, Man, Province, SaveData } from './save/index.ts';
import type { BattleOps, EnterCells } from './seams.ts';
import { menOf } from './query.ts';

/** Клетки карты провинции, нужные правилам (статические данные карты — шов SimContext.terrain). */
export interface ProvinceTerrain {
  /** Сетка движка: W клеток в чётной строке (W + 1 в нечётной), H строк (cMap::SetupMap). */
  w: number; h: number;
  /** Байт [0] клетки (тип + флаги: 0x40 постройка FUN_081b2c30, 0x80 край мира FUN_08077f70, 0xb анимация карты). */
  flags: Uint8Array;
  /** Номер тайла (u16 [2] & 0xfff). */
  tiles: Uint16Array;
  /** Режимы старта записей анимаций карты mapNN.anim по порядку (1 — случайный кадр: ГСЧ при входе, FUN_0814d600). Этап 26. */
  animStartModes?: readonly number[];
}

const VOID = 0xffff; // число: x = y = 0xffff — места нет (cMan +0xeb/+0xed, short −1)
const SLAVE = 0x19; // число: каста раба (CASTES)
const REASON_FROM_BUILDING = 2, REASON_PLACED = 3; // число: cMan +0xfc — 2 «из постройки», 3 «стоит»
const TILE_SPECIAL = 0x2aa, TILE_SPECIAL_ALT = 0x299; // число: тайлы особой клетки (cProvince::vslot1)
const MAN_X = 3, MAN_ROWS = 6, MAN_ROW_PAIR = 2; // число: клетка карты = 3 клетки людей по x, 2 строки карты = 6 строк людей
const WALK_MIN = 3; // число: FUN_081ca040 — local_3f5 = 3 (шагов до проверки свободы)
const SEARCH_MAX = 0x2d; // число: FUN_08151160 — предел стоимости поиска (param_1[2] < 0x2d)
const DOING_DIE = 2, DOING_GHOST = 10; // число: cMan +0x11c — 2 умирает, 10 призрак (FUN_081cd500: живой — не они)
const F8_LOW = 0xf0; // число: cMan +0xf8 — младшие 4 бита — подклетка
const SUB_SHIFT = 2; // число: подклетка = (b << 2) | a (FUN_081ca040)

/** Направления по клетке людей (DAT_085c1060, ставит _other/08140000 FUN_0814…: строка чётная / нечётная): dx, dy. */
const DIRS: readonly (readonly [number, number])[][] = [ // число: таблица DAT_085c1060 (16 × {dx, dy})
  [[0, -2], [1, -1], [1, 0], [1, 1], [0, 2], [0, 1], [-1, 0], [0, -1]], // число: чётная строка
  [[0, -2], [0, -1], [1, 0], [0, 1], [0, 2], [-1, 1], [-1, 0], [-1, -1]], // число: нечётная строка
];
/** Сосед клетки людей по направлению 0…7 (DAT_085c1060 по чётности строки); в индексах матрицы людей — смещения
 *  prov+0x400bc [−2W−1, −W, 1, W+1, 2W+1, W, −1, −W−1] — одни для обеих чётностей ✅ этап 41 d-wall (память эталона, W = 258). */
export function manStep(x: number, y: number, dir: number): { x: number; y: number } {
  const d = DIRS[y & 1][dir & 7]; // число: & 7 — направление по модулю 8
  return { x: x + d[0], y: y + d[1] };
}
/** Клетка людей → клетка карты: (x/3 + dx, (y/6)·2 + dy), запись [x % 3 + (y % 6)·4] (DAT_0865a420, cProvince.c). */
export const MAN_TO_CELL: readonly (readonly [number, number])[] = [ // число: таблица DAT_0865a420
  [0, 0], [0, 0], [0, 0], [0, 0], [0, 1], [0, 0], [0, 0], [0, 0], [0, 1], [0, 0], [1, 1], [0, 0], // число: DAT_0865a420
  [0, 1], [0, 1], [1, 1], [0, 0], [0, 1], [0, 2], [1, 1], [0, 0], [0, 1], [0, 2], [0, 2], [0, 0], // число: DAT_0865a420
];
/** Подклетка (a, b) по [x % 3 + (y % 6)·4] (DAT_0865a360, статическая инициализация cProvince.c). */
const SUBCELL: readonly (readonly [number, number])[] = [ // число: таблица DAT_0865a360
  [0, 2], [1, 1], [2, 0], [0, 0], [0, 0], [1, 2], [2, 1], [0, 0], [1, 0], [2, 2], [0, 1], [0, 0], // число: DAT_0865a360
  [1, 1], [2, 0], [0, 2], [0, 0], [2, 1], [0, 0], [1, 2], [0, 0], [2, 2], [0, 1], [1, 0], [0, 0], // число: DAT_0865a360
];
const ROW4 = 4; // число: шаг строки таблиц DAT_0865a420/0x865a360 (x % 3 + (y % 6)·4)
/** Младшие 4 бита cMan +0xf8 (подклетка) для клетки людей (x, y): (b << 2) | a по DAT_0865a360 📖. */
export function subcellBits(x: number, y: number): number {
  const s = SUBCELL[(x % 3) + (y % 6) * ROW4]; // число: таблица по (x mod 3, y mod 6)
  return (s[1] << 2) | s[0]; // число: (b << 2) | a
}
/** «Можно встать» по байту [0] клетки (DAT_084c9320, .data): 1 у типов 1, 2, 3, 6…10, иначе 0 (флаги 0x40/0x80 — 0). */
const STANDABLE = new Set([1, 2, 3, 6, 7, 8, 9, 10]); // число: ненулевые записи DAT_084c9320 (tables.gen.ts этапа 6)
const BUILDING_FLAG = 0x40, EDGE_FLAG = 0x80; // число: байт [0] клетки — 0x40 постройка (FUN_081b2c30), 0x80 край мира
const RING_DIRS = [1, 3, 5, 7]; // число: FUN_081508e0 — стороны кольца
const RING_MAX = 0x100; // число: предел колец порта (у оригинала цикл без предела) ❓

/** Проходы k = 1…5: направление шага от особой клетки (k = 0 и 5 — без шага). */
const PASS_DIR = [-1, 7, 1, 3, 5, -1]; // число: FUN_081ca040 switch(k): 1 → 7, 2 → 1, 3 → 3, 4 → 5
/** Касты прохода k (FUN_081ca040, switch по касте +0xb3). */
function inPass(k: number, c: number): boolean {
  switch (k) {
    case 0: return c === SLAVE;
    case 1: return c === 0 || (c > 20 && c < 25); // число: касты 21…24
    case 2: return [1, 6, 10, 26, 33, 34, 35].includes(c); // число: касты прохода 2
    case 3: return (c > 30 && c < 33) || c === 40; // число: касты 31, 32, 40
    case 4: return [8, 14, 15, 19, 20].includes(c); // число: касты прохода 4
    default: return ![0, 1, 2, 3, 4].some(k => inPass(k, c)); // число: проходы 0…4 — остальные касты в проходе 5
  }
}

export interface PlaceResult { placed: number; moved: number; notFound: number; special: { x: number; y: number } | null }

/** Особая клетка (в клетках людей): последняя с тайлом 0x2aa, иначе первая с 0x299 (cProvince::vslot1) 📖. */
export function specialCell(t: ProvinceTerrain): { x: number; y: number } | null {
  let sp: { x: number; y: number } | null = null;
  for (let y = 0; y < t.h; y++) for (let x = 0; x < t.w + (y & 1); x++) {
    const tile = t.tiles[t.w * y + x + (y >> 1)];
    const at = { x: x * MAN_X + (~y & 1), y: y * MAN_X };
    if (tile === TILE_SPECIAL) sp = at;
    else if (!sp && tile === TILE_SPECIAL_ALT) sp = at;
  }
  return sp;
}

/** Что расстановке дают другие модули (step.ts собирает из EconomyModule и BattleOps). Нет — старое поведение порта:
 *  работники с местом работы здесь не выселяются и стоят заранее (до этапа 39). */
export interface EnterHooks {
  /** FUN_081b78e0 / Building_CanTakeWorker (EconomyModule.takeWorker). */
  takeWorker?(b: Building, m: Man, cells: EnterCells): boolean;
  /** cBuilding::vslot7 AddMan (EconomyModule.addMan) — для prov.vslot35 в конце FUN_081ca040. */
  addMan?(b: Building, m: Man): boolean;
  /** GetFormPosOnMap FUN_080a79b0 (BattleOps.formPos). Нет — клетка командира (так у нестроевого 📖). */
  formPos?(m: Man): { x: number; y: number };
  /** Man_PlaceOnMap 0x8095860 до постановки на матрицу (BattleOps.placeOnMap): ветка патруля и Man_GoToWork; возврат —
   *  новое место патрульного. Нет — встаёт как есть (этап 42). */
  placeOnMap?(m: Man, cells: EnterCells): { x: number; y: number } | null;
  /** FUN_0814fd20 (BattleOps.menReach). Нет — путь считается найденным ❓. */
  menReach?(from: { x: number; y: number }, to: { x: number; y: number }, free: (x: number, y: number) => boolean): boolean;
}

/**
 * FUN_081ca040 для провинции `province`: расставить людей (см. шапку). Меняет `save` на месте. `skip` — племена,
 * которых не трогать (при боевом ИИ — 0…7, кроме игрока: их ставит cBattleAI::Init, этап 17). `hooks` — швы других модулей.
 * Порядок (📖 cProvince.c 0x81ca040…0x81cd4c1, этап 39):
 *   1. выселение (+0xe9) всех людей племени из построек: +0xfc = 2, +0x100 = постройка, место (−1, −1), FUN_081b4220;
 *   2. по племенам — 6 проходов по кастам: командиры, затем одиночки, кроме работников с постройкой работы в этой
 *      провинции (cWorker vslot 0xf4/0xf0; постройка работы в другой провинции — снять с работы её prov.vslot61 и ставить как
 *      всех); FUN_081cd500;
 *   3. все племена: подчинённые живых командиров — FUN_081cdb20 PlaceInferior;
 *   4. все племена: работники-не-рабы — FUN_081b78e0 (в постройку), иначе +0xfc = 2 и FUN_081ce810 (у постройки); Man_PlaceOnMap;
 *   5. все племена: рабы с постройкой работы — Building_CanTakeWorker, иначе так же; Man_PlaceOnMap;
 *   6. все племена (и пропущенные): командир-работник вне постройки — prov.vslot35 в постройку работы; подчинённые командира
 *      в постройке — туда же (prov.vslot35).
 * Матрица людей в начале пуста — встают по очереди (Man_PlaceOnMap). Без `hooks.takeWorker` работники — как до этапа 39.
 */
export function placeVoidMen(save: SaveData, province: number, t: ProvinceTerrain, skip?: (tribe: number) => boolean, hooks?: EnterHooks): PlaceResult {
  const p = save.game.realm.provinces.items[province];
  const res: PlaceResult = { placed: 0, moved: 0, notFound: 0, special: specialCell(t) };
  const bld = new Map(p.buildings.map(b => [b.index, b]));
  const full = !!hooks?.takeWorker; // проходы работников (этап 39); нет шва экономики — работники стоят, где были
  const working = (m: Man) => !!m.workBuilding && bld.has(m.workBuilding); // cMan vslot 0xf4 / 0xf0: место работы здесь
  if (full) fireAway(save, province, skip);
  evictFromBuildings(p, full ? () => false : working, skip);
  const later = new Set<Man>();
  if (!full) p.men.forEach((l, tribe) => {
    if (!l || skip?.(tribe)) return;
    for (const g of l.groups) for (const m of g.members) later.add(m);
    for (const m of l.singles) if (working(m)) later.add(m);
  });
  const tools = cellTools(p, t, m => later.has(m) && m.building === 0); // в постройке — не на карте (у оригинала выселен, места нет)
  const { inDiamond, mapByte, mapCellOf, free, step, setSub, search, occupy, alive } = tools;
  const put = (m: Man, f: { x: number; y: number }) => { m.x = f.x; m.y = f.y; setSub(m, f.x, f.y); m.voidPosReason = REASON_PLACED; m.unk100 = 0; };
  const cells: EnterCells = { inMen: inDiamond, free, search };
  /** Man_PlaceOnMap: живому — ветка патруля и Man_GoToWork (шов боя; патрульный может встать в другое место — место, подклетка,
   *  причина 3, +0x100 := 0, как у оригинала); затем живой вне постройки с местом занимает клетку матрицы (prov vslot 0x88). */
  const onMap = (m: Man) => {
    if (!alive(m)) return;
    const f = hooks?.placeOnMap?.(m, cells);
    if (f) put(m, f);
    if (m.building === 0 && m.x !== VOID && inDiamond(m.x, m.y)) occupy(m.x, m.y);
  };

  /** FUN_081ce810, причина 2 («вышел из постройки», +0x100 — постройка): клетка людей (3x + (~ly & 1), 3·ly), ly = y + h/2
   *  постройки; FUN_08151160(клетка, 1, 1, 1) — первая свободная (сама клетка не в счёт); место, подклетка, причина 3,
   *  +0x100 := 0. Не нашлось — «Couldn't find place for man leaved building», человек остаётся без места. Постройки нет —
   *  без места (у оригинала затем Man_PlaceOnMap: «on wrong position» и смерть ❓ не сделано) 📖 этап 35. На карту не ставит.
   *  Жив ли — не смотрит (у оригинала проверка — у FUN_081cd500; в проходах работников FUN_081ce810 зовётся и у мёртвого, а на
   *  матрицу его не ставит Man_PlaceOnMap) 📖 этап 39. */
  const placeFromBuilding = (m: Man) => {
    const b = bld.get(m.unk100);
    if (!b) return;
    const ly = b.y + (b.h >> 1);
    const f = search(b.x * MAN_X + (~ly & 1), ly * MAN_X);
    if (!f) { res.notFound++; return; }
    put(m, f);
    res.placed++;
  };
  const fromBuilding = (m: Man) => m.x === VOID && m.y === VOID && m.voidPosReason === REASON_FROM_BUILDING;

  /** FUN_081cd500: поставить человека (без места из Realm — FUN_081ce810 причина 1, ❓ не сделано). */
  const placeMan = (m: Man) => {
    if (!alive(m)) return; // мёртвый: место поставлено, на карту не встаёт (Man_PlaceOnMap проверяет то же)
    if (fromBuilding(m)) { placeFromBuilding(m); onMap(m); return; } // место пусто → FUN_081ce810
    if (!inDiamond(m.x, m.y)) return; // оригинал: причина 1, место пусто — у людей с местом не бывает
    if (!free(m.x, m.y)) {
      const f = search(m.x, m.y);
      if (!f) { res.notFound++; return; } // «cProvince::PlaceMan : Couldn't find place for man»
      put(m, f);
      res.moved++;
    }
    onMap(m);
  };

  for (let tribe = 0; tribe < p.men.length; tribe++) {
    if (skip?.(tribe)) continue; // при боевом ИИ племена 0…7 ≠ игрок пропускаются (FUN_081ca040: DAT_084c75b4 ≠ 0) 📖 этап 17
    const list = p.men[tribe];
    const order = [...list.groups.map(g => g.leader), ...list.singles.filter(m => !full || !working(m))]; // лидеры отрядов, затем одиночки
    for (let k = 0; k < PASS_DIR.length; k++) {
      let start = res.special;
      if (start && PASS_DIR[k] >= 0) { // шаг от особой клетки
        let cur = start, left = WALK_MIN;
        for (;;) {
          const n = step(cur.x, cur.y, PASS_DIR[k]);
          if (!inDiamond(n.x, n.y)) break; // у оригинала — Fatal «GetManDiamond : Wrong position» ❓
          const b = mapByte(n.x, n.y);
          if (b === null) break;
          if (!STANDABLE.has(b) && mapCellOf(n.x, n.y) !== mapCellOf(start.x, start.y)) break;
          if (free(n.x, n.y) && left === 0) break;
          if (left) left--;
          cur = n;
        }
        start = cur;
      }
      for (const m of order) {
        if (!inPass(k, m.casteField)) continue;
        if (m.x === VOID && m.y === VOID && m.voidPosReason !== REASON_FROM_BUILDING && start) {
          put(m, start);
          res.placed++;
          placeMan(m); // FUN_081cd500
        } else if (m.x !== VOID || fromBuilding(m)) {
          if (m.building === 0 && !later.has(m)) placeMan(m); // FUN_081cd500 (из постройки — FUN_081ce810, этап 35; с местом — занята клетка → ближайшая свободная, этап 36)
        }
        if (!full) for (const x of list.groups.find(g => g.leader === m)?.members ?? []) if (fromBuilding(x) && alive(x)) { placeFromBuilding(x); onMap(x); } // до этапа 39
      }
    }
  }
  if (!full) return res;

  const tribes = p.men.map((_, i) => i).filter(i => !skip?.(i));
  // 3. FUN_081cdb20 PlaceInferior — подчинённые живых командиров (по племенам, по отрядам)
  for (const tribe of tribes) for (const g of p.men[tribe].groups) {
    if (!alive(g.leader)) continue;
    for (const m of g.members) placeInferior(m, g.leader);
  }
  // 4–5. работники: не рабы (FUN_081b78e0), затем рабы (Building_CanTakeWorker)
  for (const slaves of [false, true]) for (const tribe of tribes) for (const m of p.men[tribe].singles) {
    if ((m.caste === SLAVE) !== slaves || !m.workBuilding) continue;
    const b = bld.get(m.workBuilding);
    if (!b) continue; // постройки работы в провинции нет (снесена) — vslot 0xf0 = 0
    if (!hooks!.takeWorker!(b, m, cells)) {
      m.voidPosReason = REASON_FROM_BUILDING; m.unk100 = b.index; m.x = VOID; m.y = VOID; // +0xfc = 2, +0x100, Man_SetPos(−1, −1)
      placeFromBuilding(m); // FUN_081ce810
    }
    onMap(m); // Man_PlaceOnMap
  }
  // 6. prov.vslot35 (EnterBuilding вне реального режима: AddMan и +0xe9) — у всех племён
  const enter = (m: Man, b: Building | undefined) => {
    if (!b || m.building !== 0 || m.doing === DOING_GHOST || !hooks!.addMan?.(b, m)) return;
    m.building = b.index;
  };
  for (const l of p.men) {
    for (const g of l.groups) if (g.leader.workBuilding && g.leader.building === 0) enter(g.leader, bld.get(g.leader.workBuilding));
    for (const g of l.groups) if (g.leader.building) for (const m of g.members) enter(m, bld.get(g.leader.building));
  }
  return res;

  /** FUN_081cdb20 PlaceInferior 📖: место — клетка строя у командира (GetFormPosOnMap FUN_080a79b0), причина 3; вне ромба, занята
   *  или нельзя встать — FUN_08151160 от неё; затем точный путь от командира к месту (FUN_0814fd20) — нет пути: FUN_08151160 от
   *  клетки командира; Man_PlaceOnMap. Мёртвый подчинённый — только Man_PlaceOnMap (на карту не встаёт). */
  function placeInferior(m: Man, leader: Man): void {
    if (!alive(m)) return;
    const fp = hooks?.formPos ? hooks.formPos(m) : { x: leader.x, y: leader.y };
    put(m, fp);
    if (!inDiamond(m.x, m.y) || !free(m.x, m.y)) {
      const f = search(m.x, m.y);
      if (f) put(m, f); else res.notFound++; // «PlaceInferior : Couldn't find place for man»
    }
    const reach = hooks?.menReach ? hooks.menReach({ x: leader.x, y: leader.y }, { x: m.x, y: m.y }, free) : true;
    if (!reach) {
      const f = search(leader.x, leader.y);
      if (f) put(m, f); else res.notFound++; // «… near to the leader»
    }
    res.placed++;
    onMap(m);
  }
}

/** FUN_081ca040, проход одиночек 📖: работник (vslot 0xf4), у которого постройка работы (vslot 0xf0) в другой провинции, —
 *  снимается с работы той провинцией (prov.vslot61 0x81d41f0: cBuilding::UnassignMan — назначенных касты −1, постройка
 *  работы := 0; у раба ещё сброс команды — живого состояния вне открытой провинции у порта нет) и ставится как все. */
function fireAway(save: SaveData, province: number, skip?: (tribe: number) => boolean): void {
  const p = save.game.realm.provinces.items[province];
  const here = new Set(p.buildings.map(b => b.index));
  p.men.forEach((l, tribe) => {
    if (!l || skip?.(tribe)) return;
    for (const m of l.singles) {
      if (!m.workBuilding || here.has(m.workBuilding)) continue;
      const b = save.game.realm.provinces.items.flatMap(q => q.buildings).find(x => x.index === m.workBuilding);
      if (!b) continue; // постройки нет — vslot 0xf0 = 0, работник ставится как все
      if (b.assignedMen[m.caste] > 0) b.assignedMen[m.caste]--;
      m.workBuilding = 0;
    }
  });
}

/** FUN_081ca040, первая часть 📖: у каждого человека племени (подчинённые отряда, затем командир; затем одиночки) в постройке
 *  (+0xe9): +0xfc := 2, +0x100 := постройка, места нет (Man_SetPos(−1, −1)), из людей постройки (FUN_081b4220), +0xe9 := 0 —
 *  у всех построек; работников потом возвращают проходы 4–5 (этап 39). `stays` — кого не трогать (без шва экономики —
 *  работники с местом работы здесь, как до этапа 39). ✅ place-s3-built R: 8 рабов без работы в лесопилке — после входа у неё. */
function evictFromBuildings(p: Province, stays: (m: Man) => boolean, skip?: (tribe: number) => boolean): void {
  const byIndex = new Map(p.buildings.map(b => [b.index, b]));
  const out = (m: Man) => {
    if (!m.building || stays(m)) return;
    const b = byIndex.get(m.building);
    m.voidPosReason = REASON_FROM_BUILDING; m.unk100 = m.building; m.x = VOID; m.y = VOID; m.building = 0;
    const i = b ? b.workers.indexOf(m.index) : -1;
    if (b && i >= 0) { b.workers.splice(i, 1); if (b.menInside > 0) b.menInside--; }
  };
  for (let tribe = 0; tribe < p.men.length; tribe++) {
    if (skip?.(tribe)) continue;
    const l = p.men[tribe];
    for (const g of l.groups) { for (const m of g.members) out(m); out(g.leader); }
    for (const m of l.singles) out(m);
  }
}

/** Свободная клетка людей у (x, y) — поиск FUN_08151160 (как у расстановки людей без места): сама клетка, если свободна,
 *  иначе ближайшая свободная; нет — null. Занятость — живые люди провинции с местом. Миссиям — для людей закрытой провинции
 *  (оригинал ставит их на сырую точку и разводит при входе ❓); в открытой — ringFreeCell (cProvince::vslot5, этап 28). */
export function freeCellNear(save: SaveData, province: number, t: ProvinceTerrain, x: number, y: number): { x: number; y: number } | null {
  const p = save.game.realm.provinces.items[province];
  const { inDiamond, free, search } = cellTools(p, t);
  if (!inDiamond(x, y)) return null;
  return free(x, y) ? { x, y } : search(x, y);
}

/**
 * cProvince::vslot5 0x81d0400 (prov vslot +0x1c(точка, предел)): квадратные кольца вокруг (x, y) в клетках людей, полуразмер
 * r = 0, 1, … пока 2r < предел; на кольце — верхняя строка слева направо, левый столбец сверху вниз, нижняя строка справа
 * налево, правый столбец снизу вверх; первая клетка внутри ромба, где нет человека (cManDiamond, vslot40) и тип годен
 * (DAT_084c9320). Нет — null (оригинал: (−1, −1), «VOID_POS»). Тип клетки — модель порта (байт карты под ней) ❓. 📖
 * Этап 28: ✅ М8 — половины кольца у эталона (141,200), (197,352) = это + vslot52 (searchFreeFrom).
 */
export function ringFreeCell(save: SaveData, province: number, t: ProvinceTerrain, x: number, y: number, limit: number): { x: number; y: number } | null {
  const p = save.game.realm.provinces.items[province];
  const { inDiamond, free } = cellTools(p, t);
  const ok = (cx: number, cy: number) => inDiamond(cx, cy) && free(cx, cy);
  for (let r = 0; 2 * r < limit; r++) { // число: local_5c += 2, r = local_5c / 2
    for (let i = x - r; i <= x + r; i++) if (ok(i, y - r)) return { x: i, y: y - r };
    for (let j = y - r; j <= y + r; j++) if (ok(x - r, j)) return { x: x - r, y: j };
    for (let i = x + r; i >= x - r; i--) if (ok(i, y + r)) return { x: i, y: y + r };
    for (let j = y + r; j >= y - r; j--) if (ok(x + r, j)) return { x: x + r, y: j };
  }
  return null;
}

/**
 * cProvince::vslot52 0x81d0150 (предмет на землю) в реальном режиме: FUN_08151160(клетка, нужно 1, режим 1, через постройки 1)
 * — первая свободная клетка волной от (x, y); сама начальная клетка в ответ не входит (как у placeVoidMen: ✅ s3-built, М8).
 * Ничего не нашёл — сама точка (оригинал оставляет её как есть) 📖.
 */
export function searchFreeFrom(save: SaveData, province: number, t: ProvinceTerrain, x: number, y: number): { x: number; y: number } {
  const p = save.game.realm.provinces.items[province];
  const { inDiamond, search } = cellTools(p, t);
  return (inDiamond(x, y) ? search(x, y) : null) ?? { x, y };
}

/** Клетки людей провинции: карта, занятость, поиск свободной (общее для placeVoidMen и freeCellNear). `standing` — кто
 *  из людей с местом уже стоит (занимает клетку); по умолчанию — все. */
function cellTools(p: Province, t: ProvinceTerrain, standing: (m: Man) => boolean = () => true) {
  const W3 = t.w * MAN_X, H3 = t.h * MAN_X; // FUN_081495c0(матрица, (W·3, H·3))
  const inDiamond = (x: number, y: number) => x >= 0 && x < W3 && y >= 0 && y < H3; // FUN_0814b3e0
  const key = (x: number, y: number) => y * (W3 + 1) + x;
  const occupied = new Set<number>();
  const mapByte = (x: number, y: number): number | null => { // клетка карты под клеткой людей (null — вне карты)
    const d = MAN_TO_CELL[(x % MAN_X) + (y % MAN_ROWS) * ROW4];
    const cx = Math.trunc(x / MAN_X) + d[0], cy = Math.trunc(y / MAN_ROWS) * MAN_ROW_PAIR + d[1];
    if (cx < 0 || cx >= t.w || cy < 0 || cy >= t.h) return null;
    return t.flags[t.w * cy + cx + (cy >> 1)];
  };
  const mapCellOf = (x: number, y: number) => {
    const d = MAN_TO_CELL[(x % MAN_X) + (y % MAN_ROWS) * ROW4];
    return `${Math.trunc(x / MAN_X) + d[0]},${Math.trunc(y / MAN_ROWS) * MAN_ROW_PAIR + d[1]}`;
  };
  // тип клетки людей ❓ (шапка) = байт [0] клетки карты под ней
  const diamondByte = (x: number, y: number): number | null => mapByte(x, y);
  const standable = (x: number, y: number) => { const b = diamondByte(x, y); return b !== null && STANDABLE.has(b); };
  const free = (x: number, y: number) => !occupied.has(key(x, y)) && standable(x, y);
  const step = (x: number, y: number, dir: number) => { const d = DIRS[y & 1][dir]; return { x: x + d[0], y: y + d[1] }; };
  const alive = (m: Man) => m.cur[0] > 0 && m.doing !== DOING_DIE && m.doing !== DOING_GHOST;
  const setSub = (m: Man, x: number, y: number) => {
    const s = SUBCELL[(x % MAN_X) + (y % MAN_ROWS) * ROW4];
    m.unkF8 = (m.unkF8 & F8_LOW) | ((s[1] << SUB_SHIFT) | s[0]);
  };

  // люди с местом, которые уже стоят (placeVoidMen: кого FUN_081ca040 ставит позже — шапка)
  for (const l of p.men) for (const m of menOf(l)) if (m.x !== VOID && alive(m) && inDiamond(m.x, m.y) && standing(m)) occupied.add(key(m.x, m.y));

  /** FUN_08151160(поиск, клетка, нужно 1, режим 1, через постройки 1, 0): первая найденная свободная клетка. */
  /** FUN_081508e0: начало поиска — сама клетка, если на неё можно встать (или постройка 0x40 без 0x80); иначе первая такая
   *  на кольцах радиуса r = 1, 2, …: от (x − r, y) по 2r шагов в направлениях 1, 3, 5, 7 (проверка — до шага). */
  const startOf = (sx: number, sy: number): { x: number; y: number } | null => {
    const ok = (x: number, y: number) => {
      if (!inDiamond(x, y)) return false;
      const b = diamondByte(x, y);
      return b !== null && (STANDABLE.has(b) || ((b & BUILDING_FLAG) !== 0 && (b & EDGE_FLAG) === 0));
    };
    if (ok(sx, sy)) return { x: sx, y: sy };
    for (let r = 1; r < RING_MAX; r++) {
      let x = sx - r, y = sy;
      for (const dir of RING_DIRS) for (let i = 0; i < 2 * r; i++) { // число: 2r шагов на сторону кольца (FUN_081508e0)
        if (ok(x, y)) return { x, y };
        ({ x, y } = step(x, y, dir));
      }
    }
    return null;
  };

  const search = (x0: number, y0: number): { x: number; y: number } | null => {
    const st = startOf(x0, y0);
    if (!st) return null; // у оригинала кольца не кончаются (в провинции такого не бывает) ❓
    const sx = st.x, sy = st.y;
    const dist = new Map<number, number>([[key(sx, sy), 0]]);
    let open: { x: number; y: number }[] = [{ x: sx, y: sy }], plus1: typeof open = [], plus2: typeof open = [];
    let d = 0;
    while (d < SEARCH_MAX) {
      let found: { x: number; y: number } | null = null;
      while (open.length && !found) {
        const c = open.pop()!; // список — стек: берётся последний (count − 1)
        for (const [dirs, cost, into] of [[[7, 5, 3, 1], 1, plus1], [[6, 4, 2, 0], 2, plus2]] as const) { // число: FUN_08151160 — нечётные +1, чётные +2
          for (const dir of dirs) { // FUN_08151490
            const n = step(c.x, c.y, dir), k = key(n.x, n.y), nd = d + cost;
            if (!inDiamond(n.x, n.y)) continue;
            const was = dist.get(k);
            if (was !== undefined && was <= nd) continue;
            dist.set(k, nd);
            const b = diamondByte(n.x, n.y);
            const through = b !== null && (STANDABLE.has(b) || (b & BUILDING_FLAG) !== 0);
            if (!through) { dist.set(k, -1); continue; }
            (into as typeof open).push(n);
            if (!found && free(n.x, n.y)) found = n;
          }
        }
      }
      if (found) return found;
      if (!open.length && !plus1.length && !plus2.length) return null;
      // FUN_082d2300: следующий уровень стоимости
      open = plus1; plus1 = plus2; plus2 = [];
      d++;
    }
    return null;
  };

  return { inDiamond, mapByte, mapCellOf, free, step, setSub, search, alive, occupy: (x: number, y: number) => { occupied.add(key(x, y)); } };
}

/**
 * FUN_081c6500 (cProvince::vslot1 после cBattleAI::Init, на каждую непустую точку входа по порядку) 📖 этап 17: люди точки
 * входа — в списки провинции (FUN_081d7c50: отряд — в конец отрядов, одиночка — в конец одиночек) и на карту: свободные
 * клетки волной от клетки точки (FUN_08151160, нужно = живых, режим 1, через постройки); по порядку — у отряда сначала
 * подчинённые, затем командир, затем одиночки; живому — следующая клетка (причина 3), мёртвому / без клетки — без места.
 * Геометрия — шов боя (SimContext.battleOps). Нет шва — люди остаются в точке входа (как раньше).
 */
export function placeEntryMen(save: SaveData, province: number, ops: Pick<BattleOps, 'freePlaces' | 'placeAt'>): number {
  const p = save.game.realm.provinces.items[province];
  const alive = (m: Man) => m.cur[0] > 0 && m.doing !== DOING_DIE && m.doing !== DOING_GHOST;
  let moved = 0;
  for (const e of p.enterPositions) {
    const all = menOf(e.men);
    if (!all.length) continue;
    const free = ops.freePlaces({ x: e.x, y: e.y }, all.filter(alive).length, 1, true);
    const put = (m: Man) => { ops.placeAt(m, alive(m) ? free.shift() ?? null : null); moved++; };
    const t = all[0].tribe;
    const l = (p.men[t] ??= { groups: [], singles: [] });
    for (const g of e.men.groups) { l.groups.push(g); for (const m of g.members) put(m); put(g.leader); }
    for (const m of e.men.singles) { l.singles.push(m); put(m); }
    e.men = { groups: [], singles: [] };
  }
  return moved;
}
