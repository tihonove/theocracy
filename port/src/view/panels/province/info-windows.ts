// Province Info — окна построителя FUN_0807b7e0 (кусок А3): здоровье, рождаемость, таблица работ, обучение, еда, склады,
// кнопка наместника; окно работ наместника (cVOJobWindow) — при включённом наместнике (jobWindowElements).
// Раскладка (📖, координаты экрана; дети cVObject — прямоугольник относительно родителя):
//   здоровье FUN_08086cc0 → cVOSum (0x2e, 0x2d; 0x96×0x32), vslot1 0x8087310: PutText small_black provinfo_health в
//     (x + 0x46, y), provinfo_citizens в (x, y + 0xe), provinfo_army в (x, y + 0x1d); две cVOSumLine (0x46, 0x15) и
//     (0x46, 0x24), 0x2c×3 — vslot1 0x8086aa0: три строки по 1 пикс. длиной % · 0x2c / 100 цветами (e8 87 87), (d0 0f 00),
//     (68 07 07) (синий средней — по кадру ✅). Проценты (FUN_0807b7e0, стр. 3570–3700): живые люди владельца (лидеры с подчинёнными и одиночки; HP > 0,
//     действие ≠ 2, 10), по слоту vtable+0xbc (MAN_CLASSES.civil): мирные — первая полоса, войско — вторая;
//     % = Σ текущих HP · 100 / max(Σ максимумов HP, Σ текущих) (Man_GetCurStats +0x60, FUN_08093c50 +0x70), байт.
//   рождаемость cVOBirthPanel (0x1ea, 0x44; 400×0x14) ctor 0x8086610: cTextBox (0, 0, 200, 0x14) provinfo_birth
//     вправо (FUN_0816d6b0(1)); cVONumberWindow (0xcd, 0; 7, 0xc, 6 цифр) — Province.birthsPerYear (vslot65 +0x10c),
//     его пересчитывает Province_UpdateBirthRate при открытии — число правил этапа 7 (место 'info.birthsPerYear').
//   таблица работ cVOStatisticPanel (0x7f, 0x104) ctor 0x8084860: 9 строк cVOStatisticWindow (0, 0x13 + i·0x1d) ctor
//     0x80819c0, вид строки: 0…5 — все столбцы, 6 (драгоценности) — без Stored/Trash, 7 (стройка) — Slaves/Workers/Capacity,
//     8 (безработные) — Slaves. Столбцы cVOStatHelp (x, 3) с cVONumberWindow (0, 0; 5 цифр): Slaves 0x23, Workers 0x5f,
//     Capacity 0x9a, Monthly 0xe7, Stored 0x121; Trash — cVOValueBox FUN_08080160 (0x158, 2): plus0/plus1.raw (0x31, 0),
//     minus0/minus1.raw (0x31, 9), cVONumberWindow (0, 1; 6 цифр), значение при открытии 0.
//     Числа FUN_08085480 / FUN_08082a80: Capacity = Σ построек работы (cJob::IsBuildingForJob 0x80b8900) мест (+0xaa,
//     <ТИП>_ROOM_FOR_PEOPLE selap) − рабов (+0xf0 = assignedMen[0x19]) − мастеров (assignedMen[cJob::GetWorker]; у стройки
//     — строителей +0xce); Slaves/Workers без наместника — одиночки владельца (рабы и мастера работы) по постройке
//     работы (cWorker +0x20c); с наместником — поля работы cJob +0x18 / +0x14; Stored — запас готовых складов
//     провинции (resInStores +0x409b8, cProvince::vslot67 0x81d3300 — storedInStores ядра ✅ кадры e7-full, e7-lama);
//     Monthly — Province_RatePerPeriod (место 'info.monthly.<j>', этап 7). Красный шрифт
//     (small_red, cVONumberWindow +0x76) у Slaves/Workers — предупреждение работы cJob +0x1c (не в сохранении ❓ — чёрный).
//   обучение cVOEducation (0x2a2, 0x117) ctor 0x8080f70: 8 cVOEducationBox (0, i·0x1d) — vslot1 0x8080db0: box2.raw
//     (доступно) / box1.raw в (0x1e, 0) PutBitmap_I; cVOValueBox (0x1e, 3) без кнопок, если недоступно (FUN_08080a50).
//     Строка по касте FUN_080812b0: 0xf→0, 0x13→1, 0x14→2, 8→3, 0xe→4, 0x1a→5, 1→6, 6→7. Значения FUN_08081380: без
//     наместника — Σ рабов (+0xf0) в готовых школах, обучающих касту (vtable+0xd8 = school.educatedCaste), недоступно;
//     с наместником — eduQuota[каста], доступно при governorOn и школе этой касты.
//   еда cVOFoodWindow3 (0x226, 0x115; 0x82×0x78) ctor 0x808a140: cTextBox (0, 0, 0x78, 0x28) provinfo_food по центру;
//     cVOFoodEntry FUN_08089b20 (0, 0x1e / 0x3c / 0x5a; 0x82×0x19): люди kisember.raw, ламы lama.raw, ягуары jaguar.raw
//     (AMask, (0, (0x19 − h) >> 1)) и cVOFoodLine (0x14, (0x19 − h) >> 1) — kijelzo.raw (AMask), полоса Paint 0x80893d0:
//     три строки (x + 2, y + 3…5) длиной min(round(v · 46), 0x5c), зелёная при v ≥ 1, красная иначе. Строка видна, если
//     едоков ≠ 0 (FoodWindow_RecalcBalance 0x808a560: каста 2 — ягуары, 0x1c — ламы, прочие — люди); v — место
//     'info.food.*' (этап 7).
//   склады cVOStorePanel (0x154, 0x1fe) ctor 0x8085bd0: cTextBox (0, 5, 0xc3, 0x14) provinfo_store_stored вправо;
//     cVOStoreHelp (200, 3) с cVONumberWindow (10, 2) и (0x3c, 2), 6 цифр: Σ в складах / Σ вместимости складов (storage
//     ядра ✅); vslot1 0x80865b0: «/» в (0xff, 5). Оба числа красные (small_red), если вместимость ≤ занятого.
//   кнопка наместника cVOGovernorEnabler (0x2d, 0xf7) govern0/govern1.raw, сообщение 0x802 — только при наместнике
//     (Province_HasGovernor: живой Governor (каста 7) среди одиночек владельца и Bossbld (0x26)); нажата при governorOn.
import { isAlive, storage, storedInStores, type Building, type Job, type Man, type Province } from '../../../core/index.ts';
import { blit, fill, rgb565, type Frame, type Rect } from '../../frame.ts';
import { putText } from '../../text.ts';
import { paintTextBox, type TextBoxAlign } from '../realm/common.ts';
import type { Element, PanelCtx } from '../panel.ts';
import type { PanelValueName } from '../values.ts';
import { buildingRoom } from './building.ts';
import { BLD_CLASSES, MAN_CLASSES } from './tables.gen.ts';

