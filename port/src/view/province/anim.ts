// Живая карта (этап 25): часы анимаций, вода, анимации карты cMapAnim. Источник — код theocracy.real 📖, разбор —
// stages/25-animations/out/anim.md; сверка с эталоном — out/scenarios.md.
//
// Часы. Всё, что движется, — функция двух чисел, а не накопленное состояние вида:
//   frames — кадров провинции с входа (cProvince::Do 0x81da420: шаг cMapAnim::vslot2 — по кадру);
//   water  — вызовов FUN_08075f40 (земля ближнего вида) с создания cProvince: счётчик cMap+0x10, ++ в конце каждого
//            вызова (в порте — кадров провинции в ближнем виде, out/anim.md §1 ❓);
//   prepRng — состояние RandomServer в начале подготовки карты (vslot1 +0x3d1): стартовые кадры cMapAnim (FUN_0814d600)
//            порт повторяет на копии, ГСЧ симуляции не трогает.
// В сохранении ничего этого нет (как у оригинала: cMapAnim грузятся из .anim при входе, счётчик воды — живой).

import { menOf, rndScaled, type GameState, type RngState } from '../../core/index.ts';
import type { MapAnim } from '@loaders/formats/mapanim.ts';
import { blit, type BlitMode, type Frame } from '../frame.ts';
import type { Resources } from '../resources.ts';
import { cellVisible, manToCell, type Visibility } from './fog.ts';
import { cellIndex, type Grid, type Pt, type Rect } from './geometry.ts';
import { MAP_ANIM_SKIP } from './tables.gen.ts';
import { WATER_ON, WATER_STEP } from './anim-tables.gen.ts';

export interface AnimClock {
  /** Кадров провинции с входа (Screen.frames). */
  frames: number;
  /** Счётчик воды cMap+0x10, которым рисуется кадр (значение до ++ в конце FUN_08075f40). */
  water: number;
  /** RandomServer в начале подготовки карты при входе (Screen.prepRng); нет — стартовые кадры 0 ❓. */
  prepRng?: RngState;
  /** hostilesPresent (cProvince vslot43, +0x40e7c): при нём проход 2 построек (FUN_081b20f0) не рисует анимации. У вида —
   *  пересчёт по людям провинции (живой не игрока и не племени 9 и живой игрока), как вход (core/step.ts) ❓. */
  hostiles?: boolean;
}

/** Часы из состояния игры: только для открытой провинции `index` (иначе — неподвижная карта). Счётчик воды: рисование
 *  после k-го кадра провинции — k-й вызов FUN_08075f40, он берёт значение до своего ++ (k − 1) ✅ (стоп-кадры w25: память
 *  cMap+0x10 = pf после рисования). У оригинала счётчик — с создания cProvince, порт — с входа (out/anim.md §1 ❓). */
export function animClock(s: GameState, index: number, _view?: number): AnimClock | undefined {
  const sc = s.screen;
  if (sc.kind !== 'province' || sc.province !== index) return undefined;
  return { frames: sc.frames, water: sc.frames > 0 ? sc.frames - 1 : 0, prepRng: sc.prepRng, hostiles: hostilesNow(s, index) };
}

const NEUTRAL = 9, DYING = 2, GHOST = 10; // число: племя 9 (предметы), doing 2 (умирает), 10 (призрак) — как core/step.ts hostilesAtEntry

/** Есть живые враги и живые свои в провинции (списки людей; точки входа к этому кадру уже на карте) ❓. */
export function hostilesNow(s: GameState, index: number): boolean {
  const p = s.save.game.realm.provinces.items[index], player = s.save.game.playerTribe;
  let foe = false, mine = false;
  for (const m of p.men.flatMap(menOf)) {
    if (!(m.cur[0] > 0) || m.doing === DYING || m.doing === GHOST) continue;
    if (m.tribe === player) mine = true; else if (m.tribe !== NEUTRAL) foe = true;
  }
  return foe && mine;
}

// ---------------------------------------------------------------- вода

