// Сценарии своего ИИ, этап 44 (критерий 3): партия Prophecy без игрока 3 года (арена, scripts/arena-lib.ts) из стартового
// состояния (сиды) и из состояний каталога states/built/ai2.ts (трудный старт хозяйства одного племени) → проверка порогов,
// записанных в журнал stages/44-ai2-economy/STAGE.md ДО реализации (44-1…44-5, Г-1, Ц-1, С-1). Пороги здесь не выбираются —
// только считаются числа и сравниваются с ними. Тесты — tests/ai2/scenarios.test.ts (обычный check) и
// tests/full/ai2-arena.test.ts (THEO_FULL: все сиды и каждое состояние отдельно); отчёт — scripts/ai2-scenarios.ts.

import { CASTES, DAYS_PER_YEAR, paramsFromSelap, SELAP_PATH, type GameState, type Params } from '../src/core/index.ts';
import { AI2_ENV } from '../src/registry.ts';
import { foodPerDay, isMaterialized, observe } from '../src/ai2/index.ts';
import { AI2_STATE_TRIBE, AI2_STATES } from '../states/built/ai2.ts';
import type { FileSource } from '../src/view/index.ts';
import { runArena, METRIC_CHAINS, type ArenaReport } from './arena-lib.ts';
import { idealFamine, type BoundResult } from './ai2-bound.ts';

export const YEARS = 3; // число: игровых лет сценария (критерий 3)
export const OWN = [1, 2, 3, 4, 5]; // число: племена своего ИИ в Prophecy без игрока
export const SEEDS = [42, 7, 1001, 2024, 31337]; // число: сиды арены (журнал STAGE.md, база этапа 43)

/** Пороги журнала STAGE.md (2026-12-01, до реализации) — числа как записаны. */
export const THRESHOLDS = {
  /** 44-3: сумма людей 1…5 на конец 3-го года ≥ старт × 1,04 (медиана по сидам). */
  growth: 1.04, // число: порог 44-3
  /** 44-5: арена 3 года × 5 сидов — не дольше 10 минут. */
  arenaMs: 10 * 60 * 1000, // число: порог 44-5 (10 минут)
  /** С-1: доля пар «провинция × ресурс × сутки» 3-го года на пределе склада при работниках — не больше 10 %. */
  capped: 0.1, // число: порог С-1
} as const;

export interface Scenario {
  id: string;
  /** Состояния каталога (states/built/ai2.ts), собранные в одну партию (каждое трогает своё племя); пусто — старт. */
  states: string[];
  seed: number;
}

/** Числа племени в сценарии. */
export interface TribeResult {
  tribe: number;
  /** Состояние каталога, испортившее это племя (нет — старт). */
  state: string | null;
  provinces: number[]; // старт, год 1, 2, 3
  people: number[];
  food: number[];
  starved: number[]; // за год 1, 2, 3
  /** Смерти от голода строго — по ВСЕМ провинциям племени (номер провинции → за год 1, 2, 3); только провинции со смертями. */
  starvedBy: Record<number, number[]>;
  /** Смерти от голода в провинциях, где земли и рук хватает (Г-1, см. sufficient). */
  starvedSufficient: number;
  /** Провинции, где не хватает: номер → [едоков в сутки, выработка всеми руками, запас в сытости] на старте. */
  insufficient: Record<number, [number, number, number]>;
  /** Лучшая игра (scripts/ai2-bound.ts) для провинций со смертями от голода: номер → нижняя граница смертей и пр. */
  bound: Record<number, BoundResult>;
  /** Лучшая игра во всех провинциях племени на старте: людей в конце (верхняя граница 44-2) и смертей от голода за 3 года. */
  best: { people: number; deaths: number };
  staffed: Record<(typeof METRIC_CHAINS)[number], number>;
  schools: number;
  capped: { num: number; den: number };
  /** Поставлено командой build своего ИИ за 3 года — по цепочкам. */
  placed: Record<string, number>;
}

