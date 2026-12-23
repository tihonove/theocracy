// Этап 79: набор `npm run check:sim` — все файлы тестов со сверкой порта (записи эталона, хэши, кадры, снимки, симуляция на
// файлах игры), С файлами игры и work/. Набор вычисляется на лету по тексту тестов, не списком имён: файл tests/**/*.test.ts
// (кроме tests/full/ — живой эталон) входит, если его код (без комментариев) или код его локальных библиотек (относительные
// импорты внутри tests/, транзитивно) несёт признак сверки из SIGNS: читает work/ (записи, сохранения, кадры эталона), записи
// stages/*/out/records*, манифесты записей и кадров (manifest-*.sha256, refs), состояния эталона port/states/oracle, записи
// tests/data/*.json, снимки (toMatchSnapshot, __snapshots__), гоняет модуль симуляции или всю игру (AppSession), есть
// условный пропуск skipIf/runIf (в check:ci такой тест не идёт).
// Файлы CI_SET с признаком идут И в check:sim (заход 2, вердикт валидатора): check:ci прячет файлы игры и work/, и сверки в
// них стоят под skipIf/runIf — в check:ci они пропускаются. Дублирование дёшево (весь CI-набор ~35 с).
// Деление по времени: SLOW — явный список долгих файлов (с причиной) → `check:sim:all`; всё остальное с признаком,
// в том числе новый файл, — в быстрый `check:sim`. Сторож — tests/sim-set.test.ts; что и почему — stages/79-check-sim/out/research.md.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { scan } from './lib/scan.ts';
import { CI_SET } from './ci-set.ts';
import { MODULES } from '../src/modules.ts';

/** Признак сверки: имя, что значит, проверка по токену кода (строка или идентификатор; комментарии не в счёт). */
export interface Sign { name: string; why: string; str?: RegExp; id?: RegExp; imports?: RegExp }
/** Каталоги модулей симуляции (src/modules.ts, слой sim): src/core, src/economy, …, states. */
const SIM_DIRS = MODULES.filter(m => m.layer === 'sim').map(m => m.dir);
const SIM_IMPORT = new RegExp(`^(${SIM_DIRS.map(d => d.replace(/[/.]/g, '\\$&')).join('|')})/`);
export const SIGNS: readonly Sign[] = [
  { name: 'work', why: 'читает общий work/ — записи, сохранения и кадры, снятые с эталона',
    id: /^(workDir|workFile|workFileStatus|listedWorkFiles|readOracleDescs)$/, str: /THEO_WORK|workspace\/theocracy\/work(\/|$)/ },
  { name: 'records', why: 'читает записи эталона stages/*/out/records*',
    str: /(^|\/)records(-[\w-]+)?(\/|$)/ },
  { name: 'manifest', why: 'сверяет с манифестом записей или кадров эталона (manifest-*.sha256, refs)',
    str: /manifest-[\w-]+\.sha256|(^|\/)refs(\.sha256|\/|$)/ },
  { name: 'oracle-states', why: 'состояния эталона port/states/oracle (файлы — в work/, со сверкой sha256)',
    id: /^(oracleStates|stateFile|STATES_DIR)$/, str: /states\/oracle/ },
  { name: 'data', why: 'записи, снятые с эталона и сохранённые в tests/data/*.json',
    str: /(^|\/)data\/[\w.-]+\.json$/ },
  { name: 'snapshot', why: 'снимок (регрессия картинки или чисел): toMatchSnapshot / __snapshots__',
    id: /^(toMatchSnapshot|toMatchFileSnapshot|toMatchInlineSnapshot)$/, str: /__snapshots__/ },
  { name: 'sim', why: 'гоняет модуль симуляции (src/modules.ts, слой sim) на данных игры: числа — сверенные в эталоне (verified.md, записи) или по коду оригинала',
    imports: SIM_IMPORT },
  { name: 'app', why: 'гоняет всю игру через AppSession (src/app/session.ts) — симуляция на файлах игры (новая партия, такты, миссии)',
    id: /^AppSession$/ },
  { name: 'skipif', why: 'тест под условием (skipIf/runIf — обычно по наличию файлов игры или work/): в check:ci он молча пропускается, здесь идёт с файлами',
    id: /^(skipIf|runIf)$/ },
];



