// Расстановка людей своего ИИ в провинции (stages/44-ai2-economy/out/design.md, правила Х-1…Х-4): кого в какую постройку —
// по приоритету «ученик (Х-3) → еда (Х-1) → стройка (Х-2) → дерево, камень (Х-4) → остаток на еду». Чистая функция
// «наблюдение провинции → цели назначения»; команды — стрелки панели работников игрока (`assignWorkers`: довести число
// назначенных касты до N) и выбор обучения школы (`educate`). Правила игры (выработка, места) — из знания правил (rules.ts).

import { CASTES, DAYS_PER_MONTH, RESOURCE_NAMES, type Command, type Params } from '../core/index.ts';
import type { BuildingObservation, ProvinceObservation } from './observe.ts';
import { PCT, type Ai2Params } from './params.ts';
import type { Rules } from './rules.ts';

const caste = (n: string): number => CASTES.indexOf(n as (typeof CASTES)[number]);
export const SLAVE = caste('Slave'), FARMER = caste('Farmer'), WOODC = caste('Woodc'), MINER = caste('Miner'), BUILDER = caste('Builder');
/** Касты-работники, которых расставляет хозяйство (мастера добычи и стройки, рабы). */
export const WORKERS: readonly number[] = [SLAVE, FARMER, WOODC, MINER, BUILDER, caste('Kezmuves')];
const res = (n: string): number => RESOURCE_NAMES.indexOf(n as (typeof RESOURCE_NAMES)[number]);
export const CORN = res('corn'), MEAT = res('meat'), WOOD = res('wood'), STONE = res('stone'), JEWEL = res('jewel');

/** Приоритет команды при отсеве (design §2.4): еда > стройка > прочее — по порядку PRIO. */
export type Prio = 'food' | 'build' | 'other';
export const PRIO: readonly Prio[] = ['food', 'build', 'other'];
export interface Planned { cmd: Command; prio: Prio; /** 0 — снимает людей (идёт раньше), 1 — ставит. */ phase: number }

/** Итог расстановки: команды и что из неё следует для стройки (Х-5). */
export interface LabourPlan {
  planned: Planned[];
  /** Еды не хватает из-за мест: все постройки еды заполнены, а выработка ниже нужной и руки остались. */
  foodShort: boolean;
  /** Запас еды ниже FOOD_LOW_DAYS: все руки на еду, стройки и добыча — чем осталось. */
  hungry: boolean;
  /** Цель выработки еды (сытость в сутки; Infinity — «все руки») и оценка выработки по плану. */
  foodNeed: number; foodPlan: number;
  /** Руки, которым не хватило мест в постройках еды (для выбора типа новой постройки еды, Х-5а). */
  handsLeft: { slaves: number; farmers: number };
  /** Рабов без дела после всей расстановки (Х-5а: ещё одна стройка еды в голод). */
  idleSlaves: number;
}

/** Сытость в сутки от постройки `b` при nS рабах и nM мастерах (выработка правил × сытость единицы). */
export function foodPerDay(b: Pick<BuildingObservation, 'type' | 'resource'>, nS: number, nM: number, rules: Rules, params: Params): number {
  const strength = b.resource === MEAT ? params.MEATSTRENGTH : b.resource === CORN ? params.CORNSTRENGTH : 0;
  return rules.rate(b.type, nS, nM, params) * strength / DAYS_PER_MONTH;
}

/** Х-1: сколько сытости в сутки должна давать выработка еды. */
export function foodNeed(o: Pick<ProvinceObservation, 'food'>, P: Readonly<Ai2Params>): number {
  const { eatPerDay, days } = o.food;
  if (eatPerDay === 0) return 0;
  if (days === null || days < P.FOOD_LOW_DAYS) return Infinity;
  if (days > P.FOOD_RICH_DAYS) return 0;
  return eatPerDay * P.FOOD_MARGIN_PCT / PCT;
}

