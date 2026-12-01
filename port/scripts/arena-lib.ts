// Арена-минимум (этап 43, критерий 4): партия Prophecy без игрока N лет → сводка по племенам по годам. База для порогов
// своего ИИ (этапы 44–46): тот же сид → те же числа. Запуск — scripts/arena.ts; тест сводки — tests/ai2/arena.test.ts.
//
// «Без игрока» (решено без человека, stages/43-ai2-design/out/assumptions.md, «Каркас и арена»): племя игрока (0) есть, но
// не отдаёт ни одной команды хозяйства или войны. Харнесс жмёт только то, без чего время Realm стоит:
//   - время на паузе (старт партии, выход из провинции) — `resume`;
//   - миссия ввела игрока в провинцию — `leaveProvince` в следующем такте;
//   - осада провинции игрока (Realm +0x5c0 > 0 запирает время, пока игрок не войдёт) — `enterProvince` в осаждённую и выход.
// Исход партии (игрок проиграл — обычно голод в Halls of Freedom за ~2,3 года) записывается, а партия идёт дальше: флаг
// исхода харнесс возвращает в «играем», чтобы ИИ жили все N лет (ядро после исхода сутки не считает).
// Шаг — сутки Realm за такт (dt = мс_на_сутки, как tests/lib/realm.ts runDays): кадров провинции нет — быстро.

