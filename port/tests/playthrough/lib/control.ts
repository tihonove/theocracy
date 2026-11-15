// Контрольные числа сквозной партии (этап 13): срез сохранения, который сравнивается между портом и эталоном на
// отметках партии. Одна функция для обеих сторон: у эталона — его .tsg (кодек порта тождественный, этап 5), у порта —
// GameState.save. Выбраны поля, устойчивые к «шуму» кадров провинции (порядок и опыт людей, позиции — не входят).
// Записи эталона — stages/13-playthrough/out/records/*.json (делает stages/13-playthrough/src/analyze.ts тем же кодом).
import type { Man, ManList, Province, SaveData } from '../../../src/core/index.ts';

const TRIBES = 8; // число: племена 0…7 (8–10 в Prophecy пусты)
const NO_UNIT = 0xffffffff; // число: −1 в потоке (нет отряда)

/** Все люди списка (отряды: лидер + члены, одиночки). */
export function menOf(l: ManList | undefined | null): Man[] {
  if (!l) return [];
  const out: Man[] = [];
  for (const g of l.groups) out.push(g.leader, ...g.members);
  out.push(...l.singles);
  return out;
}
/** Живой: HP > 0 и не «призрак» (doing 10 — cMan удалён в кадре, этап 8). */
export const isAlive = (m: Man): boolean => m.cur[0] > 0 && m.doing !== 10; // число: doing 10 — призрак (types.ts)

/** Люди провинции всех племён. */
export function provinceMen(p: Province): Man[] {
  return p.men.flatMap(l => menOf(l));
}

/** Счёт по ключу → отсортированный объект. */
function count<T>(xs: T[], key: (x: T) => string | number): Record<string, number> {
  const r: Record<string, number> = {};
  for (const x of xs) { const k = String(key(x)); r[k] = (r[k] ?? 0) + 1; }
  return Object.fromEntries(Object.entries(r).sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true })));
}

export interface ProvControl {
  owner: number;
  /** Живые люди «племя:каста» → число. */
  alive: Record<string, number>;
  /** Записи людей всего (с мёртвыми и призраками) по племенам. */
  records: Record<string, number>;
  /** Наибольший номер человека в провинции (нумерация новых людей). */
  maxIndex: number;
  /** Номера живых людей по возрастанию (нумерация новорождённых и пленных). */
  indices: number[];
  /** Постройки: [тип, x, y, строится, тиков стройки осталось, Σзапас]. */
  buildings: number[][];
  /** Σ запасов построек по ресурсам 0…6. */
  stock: number[];
  /** Квоты обучения ≠ 0: каста → число. */
  eduQuota: Record<string, number>;
  /** Школы: [тип, каста, сколько, таймер]. */
  schools: number[][];
  lastEmulateDay: number; lastEatDay: number; birthAccumulator: number; emptyDays: number;
}

export function provControl(p: Province): ProvControl {
  const men = provinceMen(p);
  const stock = [0, 0, 0, 0, 0, 0, 0];
  for (const b of p.buildings) b.stock.forEach((v, i) => { stock[i] += v; });
  return {
    owner: p.owner,
    alive: count(men.filter(isAlive), m => `${m.tribe}:${m.caste}`),
    records: count(men, m => m.tribe),
    maxIndex: men.reduce((a, m) => Math.max(a, m.index), 0),
    indices: men.filter(isAlive).map(m => m.index).sort((a, b) => a - b),
    buildings: p.buildings.map(b => [b.type, b.x, b.y, b.underConstruction, b.constructTicksLeft, b.stock.reduce((a, v) => a + v, 0)]),
    stock,
    eduQuota: Object.fromEntries(p.eduQuota.map((v, i) => [i, v] as const).filter(([, v]) => v !== 0)),
    schools: p.buildings.filter(b => b.school).map(b => [b.type, b.school!.educatedCaste, b.school!.educateCount, b.school!.learnTimer]),
    lastEmulateDay: p.lastEmulateDay, lastEatDay: p.lastEatDay, birthAccumulator: p.birthAccumulator, emptyDays: p.emptyDays,
  };
}

export interface Control {
  day: number;
  owners: number[];
  tribes: { jewel: number; mana: number[]; relation: number[] }[];
  /** ИИ: племя → [шаг, lastGrowthTime, Σармий своих провинций, армии своих провинций {prov: army}]. */
  ai: Record<string, { state: number; lastGrowthTime: number; sum: number; own: Record<string, number> }>;
  /** Отряды Realm: [племя, армия, людей, провинция]. */
  units: number[][];
  /** Обработчик миссий: день, миссии [день, флаги…], таймеры [день, флаги…], высадки. */
  missions: { day: number; missions: number[][]; timers: number[][]; spain: number };
  /** Провинции игрока (владелец 0) — подробно. */
  player: Record<string, ProvControl>;
}

export function control(s: SaveData): Control {
  const g = s.game, r = g.realm, provs = r.provinces.items;
  const owners = provs.map(p => p.owner);
  const ai: Control['ai'] = {};
  for (let t = 1; t < TRIBES; t++) {
    const a = g.empireAI[t];
    if (!a) continue;
    const own: Record<string, number> = {};
    let sum = 0;
    a.provinces.forEach((p, i) => { if (owners[i] === t) { own[i] = p.army | 0; sum += p.army | 0; } });
    ai[t] = { state: a.state, lastGrowthTime: a.lastGrowthTime, sum, own };
  }
  const player: Record<string, ProvControl> = {};
  provs.forEach((p, i) => { if (p.owner === 0) player[i] = provControl(p); });
  return {
    day: r.day,
    owners,
    tribes: g.tribes.slice(0, TRIBES).map(t => ({ jewel: t.jewel, mana: [...t.mana], relation: [...t.relation] })),
    ai,
    units: r.realmUnits.items.map(u => [u.fields[4], u.fields[12] | 0, menOf(u.men).length, u.fields[0] - 1]), // число: поля F Realm (этап 10)
    missions: {
      day: g.missions.day,
      missions: g.missions.missions.map(m => [m.day, ...m.flags]),
      timers: g.missions.timers.map(t => [t.day, ...t.flags]),
      spain: r.unk838,
    },
    player,
  };
}
export { NO_UNIT };

/** Плоское сравнение: пути, где значения различаются (для сообщений тестов). */
export function diffPaths(a: unknown, b: unknown, path = '', out: string[] = [], limit = 40): string[] { // число: не более 40 путей в сообщении теста (не баланс)
  if (out.length >= limit) return out;
  if (a !== null && b !== null && typeof a === 'object' && typeof b === 'object') {
    const keys = new Set([...Object.keys(a as object), ...Object.keys(b as object)]);
    for (const k of keys) diffPaths((a as any)[k], (b as any)[k], path ? `${path}.${k}` : k, out, limit);
    return out;
  }
  if (a !== b) out.push(`${path}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`);
  return out;
}