/**
 * Явные исключения из распространения признака по импортам (с причиной). Признак самой библиотеки на импортёров не
 * переносится; импортёр получает признак, только если сам называет её признаковые имена (workDir, workFile, …).
 */
export const NO_PROPAGATE: Readonly<Record<string, string>> = {
  'tests/lib/data.ts': 'словарь путей: workDir/workFile (work/) рядом с gameFile (только файлы игры); признак — по именам, которые файл из него берёт',
};

/**
 * Долгие файлы сверок → `check:sim:all` (не в быстрый `check:sim`). Ключ — файл, значение — причина. Новый файл сверки
 * сюда не попадает сам: по умолчанию он в быстром наборе.
 */
export const SLOW: Readonly<Record<string, string>> = {
  // время — полный прогон 2026-12-20 (два воркера), stages/79-check-sim/out/times-full.json; заход 2 (+29: вид/ввод/звук
  // веб-режима и виды лабораторий аспектов) — время по прогону check:sim 2026-12-20
  'tests/ai-lab.test.ts': 'вид лаборатории ИИ (снимки); ИИ ловят ai-*/ai-tactics-* в быстром наборе, 8 с',
  'tests/ai-tactics-lab.test.ts': 'вид боя против ИИ в лаборатории (снимки); тактику ловят ai-tactics-* в быстром наборе, 6 с',
  'tests/anim-lab.test.ts': '«живая карта»: анимации воды, птиц (вид), 7 с',
  'tests/app-frame-version.test.ts': 'версия кадра AppSession (когда перерисовывать — вид), 15 с',
  'tests/combat-grid-cache.test.ts': 'кэш сетки = построенной заново (оптимизация, не правило), 244 с',
  'tests/combat-lab.test.ts': 'вид лаборатории боя на собранных состояниях (снимки); правила боя ловят combat-*/team-*/*-oracle в быстром наборе, 12 с',
  'tests/dragon-lab.test.ts': 'вид лаборатории дракона М6 (снимки), 5 с',
  'tests/economy-lab.test.ts': 'вид лаборатории экономики и снимки таблиц; правила ловят economy-* и сверки в быстром наборе, 26 с',
  'tests/feedback-69-circles-frames.test.ts': 'кадры кружков отряда против эталона (вид), 51 с',
  'tests/feedback-71-spells-fx-lab.test.ts': 'вид заклинаний (частицы) в лаборатории; сверка — feedback-71-spells-fx-oracle в быстром наборе, 7 с',
  'tests/feedback-71-spells-men-lab.test.ts': 'вид заклинаний на людях в лаборатории; сверка — feedback-71-spells-men-oracle в быстром наборе, 6 с',
  'tests/feedback-71-spells-s-lab.test.ts': 'вид заклинаний в лаборатории (кадры); сверка — feedback-71-*-oracle в быстром наборе, 10 с',
  'tests/feedback-71-stars1-lab.test.ts': 'вид Stars1 в лаборатории; сверка — feedback-71-stars1-oracle в быстром наборе, 4 с',
  'tests/hotkeys-69-keys.test.ts': 'клавиши (ввод), 3 с',
  'tests/hotkeys-69-keys2.test.ts': 'клавиши (ввод), 4 с',
  'tests/hotkeys-69-web.test.ts': 'клавиши в классике и веб-режиме (ввод), 38 с',
  'tests/input-province.test.ts': 'ввод провинции → камера и выделение (ввод), 7 с',
  'tests/lab-catalog.test.ts': 'каталог состояний и сессия лаборатории по всем состояниям, 261 с',
  'tests/lab-frame-views.test.ts': 'виды-кадры лаборатории на подставном canvas (вид), 7 с',
  'tests/lightning-lab.test.ts': 'вид лаборатории молнии (снимки); сверка — combat-lightning-oracle, 4 с',
  'tests/magic-exact-lab.test.ts': 'вид лаборатории «заклинание кадр в кадр»; сама сверка — magic-exact в быстром наборе, 24 с',
  'tests/magic-lab.test.ts': 'вид лаборатории магии на собранных состояниях (снимки кадров); правила магии ловят magic-*/verify-*/*-oracle в быстром наборе, 12 с',
  'tests/panels-lab.test.ts': 'матрица «вид панели × состояние каталога» (вид), 178 с',
  'tests/perf72-guard.test.ts': 'счётчики операций на кадр (скорость, не правило), 60 с',
  'tests/platform/disc-real.test.ts': 'чтение настоящих образов диска (платформа), 19 с',
  'tests/playthrough-lab.test.ts': 'вид лаборатории play на состояниях партии (снимки), 15 с',
  'tests/playthrough/lab-smoke.test.ts': 'дымовой прогон каждого вида лаборатории, 53 с',
  'tests/playthrough/p2-sound.test.ts': 'журнал звуков и CD сквозной партии (слой звука), 28 с',
  'tests/playthrough/p3-sound.test.ts': 'журнал звуков и CD сквозной партии 3 (слой звука), 30 с',
  'tests/province-view.test.ts': 'экран провинции против кадров эталона (вид), 72 с',
  'tests/punt-lab.test.ts': 'вид лаборатории лодки испанцев (снимки); сверка — punt-oracle в быстром наборе, 4 с',
  'tests/pyramid-priest-76-assign.test.ts': 'перебор назначений жрецов по таблице из кода оригинала, 85 с; правку ловят pyramid-priest-76-oracle/-game в быстром наборе',
  'tests/realm-panels-lab.test.ts': 'матрица «окно Realm × состояние каталога» (вид), 195 с',
  'tests/shell-lab-matrix.test.ts': 'матрица «вид этапа 6 × состояние каталога» (вид), 269 с',
  'tests/smooth-scroll-mut53.test.ts': 'плавная прокрутка веб-режима (вид/ввод), 6 с',
  'tests/sound/extract-sync.test.ts': 'производные документы звука = генератору (слой звука), 6 с',
  'tests/sound/lab.test.ts': 'вид лаборатории звука (слой звука), 12 с',
  'tests/sound/module.test.ts': 'модуль звука (слой звука), 3 с',
  'tests/sound/music-app.test.ts': 'музыка в приложении (слой звука), 3 с',
  'tests/sound/music-lab.test.ts': 'вид лаборатории музыки (слой звука), 4 с',
  'tests/sound/page-ui.test.ts': 'звук на странице (слой звука), 4 с',
  'tests/sound/scenarios.test.ts': 'сценарии звука против эталона (слой звука), 14 с',
  'tests/sound/shell-sounds-40.test.ts': 'звуки оболочки (слой звука), 4 с',
  'tests/sweep-92-classic.test.ts': 'перебор: 44 провинции × (хозяин + 4 точки входа) через AppSession, камера на каждую постройку, классика (этап 92), ~5,5 мин',
  'tests/sweep-92-web.test.ts': 'перебор: 44 провинции × (хозяин + 4 точки входа) через AppSession, камера на каждую постройку, веб-режим (этап 92), ~5,5 мин',
  'tests/sweep-92.test.ts': 'этап 92, перебор (время — один воркер, 2026-12-23): 692 состояния каталога (все, что есть в work/) и 16808 сочетаний «тип × стадия × племя × вид × палитра» (вид), ~75 с',
  'tests/terrain-cache.test.ts': 'кэш земли = рисованию с нуля (оптимизация вида), 69 с',
  'tests/view-intro.test.ts': 'заставка Prophecy (вид), 8 с',
  'tests/wide-edges.test.ts': 'края экрана веб-режима (вид/ввод), 6 с',
  'tests/wide-layout.test.ts': 'логический кадр веб-режима W×600 (вид), 4 с',
  'tests/wide-merge51.test.ts': 'аудит слияния веб-режима с этапом 51 (вид), 2 с',
  'tests/wide-province.test.ts': 'широкая провинция веб-режима (вид), 18 с',
  'tests/wide-realm-compose.test.ts': 'перенос кадра широкого Realm (вид веб-режима), 34 с',
  'tests/wide-realm-fill.test.ts': 'заливка широкого Realm (вид веб-режима), 6 с',
  'tests/wide-realm-quilt.test.ts': 'сборка широкого Realm из кусков (вид веб-режима), 3 с',
  'tests/wide-realm-windows.test.ts': 'окна широкого Realm (вид веб-режима), 5 с',
  'tests/wide-screens.test.ts': 'экраны веб-режима при двух ширинах (вид), 8 с',
  'tests/wide-slide-input.test.ts': 'ввод веб-режима: сдвиг карты (ввод), 8 с',
  'tests/windows-cursors.test.ts': 'курсоры окон (вид/ввод), 5 с',
  'tests/windows-lab.test.ts': 'матрица «окно × состояние каталога» (вид), 148 с',
};