declare module '../../../core/command.ts' {
  interface CommandMap {
    /** Province Info: кнопка наместника (сообщение 0x802; FUN_0807b7e0 стр. 4010–4140): включить/выключить наместника
     *  (Governor_Enable / governorOn = 0, cJobHandler::UnlockAll). Заготовка — исполняет этап 7. */
    setGovernor: { tribe: number; province: number; on: boolean };
    /** Province Info при закрытии: выбросить `amount` ресурса (значение Trash строки работы — cVOValueBox, сообщения
     *  0x2000/0x2001 меняют только окно; закрытие FUN_080853f0 → cProvince vtable+0x128 = Province_SubResource). Исполняет
     *  экономика (этап 16, В2: economy/commands.ts). */
    trashResource: { tribe: number; province: number; resource: number; amount: number };
  }
}

const FONT = 'data/fonts/small_black.mft', RED = 'data/fonts/small_red.mft';
const NW = 7; // число: cVONumberWindow — ширина цифры 7 (все конструкторы окон)

/** cVONumberWindow::vslot1 0x8080000: цифры справа налево, цифра i в x + (n − 1 − i)·7; 0 — одна цифра «0». */
function digits(f: Frame, c: PanelCtx, x: number, y: number, v: number, n: number, red = false): void {
  const font = c.res.font(red ? RED : FONT);
  let u = Math.max(0, Math.trunc(v)), i = 0, p = 1;
  do { putText(f, font, String(Math.trunc((u % (p * 10)) / p)), x + (n - 1 - i) * NW, y); p *= 10; i++; } // число: основание 10
  while (Math.trunc(u / p) !== 0 && i < n);
}
const num = (x: number, y: number, n: number, v: (c: PanelCtx) => number | null, red?: (c: PanelCtx) => boolean): Element =>
  ({ kind: 'custom', files: () => [FONT, RED], paint: (f, c) => { const k = v(c); if (k !== null) digits(f, c, x, y, k, n, red?.(c)); } });
const valueNum = (name: PanelValueName) => (c: PanelCtx): number | null => {
  const s = c.values[name]; const v = s ? s(c) : null;
  return typeof v === 'number' ? v : null;
};

/** cTextBox (realm/common.ts paintTextBox — vslot1 0x816cec0: слова, пробел = высота 'A' / 3, выравнивание FUN_0816d6b0). */
function textBox(x: number, y: number, w: number, h: number, align: TextBoxAlign, key: string): Element {
  return { kind: 'custom', files: () => [FONT], paint: (f, c) => paintTextBox(f, c.res.font(FONT), c.res.str(key), { x, y, w, h }, align) };
}

// ---------------------------------------------------------------- данные состояния

const prov = (c: PanelCtx): Province | undefined => c.state.save.game.realm.provinces.items[c.province];
/** Живой (HP > 0, действие ≠ 2 и ≠ 10) — как проверки FUN_0807b7e0 / FUN_08085480. */
const DYING = 2, GHOST = 10; // число: Man.doing 2/10
export const infoAlive = (m: Man): boolean => (m.cur[0] ?? 0) > 0 && m.doing !== DYING && m.doing !== GHOST && isAlive(m);

/** Полосы здоровья: [мирные, войско] в процентах (FUN_0807b7e0, стр. 3570–3700). */
export function healthPercents(p: Province): [number, number] {
  const s = { civil: [0, 0], army: [0, 0] };
  const l = p.men[p.owner];
  for (const m of l ? [...l.groups.flatMap(g => [...g.members, g.leader]), ...l.singles] : []) {
    if (!infoAlive(m)) continue;
    const cv = MAN_CLASSES[m.caste]?.civil;
    const k = (Array.isArray(cv) ? cv[0] : cv) ? s.civil : s.army;
    k[0] += m.cur[0] ?? 0; k[1] += m.max[0] ?? 0;
  }
  const pct = ([cur, max]: number[]) => { const d = Math.max(max!, cur!); return d === 0 ? 0 : Math.trunc((cur! * 100) / d) & 0xff; }; // число: проценты, байт
  return [pct(s.civil), pct(s.army)];
}

/** cJob::GetResource 0x80b8830 / cJob::GetWorker 0x80b88a0 по номеру работы 0…8. */
export const JOB_RESOURCE = [0, 1, 2, 3, 4, 5, 6, 7, 7]; // число: GetResource — работа j → ресурс (7 — стройка/нет)
export const JOB_WORKER = [0xf, 0xf, 0x13, 0x14, 0x14, 0x14, 0xe, 8, 0x2a]; // число: GetWorker — каста мастера (0x2a — нет)
const JOBS = 9, CONSTR = 7, IDLE = 8, SLAVE = 0x19, NONE = 0x2a, ARMOURER = 6; // число: работ 9 (FUN_08085480 цикл < 9), стройка 7, безработные 8, каста раба 0x19, «нет» 0x2a, тип Armourer 6