export interface ScenarioResult { scenario: Scenario; wallMs: number; tribes: TribeResult[]; report: ArenaReport }

/** Провинция «с достаточной землёй» (Г-1): места для постройки еды не ограничены — земля есть, а все её руки (рабы и
 *  земледельцы на старте) на лучшей по выработке постройке еды, разрешённой в провинции (знание правил: Rules.rate), с
 *  запасом еды за 3 года покрывают потребление на старте — без подвоза (караваны — этап 45) и без учёта рождений. Иначе
 *  провинция в списке: [едят в сутки, все руки дают в сутки, запас в сытости]. */
export function sufficiency(s: GameState, tribe: number, params: Params): Record<number, [number, number, number]> {
  const out: Record<number, [number, number, number]> = {};
  const days = YEARS * DAYS_PER_YEAR;
  const slave = CASTES.indexOf('Slave'), farmer = CASTES.indexOf('Farmer');
  for (const o of observe(s, tribe, { rules: AI2_ENV.rules, params, locked: AI2_ENV.locked }).provinces) {
    const types = o.enabled.filter(t => AI2_ENV.rules.building(t, params).chain === 'food');
    const per = (nS: number, nM: number) => Math.max(0, ...types.map(t => foodPerDay({ type: t, resource: AI2_ENV.rules.building(t, params).resource }, nS, nM, AI2_ENV.rules, params)));
    const slaves = o.byCaste[slave] ?? 0, farmers = o.byCaste[farmer] ?? 0;
    const all = slaves * per(1, 0) + farmers * (per(1, 1) - per(1, 0));
    if (o.food.satiety + days * all < days * o.food.eatPerDay) out[o.index] = [o.food.eatPerDay, Math.round(all), o.food.satiety];
  }
  return out;
}

/** Прогон сценария: арена 3 года с метриками; состояния каталога — до первого такта. */
export async function runScenario(files: FileSource, sc: Scenario): Promise<ScenarioResult> {
  const t0 = Date.now();
  const params = paramsFromSelap(await files.read(SELAP_PATH));
  const placed: Record<number, Record<string, number>> = {};
  const starvedIn: Record<number, Record<number, number[]>> = {};
  let startDay = 0;
  let insufficient: Record<number, Record<number, [number, number, number]>> | null = null;
  let start0: GameState | null = null;
  const report = await runArena({
    files, years: YEARS, ai: 'own', seed: sc.seed, metrics: true,
    start(s, env) {
      startDay = s.save.game.realm.day;
      for (const id of sc.states) {
        const st = AI2_STATES.find(x => x.id === id);
        if (!st) throw new Error(`нет состояния ${id}`);
        s = st.build(s, env);
      }
      return s;
    },
    onDay(s, ev) {
      if (!insufficient && OWN.every(t => isMaterialized(s, t))) {
        insufficient = Object.fromEntries(OWN.map(t => [t, sufficiency(s, t, params)]));
        start0 = structuredClone(s);
      }
      const P = s.save.game.realm.provinces.items;
      for (const e of ev) {
        if (e.type === 'buildingPlaced' && OWN.includes(e.tribe)) {
          const chain = AI2_ENV.rules.building(e.btype, params).chain;
          (placed[e.tribe] ??= {})[chain] = (placed[e.tribe][chain] ?? 0) + 1;
        }
        if (e.type === 'starved') { // год — как у среза метрик арены: сутки (start + 365·(k−1), start + 365·k] — год k
          const t = P[e.province].owner, k = Math.min(YEARS, Math.max(1, Math.ceil((s.save.game.realm.day - startDay) / DAYS_PER_YEAR)));
          ((starvedIn[t] ??= {})[e.province] ??= new Array<number>(YEARS).fill(0))[k - 1]++;
        }
      }
    },
  });
  const m = report.metrics!;
  const byState = (t: number) => sc.states.find(id => AI2_STATE_TRIBE[id] === t) ?? null;
  const tribes = OWN.map((t, k): TribeResult => {
    const slices = [m.start!, ...m.years].map(x => x.tribes[k]);
    const y3 = m.years[YEARS - 1].tribes[k];
    const ins = insufficient?.[t] ?? {};
    const starvedBy = starvedIn[t] ?? {};
    const all = start0!.save.game.realm.provinces.items.flatMap((p, i) => (p.owner === t ? [idealFamine(start0!, i, params, YEARS)] : []));
    const bound = Object.fromEntries(all.filter(b => starvedBy[b.province]).map(b => [b.province, b]));
    const best = { people: all.reduce((a, b) => a + b.peopleEnd, 0), deaths: all.reduce((a, b) => a + b.deaths.reduce((x, y) => x + y, 0), 0) };
    const starvedSufficient = Object.entries(starvedBy).reduce((a, [i, n]) => a + (ins[Number(i)] ? 0 : n.reduce((x, y) => x + y, 0)), 0);
    return {
      tribe: t, state: byState(t), provinces: slices.map(x => x.provinces), people: slices.map(x => x.people), food: slices.map(x => x.food),
      starved: m.years.map(y => y.tribes[k].starved), starvedBy, starvedSufficient, insufficient: ins, bound, best,
      staffed: y3.staffed, schools: y3.schoolsWithStudents, capped: y3.capped, placed: placed[t] ?? {},
    };
  });
  return { scenario: sc, wallMs: Date.now() - t0, tribes, report };
}

