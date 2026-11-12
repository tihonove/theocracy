// Сценарии экономики против эталона (этап 7, критерий 3): сохранение «до» → порт исполняет команды и N суток Realm
// (economy=original, остальные модули — заглушки) → сравнение с сохранением «после», снятым с оригинала
// (stages/7-economy/src/economy_oracle.py; записи — work/7-economy/scenarios/<id>/; манифест
// stages/7-economy/out/manifest-scenarios.sha256).
//
// Сравниваются только поля экономики (провинции игрока): склады и стройки зданий, назначения, школы, люди (число, касты,
// сытость, HP, груз, работа), накопитель рождаемости, курсоры суток, казна, дата. Люди — по номеру (index).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  menOf, paramsFromSelap, readSave, resolveModules, SELAP_PATH, stepInPlace,
  type Command, type GameEvent, type GameState, type Man, type Params, type Province, type SaveData,
} from '../../src/core/index.ts';
import { REGISTRY } from '../../src/registry.ts';
import { gameFile, workDir } from './data.ts';

/** Каталог записей сценария: id от work/7-economy/scenarios или абсолютный путь (живая сверка check:full). */
export const SCEN_DIR = (id: string): string => (id.startsWith('/') ? id : join(workDir(), '7-economy/scenarios', id));
export const RECREATE_SCEN = 'python3 -I stages/7-economy/src/economy_oracle.py <сценарий|all>  (живой эталон)';
export const hasScenario = (id: string, f = 'meta.json'): boolean => existsSync(join(SCEN_DIR(id), f));

export function scenFile(id: string, f: string): Uint8Array {
  const p = join(SCEN_DIR(id), f);
  if (!existsSync(p)) throw new Error(`нет ${p} — пересоздать: ${RECREATE_SCEN}`);
  const b = readFileSync(p);
  return new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
}
export const scenSave = (id: string, f: string): SaveData => readSave(scenFile(id, f));
export function scenMeta(id: string): ScenMeta { return JSON.parse(new TextDecoder().decode(scenFile(id, 'meta.json'))) as ScenMeta; }

/** meta.json сценария: какие сохранения сняты, что видно на кадрах (OCR), журнал событий. */
export interface ScenMeta {
  id: string;
  /** Сохранения по порядку: имя файла, дата (из сохранения), что было сделано до него. */
  saves: { file: string; note?: string }[];
  /** Province Info с кадра эталона перед сохранением: Stored ×6, «Storage capacity», рождаемость. */
  info?: Record<string, { stored: (number | null)[]; store: string | null; births: number | null }>;
  /** Строки журнала игры (сообщения провинции) с датой кадра — для моментов событий. */
  log?: string[];
  selap?: Record<string, number>;
}

let cachedSelap: Params | null = null;
export const selapParams = (): Params => (cachedSelap ??= paramsFromSelap(gameFile(SELAP_PATH)));

/** Порт: загруженное сохранение (как у эталона: Load Game сбрасывает ГСЧ в 0x2a — в порте rng после loadGame = зерно). */
export interface PortRun { events: GameEvent[]; frames: number }

/** Время Realm до дня `toDay` по суткам: такт с dt = мс_на_сутки — ровно сутки на кадр (как у эталона на шкале по
 *  умолчанию: кадр короче суток, остаток таймера теряется), FUN_081f97e0 ядра; модули — economy=original + заглушки. */
export function runDays(s: GameState, toDay: number, params: Params = selapParams(), commands: Command[] = [], perFrame = 1): PortRun {
  const mods = resolveModules({ economy: 'original' }, REGISTRY);
  const events: GameEvent[] = [];
  events.push(...stepInPlace(s, { dtUs: 0, commands: [...commands, { type: 'resume' }] }, mods, params));
  let frames = 0;
  while (s.save.game.realm.day < toDay) {
    const left = toDay - s.save.game.realm.day;
    const n = Math.min(perFrame, left);
    events.push(...stepInPlace(s, { dtUs: n * s.save.game.realm.msPerDay * 1000 }, mods, params)); // число: мс → мкс
    frames++;
    if (frames > 100000) throw new Error('runDays: время не идёт'); // число: предохранитель
  }
  return { events, frames };
}

/** Один такт ядра с dt (кадр открытой провинции, economy=original). */
export function stepFrame(s: GameState, dtUs: number, params: Params = selapParams()): GameEvent[] {
  return stepInPlace(s, { dtUs }, resolveModules({ economy: 'original' }, REGISTRY), params);
}

/** Команды порта на месте (без хода времени). */
export function applyCommands(s: GameState, commands: Command[], params: Params = selapParams()): GameEvent[] {
  const mods = resolveModules({ economy: 'original' }, REGISTRY);
  return stepInPlace(s, { dtUs: 0, commands }, mods, params);
}

export const playerProvinces = (s: SaveData): number[] =>
  s.game.realm.provinces.items.flatMap((p, i) => (p.owner === s.game.playerTribe ? [i] : []));

/** Все люди провинции (все племена) в порядке списков. */
export const provinceMen = (p: Province): Man[] => p.men.flatMap(l => menOf(l));