const bc = (b: Building) => BLD_CLASSES[b.type];
const bres = (b: Building): number => bc(b)?.resource ?? CONSTR;

/** cJob::IsBuildingForJob 0x80b8900. */
export function buildingForJob(j: number, b: Building): boolean {
  if (j === IDLE || b.unkB9) return false;
  if (j === CONSTR) { if (b.underConstruction) return true; }
  else if (b.underConstruction) return false;
  const mine = !!bc(b)?.mine;
  return (!mine || (b.deposit ?? 0) !== 0) && JOB_RESOURCE[j] !== CONSTR && bres(b) === JOB_RESOURCE[j];
}

/** Province_HasGovernor: живой наместник (каста 7) среди одиночек владельца и дворец (тип 0x26). */
export function provinceHasGovernor(p: Province): boolean {
  const GOVERNOR = 7, BOSSBLD = 0x26; // число: каста Governor, тип Bossbld
  return !!p.men[p.owner]?.singles.some(m => m.caste === GOVERNOR && infoAlive(m)) && p.buildings.some(b => b.type === BOSSBLD);
}

export interface JobRow { slaves: number; workers: number; capacity: number; warn: boolean }

/** FUN_08085480: Slaves, Workers, Capacity строки работы j. */
export function jobRow(c: PanelCtx, p: Province, j: number): JobRow {
  let capacity = 0;
  for (const b of p.buildings) {
    if (!buildingForJob(j, b)) continue;
    const w = j === CONSTR ? (b.assignedMen[8] ?? 0) : JOB_WORKER[j] !== NONE ? (b.assignedMen[JOB_WORKER[j]!] ?? 0) : 0; // число: +0xce = assignedMen[8] (строители)
    capacity += (buildingRoom(c.params, b.type) ?? 0) - (b.assignedMen[SLAVE] ?? 0) - w;
  }
  const job = p.jobs.find(x => x.type === j);
  if (provinceHasGovernor(p) && p.governorOn && job && job.unk10) return { slaves: job.unk18, workers: job.unk14, capacity, warn: false };
  let slaves = 0, workers = 0;
  const byIndex = new Map(p.buildings.map(b => [b.index, b]));
  for (const m of p.men[p.owner]?.singles ?? []) {
    if (!infoAlive(m)) continue;
    if (m.caste !== SLAVE && m.caste !== JOB_WORKER[j]) continue;
    const wb = m.workBuilding === undefined ? undefined : byIndex.get(m.workBuilding);
    const b = wb && !wb.unk19 ? wb : null; // FUN_080bb2f0: постройка по номеру, unk19 = 0
    if (!b) { if (j === IDLE && m.caste === SLAVE) slaves++; continue; }
    const counts = j === CONSTR ? !!b.underConstruction : !b.underConstruction && !b.unkB9 && bres(b) === JOB_RESOURCE[j];
    if (!counts) continue;
    if (m.caste === SLAVE) { if (!bc(b)?.slaveWork && b.type !== ARMOURER) slaves++; }
    else workers++;
  }
  return { slaves, workers, capacity, warn: false };
}

/** Обучение: [значение, доступно] по касте (FUN_0807b7e0 стр. 3820–3925, FUN_08081380). */
/** Пределы ящика обучения: FUN_08080d50 — +0x338 = 0, +0x33c = 999999 (этап 38: разгон зажатой стрелки до него доходит). */
export const EDU_MAX = 999999; // число: FUN_08080d50 (+0x33c)
export const EDU_CASTES = [0xf, 0x13, 0x14, 8, 0xe, 0x1a, 1, 6]; // число: FUN_08081310 — строка → каста
export function education(p: Province): { value: number; enabled: boolean }[] {
  const schools = p.buildings.filter(b => !b.underConstruction && !b.unkB9 && b.school && b.school.educatedCaste !== NONE);
  if (provinceHasGovernor(p) && p.buildings.some(b => b.type === 0x26 && !!b.upgraded)) { // число: 0x26 — Bossbld; vtable+0x70 — upgraded (cBld_Bossbld::vslot26)
    return EDU_CASTES.map(k => ({ value: p.eduQuota[k] ?? 0, enabled: !!p.governorOn && schools.some(b => b.school!.educatedCaste === k) }));
  }
  return EDU_CASTES.map(k => ({ value: schools.filter(b => b.school!.educatedCaste === k).reduce((a, b) => a + (b.assignedMen[SLAVE] ?? 0), 0), enabled: false }));
}

/** Едоки окна еды: люди, ламы (0x1c), ягуары (2) — FoodWindow_RecalcBalance 0x808a560: живые (hp > 0, doing ≠ 2, 10) лидеры
 *  отрядов с членами (члены — только у живого лидера) и одиночки владельца; каста — поле объекта +0xb3 (casteField). */
export function eaters(p: Province): [number, number, number] {
  const n: [number, number, number] = [0, 0, 0];
  const l = p.men[p.owner];
  const add = (m: Man) => { n[m.casteField === 0x1c ? 1 : m.casteField === 2 ? 2 : 0]++; }; // число: каста 0x1c Lama, 2 Jaguar
  for (const g of l?.groups ?? []) {
    if (!infoAlive(g.leader)) continue;
    for (const m of g.members) if (infoAlive(m)) add(m);
    add(g.leader);
  }
  for (const m of l?.singles ?? []) if (infoAlive(m)) add(m);
  return n;
}
/** Строка окна еды видна: место экономики дало число — не −1 (FoodWindow_RecalcBalance убирает строку без едоков);
 *  места нет (заглушка экономики) — есть едоки. */