/** Таблицы tablejo2…5 (data/tdanim, cApplication 0x8079… — строятся при запуске игры): строка «%d [ %d - %d ]». */
export const WATER_FILES = [2, 3, 4, 5].map(k => `data/tdanim/tablejo${k}.txt`); // число: имена файлов tablejo2…tablejo5
const NO_GROUP = 0xff; // число: DAT_085a0760 — 0xff «тайл не анимирован»
const TILES = 2000; // число: DAT_085a0760[2000] (заполнение 0xff в цикле до 2000)
const LINE = /^\s*(-?\d+)\s*\[\s*(-?\d+)\s*-\s*(-?\d+)\s*\]/;

/** Вода: группа тайла (DAT_085a0760, байт) и сдвиги группы по шагу 1…4 (DAT_085a06e0[группа] → short[4]). */
export interface WaterTables { group: Uint8Array; offs: Int16Array[] }

/** Разбор как в коде: tablejo2 — номера групп по диапазонам тайлов и сдвиг шага 1; tablejo3…5 — сдвиги шагов 2…4 по номеру
 *  строки (считаются только строки, где sscanf дал 3 поля). */
export function parseWaterTables(files: readonly (readonly string[])[]): WaterTables {
  const group = new Uint8Array(TILES).fill(NO_GROUP), offs: Int16Array[] = [];
  files.forEach((lines, step) => {
    let g = 0;
    for (const l of lines) {
      const m = LINE.exec(l);
      if (!m) continue;
      if (step === 0) {
        for (let t = +m[2]; t <= +m[3]; t++) group[t & 0xffff] = g; // число: (u16) номер тайла
        offs.push(new Int16Array(WATER_FILES.length));
      }
      if (offs[g]) offs[g][step] = +m[1];
      g++;
    }
  });
  return { group, offs };
}

const waterCache = new WeakMap<object, WaterTables>();
export function waterTables(res: Resources): WaterTables | null {
  if (!WATER_FILES.every(p => res.has(p))) return null;
  const key = res.text(WATER_FILES[0]);
  let t = waterCache.get(key);
  if (!t) { t = parseWaterTables(WATER_FILES.map(p => res.lines(p))); waterCache.set(key, t); }
  return t;
}

const WATER_MASK = 0xf; // число: FUN_08075f40 — DAT_084c76c3[cMap+0x10 & 0xf]

/** Шаг воды кадра (0 — без сдвига). */
export const waterStep = (water: number): number => WATER_ON ? WATER_STEP[water & WATER_MASK] : 0;

/** FUN_08075f40: номер тайла с учётом воды — tile + сдвиг[группа][шаг − 1], если шаг ≠ 0 и тайл в таблице. */
export function waterTile(t: WaterTables | null, tile: number, step: number): number {
  if (!t || !step) return tile;
  const g = t.group[tile];
  if (g === undefined || g === NO_GROUP) return tile;
  return (tile + t.offs[g][step - 1]) & 0xffff; // число: (ushort) сумма
}

// ---------------------------------------------------------------- анимации карты (cMapAnim)

const ANIM_DIR = 'data/mapanim/', ANIM_EXT = '.spn';
const START_RANDOM = 1; // число: +0x20 режим старта: 1 — FUN_0814d600 кадр = (int)(Rnd·кадров), 0 — кадр 0
/** +0x1c → cGD_LFB16: 0 — PutAnimBitmap (+0x34, ключ), 1 — Add (+0x40), 2 — Sub (+0x44), 3 — Alfa (+0x3c) (cMapAnim::vslot3 0x814d760). */
export const MAP_ANIM_MODE: readonly BlitMode[] = ['key', 'add', 'sub', 'alfa'];
const ISO_X = 5, ISO_Y = 8, ISO_DIV = 0xa0; // число: cMapAnim::vslot3 — (8y ± 5x) / 0xa0

export interface MapAnimObj {
  file: string; x: number; y: number; mode: number;
  /** Кадров в картинке (+0xc → +0x38). */
  n: number;
  /** Кадр после конструктора (+0x24). */
  start: number;
  /** +0x29: пауза между проигрываниями (кадров провинции); < 0 — проиграть раз и удалиться. */
  pause: number;
}

/** Записи .anim → объекты списка +0x40b64 в порядке файла; записи MAP_ANIM_SKIP удаляются после конструктора (0x814e3d0),
 *  но ГСЧ своего старта тратят. `rng` — копия ГСЧ на начало подготовки карты (меняется). Файлы спрайтов должны быть загружены. */
