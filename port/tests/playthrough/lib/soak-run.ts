// Автопрогон (этап 13, критерий 9): новая партия Prophecy, все модули настоящие (PLAY_MODULES), такты по кадру провинции,
// случайные допустимые команды (soak-gen.ts) и проверки после каждого пакета тактов:
//   - такт не бросает исключений (поймано — записано с сидом, тактом и последними командами; партия — с последней точки);
//   - состояние сериализуется: saveGame → readSave даёт ту же модель (поле вне своего диапазона так не пройдёт) и те же байты;
//   - в контрольных точках: сохранение → загрузка → сохранение — те же байты (с учётом Д-1: loadNormalize — инволюция);
//   - нет NaN / бесконечностей / дробных в модели сохранения; казна, мана, запасы построек не отрицательны; дата не убывает.
// Действие «сохранить → загрузить» (soak-gen) продолжает партию из загруженных байтов — как Load слота у игрока.
import {
  loadGame, loadNormalize, newGame, readSave, resolveModules, saveGame, stepInPlace, writeSave,
  type Command, type GameEvent, type GameState, type ModuleSet,
} from '../../../src/core/index.ts';
import { PLAY_MODULES, REGISTRY } from '../../../src/registry.ts';
import { INIT_DAT } from '../../../src/app/session.ts';
import type { FileSource } from '../../../src/view/index.ts';
import { genAction, soakRand, SOAK_DT_US, type GenWorld, type Rand } from './soak-gen.ts';
import { soakWorld, type SoakWorld } from './soak-world.ts';
import { mapFlags, placeError } from '../../../src/economy/place.ts';

export interface SoakOptions {
  files: FileSource;
  seed: number;
  /** Тактов (кадров провинции по 83 333 мкс). */
  ticks: number;
  /** Вероятность действия игрока в такте (по умолчанию — раз в секунду игры: 1/12). */
  rate?: number;
  /** Тактов в пакете между проверками сериализации. */
  batch?: number;
  /** Каждый такой пакет — контрольная точка «сохранение → загрузка → те же байты». */
  checkpointEvery?: number;
  /** Каких команд не давать (обход известного падения — записан в отчёте). */
  exclude?: readonly string[];
  /** Набор модулей (по умолчанию — игры). */
  modules?: string;
  onBatch?(r: SoakReport, s: GameState): void;
  /** Перед тактом k (отладка падения: снять состояние и команды такта). */
  beforeTick?(k: number, s: GameState, commands: readonly Command[]): void;
}

export interface SoakError { tick: number; where: string; message: string; recent: string[] }

export interface SoakReport {
  seed: number; ticks: number; wallMs: number;
  /** Действий игрока: всего и по типам (отдано / отказано исполнителем — unhandled, buildRefused). */
  actions: number;
  byType: Record<string, { sent: number; refused: number }>;
  /** Сутки Realm, прожитые партией (всего по всем партиям), годы — по 380 суткам (19 месяцев × 20). */
  days: number;
  saveLoads: number; checkpoints: number; batches: number;
  /** Сколько раз партия кончилась (won / lost) и начата новая. */
  outcomes: string[];
  /** Входов в провинцию; тактов в провинции и в Realm. */
  enters: number; provinceTicks: number; realmTicks: number;
  events: Record<string, number>;
  /** Поля живого состояния модулей в модели сохранения (в .tsg не пишутся) — для сведения. */
  live: string[];
  errors: SoakError[];
}

/** Числа модели: нет NaN/∞/дробных; путь первого нарушения или null. */
export function badNumber(x: unknown, path = 'save'): string | null {
  if (typeof x === 'number') return Number.isFinite(x) && Number.isInteger(x) ? null : `${path} = ${x}`;
  if (Array.isArray(x)) { for (let i = 0; i < x.length; i++) { const r = badNumber(x[i], `${path}[${i}]`); if (r) return r; } return null; }
  if (x && typeof x === 'object') { for (const [k, v] of Object.entries(x)) { const r = badNumber(v, `${path}.${k}`); if (r) return r; } }
  return null;
}

/** Первое различие модели `a` (из байтов) и `b` (партии) — путь или null. Ключи, которых в `a` нет, а в `b` есть, — живое
 *  состояние модулей вне .tsg (бой: Realm.combat, Province.combat, Man.combat — combat/battle.ts, live.ts): не различие,
 *  их имена копятся в `live`. */