const foodRowShown = (v: number | null, n: number): boolean => (v === null ? n > 0 : v >= 0 || Number.isNaN(v));
/** Отрезки полосы cVOFoodLine::Paint 0x80893d0: три cGD::Frame (x + 2, y + 3 + k, len × 1) — Frame (libmvos 0x88390) рисует
 *  HLine (x, y, len) дважды и VLine (x, y, 1), (x + len − 1, y, 1): при len = 0 — две точки x − 1 и x, иначе x … x + len − 1. */
/** Длина — ROUND(v · 46) декомпиляции, но fistp идёт при RC = 11 (Paint ставит в слово управления FPU 0xc..): к нулю ✅
 *  (кадры e7-*: 0,214 → 9, 0,108 → 4, 0,324 → 14). */
export function foodBarSpan(v: number): { x0: number; w: number } | null {
  if (v < 0) return null; // число: Paint рисует при v ≥ 0 (и NaN)
  const r = Math.trunc(v * FOOD_BAR.k), len = r < FOOD_BAR.max + 1 ? r : FOOD_BAR.max;
  return len === 0 ? { x0: -1, w: 2 } : { x0: 0, w: len }; // число: Frame нулевой ширины — точки x − 1 и x
}

// ---------------------------------------------------------------- раскладка

const HEALTH = { x: 0x2e, y: 0x2d }; // число: FUN_08086cc0(…, 0x2e, 0x2d)
const SUM_LINES = [{ x: 0x46, y: 0x15 }, { x: 0x46, y: 0x24 }], SUM_W = 0x2c; // число: cVOSumLine (0x46, 0x15 / 0x24; 0x2c×3)
const SUM_RGB = [[0xe8, 0x87, 0x87], [0xd0, 0x0f, 0x08], [0x68, 0x07, 0x07]] as const; // число: cVOSumLine::vslot1 — цвета трёх строк; у средней в псевдокоде два байта (d0 0f), синий 8…15 — по кадру ✅
const HEALTH_TEXT = [{ key: 'provinfo_health', x: 0x46, y: 0 }, { key: 'provinfo_citizens', x: 0, y: 0xe }, { key: 'provinfo_army', x: 0, y: 0x1d }]; // число: cVOSum::vslot1
const BIRTH = { x: 0x1ea, y: 0x44, w: 200, h: 0x14, nx: 0xcd, digits: 6 }; // число: cVOBirthPanel (0x1ea, 0x44), cTextBox (0, 0, 200, 0x14), cVONumberWindow (0xcd, 0; 6 цифр)
const STAT = { x: 0x7f, y: 0x104, row0: 0x13, dy: 0x1d, ny: 3 }; // число: cVOStatisticPanel (0x7f, 0x104), строки (0, 0x13 + i·0x1d), cVOStatHelp (x, 3)
const COL = { slaves: 0x23, workers: 0x5f, capacity: 0x9a, monthly: 0xe7, stored: 0x121, trash: 0x158 }; // число: cVOStatisticWindow ctor
const STAT_DIGITS = 5; // число: cVONumberWindow(0, 0, 7, 0xc, 5)
const ROW_KIND = [0, 0, 0, 0, 0, 0, 1, 2, 3]; const ROW_NO_MONTHLY = 2, ROW_SLAVES_ONLY = 3; // число: cVOStatisticPanel ctor — вид строки (6 → 1, 7 → 2, 8 → 3, прочие 0)
export const VALUE_BOX = { btnX: 0x31, plusY: 0, minusY: 9, nx: 0, ny: 1, digits: 6, plus: 'data/provinfo/plus0.raw', plusDown: 'data/provinfo/plus1.raw', minus: 'data/provinfo/minus0.raw', minusDown: 'data/provinfo/minus1.raw' }; // число: FUN_08080160 — кнопки (0x31, 0) / (0x31, 9), cVONumberWindow (0, 1; 6 цифр)
const TRASH_Y = 2; // число: FUN_08080160(…, 0x158, 2, 1)
const EDU = { x: 0x2a2, y: 0x117, dy: 0x1d, boxX: 0x1e, vbX: 0x1e, vbY: 3, on: 'data/provinfo/box2.raw', off: 'data/provinfo/box1.raw' }; // число: cVOEducation (0x2a2, 0x117), cVOEducationBox (0, i·0x1d), box в (0x1e, 0), cVOValueBox (0x1e, 3)
const FOOD = { x: 0x226, y: 0x115, w: 0x78, th: 0x28, rows: [0x1e, 0x3c, 0x5a], h: 0x19, lineX: 0x14 }; // число: cVOFoodWindow3 (0x226, 0x115), cTextBox w 0x78, cVOFoodEntry y, высота 0x19, cVOFoodLine x 0x14
/** Окно еды cVOFoodWindow3 на экране Province Info (0x226, 0x115; 0x82×0x78) — для вида лаборатории `food`. */
export const FOOD_WINDOW: Rect = { x: FOOD.x, y: FOOD.y, w: 0x82, h: 0x78 }; // число: размер cVOFoodWindow3 (ctor 0x808a140)
export const FOOD_ICONS = ['data/provinfo/kisember.raw', 'data/provinfo/lama.raw', 'data/provinfo/jaguar.raw'] as const;
export const FOOD_LINE = 'data/provinfo/kijelzo.raw';
const FOOD_VALUES: readonly PanelValueName[] = ['info.food.people', 'info.food.lama', 'info.food.jaguar'];
const FOOD_BAR = { dx: 2, dy: 3, k: 46, max: 0x5c }; // число: cVOFoodLine::Paint — (x + 2, y + 3…5), ROUND(v · 46) к нулю, не больше 0x5c
const FOOD_OK = [[0x80, 0xc0, 0x80], [0x40, 0xc0, 0x40], [0, 0xc0, 0]] as const, FOOD_LOW = [[0xff, 0x64, 0x64], [0xff, 0x40, 0x40], [0xff, 0, 0]] as const; // число: Paint — цвета при v ≥ 1 / v < 1
const STORE = { x: 0x154, y: 0x1fe, tw: 0xc3, th: 0x14, ty: 5, hx: 200, hy: 3, n1: 10, n2: 0x3c, ny: 2, digits: 6, slashX: 0xff, slashY: 5 }; // число: cVOStorePanel ctor / vslot1
export const GOVERNOR_BTN = { x: 0x2d, y: 0xf7, img: 'data/provinfo/govern0.raw', pressedImg: 'data/provinfo/govern1.raw', msg: 0x802 }; // число: FUN_0807b7e0 — cVOAButton (0x2d, 0xf7), 0x802
const MSG_PLUS = 0x2000, MSG_MINUS = 0x2001; // число: FUN_08080160 — сообщения кнопок cVOValueBox
/** Раскладка окон (этап 31, кусок Б — объекты подсказок info-help.ts). */
export const INFO_WIN_LAYOUT = { health: HEALTH, birth: BIRTH, stat: STAT, col: COL, rowKind: ROW_KIND, trashY: TRASH_Y, edu: EDU, food: FOOD, store: STORE, nw: NW } as const;
/** Строки окна еды видны (FoodWindow_RecalcBalance убирает строку без едоков): люди, ламы, ягуары. */
export function foodRowsShown(c: PanelCtx): boolean[] {
  const p = prov(c);
  if (!p) return [false, false, false];
  const n = eaters(p);
  return FOOD_VALUES.map((name, i) => foodRowShown(valueNum(name)(c), n[i]!));
}