/** Срез полей экономики провинции — то, что сравнивается. */
export function economyView(s: SaveData, pi: number): Record<string, unknown> {
  const p = s.game.realm.provinces.items[pi];
  const out: Record<string, unknown> = {
    owner: p.owner, lastEmulateDay: p.lastEmulateDay, lastEatDay: p.lastEatDay, birthAccumulator: p.birthAccumulator,
    emptyDays: p.emptyDays,
  };
  for (const b of p.buildings) {
    out[`b${b.index}`] = {
      type: b.type, stock: b.stock, needLeft: b.needLeft, assigned: nz(b.assignedMen), uc: b.underConstruction,
      stage: b.stage, capacity: b.capacity, ticks: b.constructTicksLeft, cres: b.constructResource,
      progress: b.progress, deposit: b.deposit, school: b.school,
    };
  }
  for (const m of provinceMen(p)) {
    out[`m${m.index}`] = {
      caste: m.caste, tribe: m.tribe, food: m.food, hp: m.cur[0], cur: m.cur, max: m.max, xp: m.xp, doing: m.doing,
      cargo: m.cargo, work: m.workBuilding, dir: m.dir, unk100: m.unk100, reason: m.voidPosReason,
    };
  }
  return out;
}
const nz = (a: number[]): Record<number, number> => Object.fromEntries(a.flatMap((v, i) => (v ? [[i, v]] : [])));

/** Разница двух срезов: путь → [порт, эталон]. `ignore` — регулярки путей, которые не сравниваются (объяснено). */
export function diffViews(port: unknown, oracle: unknown, ignore: RegExp[] = [], path = '', out: Record<string, [unknown, unknown]> = {}): Record<string, [unknown, unknown]> {
  if (ignore.some(r => r.test(path))) return out;
  if (typeof port !== 'object' || port === null || typeof oracle !== 'object' || oracle === null) {
    if (port !== oracle) out[path] = [port, oracle];
    return out;
  }
  for (const k of new Set([...Object.keys(port), ...Object.keys(oracle)])) {
    const a = (port as Record<string, unknown>)[k], b = (oracle as Record<string, unknown>)[k];
    if (a === undefined && b === undefined) continue;
    if (a === undefined || b === undefined) { if (!ignore.some(r => r.test(`${path}.${k}`))) out[`${path}.${k}`] = [a === undefined ? '—' : 'есть', b === undefined ? '—' : 'есть']; continue; }
    diffViews(a, b, ignore, `${path}.${k}`, out);
  }
  return out;
}

/** Сравнение порта с эталоном по всем провинциям игрока + казна и дата. */
export function compareEconomy(port: SaveData, oracle: SaveData, ignore: RegExp[] = []): Record<string, [unknown, unknown]> {
  const out: Record<string, [unknown, unknown]> = {};
  const t = port.game.playerTribe;
  if (port.game.realm.day !== oracle.game.realm.day) out['.day'] = [port.game.realm.day, oracle.game.realm.day];
  if (port.game.tribes[t].jewel !== oracle.game.tribes[t].jewel) out['.jewel'] = [port.game.tribes[t].jewel, oracle.game.tribes[t].jewel];
  for (const pi of new Set([...playerProvinces(port), ...playerProvinces(oracle)]))
    diffViews(economyView(port, pi), economyView(oracle, pi), ignore, `.p${pi}`, out);
  return out;
}

/** Короткая печать разницы (первые n строк). */
export function showDiff(d: Record<string, [unknown, unknown]>, n = 40): string {
  const ks = Object.keys(d);
  return ks.slice(0, n).map(k => `${k}: порт ${JSON.stringify(d[k][0])} / эталон ${JSON.stringify(d[k][1])}`).join('\n') +
    (ks.length > n ? `\n… ещё ${ks.length - n}` : '');
}

/** Сумма Stored провинции как Province Info: Σ stock всех построек + Σ груза людей (Province_RecountResources) 📖. */
export function storedWithCargo(p: Province): number[] {
  const s = new Array<number>(6).fill(0); // число: 6 строк Stored (кукуруза, мясо, дерево, камень, золото, нефрит)
  for (const b of p.buildings) for (let r = 0; r < 6; r++) s[r] += b.stock[r]; // число: 6 строк Stored
  for (const m of provinceMen(p)) for (let r = 0; r < 6; r++) s[r] += m.cargo[r]; // число: 6 строк Stored
  return s;
}

// ------------------------------------------------------------------ новорождённые: ГСЧ эталона
/** Первое наблюдение человека в записях эталона: сытость, направление, дата сохранения. */
export interface Seen { food: number; dir: number; day: number }

/** Новорождённые эталона: номер, которого не было в прошлом сохранении, или номер умершего, занятый новым человеком
 *  (номер освобождается, когда призрак удалён; новый — без места x = 0xffff, причина 0, у прежнего было место или другая
 *  каста) ✅ e7-famine: №56, №276. Первое появление — по порядку сохранений. Ключ — номер, значение — список появлений. */