export interface Entry { file: string; signs: string[]; via: string[] }

const port = resolve(import.meta.dirname, '..');
const toRel = (abs: string) => relative(port, abs).split(sep).join('/');

function walk(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir).sort()) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) walk(p, out); else out.push(toRel(p));
  }
  return out;
}

/** Все файлы тестов vitest вне tests/full/ (как include/exclude vitest.config.ts без THEO_FULL). */
export function testFiles(): string[] {
  return walk(join(port, 'tests')).filter(f => f.endsWith('.test.ts') && !f.startsWith('tests/full/')).sort();
}

interface Own { signs: Set<string>; imports: string[] }
const ownCache = new Map<string, Own>();
/** Свои признаки файла (по токенам кода) и его локальные импорты внутри tests/ (пути от port/). */
function own(file: string): Own {
  const hit = ownCache.get(file);
  if (hit) return hit;
  const { tokens, imports } = scan(readFileSync(join(port, file), 'utf8'));
  const signs = new Set<string>();
  for (const t of tokens) {
    if (t.kind !== 'str' && t.kind !== 'id') continue;
    for (const s of SIGNS) if ((t.kind === 'str' ? s.str : s.id)?.test(t.text)) signs.add(s.name);
  }
  const resolved = imports.map(i => i.spec).filter(s => s.startsWith('.')).map(s => toRel(resolve(dirname(join(port, file)), s)));
  for (const s of SIGNS) if (s.imports && resolved.some(f => s.imports!.test(f))) signs.add(s.name);
  const local = resolved.filter(f => f.startsWith('tests/') && f.endsWith('.ts') && existsSync(join(port, f)));
  const r = { signs, imports: [...new Set(local)] };
  ownCache.set(file, r);
  return r;
}