export function infoWindowFiles(): string[] {
  return [FONT, RED, EDU.on, EDU.off, VALUE_BOX.plus, VALUE_BOX.plusDown, VALUE_BOX.minus, VALUE_BOX.minusDown, ...FOOD_ICONS, FOOD_LINE, GOVERNOR_BTN.img, GOVERNOR_BTN.pressedImg, JOB_FILES.track, JOB_FILES.knob];
}

function sumLine(x: number, y: number, pct: (c: PanelCtx) => number): Element {
  return { kind: 'custom', paint: (f, c) => {
    const w = Math.trunc((pct(c) * SUM_W) / 100); // число: проценты
    if (w > 0) SUM_RGB.forEach(([r, g, b], i) => fill(f, rgb565(r, g, b), { x, y: y + i, w, h: 1 }));
  } };
}

function valueBox(id: string, x: number, y: number, value: (c: PanelCtx) => number, enabled: (c: PanelCtx) => boolean,
  cmd: ((c: PanelCtx, d: number) => import('../../../core/index.ts').Command | null) | null, ui?: (d: number) => string): Element[] {
  return [
    num(x + VALUE_BOX.nx, y + VALUE_BOX.ny, VALUE_BOX.digits, value),
    // этап 38: ▲/▼ — стрелки одного ящика (box): разгон зажатой — шаг n кадра (cVOValueBox::vslot2; input/repeat.ts)
    { kind: 'button', id: `${id}-plus`, x: x + VALUE_BOX.btnX, y: y + VALUE_BOX.plusY, img: VALUE_BOX.plus, pressedImg: VALUE_BOX.plusDown, msg: MSG_PLUS, when: enabled, box: id, ...(cmd ? { command: (c: PanelCtx, n = 1) => cmd(c, n) } : {}), ...(ui ? { ui: ui(1) } : {}) },
    { kind: 'button', id: `${id}-minus`, x: x + VALUE_BOX.btnX, y: y + VALUE_BOX.minusY, img: VALUE_BOX.minus, pressedImg: VALUE_BOX.minusDown, msg: MSG_MINUS, when: enabled, box: id, ...(cmd ? { command: (c: PanelCtx, n = 1) => cmd(c, -n) } : {}), ...(ui ? { ui: ui(-1) } : {}) },
  ];
}

/** Trash строки j: значение окна (ui.trash) ± 1 в пределах [0, Stored строки] — cVOValueBox::Notify 0x80806a0 (+0x2c0 ± 1,
 *  пределы +0x2c8 / +0x2cc); верхний — Stored (FUN_08082a80: +0x834 = тот же параметр, что число Stored +0x408) 📖; нижний 0 ✅
 *  v2-trash (− ×4 от 3 → 0). ui-строка кнопки — `trash:<j>:<±1>`; null — не кнопка Trash. */
export function trashStep(c: PanelCtx, ui: string | null | undefined, cur: readonly number[] | null | undefined, n = 1): number[] | null {
  const m = /^trash:(\d):(-?1)$/.exec(ui ?? '');
  const p = prov(c);
  if (!m || !p) return null;
  const j = Number(m[1]), t = Array.from({ length: JOBS }, (_, i) => cur?.[i] ?? 0);
  const max = storedInStores(p)[JOB_RESOURCE[j]!] ?? 0;
  t[j] = Math.min(max, Math.max(0, t[j]! + Number(m[2]) * n)); // этап 38: n — шаг разгона зажатой стрелки (vslot2)
  return t;
}
/** Закрытие Province Info: команды trashResource по строкам с Trash > 0 (FUN_080853f0: работы 0…8, ресурс ≠ 7). */
export function trashCommands(c: PanelCtx, trash: readonly number[] | null | undefined): import('../../../core/index.ts').Command[] {
  const out: import('../../../core/index.ts').Command[] = [];
  (trash ?? []).forEach((n, j) => { const r = JOB_RESOURCE[j]; if (n > 0 && r !== undefined && r !== NO_RESOURCE) out.push({ type: 'trashResource', tribe: c.tribe, province: c.province, resource: r, amount: n }); });
  return out;
}
const NO_RESOURCE = 7; // число: GetResource = 7 — у работы нет ресурса (FUN_080853f0: if (iVar2 != 7))