/** Х-3: какую касту учить — земледельцев, пока их меньше FARMERS_PER_FOOD на постройку еды; потом строителей; потом
 *  лесорубов и рудокопов по числу хижин и каменоломен; иначе земледельцев. Голодная провинция (`hungry`, Х-3а) учит
 *  земледельцев, пока им есть места в постройках еды (готовых и строящихся; одно место — рабу-носильщику), — прочие мастера
 *  на еде не работают, а не работник постройки еды от голода умирает (food.ts); мест нет — строителей до BUILDERS_WANT
 *  (строитель встраивает дерево втрое быстрее раба — BUILDINTIME_*: постройки еды встают раньше). `pending` — кого уже учат
 *  другие школы провинции в этом решении (считаются как готовые). */
export function wantedCaste(o: ProvinceObservation, P: Readonly<Ai2Params>, learns: readonly number[], hungry = false,
  pending: Readonly<Record<number, number>> = {}): number | null {
  const have = (c: number) => (o.byCaste[c] ?? 0) + (pending[c] ?? 0);
  if (hungry && learns.includes(FARMER)) {
    const room = o.buildings.filter(b => b.chain === 'food').reduce((a, b) => a + Math.max(0, b.room - 1), 0);
    return have(FARMER) < room || !learns.includes(BUILDER) || have(BUILDER) >= P.BUILDERS_WANT ? FARMER : BUILDER;
  }
  const count = (chain: string) => o.buildings.filter(b => b.chain === chain && !b.construction).length;
  const order: [number, number][] = [
    [FARMER, count('food') * P.FARMERS_PER_FOOD], [BUILDER, P.BUILDERS_WANT], [WOODC, count('wood')], [MINER, count('stone')],
  ];
  for (const [c, want] of order) if (learns.includes(c) && have(c) < want) return c;
  return learns.includes(FARMER) ? FARMER : learns[0] ?? null;
}

/** Расстановка провинции `o` племени `tribe`. `lacking` — ресурсы (дерево, камень), добыча которых не работает ни в одной
 *  провинции племени (Х-4б). */