// ------------------------------------------------------------------ проверка порогов

export interface Check { scenario: string; tribe: number | null; threshold: string; value: string; ok: boolean; note?: string }

const pct = (c: { num: number; den: number }) => (c.den ? c.num / c.den : 0);

/** Смерти от голода строго (все провинции племени): «всего год 1 / 2 / 3 (пр. N: a/b/c; …)». */
export function strictText(t: Pick<TribeResult, 'starvedBy' | 'bound'>): string {
  const rows = Object.entries(t.starvedBy).sort(([a], [b]) => Number(a) - Number(b));
  const total = Array.from({ length: YEARS }, (_, k) => rows.reduce((a, [, n]) => a + n[k], 0));
  const lb = (i: string) => { const b = t.bound[Number(i)]; return b ? `, лучшая игра ≥ ${b.deaths.reduce((x, y) => x + y, 0)}` : ''; };
  return `${total.join(' / ')}${rows.length ? ` (${rows.map(([i, n]) => `пр. ${i}: ${n.join('/')}${lb(i)}`).join('; ')})` : ''}`;
}

/** Проверки одного сценария по порогам журнала. Для состояния каталога — пороги по испорченному племени; для старта — по всем. */
export function checks(r: ScenarioResult): Check[] {
  const out: Check[] = [];
  const id = r.scenario.id;
  const targets = r.scenario.states.length ? r.tribes.filter(t => t.state && t.state !== 'ai2-start') : r.tribes;
  for (const t of targets) {
    const add = (threshold: string, value: string, ok: boolean, note?: string) => out.push({ scenario: id, tribe: t.tribe, threshold, value, ok, ...(note ? { note } : {}) });
    const famine = t.state === 'ai2-famine';
    add('44-1 провинций не меньше старта', t.provinces.join(' → '), t.provinces[YEARS] >= t.provinces[0]);
    if (!famine) add('44-2 люди на конец 3-го года ≥ старта', `${t.people[0]} → ${t.people[YEARS]}`, t.people[YEARS] >= t.people[0]);
    add('44-4 corn+meat > 0 на конец каждого года', t.food.slice(1).join(' / '), t.food.slice(1).every(x => x > 0));
    if (famine) add('Г-1 голод: смерти от голода прекратились к концу 1-го года', `† ${t.starved.join(' / ')}`, t.starved.slice(1).every(x => x === 0));
    else add('Г-1 голода нет (провинции с достаточной землёй)', `† ${t.starvedSufficient}; строго ${strictText(t)}`, t.starvedSufficient === 0,
      Object.keys(t.insufficient).length ? `не хватает рук: ${Object.entries(t.insufficient).map(([i, [e, p, f]]) => `пр. ${i}: едят ${e}/сут, все руки дают ${p}/сут, запас ${f}`).join('; ')}` : undefined);
    add('Ц-1 работают еда, дерево, камень; школа с учениками', `еда ${t.staffed.food}, дерево ${t.staffed.wood}, камень ${t.staffed.stone}, школ ${t.schools}`,
      t.staffed.food > 0 && t.staffed.wood > 0 && t.staffed.stone > 0 && t.schools > 0);
    const absent = ABSENT[t.state ?? ''];
    if (absent) add(`Ц-1 цепочка «${absent}» построена командой build`, `поставлено ${t.placed[absent] ?? 0}`, (t.placed[absent] ?? 0) > 0);
    add('С-1 склад на пределе при работниках ≤ 10 %', `${t.capped.num}/${t.capped.den} = ${(pct(t.capped) * 100).toFixed(1)} %`, pct(t.capped) <= THRESHOLDS.capped);
  }
  if (!r.scenario.states.length) {
    const s0 = r.tribes.reduce((a, t) => a + t.people[0], 0), s3 = r.tribes.reduce((a, t) => a + t.people[YEARS], 0);
    out.push({ scenario: id, tribe: null, threshold: '44-3 сумма людей 1…5 ≥ старт × 1,04', value: `${s0} → ${s3} (×${(s3 / s0).toFixed(3)})`, ok: s3 >= s0 * THRESHOLDS.growth });
  }
  return out;
}