/** Элементы окон Province Info (поверх фона, в порядке построителя). */
export function infoWindows(c: PanelCtx): Element[] {
  const p = prov(c);
  if (!p) return [];
  const out: Element[] = [];
  // здоровье
  const hp = healthPercents(p);
  for (const t of HEALTH_TEXT) out.push({ kind: 'text', x: HEALTH.x + t.x, y: HEALTH.y + t.y, font: FONT, text: x => x.res.str(t.key) });
  const healthName: PanelValueName[] = ['info.health.villagers', 'info.health.army'];
  SUM_LINES.forEach((l, i) => out.push(sumLine(HEALTH.x + l.x, HEALTH.y + l.y, x => valueNum(healthName[i]!)(x) ?? hp[i]!)));
  // рождаемость
  out.push(textBox(BIRTH.x, BIRTH.y, BIRTH.w, BIRTH.h, 1, 'provinfo_birth'));
  out.push(num(BIRTH.x + BIRTH.nx, BIRTH.y, BIRTH.digits, valueNum('info.birthsPerYear')));
  // таблица работ: заголовок — cVOStatisticPanel::vslot1 0x80853a0: PutText provinfo_statheader в (x, y)
  out.push({ kind: 'text', x: STAT.x, y: STAT.y, font: FONT, text: x => x.res.str('provinfo_statheader') });
  const stock = storedInStores(p); // «Stored» — только готовые склады (не постройки и груз) ✅ e7-full, e7-lama
  for (let j = 0; j < JOBS; j++) {
    const r = jobRow(c, p, j), kind = ROW_KIND[j]!, x0 = STAT.x, y0 = STAT.y + STAT.row0 + j * STAT.dy;
    const cell = (col: number, v: (x: PanelCtx) => number | null, red?: boolean) => out.push(num(x0 + col, y0 + STAT.ny, STAT_DIGITS, v, () => !!red));
    cell(COL.slaves, () => r.slaves, r.warn);
    if (kind < ROW_SLAVES_ONLY) { cell(COL.workers, () => r.workers, r.warn); cell(COL.capacity, () => r.capacity); }
    if (kind < ROW_NO_MONTHLY) cell(COL.monthly, valueNum(`info.monthly.${j}` as PanelValueName));
    if (kind === 0) {
      cell(COL.stored, () => stock[JOB_RESOURCE[j]!] ?? 0);
      out.push(...valueBox(`info-trash-${j}`, x0 + COL.trash, y0 + TRASH_Y, x => x.ui.trash?.[j] ?? 0, () => true, null, d => `trash:${j}:${d}`));
    }
  }
  // обучение
  const edu = education(p);
  edu.forEach((e, i) => {
    const y = EDU.y + i * EDU.dy;
    out.push({ kind: 'image', x: EDU.x + EDU.boxX, y, img: e.enabled ? EDU.on : EDU.off, mode: 'copy' });
    out.push(...valueBox(`info-edu-${i}`, EDU.x + EDU.vbX, y + EDU.vbY, () => e.value, () => e.enabled,
      (x, d) => ({ type: 'train', tribe: x.tribe, province: x.province, caste: EDU_CASTES[i]!, count: Math.min(EDU_MAX, Math.max(0, e.value + d)) })));
  });
  // еда
  out.push(textBox(FOOD.x, FOOD.y, FOOD.w, FOOD.th, 0, 'provinfo_food'));
  const n = eaters(p);
  FOOD.rows.forEach((ry, i) => {
    out.push({ kind: 'custom', files: () => [FOOD_ICONS[i]!, FOOD_LINE], paint: (f, x) => {
      const v = valueNum(FOOD_VALUES[i]!)(x);
      if (!foodRowShown(v, n[i]!)) return;
      const icon = x.res.image(FOOD_ICONS[i]!), line = x.res.image(FOOD_LINE);
      const ex = FOOD.x, ey = FOOD.y + ry;
      blit(f, icon, ex, ey + ((FOOD.h - icon.height) >> 1), icon.pal, 'key');
      const lx = ex + FOOD.lineX, ly = ey + ((FOOD.h - line.height) >> 1);
      blit(f, line, lx, ly, line.pal, 'key');
      const sp = v === null ? null : foodBarSpan(v);
      if (!sp) return;
      (v! >= 1 ? FOOD_OK : FOOD_LOW).forEach(([r, g, b], k) => fill(f, rgb565(r, g, b), { x: lx + FOOD_BAR.dx + sp.x0, y: ly + FOOD_BAR.dy + k, w: sp.w, h: 1 }));
    } });
  });
  // склады
  const st = storage(p), full = st.total <= st.used;
  out.push(textBox(STORE.x, STORE.y + STORE.ty, STORE.tw, STORE.th, 1, 'provinfo_store_stored'));
  out.push(num(STORE.x + STORE.hx + STORE.n1, STORE.y + STORE.hy + STORE.ny, STORE.digits, () => st.used, () => full));
  out.push(num(STORE.x + STORE.hx + STORE.n2, STORE.y + STORE.hy + STORE.ny, STORE.digits, () => st.total, () => full));
  out.push({ kind: 'text', x: STORE.x + STORE.slashX, y: STORE.y + STORE.slashY, font: FONT, text: () => '/' }); // литерал DAT_08313738 «/»
  // наместник
  if (provinceHasGovernor(p)) {
    // нажата при governorOn (cVOAButton::Press / Release в построителе) — картинка из состояния, не переключатель интерфейса
    const on = !!p.governorOn;
    out.push({ kind: 'button', id: 'info-governor', x: GOVERNOR_BTN.x, y: GOVERNOR_BTN.y, img: on ? GOVERNOR_BTN.pressedImg : GOVERNOR_BTN.img, pressedImg: GOVERNOR_BTN.pressedImg,
      msg: GOVERNOR_BTN.msg, command: x => ({ type: 'setGovernor', tribe: x.tribe, province: x.province, on: !p.governorOn }) });
    if (on) out.push(...jobWindowElements(p));
  }
  return out;
}