export function planLabour(o: ProvinceObservation, tribe: number, P: Readonly<Ai2Params>, rules: Rules, params: Params,
  lacking: readonly number[] = []): LabourPlan {
  const B = o.buildings;
  const managed = B.filter(b => b.construction || b.resource !== null || b.chain === 'school');
  // запас рук по кастам: свободные + назначенные в управляемые постройки (их можно переставить)
  const pool: Record<number, number> = {};
  for (const c of WORKERS) pool[c] = (o.idle[c] ?? 0) + managed.reduce((a, b) => a + (b.assigned[c] ?? 0), 0);
  const target = new Map<number, number[]>(); // постройка → число по кастам (индекс WORKERS)
  const get = (b: BuildingObservation, c: number) => target.get(b.building)?.[WORKERS.indexOf(c)] ?? 0;
  const set = (b: BuildingObservation, c: number, n: number) => {
    const row = target.get(b.building) ?? WORKERS.map(() => 0);
    pool[c] += row[WORKERS.indexOf(c)] - n;
    row[WORKERS.indexOf(c)] = n;
    target.set(b.building, row);
  };
  const used = (b: BuildingObservation) => (target.get(b.building) ?? []).reduce((a, n) => a + n, 0);
  const planned: Planned[] = [];

  const need = foodNeed(o, P), hungry = need === Infinity;
  const food = B.filter(b => b.chain === 'food' && !b.construction)
    .map(b => ({ b, head: foodPerDay(b, 1, 0, rules, params) }))
    .sort((a, b) => b.head - a.head || a.b.building - b.b.building).map(x => x.b);
  const plan = () => food.reduce((a, b) => a + foodPerDay(b, get(b, SLAVE), get(b, FARMER), rules, params), 0);
  const staffFood = (b: BuildingObservation) => { set(b, SLAVE, 1); set(b, FARMER, Math.min(pool[FARMER] + get(b, FARMER), b.room - 1)); };

  // без запаса еды (меньше суток) — только работа на еде: прочие (ученик, носильщик, мастер добычи) от голода умирают
  const bare = o.food.days === 0;
  // Х-3: ученики — во все готовые школы (таймер у школы один — по STUDENTS на школу), сначала быстрые (срок обучения
  // земледельца, иначе — самой быстрой касты); k-я школа — если рабов в провинции не меньше k·STUDY_MIN_SLAVES; еда есть (Х-1а)
  const fastest = (b: BuildingObservation) => { const d = rules.building(b.type, params).learnDays; return d[FARMER] ?? Math.min(...Object.values(d)); };
  const schools = B.filter(b => b.chain === 'school' && !b.construction && b.room > 0)
    .sort((a, b) => fastest(a) - fastest(b) || a.building - b.building);
  const pending: Record<number, number> = {};
  let k = 0;
  for (const school of bare ? [] : schools) {
    if ((o.byCaste[SLAVE] ?? 0) < P.STUDY_MIN_SLAVES * ++k || pool[SLAVE] === 0) break;
    set(school, SLAVE, Math.min(P.STUDENTS, school.room, pool[SLAVE]));
    const want = wantedCaste(o, P, rules.building(school.type, params).learns, hungry, pending);
    const switchable = school.assigned[SLAVE] === 0 && get(school, SLAVE) > 0;
    if (want !== null && want !== school.educates && switchable)
      planned.push({ cmd: { type: 'educate', tribe, province: o.index, building: school.building, caste: want, count: 0 }, prio: 'other', phase: 1 });
    const learning = want !== null && switchable ? want : school.educates;
    if (learning !== null) pending[learning] = (pending[learning] ?? 0) + get(school, SLAVE);
  }

  // Х-2: стройки — строители и рабы-носильщики, если в провинции есть материал (с ценой в драгоценностях — только со
  // строителем). Х-4: дерево и камень — мастер (лесоруб, рудокоп) и раб-носильщик, пока запаса меньше нужного или в складах
  // просторно; потом — рабы до мест, пока запаса меньше нужного.
  const roomy = o.stores.total > 0 && o.stores.free * PCT >= o.stores.total * P.STORE_LOW_PCT;
  const extraction = (short = false) => [[WOOD, P.WOOD_WANT], [STONE, P.STONE_WANT]].flatMap(([r, want]) => {
    const low = (o.stock[r] ?? 0) < want;
    return o.stores.free <= 0 || !(low || (roomy && !short)) ? [] : B.filter(x => x.resource === r && !x.construction && !x.exhausted);
  });
  const masterOf = (b: BuildingObservation) => (b.master !== null && WORKERS.includes(b.master) ? b.master : null);
  const done = new Set<number | null>();
  // Х-4а: носильщика — сначала постройкам, где есть мастер (мастер с рабом даёт втрое больше раба: LAMBERJACK/MINER_*_HOURS),
  // потом — постройкам без мастера (раб-одиночка)
  const extractionCrews = (only?: readonly number[], mastered = true) => {
    for (const pass of only ? [true] : [true, false])
      for (const b of extraction()) {
        if (pool[SLAVE] + get(b, SLAVE) === 0) return;
        const m = masterOf(b);
        if (only && (!only.includes(b.resource ?? -1) || done.has(b.resource))) continue;
        if (only && mastered && (m === null || pool[m] + get(b, m) === 0)) continue;
        if (!only && pass && (m === null || pool[m] + get(b, m) === 0)) continue;
        set(b, SLAVE, Math.max(1, get(b, SLAVE)));
        if (m !== null) set(b, m, Math.min(pool[m] + get(b, m), b.room - 1));
        if (only) done.add(b.resource);
      }
  };
  const constructionCrews = () => {
    for (const b of B.filter(x => x.construction && (!bare || x.chain === 'food'))) {
      const material = b.needLeft.some((n, r) => n > 0 && (o.stock[r] ?? 0) > 0);
      const needsBuilder = (rules.building(b.type, params).cost[JEWEL] ?? 0) > 0;
      if (!material || (needsBuilder && pool[BUILDER] + get(b, BUILDER) === 0)) continue;
      // Х-2а: голодная провинция строит еду всеми рабами, какие влезут (стройка идёт со скоростью Σ рабов — BUILDINTIME_SLAVE_*)
      const cap = hungry && b.chain === 'food' ? b.room : P.CONSTRUCTION_SLAVES;
      set(b, BUILDER, Math.min(pool[BUILDER] + get(b, BUILDER), b.room));
      set(b, SLAVE, Math.min(pool[SLAVE] + get(b, SLAVE), cap, Math.max(0, b.room - get(b, BUILDER))));
    }
  };

  // Х-4в: складов нет — мастера дерева и камня в свои постройки без рабов (выработка копится в их кладовой, пока не полна;
  // носить некуда); голод не мешает — мастер добычи на еде не работает
  if (o.stores.total === 0)
    for (const b of B.filter(x => (x.resource === WOOD || x.resource === STONE) && !x.construction && !x.exhausted && !x.full)) {
      const m = masterOf(b);
      if (m !== null) set(b, m, Math.min(pool[m] + get(b, m), b.room));
    }
  // Х-4б: добыча, которой нет во всём племени, — мастер с носильщиком раньше еды (мастер еды не даёт); мастера нет — один раб
  if (lacking.length && !bare) { extractionCrews(lacking); extractionCrews(lacking, false); }
  // Х-1: еда — сначала по рабу и мастерам в каждую постройку (лучшая выработка на голову — раньше), пока цель не достигнута;
  // Х-1б: голодная — без этого шага: лучшие постройки заполняются до мест первыми (раб в кукурузной ферме даёт меньше, чем в
  // мясной, — одиночный носильщик в каждой постройке отнял бы руки у лучших)
  for (const b of hungry ? [] : food) {
    if (plan() >= need || pool[SLAVE] === 0) break;
    if (get(b, SLAVE) === 0) staffFood(b);
  }
  // не голодная провинция ставит стройки и добычу раньше, чем добирает рабов на еду; голодная — после
  if (!hungry) { constructionCrews(); extractionCrews(); }
  let foodRoomLeft = false;
  for (const b of food) {
    if (get(b, SLAVE) === 0 && pool[SLAVE] > 0 && plan() < need) staffFood(b);
    while (plan() < need && pool[SLAVE] > 0 && used(b) < b.room) set(b, SLAVE, get(b, SLAVE) + 1);
    if (used(b) < b.room) foodRoomLeft = true;
  }
  const foodPlan = plan();
  const foodShort = foodPlan < need && !foodRoomLeft && pool[SLAVE] + pool[FARMER] > 0;
  const handsLeft = { slaves: pool[SLAVE], farmers: pool[FARMER] };
  if (hungry) { constructionCrews(); if (!bare) extractionCrews(); }
  if (!bare) for (const b of extraction(true)) if (get(b, SLAVE) > 0) set(b, SLAVE, get(b, SLAVE) + Math.min(pool[SLAVE], b.room - used(b)));

  // остаток рук — на еду (запас впрок), пока запас не «богатый» и в складах есть место
  if (need !== 0 && roomy && (o.food.days === null || o.food.days <= P.FOOD_RICH_DAYS))
    for (const b of food) {
      if (get(b, SLAVE) === 0 && pool[SLAVE] > 0) staffFood(b);
      if (get(b, SLAVE) > 0) set(b, SLAVE, get(b, SLAVE) + Math.min(pool[SLAVE], b.room - used(b)));
    }

  // команды: разница цели и назначенного, по управляемым постройкам
  for (const b of managed) for (const c of WORKERS) {
    const want = get(b, c), now = b.assigned[c] ?? 0;
    if (want === now) continue;
    const prio: Prio = b.chain === 'food' ? 'food' : b.construction ? 'build' : 'other';
    planned.push({ cmd: { type: 'assignWorkers', tribe, province: o.index, building: b.building, caste: c, count: want }, prio, phase: want < now ? 0 : 1 });
  }
  return { planned, foodShort, hungry, foodNeed: need, foodPlan, handsLeft, idleSlaves: pool[SLAVE] };
}