import {
  menOf, newGame, isAlive, provinceStock, resolveModules, RESOURCE_NAMES, stepInPlace, timerLocked, CASTES, DAYS_PER_YEAR,
  type Command, type GameEvent, type GameState, type ModuleSet, type Params,
} from '../src/core/index.ts';
import { AI2_ENV, PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { isMaterialized, observe, type Chain } from '../src/ai2/index.ts';
import { storeFreeSpace } from '../src/economy/index.ts';
import { INIT_DAT } from '../src/app/session.ts';
import { F } from '../src/realm/model.ts';
import { STATE } from '../src/ai/index.ts';
import type { FileSource } from '../src/view/index.ts';
import { soakWorld } from '../tests/playthrough/lib/soak-world.ts';
import type { BuildEnv } from '../states/built/index.ts';

/** Племена сводки: 0…7 (6 — испанцы, 7 — нейтралы). */
export const ARENA_TRIBES = 8;
/** Зерно ГСЧ новой партии Prophecy (RandomServer = (0, 0x2a), core/newgame.ts) — сид по умолчанию. */
export const DEFAULT_SEED = 42;

export interface TribeRow {
  tribe: number;
  /** Провинций во владении. */
  provinces: number;
  /** Живые люди племени в провинциях (списки men[племя] всех провинций и точек входа) и в отрядах Realm. */
  people: number;
  /** То же по кастам (имя касты → число), только ненулевые. */
  castes: Record<string, number>;
  /** Отряды Realm племени. */
  units: number;
  /** «Армия числом» оригинального ИИ: Σ армий cAIProvince своих провинций (память empireAI; пока автомат на шаге 0 — 0)
   *  + Σ армий-чисел отрядов Realm. У своего ИИ (ai=own) памяти автомата нет в деле — для племён 1…5 это 0. */
  armyNumber: number;
  /** Люди в памяти ИИ (empireAI.men — герои вне провинций). */
  aiMen: number;
  /** Запасы своих провинций (Σ stock построек + груз людей, provinceStock — «Stored»): corn, meat, wood, stone, gold, jade. */
  stock: Record<string, number>;
  /** Казна (tribes[t].jewel) и мана (Σ 5 сфер). */
  jewel: number; mana: number;
  /** Жив: есть провинция, человек или отряд. */
  alive: boolean;
}

export interface YearRow { year: number; day: number; tribes: TribeRow[] }

export interface ArenaReport {
  years: number; ai: string; seed: number; modules: string;
  /** Длительность прогона, мс (не входит в сравнение воспроизводимости). */
  wallMs: number;
  /** Исходы партии игрока: «lost на день N (код)». */
  outcomes: string[];
  /** Действия харнесса (не решения игрока): resume / leave / enterSiege — сколько раз. */
  harness: Record<string, number>;
  rows: YearRow[];
  /** Метрики хозяйства (только с `metrics: true`; этап 44) — без них отчёт побайтно как у этапа 43. */
  metrics?: ArenaMetrics;
}

/** Цепочки порогов Ц-1 этапа 44: работающие постройки еды, дерева, камня; школы/казармы с учениками. */
export const METRIC_CHAINS = ['food', 'wood', 'stone'] as const satisfies readonly Chain[];

/** Метрики хозяйства племени на срез (конец суток материализации или конец года). */
export interface EconRow {
  tribe: number;
  provinces: number;
  people: number;
  /** corn + meat провинций племени (provinceStock). */
  food: number;
  /** Смертей от голода (события starved в провинциях племени) с прошлого среза. */
  starved: number;
  /** Родилось (события born) с прошлого среза. */
  born: number;
  /** Готовых построек цепочки с назначенными работниками (Ц-1). */
  staffed: Record<(typeof METRIC_CHAINS)[number], number>;
  /** Школ, казарм, дворцов, пирамид, логов с учениками (Ц-1). */
  schoolsWithStudents: number;
  /** С-1 за период: пар «провинция × ресурс × сутки», где на добыче ресурса стоят работники (den), и из них — где он стоит на
   *  пределе склада (num): в складах провинции места нет или все добывающие с работниками заполнены до своей вместимости. */
  capped: { num: number; den: number };
}

export interface EconSlice { label: string; day: number; tribes: EconRow[] }

export interface ArenaMetrics {
  /** Срез «старт» — конец суток материализации своего ИИ (нет — не было материализации). */
  start: EconSlice | null;
  years: EconSlice[];
}

/** Племена своего ИИ (1…5 в Prophecy без игрока). */
const ECON_TRIBES = [1, 2, 3, 4, 5];
const FOOD_RES = [RESOURCE_NAMES.indexOf('corn'), RESOURCE_NAMES.indexOf('meat')];
const STORED = RESOURCE_NAMES.indexOf('jewel');

/** Счётчики периода по племенам. */
interface Tally { starved: number; born: number; num: number; den: number }
export const newTally = (): Tally[] => ECON_TRIBES.map(() => ({ starved: 0, born: 0, num: 0, den: 0 }));

/** Срез метрик. */
function econSlice(s: GameState, params: Params, label: string, tally: Tally[]): EconSlice {
  const provs = s.save.game.realm.provinces.items;
  return {
    label, day: s.save.game.realm.day,
    tribes: ECON_TRIBES.map((t, k) => {
      const o = observe(s, t, { rules: AI2_ENV.rules, params });
      const staffed = Object.fromEntries(METRIC_CHAINS.map(c => [c, o.provinces.reduce((a, p) => a + p.chains[c].staffed, 0)])) as EconRow['staffed'];
      let food = 0;
      provs.forEach(p => { if (p.owner === t) { const st = provinceStock(p); food += FOOD_RES.reduce((a, r) => a + st[r], 0); } });
      return {
        tribe: t, provinces: provs.filter(p => p.owner === t).length, people: tribeRow(s, t).people, food,
        starved: tally[k].starved, born: tally[k].born, staffed,
        schoolsWithStudents: o.provinces.reduce((a, p) => a + p.schools.filter(x => x.students > 0).length, 0),
        capped: { num: tally[k].num, den: tally[k].den },
      };
    }),
  };
}

/** С-1 за сутки: пары «провинция × ресурс» своих племён, где на добыче работники, и где ресурс на пределе склада. */
export function countCapped(s: GameState, params: Params, tally: Tally[]): void {
  const rules = AI2_ENV.rules;
  s.save.game.realm.provinces.items.forEach(p => {
    const k = ECON_TRIBES.indexOf(p.owner);
    if (k < 0) return;
    const full = storeFreeSpace(p, params) <= 0;
    for (let r = 0; r < STORED; r++) {
      const prod = p.buildings.filter(b => !b.underConstruction && !b.unkB9 && b.tribe === p.owner
        && rules.building(b.type, params).resource === r && b.assignedMen.some(n => n > 0));
      if (!prod.length) continue;
      tally[k].den++;
      if (full || prod.every(b => b.stock[r] >= b.capacity)) tally[k].num++;
    }
  });
}

const STOCK_NAMES = RESOURCE_NAMES.slice(0, RESOURCE_NAMES.indexOf('jewel'));

/** Сводка по племени `t` в состоянии `s`. */
export function tribeRow(s: GameState, t: number): TribeRow {
  const g = s.save.game, provs = g.realm.provinces.items;
  const castes: Record<string, number> = {};
  let people = 0;
  const count = (m: ReturnType<typeof menOf>[number]) => {
    if (m.tribe !== t || !isAlive(m) || m.cur[0] <= 0) return;
    people++;
    const name = CASTES[m.caste] ?? `caste${m.caste}`;
    castes[name] = (castes[name] ?? 0) + 1;
  };
  for (const p of provs) {
    if (p.men[t]) for (const m of menOf(p.men[t])) count(m);
    for (const e of p.enterPositions) for (const m of menOf(e.men)) count(m);
  }
  let units = 0, armyNumber = 0;
  for (const u of g.realm.realmUnits.items) {
    if (u.fields[F.tribe] !== t) continue;
    units++;
    armyNumber += u.fields[F.army];
    for (const m of menOf(u.men)) count(m);
  }
  const own = provs.map((p, i) => [p, i] as const).filter(([p]) => p.owner === t);
  const ai = g.empireAI[t];
  // шаг 0 автомата (начало): армии cAIProvince ещё не расставлены — в памяти мусор 0xAAAAAAAA (init.dat), не считаем
  if (ai && ai.state !== STATE.init) for (const [, i] of own) armyNumber += ai.provinces[i]?.army ?? 0;
  const stock: Record<string, number> = Object.fromEntries(STOCK_NAMES.map(n => [n, 0]));
  for (const [p] of own) provinceStock(p).forEach((v, r) => { if (r < STOCK_NAMES.length) stock[STOCK_NAMES[r]] += v; });
  const tr = g.tribes[t];
  return {
    tribe: t, provinces: own.length, people, castes, units, armyNumber, aiMen: ai ? menOf(ai.men).length : 0, stock,
    jewel: tr?.jewel ?? 0, mana: tr ? tr.mana.reduce((a, b) => a + b, 0) : 0,
    alive: own.length > 0 || people > 0 || units > 0,
  };
}

export const yearRow = (s: GameState, year: number): YearRow => ({
  year, day: s.save.game.realm.day, tribes: Array.from({ length: ARENA_TRIBES }, (_, t) => tribeRow(s, t)),
});

export interface ArenaOptions {
  files: FileSource;
  years: number;
  /** Реализация шва ai: original | own. */
  ai: string;
  seed?: number;
  /** Набор остальных модулей (по умолчанию — страницы игры, PLAY_MODULES); `ai=` в нём заменяется на `ai`. */
  modules?: string;
  /** Набор собран — до первого такта (тесты: шпион на think). */
  wrap?(mods: ModuleSet): void;
  /** После каждых суток (тесты: инварианты). */
  onDay?(s: GameState, ev: readonly GameEvent[], mods: ModuleSet): void;
  /** Метрики хозяйства (этап 44): срез «старт» и по годам. */
  metrics?: boolean;
  /** Правка стартового состояния до первого такта (этап 44: состояния каталога states/built/ai2.ts для сценариев своего ИИ;
   *  env — как у каталога лаборатории: параметры, набор арены, набор со своим ИИ, мир такта). */
  start?(s: GameState, env: BuildEnv): GameState | void;
  /** Загрузить карты провинций своих племён до первого такта (этап 44: свой ИИ ставит постройки по правилу места игрока —
   *  без карты не строит). По умолчанию — при ai=own; при ai=original карт нет, как у этапа 43. */
  maps?: boolean;
}

/** Набор модулей арены: PLAY_MODULES (или свой) с ai=`ai`. */
export function arenaModules(ai: string, base = PLAY_MODULES): string {
  return [...base.split(',').filter(p => p && !p.startsWith('ai=')), `ai=${ai}`].join(',');
}

/** Новая партия Prophecy с сидом ГСЧ правил (RandomServer). */
export function arenaStart(init: Uint8Array, seed = DEFAULT_SEED): GameState {
  const s = newGame(init);
  s.rng.main = { count: 0, x: seed >>> 0 };
  return s;
}

/** Тактов подряд без суток — харнесс не сумел пустить время (ошибка, а не вечный цикл). */
const STUCK_STEPS = 16;

/** Партия без игрока `years` лет; сводка — на старте (год 0) и в конце каждого года (365 суток). */
export async function runArena(o: ArenaOptions): Promise<ArenaReport> {
  const t0 = Date.now(), seed = o.seed ?? DEFAULT_SEED, modules = arenaModules(o.ai, o.modules);
  let s = arenaStart(await o.files.read(INIT_DAT), seed);
  const sw = await soakWorld(o.files, () => s);
  if (o.start) s = o.start(s, { params: sw.params, modules: resolveModules(modules, REGISTRY), own: resolveModules(arenaModules('own', o.modules), REGISTRY), world: sw.world }) ?? s;
  if (o.maps ?? o.ai === 'own') {
    const provs = s.save.game.realm.provinces.items;
    for (let i = 0; i < provs.length; i++) if (ECON_TRIBES.includes(provs[i].owner)) await sw.prepare(s, i);
  }
  const mods = resolveModules(modules, REGISTRY);
  mods.economy.loaded?.(s, sw.params);
  o.wrap?.(mods);
  const rep: ArenaReport = { years: o.years, ai: o.ai, seed, modules, wallMs: 0, outcomes: [], harness: {}, rows: [yearRow(s, 0)] };
  const press = (k: string) => { rep.harness[k] = (rep.harness[k] ?? 0) + 1; };
  const start = s.save.game.realm.day, end = start + o.years * DAYS_PER_YEAR;
  let next = 1, stuck = 0;
  const metrics: ArenaMetrics | undefined = o.metrics ? { start: null, years: [] } : undefined;
  let tally = newTally();
  // «старт» — конец суток, в которые все племена своего ИИ материализованы (у оригинального ИИ — не бывает)
  const own = o.ai === 'own';
  while (s.save.game.realm.day < end) {
    const day = s.save.game.realm.day;
    const cmds: Command[] = [];
    if (s.screen.kind === 'province') { cmds.push({ type: 'leaveProvince' }); press('leave'); }
    else if (s.save.game.realm.unk5c0 > 0) {
      const i = s.save.game.realm.provinces.items.findIndex(p => p.underAttack);
      if (i >= 0) { await sw.prepare(s, i); cmds.push({ type: 'enterProvince', province: i }); press('enterSiege'); }
    } else if (timerLocked(s.timer)) { cmds.push({ type: 'resume' }); press('resume'); }
    const ev = stepInPlace(s, { dtUs: s.save.game.realm.msPerDay * 1000, commands: cmds }, mods, sw.params, sw.world); // число: мс → мкс
    for (const e of ev) {
      if (e.type === 'enteredProvince') await sw.prepare(s, e.province);
      // после исхода он повторяется каждые сутки (флаг сбрасывает харнесс) — пишем первый каждого вида
      const key = e.type === 'outcome' ? `${e.result} (код ${e.code ?? '—'})` : null;
      if (key && !rep.outcomes.some(x => x.startsWith(key))) rep.outcomes.push(`${key} на день ${s.save.game.realm.day - start}`);
    }
    stuck = s.save.game.realm.day === day ? stuck + 1 : 0;
    if (stuck > STUCK_STEPS) throw new Error(`арена: время стоит ${stuck} тактов (день ${s.save.game.realm.day}, экран ${s.screen.kind})`);
    if (s.flow !== 'playing') s.flow = 'playing';
    o.onDay?.(s, ev, mods);
    if (metrics) {
      const owner = (i: number) => s.save.game.realm.provinces.items[i]?.owner ?? -1;
      for (const e of ev) {
        const k = e.type === 'starved' || e.type === 'born' ? ECON_TRIBES.indexOf(owner(e.province)) : -1;
        if (k >= 0) { if (e.type === 'starved') tally[k].starved++; else if (e.type === 'born') tally[k].born += e.count; }
      }
      if (s.save.game.realm.day !== day) countCapped(s, sw.params, tally);
      if (own && !metrics.start && s.save.game.realm.day !== day && ECON_TRIBES.every(t => isMaterialized(s, t))) {
        metrics.start = econSlice(s, sw.params, 'старт', tally);
        tally = newTally();
      }
    }
    while (next <= o.years && s.save.game.realm.day >= start + next * DAYS_PER_YEAR) {
      rep.rows.push(yearRow(s, next));
      if (metrics) { metrics.years.push(econSlice(s, sw.params, `год ${next}`, tally)); tally = newTally(); }
      next++;
    }
  }
  if (metrics) rep.metrics = metrics;
  rep.wallMs = Date.now() - t0;
  return rep;
}

// ------------------------------------------------------------------ вывод

const TRIBE_NAMES = ['0 игрок', '1', '2', '3', '4', '5', '6 испанцы', '7 нейтралы'];
const tribeName = (t: number) => TRIBE_NAMES[t] ?? String(t);

/** Таблица Markdown: строка — год × племя. */
export function markdownTable(rep: ArenaReport): string {
  const head = ['год', 'племя', 'пров.', 'люди', 'армия числом', 'отряды', 'герои ИИ', ...STOCK_NAMES, 'казна', 'мана', 'жив'];
  const lines = [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`];
  for (const y of rep.rows) for (const r of y.tribes)
    lines.push(`| ${[y.year, tribeName(r.tribe), r.provinces, r.people, r.armyNumber, r.units, r.aiMen, ...STOCK_NAMES.map(n => r.stock[n]), r.jewel, r.mana, r.alive ? 'да' : 'нет'].join(' | ')} |`);
  return lines.join('\n');
}

/** Метрики хозяйства (этап 44): срез × племя. */
export function econTable(m: ArenaMetrics): string {
  const head = ['срез', 'племя', 'пров.', 'люди', 'corn+meat', 'голод†', 'родилось', ...METRIC_CHAINS.map(c => `${c}·раб.`), 'школы·уч.', 'склад на пределе'];
  const lines = [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`];
  for (const sl of [...(m.start ? [m.start] : []), ...m.years]) for (const r of sl.tribes)
    lines.push(`| ${[sl.label, r.tribe, r.provinces, r.people, r.food, r.starved, r.born, ...METRIC_CHAINS.map(c => r.staffed[c]), r.schoolsWithStudents,
      r.capped.den ? `${r.capped.num}/${r.capped.den}` : '—'].join(' | ')} |`);
  return lines.join('\n');
}

/** Люди по кастам (только ненулевые), по годам. */
export function casteTable(rep: ArenaReport): string {
  const lines = ['| год | племя | касты |', '|---|---|---|'];
  for (const y of rep.rows) for (const r of y.tribes) {
    const c = Object.entries(r.castes).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k} ${v}`).join(', ');
    if (c) lines.push(`| ${y.year} | ${tribeName(r.tribe)} | ${c} |`);
  }
  return lines.join('\n');
}

/** Сравнимая часть отчёта (без длительности): для проверки «тот же сид → те же числа». */
export const comparable = (rep: ArenaReport): string => JSON.stringify({ ...rep, wallMs: 0 });

/** Разброс по сидам: год × племя → «мин–макс» провинций, людей, армии числом (годы `years`, которые есть в отчётах). */
export function spreadTable(reps: readonly ArenaReport[], years: readonly number[]): string {
  const lines = ['| год | племя | провинции | люди | армия числом | жив (сидов) |', '|---|---|---|---|---|---|'];
  const span = (xs: number[]) => { const a = Math.min(...xs), b = Math.max(...xs); return a === b ? String(a) : `${a}–${b}`; };
  for (const y of years) {
    const rows = reps.map(r => r.rows.find(x => x.year === y)).filter((x): x is YearRow => !!x);
    if (!rows.length) continue;
    for (let t = 0; t < ARENA_TRIBES; t++) {
      const rs = rows.map(r => r.tribes[t]);
      lines.push(`| ${y} | ${tribeName(t)} | ${span(rs.map(r => r.provinces))} | ${span(rs.map(r => r.people))} | ${span(rs.map(r => r.armyNumber))} | ${rs.filter(r => r.alive).length}/${rs.length} |`);
    }
  }
  return lines.join('\n');
}