export function firstDiff(a: unknown, b: unknown, path = 'save', live?: Set<string>): string | null {
  if (a === b) return null;
  // слоты людей постройки (этап 50, п. 16): дыры (0) — живое состояние, в .tsg пишутся только занятые по порядку (как у оригинала)
  if (path.endsWith('.workers') && Array.isArray(a) && Array.isArray(b)) return firstDiff(a.filter(i => i !== 0), b.filter(i => i !== 0), `${path}[занятые]`, live);
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return `${path}: ${JSON.stringify(a)?.slice(0, 80)} ≠ ${JSON.stringify(b)?.slice(0, 80)}`; // число: символов в сообщении
  if (Array.isArray(a) !== Array.isArray(b) || (Array.isArray(a) && a.length !== (b as unknown[]).length)) return `${path}: длина`;
  const A = a as Record<string, unknown>, B = b as Record<string, unknown>;
  for (const k of Object.keys(B)) if (B[k] !== undefined && !(k in A) && !Array.isArray(b)) live?.add(k);
  for (const k of Object.keys(A)) {
    if (A[k] === undefined) continue;
    const r = firstDiff(A[k], B[k], `${path}.${k}`, live); if (r) return r;
  }
  return null;
}

const sameBytes = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && Buffer.from(a).equals(Buffer.from(b));

/** Нарушение «нельзя отрицательных»: казна, мана, запасы и долги построек. */
export function negative(s: GameState): string | null {
  const g = s.save.game;
  for (const [i, t] of g.tribes.entries()) {
    if (t.jewel < 0) return `tribes[${i}].jewel = ${t.jewel}`;
    const m = t.mana.findIndex(v => v < 0); if (m >= 0) return `tribes[${i}].mana[${m}] = ${t.mana[m]}`;
  }
  for (const [i, p] of g.realm.provinces.items.entries())
    for (const b of p.buildings) {
      const k = b.stock.findIndex(v => v < 0); if (k >= 0) return `provinces[${i}] постройка ${b.index}: stock[${k}] = ${b.stock[k]}`;
      const n = b.needLeft.findIndex(v => v < 0); if (n >= 0) return `provinces[${i}] постройка ${b.index}: needLeft[${n}] = ${b.needLeft[n]}`;
    }
  return null;
}

/** Проверка «сериализуется»: байты → модель = модель; модель → байты = байты. Возвращает байты или ошибку. */
export function serializes(s: GameState, live?: Set<string>): { bytes: Uint8Array } | { error: string } {
  let bytes: Uint8Array;
  try { bytes = saveGame(s); } catch (e) { return { error: `saveGame: ${e instanceof Error ? e.message : String(e)}` }; }
  const back = readSave(bytes);
  const d = firstDiff(back, s.save, 'save', live);
  if (d) return { error: `saveGame → readSave: ${d}` };
  if (!sameBytes(writeSave(back), bytes)) return { error: 'writeSave(readSave(b)) ≠ b' };
  return { bytes };
}

/** Контрольная точка: сохранение → загрузка → сохранение (Д-1: члены отрядов перевёрнуты; loadNormalize — инволюция). */
export function saveLoadSame(bytes: Uint8Array, settings: Uint8Array | null = null): string | null {
  const loaded = loadGame(bytes, settings);
  const again = saveGame(loaded);
  return sameBytes(writeSave(loadNormalize(readSave(again))), bytes) ? null : 'сохранение → загрузка → сохранение: байты разные';
}

/** Тактов без своих провинций (только отряды Realm), после которых прогон начинает новую партию. */
const HOMELESS_TICKS = 3600; // число: 5 минут игры (своё)
const REFUSED = new Set(['unhandled', 'buildRefused']);
const describe = (c: Command | 'saveLoad'): string => (c === 'saveLoad' ? 'saveLoad' : JSON.stringify(c));