/** Признаки файла с учётом локальных библиотек: какие признаки и через какие библиотеки. */
export function entry(file: string): Entry {
  const signs = new Set(own(file).signs), via: string[] = [];
  const seen = new Set([file]), queue = [...own(file).imports];
  while (queue.length) {
    const lib = queue.shift()!;
    if (seen.has(lib)) continue;
    seen.add(lib);
    if (lib in NO_PROPAGATE) continue;
    const o = own(lib);
    if (o.signs.size) { via.push(lib); for (const s of o.signs) signs.add(s); }
    queue.push(...o.imports);
  }
  return { file, signs: [...signs].sort(), via: via.sort() };
}

export interface Sets {
  /** Все файлы тестов (кроме tests/full/). */
  all: string[];
  /** Файлы с признаком сверки (с признаками). */
  signed: Entry[];
  /** check:sim — быстрые: признак, не SLOW (файлы CI_SET с признаком — тоже). */
  fast: string[];
  /** check:sim:all — долгие (SLOW). */
  slow: string[];
  /** Только в check:ci (без признака). */
  ciOnly: string[];
  /** Файлы с признаком, которые есть и в check:ci (CI_SET), и в check:sim(:all). */
  both: string[];
  /** Ни в check:ci, ни в check:sim (нет признака). */
  outside: string[];
}

export function simSets(): Sets {
  const all = testFiles();
  const signed = all.map(entry).filter(e => e.signs.length);
  const ci = new Set(CI_SET);
  const sim = signed.map(e => e.file);
  const simSet = new Set(sim);
  return {
    all, signed,
    fast: sim.filter(f => !(f in SLOW)),
    slow: sim.filter(f => f in SLOW),
    ciOnly: all.filter(f => ci.has(f) && !simSet.has(f)),
    both: sim.filter(f => ci.has(f)),
    outside: all.filter(f => !ci.has(f) && !simSet.has(f)),
  };
}