export function mapAnimObjects(res: Resources, anim: MapAnim | null, rng?: RngState): MapAnimObj[] {
  const out: MapAnimObj[] = [];
  for (const e of anim?.entries ?? []) {
    const name = e.path.startsWith(ANIM_DIR) ? e.path.slice(ANIM_DIR.length).replace(ANIM_EXT, '') : e.path;
    const skip = MAP_ANIM_SKIP.includes(name);
    const n = !skip && res.has(e.path) ? res.sprite(e.path).sprite.frames.length : 0;
    let start = 0;
    if (e.startMode === START_RANDOM && rng) start = rndScaled(rng, n);
    if (skip || !n) continue;
    out.push({ file: e.path, x: e.x, y: e.y, mode: e.unknown1, n, start, pause: e.pause | 0 }); // число: | 0 — +0x29 как int
  }
  return out;
}

/** Кадр объекта после `k` шагов cMapAnim::vslot2 (по шагу на кадр провинции); −1 — не рисуется (идёт пауза +0x2d ≠ 0 или
 *  удалён). Шаг: при +0x2d = 0 кадр + 1, дойдя до числа кадров — пауза < 0 → удалить, иначе +0x2d := пауза и кадр 0;
 *  иначе +0x2d − 1. Рисуется только при +0x2d = 0. Цикл — n + пауза шагов. */
export function mapAnimFrame(o: Pick<MapAnimObj, 'n' | 'start' | 'pause'>, k: number): number {
  if (k <= 0) return o.start < o.n ? o.start : -1;
  const p0 = Math.min(o.start, o.n - 1); // кадр = n ведёт себя как n − 1: следующий шаг — в паузу
  if (o.pause < 0) { const p = p0 + k; return p < o.n ? p : -1; }
  const pos = (p0 + k) % (o.n + o.pause);
  return pos < o.n ? pos : -1;
}

/** Клетка карты под точкой анимации (cMapAnim::vslot3, как markMapAnims). */
export function mapAnimCell(x: number, y: number): Pt {
  const m = manCellAt(x, y);
  return manToCell(m.x, m.y);
}
/** Клетка людей под точкой мира (cMapAnim::vslot3, cSpell_Stars1::vslot9): a = ⌊(8y + 5x)/0xa0⌋, b = ⌊(8y − 5x)/0xa0⌋,
 *  (⌊(a − b)/2⌋, a + b + 1). */
export function manCellAt(x: number, y: number): Pt {
  // деление с округлением вниз (код: «< 0 → + −0x9f» перед /, «− (v >> 31)» перед >> 1) — как markMapAnims
  const a = Math.floor((y * ISO_Y + x * ISO_X) / ISO_DIV), b = Math.floor((y * ISO_Y - x * ISO_X) / ISO_DIV);
  return { x: (a - b) >> 1, y: a + b + 1 };
}

/** FUN_081da360: все объекты списка — cMapAnim::vslot3: клетка вне карты или без глаз (u32 [4] & 0x1fff = 0) — не рисуется;
 *  место — точка − камера + окно + {x, y} кадра; режим — MAP_ANIM_MODE[+0x1c]; палитра картинки. */
export function paintMapAnims(f: Frame, res: Resources, objs: readonly MapAnimObj[], k: number, grid: Grid, view: Pt, win: Rect, vis?: Visibility): void {
  for (const o of objs) {
    const fi = mapAnimFrame(o, k);
    if (fi < 0) continue;
    const sp = res.sprite(o.file), fr = sp.sprite.frames[fi];
    if (!fr || !fr.width) continue;
    const x = o.x - view.x + win.x + fr.x, y = o.y - view.y + win.y + fr.y;
    if (x + fr.width <= win.x || y + fr.height <= win.y || x >= win.x + win.w || y >= win.y + win.h) continue; // вне окна (темп)
    const c = mapAnimCell(o.x, o.y);
    if (c.x < 0 || c.x >= grid.w || c.y < 0 || c.y >= grid.h) continue;
    if (!cellVisible(vis, cellIndex(grid, c.x, c.y))) continue;
    blit(f, fr, o.x - view.x + win.x + fr.x, o.y - view.y + win.y + fr.y, sp.pal[0], MAP_ANIM_MODE[o.mode] ?? 'key', win);
  }
}
