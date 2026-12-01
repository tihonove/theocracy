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
  type Command, type GameEvent, type GameState, type ModuleSet,
} from '../src/core/index.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { INIT_DAT } from '../src/app/session.ts';
import { F } from '../src/realm/model.ts';
import { STATE } from '../src/ai/index.ts';
import type { FileSource } from '../src/view/index.ts';
import { soakWorld } from '../tests/playthrough/lib/soak-world.ts';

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
  const s = arenaStart(await o.files.read(INIT_DAT), seed);
  const sw = await soakWorld(o.files, () => s);
  const mods = resolveModules(modules, REGISTRY);
  mods.economy.loaded?.(s, sw.params);
  o.wrap?.(mods);
  const rep: ArenaReport = { years: o.years, ai: o.ai, seed, modules, wallMs: 0, outcomes: [], harness: {}, rows: [yearRow(s, 0)] };
  const press = (k: string) => { rep.harness[k] = (rep.harness[k] ?? 0) + 1; };
  const start = s.save.game.realm.day, end = start + o.years * DAYS_PER_YEAR;
  let next = 1, stuck = 0;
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
    while (next <= o.years && s.save.game.realm.day >= start + next * DAYS_PER_YEAR) rep.rows.push(yearRow(s, next++));
  }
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