// Окно работ наместника cVOJobWindow (FUN_080833f0; в построителе FUN_0807b7e0 — (0x1e, 0x11b, 0x55×0xf7), в дереве при
// governorOn: +0x103a8 — Press кнопки и подключение окна). Девять cVOLittleSlider в (0, k·0x1d) (ctor), в окне — только
// ползунки включённых работ (cJob +0x10 — Job.unk10; сообщение 0x803 подключает/снимает ползунок k) ✅ кадр gov-on.
// cVOLittleSlider::vslot1 0x8083090 — data/provinfo/csik.raw (AMask) в (0, 0); бегунок cVOLittleDragBox data/provinfo/gomboc.raw
// (AMask) в x = ((v·0xffff / 100) & 0xffff)·(0x52 − ширина бегунка) / 0xffff (FUN_08084180: SetAct), v = keepSum / 100 —
// FUN_080b8fd0: включена ? +0x12 (Job.value) : 0. Ползунок двигает cJobHandler::SetJobKeepSum (Notify 0x8084370, 0x400 + k) —
// команда jobSlider (ввод — jobKnobAt ниже, app/panels/input.ts). Замок (этап 16, В1; app/panels/job-lock.ts): событие ползунка
// sInput 4/2 — нажатие правой (как у cVOBuildingSelection::vslot2 — отмена постановки) — в прямоугольнике ползунка
// (cVOLittleSlider::vslot2 0x8083360, IsInFocus): +0x10c ^= 1 (вид: бегунок cVOLittleDragBox +0x9c), окну — 0xffff → Job.flag
// (+0x11, FUN_080b9020) и, если незапертой осталась одна работа, — её тоже (cVOJobWindow::Notify 0x8084370). Запертый
// бегунок: Paint 0x8082d90 — cGD +0x20 (Alfa) вместо +0x30 (AMask); Process 0x8082b60 — не берётся.
export const JOB_WIN = { x: 0x1e, y: 0x11b, w: 0x55, h: 0xf7, dy: 0x1d, range: 0x52 }; // число: FUN_0807b7e0 — FUN_080833f0(…, 0x1e, 0x11b, 0x55, 0xf7); ctor — шаг 0x1d, дорожка 0x52
export const JOB_FILES = { track: 'data/provinfo/csik.raw', knob: 'data/provinfo/gomboc.raw' } as const;
const SCALE = 0xffff, PCT_JOB = 100; // число: FUN_08084180 — масштаб 0xffff, проценты (keepSum / 100)

/** Значение ползунка по весу работы (FUN_08084180: act +0x118 = вес / 100). */
export const jobSliderAct = (keepSum: number): number => Math.trunc(keepSum / PCT_JOB);
/** Заперт ли ползунок: вид окна (ui.jobLocked), а до первого щелчка замка — Job.flag (построитель 0x807c1a0…) ✅ e105-sliders. */
const jobIsLocked = (c: PanelCtx, j: Job): boolean => c.ui.jobLocked?.includes(j.type) ?? !!j.flag;
/** Место бегунка ползунка работы (FUN_08084180). */
export function jobKnobX(keepSum: number, knobW: number): number {
  const v = jobSliderAct(keepSum);
  return Math.trunc((((Math.trunc((v * SCALE) / PCT_JOB)) & SCALE) * (JOB_WIN.range - knobW)) / SCALE);
}

// Ввод ползунка (cVOLittleDragBox::Process 0x8082b60, cVODragBox::Bound 0x82cf590 / GetXX 0x82cf720, cVOLittleSlider::Notify
// 0x80832a0, cVOJobWindow::Notify 0x8084370) 📖 readable/theocracy.real/cVOLittleDragBox.c, cVOLittleSlider.c, cVOJobWindow.c:
//   нажатие левой (sInput 4/0) на бегунке (IsInFocus) — бегунок взят, запомнена точка взятия (GetRelPointerPos);
//   движение (sInput 1) взятого — x бегунка = указатель − точка взятия (в ползунке), Bound: 0 (+0xe0) … 0x52 (+0xe8) − ширина;
//   GetXX = x·0xffff / (0x52 − ширина) & 0xffff; Notify ползунка: v = 0 (+0x110) + GetXX·(100 (+0x114) − 0) / 0xffff;
//   v ≠ act (+0x118) — сообщение окну работ, act = v; окно работ: SetJobKeepSum(k, v·100 & 0xffff) — команда jobSlider;
//   отпускание (sInput 4/1) — бегунок отпущен. Каждый кадр (0x40) FUN_08084180 ставит бегунки по состоянию (вид — из Job.value).
const JOB_MIN = 0, JOB_MAX = 100; // число: cVOJobWindow ctor — пределы ползунка +0x110 = 0, +0x114 = 100

/** cVODragBox::Bound 0x82cf590: x бегунка в ползунке — в пределах дорожки (0 … 0x52 − ширина). */
export const jobKnobBound = (x: number, knobW: number): number => Math.min(Math.max(x, 0), JOB_WIN.range - knobW);