/** Цепочка, которой у племени нет на старте состояния каталога (Ц-1: построена командой build). */
const ABSENT: Readonly<Record<string, string>> = {
  'ai2-no-schools': 'school', 'ai2-no-wood': 'wood', 'ai2-no-farms': 'food',
};

/** Сценарии обычного check: два сида со старта и две партии из состояний каталога (по племени на состояние) — 10 сценариев. */
export const CHECK_SCENARIOS: readonly Scenario[] = [
  { id: 'старт, сид 42', states: [], seed: SEEDS[0] },
  { id: 'старт, сид 7', states: [], seed: SEEDS[1] },
  { id: 'каталог A', states: ['ai2-famine', 'ai2-stores-full', 'ai2-no-schools', 'ai2-no-wood', 'ai2-no-farms'], seed: SEEDS[0] },
  { id: 'каталог B', states: ['ai2-few-people', 'ai2-poor', 'ai2-stores-food'], seed: SEEDS[0] },
];

/** Состояния каталога только для лаборатории (кусок В): в пороги сценариев не входят — сценарии этапа заданы журналом до
 *  реализации (8 состояний); «нет складов» вдобавок за 3 года порогов не держит (out/scenarios.md, «Только лаборатория»). */
export const LAB_ONLY: ReadonlySet<string> = new Set(['ai2-no-stores']);

/** Полный набор (THEO_FULL и отчёт): 5 сидов со старта и каждое состояние каталога отдельной партией. */
export const FULL_SCENARIOS: readonly Scenario[] = [
  ...SEEDS.map(seed => ({ id: `старт, сид ${seed}`, states: [], seed })),
  ...Object.keys(AI2_STATE_TRIBE).filter(id => !LAB_ONLY.has(id)).map(id => ({ id, states: [id], seed: SEEDS[0] })),
];

/** Состояния «только лаборатория» отдельными партиями (сид 42) — прогон по `--only` (scripts/ai2-scenarios.ts). */
export const LAB_SCENARIOS: readonly Scenario[] = [...LAB_ONLY].map(id => ({ id, states: [id], seed: SEEDS[0] }));

/** Медиана. */
export function median(xs: readonly number[]): number {
  const a = [...xs].sort((x, y) => x - y), n = a.length;
  return n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2; // число: середина
}