/** Прогон. Ошибки не бросает — пишет в отчёт (тест решает, что из них известно). */
export async function runSoak(o: SoakOptions): Promise<SoakReport> {
  const t0 = Date.now();
  const rate = o.rate ?? 1 / 12; // число: раз в секунду игры — 12 кадров провинции в секунду (83 333 мкс)
  const batch = o.batch ?? 240; // число: 20 секунд игры между проверками (своё)
  const cpEvery = o.checkpointEvery ?? 15; // число: каждые 15 пакетов (5 минут игры) — сохранение → загрузка (своё)
  const exclude = new Set(o.exclude ?? []);
  const r: Rand = soakRand(o.seed);
  const init = await o.files.read(INIT_DAT);
  let s: GameState = newGame(init);
  const sw: SoakWorld = await soakWorld(o.files, () => s);
  const mods: ModuleSet = resolveModules(o.modules ?? PLAY_MODULES, REGISTRY);
  const restart = (st: GameState) => { s = st; mods.economy.loaded?.(s, sw.params); }; // поля «из selap при загрузке» (createRunner)
  restart(s);
  const gw: GenWorld = {
    mapSize: i => { const t = sw.world.terrain(i); return t ? { w: t.w, h: t.h } : null; },
    canPlace: (st, i, type, x, y) => {
      const t = sw.world.terrain(i), p = st.save.game.realm.provinces.items[i];
      return !t || placeError(st, p, { type, x, y, tribe: st.save.game.playerTribe }, t, mapFlags(t, p), sw.params) === 0;
    },
  };
  const live = new Set<string>();
  const rep: SoakReport = {
    seed: o.seed, ticks: 0, wallMs: 0, actions: 0, byType: {}, days: 0, saveLoads: 0, checkpoints: 0, batches: 0, outcomes: [],
    enters: 0, provinceTicks: 0, realmTicks: 0, events: {}, live: [], errors: [],
  };
  const recent: string[] = [];
  const note = (x: string) => { recent.push(`${s.tick}: ${x}`); if (recent.length > 12) recent.shift(); }; // число: последних действий в ошибке
  const fail = (where: string, e: unknown) => {
    rep.errors.push({ tick: rep.ticks, where, message: e instanceof Error ? `${e.message}\n${(e.stack ?? '').split('\n').slice(1, 6).join('\n')}` : String(e), recent: [...recent] }); // число: строк стека
  };
  let good = saveGame(s); // последняя хорошая точка (байты) — с неё партия после исключения
  let lastDay = s.save.game.realm.day;
  let outcomeCode: number | null = null;
  let homeless = 0;

  for (let k = 0; k < o.ticks; k++) {
    const cmds: Command[] = [];
    if (r() < rate) {
      const a = genAction(s, r, gw, exclude);
      if (a?.kind === 'saveLoad') {
        if (s.screen.kind === 'realm') { // Save есть только в Realm (FUN_0819ea00); Load — из меню: та же партия из байтов
          const ser = serializes(s, live);
          if ('error' in ser) fail('saveLoad: сериализация', ser.error);
          else {
            const bad = saveLoadSame(ser.bytes);
            if (bad) fail('saveLoad', bad);
            restart(loadGame(ser.bytes));
            lastDay = s.save.game.realm.day;
            rep.saveLoads++;
            note('saveLoad');
          }
        }
      } else if (a) {
        const c = a.command;
        if (c.type === 'enterProvince') await sw.prepare(s, c.province);
        cmds.push(c);
        const t = (rep.byType[c.type] ??= { sent: 0, refused: 0 });
        t.sent++; rep.actions++;
        note(describe(c));
      }
    }
    o.beforeTick?.(k, s, cmds);
    let ev: GameEvent[] = [];
    try {
      ev = stepInPlace(s, { dtUs: SOAK_DT_US, commands: cmds }, mods, sw.params, sw.world);
    } catch (e) {
      fail('такт', e);
      restart(loadGame(good));
      lastDay = s.save.game.realm.day;
      continue;
    } finally { rep.ticks++; }
    if (s.screen.kind === 'province') { rep.provinceTicks++; await sw.prepare(s, s.screen.province); } else rep.realmTicks++;
    for (const e of ev) {
      rep.events[e.type] = (rep.events[e.type] ?? 0) + 1;
      if (REFUSED.has(e.type)) {
        const ct = e.type === 'unhandled' ? e.command.type : 'build';
        if (cmds.some(c => c.type === ct)) (rep.byType[ct] ??= { sent: 0, refused: 0 }).refused++;
      }
      if (e.type === 'days') rep.days += e.count;
      if (e.type === 'outcome') outcomeCode = e.code ?? null;
      if (e.type === 'enteredProvince') { rep.enters++; await sw.prepare(s, e.province); }
    }
    if (s.save.game.realm.day < lastDay) fail('дата', `день ${s.save.game.realm.day} < ${lastDay}`);
    lastDay = s.save.game.realm.day;
    const own = s.save.game.realm.provinces.items.some(p => p.owner === s.save.game.playerTribe);
    homeless = own ? 0 : homeless + 1;
    if (s.flow !== 'playing' || homeless > HOMELESS_TICKS) { // партия кончилась (или провинций нет давно — игрок сдался): окно конца, Ok → меню → новая
      rep.outcomes.push(`${s.flow === 'playing' ? 'сдался (нет провинций)' : s.flow} (код ${outcomeCode ?? '—'}) на такте ${rep.ticks}, день ${s.save.game.realm.day}; последние: ${recent.slice(-3).join(' | ')}`); // число: последних действий в строке
      homeless = 0;
      restart(newGame(init));
      lastDay = s.save.game.realm.day;
      good = saveGame(s);
      continue;
    }
    if ((k + 1) % batch === 0) {
      rep.batches++;
      o.onBatch?.(rep, s);
      const ser = serializes(s, live);
      if ('error' in ser) { fail('сериализация', ser.error); restart(loadGame(good)); lastDay = s.save.game.realm.day; continue; }
      const nb = badNumber(s.save) ?? negative(s);
      if (nb) fail('числа', nb);
      good = ser.bytes;
      if (rep.batches % cpEvery === 0) {
        rep.checkpoints++;
        const bad = saveLoadSame(ser.bytes);
        if (bad) fail('контрольная точка', bad);
      }
    }
  }
  rep.wallMs = Date.now() - t0;
  rep.live = [...live].sort();
  return rep;
}

/** Тактов в часе игры на обычной скорости: час настоящего времени / кадр провинции (83 333 мкс) = 43 200. */
export const HOUR_TICKS = Math.round(3600e6 / SOAK_DT_US); // число: секунд в часе × мкс в секунде