export function newbornsSeen(before: SaveData, afters: SaveData[]): Map<number, Seen[]> {
  const NO_POS = 0xffff; // число: «нет места»
  let prev = new Map<number, Man>();
  for (const p of before.game.realm.provinces.items) for (const m of provinceMen(p)) prev.set(m.index, m);
  const out = new Map<number, Seen[]>();
  for (const a of afters) {
    const cur = new Map<number, Man>();
    for (const pi of playerProvinces(a))
      for (const m of provinceMen(a.game.realm.provinces.items[pi])) {
        cur.set(m.index, m);
        const o = prev.get(m.index);
        const fresh = !o || (m.x === NO_POS && m.voidPosReason === 0 && (o.x !== NO_POS || o.caste !== m.caste));
        if (fresh) (out.get(m.index) ?? out.set(m.index, []).get(m.index)!).push({ food: m.food, dir: m.dir, day: a.game.realm.day });
      }
    for (const p of a.game.realm.provinces.items) for (const m of provinceMen(p)) if (!cur.has(m.index)) cur.set(m.index, m);
    prev = cur;
  }
  return out;
}

const FOOD_NEW_MIN = 130, FOOD_NEW_MAX = 251; // число: сытость нового человека round(Rnd·121 + 130) (cMan::cMan)
const EAT_GAINS = [60, 120]; // число: CORNSTRENGTH, MEATSTRENGTH (selap) — для перебора начальной сытости

/** Начальные сытости, совместимые с наблюдением: от food0 каждые сутки −1, ниже 130 — ест (+60 или +120) или голодает. */
export function food0Candidates(seen: Seen, birthDay: number): number[] {
  const age = seen.day - birthDay;
  const out: number[] = [];
  for (let f0 = FOOD_NEW_MIN; f0 <= FOOD_NEW_MAX; f0++) {
    let fs = new Set([f0]);
    for (let d = 0; d < age; d++) {
      const nx = new Set<number>();
      for (const f of fs) { const g = Math.max(0, f - 1); nx.add(g); if (g < FOOD_NEW_MIN) for (const e of EAT_GAINS) nx.add(Math.min(250, g + e)); } // число: FOOD_MAX; ниже 130 — ест, если есть еда, иначе нет
      fs = nx;
    }
    if (fs.has(seen.food)) out.push(f0);
  }
  return out;
}

/** runDays посуточно; новорождённому порта (номер есть в `seen`) ставятся направление и начальная сытость эталона:
 *  ГСЧ RandomServer у эталона между загрузкой и рождением тратят кадры Realm и ИИ (не экономика) — номер вызова не
 *  восстановить по сохранению (scenarios.md, ГСЧ). Начальная сытость — единственная совместимая с наблюдением; если их
 *  несколько — та, при которой порт к дате наблюдения даёт ту же сытость этого человека. Возвращает рождения порта. */
export function runDaysWithBirths(s: GameState, toDay: number, seen: Map<number, Seen[]>, params: Params = selapParams(),
  log: string[] = [], oracleAt: Map<number, SaveData> = new Map()): { index: number; day: number; food0: number; candidates: number[] }[] {
  const births: { index: number; day: number; food0: number; candidates: number[] }[] = [];
  const used = new Set<Seen>();
  const known = new Set<Man>(); // по объекту: номер умершего достаётся новорождённому
  for (const p of s.save.game.realm.provinces.items) for (const m of provinceMen(p)) known.add(m);
  while (s.save.game.realm.day < toDay) {
    runDays(s, s.save.game.realm.day + 1, params);
    const day = s.save.game.realm.day;
    for (const pi of playerProvinces(s.save))
      for (const m of provinceMen(s.save.game.realm.provinces.items[pi])) {
        if (known.has(m)) continue;
        known.add(m);
        if (m.voidPosReason !== 0) continue; // не рождение (обучение — cloneAsCaste, причина 3)
        const list = seen.get(m.index) ?? [];
        const o = list.find(x => x.day >= day && !used.has(x));
        if (o) used.add(o);
        if (!o) { log.push(`порт родил №${m.index} ${day}: у эталона такого нет`); continue; }
        m.dir = o.dir;
        const cands = food0Candidates(o, day);
        let best = cands[0] ?? m.food;
        if (cands.length > 1) {
          let bestErr = Infinity;
          for (const f0 of cands) {
            const t = structuredClone(s);
            const mm = provinceMen(t.save.game.realm.provinces.items[pi]).find(x => x.index === m.index)!;
            mm.food = f0;
            runDays(t, o.day, params);
            const got = provinceMen(t.save.game.realm.provinces.items[pi]).find(x => x.index === m.index)?.food ?? -1;
            // своя сытость к дате наблюдения; при равенстве — меньше расхождений всего сохранения эталона того дня
            const ref = oracleAt.get(o.day);
            const err = Math.abs(got - o.food) * 1e6 + (ref ? Object.keys(compareEconomy(t.save, ref)).length : 0); // число: вес своей сытости
            if (err < bestErr) { bestErr = err; best = f0; }
          }
        }
        m.food = best;
        births.push({ index: m.index, day, food0: best, candidates: cands });
      }
  }
  return births;
}