/** cVODragBox::GetXX 0x82cf720 + cVOLittleSlider::Notify 0x80832a0: x бегунка → проценты ползунка (0…100). */
export function jobSliderPercent(knobX: number, knobW: number): number {
  const span = JOB_WIN.range - knobW;
  const xx = span === 0 ? 0 : Math.trunc((knobX * SCALE) / span) & SCALE;
  return JOB_MIN + Math.trunc((xx * (JOB_MAX - JOB_MIN)) / SCALE);
}

/** cVOJobWindow::Notify 0x8084370: проценты ползунка → вес SetJobKeepSum (param·100 & 0xffff). */
export const jobSliderWeight = (percent: number): number => (percent * PCT_JOB) & SCALE;

/** Бегунок ползунка работы под точкой экрана (Province Info открыт, окно работ в дереве — наместник включён):
 *  работа, x бегунка в ползунке и точка взятия (x указателя относительно бегунка). */
export function jobKnobAt(c: PanelCtx, x: number, y: number): { job: number; knobX: number; grab: number } | null {
  const p = prov(c);
  if (!p || !provinceHasGovernor(p) || !p.governorOn) return null;
  const k = c.res.image(JOB_FILES.knob);
  for (const j of p.jobs) {
    if (!j.unk10 || jobIsLocked(c, j)) continue; // запертый (+0x9c): Process 0x8082b60 сразу выходит
    const kx = jobKnobX(j.value, k.width), sx = JOB_WIN.x + kx, sy = JOB_WIN.y + j.type * JOB_WIN.dy;
    const inWin = x >= JOB_WIN.x && y >= JOB_WIN.y && x < JOB_WIN.x + JOB_WIN.w && y < JOB_WIN.y + JOB_WIN.h; // cVObject: ребёнок отсечён окном
    if (inWin && x >= sx && x < sx + k.width && y >= sy && y < sy + k.height) return { job: j.type, knobX: kx, grab: x - sx };
  }
  return null;
}

/** Ползунок работы под точкой (cVOLittleSlider::vslot2 0x8083360, IsInFocus): прямоугольник ползунка (0, k·0x1d,
 *  0x52 + ширина бегунка, высота бегунка — ctor cVOJobWindow), отсечённый окном работ; только включённые работы. */
export function jobSliderAt(c: PanelCtx, x: number, y: number): number | null {
  const p = prov(c);
  if (!p || !provinceHasGovernor(p) || !p.governorOn) return null;
  const k = c.res.image(JOB_FILES.knob);
  if (!(x >= JOB_WIN.x && y >= JOB_WIN.y && x < JOB_WIN.x + JOB_WIN.w && y < JOB_WIN.y + JOB_WIN.h)) return null;
  for (const j of p.jobs) {
    if (!j.unk10) continue;
    const sy = JOB_WIN.y + j.type * JOB_WIN.dy;
    if (x < JOB_WIN.x + JOB_WIN.range + k.width && y >= sy && y < sy + k.height) return j.type;
  }
  return null;
}

function jobWindowElements(p: Province): Element[] {
  const clip = { x: JOB_WIN.x, y: JOB_WIN.y, w: JOB_WIN.w, h: JOB_WIN.h };
  const out: Element[] = [];
  for (const j of p.jobs) {
    if (!j.unk10) continue; // FUN_080b8fd0 / 0x803: только включённые работы
    const y = JOB_WIN.y + j.type * JOB_WIN.dy;
    out.push({ kind: 'image', x: JOB_WIN.x, y, img: JOB_FILES.track, mode: 'key', clip });
    out.push({ kind: 'custom', files: () => [JOB_FILES.knob], paint: (f, c, a) => {
      const k = c.res.image(JOB_FILES.knob);
      const mode = jobIsLocked(c, j) ? 'alfa' : 'key'; // Paint 0x8082d90: заперт — cGD +0x20 (Alfa), иначе +0x30
      blit(f, k, a.x + JOB_WIN.x + jobKnobX(j.value, k.width), a.y + y, k.pal, mode, { x: a.x + clip.x, y: a.y + clip.y, w: clip.w, h: clip.h });
    } });
  }
  return out;
}

/** Поля расчётных чисел правил (места PanelValueMap) на экране — для документа и масок сверки: «Births per year»,
 *  «Monthly» строк 0…6, полосы еды видимых строк. Остальное окно рисуется из состояния. */
export function infoValueRects(c: PanelCtx): { name: PanelValueName; rect: Rect }[] {
  const p = prov(c);
  const out: { name: PanelValueName; rect: Rect }[] = [{ name: 'info.birthsPerYear', rect: { x: BIRTH.x + BIRTH.nx, y: BIRTH.y, w: BIRTH.digits * NW, h: NUM_H } }];
  for (let j = 0; j < JOBS; j++) if (ROW_KIND[j]! < ROW_NO_MONTHLY)
    out.push({ name: `info.monthly.${j}` as PanelValueName, rect: { x: STAT.x + COL.monthly, y: STAT.y + STAT.row0 + j * STAT.dy + STAT.ny, w: STAT_DIGITS * NW, h: NUM_H } });
  const n = p ? eaters(p) : [0, 0, 0];
  const lh = c.res.image(FOOD_LINE).height;
  FOOD.rows.forEach((ry, i) => {
    // полоса: с x + 2 из Paint, но при длине 0 cGD::Frame ставит точку и в x + 1 (foodBarSpan) — поле с x + 1
    if (n[i]) out.push({ name: FOOD_VALUES[i]!, rect: { x: FOOD.x + FOOD.lineX + FOOD_BAR.dx - 1, y: FOOD.y + ry + ((FOOD.h - lh) >> 1) + FOOD_BAR.dy, w: FOOD_BAR.max + 1, h: SUM_RGB.length } }); // число: точка x − 1 у Frame нулевой ширины
  });
  return out;
}
const NUM_H = 0xc; // число: cVONumberWindow — высота 0xc (аргумент конструктора)
