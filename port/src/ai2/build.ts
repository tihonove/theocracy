// Стройка своего ИИ (stages/44-ai2-economy/out/design.md, правила Х-5 и Х-6): какой цепочки не хватает, какую постройку
// ставить и куда; сброс лишнего, когда склады полны. Чистые функции «наблюдение провинции → команды». Ставит тем же
// путём, что игрок (`build`): тип — из разрешённых в провинции (кнопки панели), цена — из запасов провинции, место —
// проверкой правил игры (`Rules.placer`, cBuilding::vslot5 с полями карты у построек ИИ). Карты нет — не строит.

import { BUILDING_TYPES, type Params } from '../core/index.ts';
import { CORN, foodPerDay, JEWEL, MEAT, STONE, WOOD, type Planned } from './labour.ts';
import type { ProvinceObservation } from './observe.ts';
import { PCT, type Ai2Params, type BuildChain } from './params.ts';
import type { Rules } from './rules.ts';

/** Проверка места: тип, клетка, племя → код ошибки (0 — можно). */
export type Placer = (type: number, x: number, y: number, tribe: number) => number;

const typeOf = (name: string): number => BUILDING_TYPES.indexOf(name as (typeof BUILDING_TYPES)[number]);

/** Х-5б: складов нет — ни готового (вместимость 0), ни в стройке. */
export const noStores = (o: Pick<ProvinceObservation, 'stores' | 'chains'>): boolean => o.stores.total === 0 && o.chains.store.building === 0;

/** Х-5: нужна ли цепочка `chain` провинции `o` (food — по итогу расстановки: еды мало из-за мест). */
export function chainNeeded(chain: BuildChain, o: ProvinceObservation, P: Readonly<Ai2Params>, foodShort: boolean, hungry = false): boolean {
  const has = (c: string) => o.chains[c as keyof typeof o.chains].built + o.chains[c as keyof typeof o.chains].building > 0;
  // голодной провинции некем строить ничего, кроме еды; Х-5б: кроме склада, если его нет вовсе и запас еды есть (Х-1а);
  // Х-5в: кроме больницы — лечит тех, кто поел после голода (HOSPITAL*_Heals), и рождение быстрее (FUCK_PER_BIRTH_HOSP2)
  if (hungry && chain !== 'food' && chain !== 'heal' && !(chain === 'store' && noStores(o) && o.food.days !== 0)) return false;
  switch (chain) {
    case 'food': return !has('food') || foodShort;
    case 'wood': return !has('wood');
    case 'stone': return !has('stone');
    case 'school': return !has('school');
    case 'store': return !has('store') || o.stores.free * PCT < o.stores.total * P.STORE_LOW_PCT;
    case 'heal': {
      const types = P.BUILD_TYPES.heal.map(typeOf);
      return !o.buildings.some(b => types.includes(b.type));
    }
  }
}

/** Место для постройки `type`: кольца вокруг своих построек (шаг PLACE_STEP, по y вдвое — ромбическая сетка), не больше
 *  PLACE_TRIES проверок; первое, где правило места игры говорит «можно». */
export function findPlace(type: number, tribe: number, place: Placer, P: Readonly<Ai2Params>,
  anchors: readonly { x: number; y: number }[]): { x: number; y: number } | null {
  let tries = 0;
  for (let r = P.PLACE_STEP; r <= P.PLACE_RADIUS; r += P.PLACE_STEP)
    for (const a of anchors)
      for (let dy = -r - r; dy <= r + r; dy += P.PLACE_STEP)
        for (let dx = -r; dx <= r; dx += P.PLACE_STEP) {
          if (Math.abs(dx) !== r && Math.abs(dy) !== r + r) continue; // только кольцо
          const x = a.x + dx, y = a.y + dy;
          if (x < 0 || y < 0) continue;
          if (place(type, x, y, tribe) === 0) return { x, y };
          if (++tries >= P.PLACE_TRIES) return null;
        }
  return null;
}

/** Х-5а: выработка постройки еды типа `type` с руками, которым не хватило мест (`hands`), — сытость в сутки: раб-носильщик и
 *  земледельцы до мест, остальное — рабы (как ставит Х-1); без раба — 0 (носить некому). */
export function foodYield(type: number, hands: { slaves: number; farmers: number }, rules: Rules, params: Params): number {
  const r = rules.building(type, params), b = { type, resource: r.resource };
  const nF = Math.min(hands.farmers, r.room - Math.min(1, hands.slaves));
  return foodPerDay(b, Math.min(hands.slaves, r.room - nF), nF, rules, params);
}

/** Х-5: что строить в провинции — первая нужная цепочка по BUILD_ORDER, первый её тип, разрешённый в провинции, без цены
 *  в драгоценностях (их несёт только строитель — Building_ConstructStep), на который хватает запасов и есть место. Строек
 *  не больше MAX_CONSTRUCTIONS; Х-5а: голодной провинции, где еды мало из-за мест и есть рабы без дела, — до
 *  FOOD_CONSTRUCTIONS строек еды разом, тип еды — по выработке с оставшимися руками (foodYield; равные — по BUILD_TYPES). */
export function planBuild(o: ProvinceObservation, tribe: number, P: Readonly<Ai2Params>, rules: Rules, params: Params,
  labour: { foodShort: boolean; hungry: boolean; handsLeft?: { slaves: number; farmers: number }; idleSlaves?: number },
  place: Placer | null, anchors: readonly { x: number; y: number }[]): Planned | null {
  if (!place) return null;
  const busy = o.buildings.filter(b => b.construction).length;
  const rush = labour.hungry && labour.foodShort && (labour.idleSlaves ?? 0) > 0;
  // Х-5б: складов нет (ни готового, ни в стройке) — склад раньше всего: выработке некуда идти, кроме кладовых построек
  const noStore = noStores(o);
  const order = noStore ? ['store' as const, ...P.BUILD_ORDER.filter(c => c !== 'store')] : P.BUILD_ORDER;
  for (const chain of order) {
    if (busy >= (chain === 'food' && rush ? P.FOOD_CONSTRUCTIONS : P.MAX_CONSTRUCTIONS)) continue;
    if (!chainNeeded(chain, o, P, labour.foodShort, labour.hungry)) continue;
    const hands = labour.handsLeft ?? { slaves: 0, farmers: 0 };
    const types = P.BUILD_TYPES[chain].map(typeOf).filter(t => t >= 0)
      .map((type, k) => ({ type, k, y: chain === 'food' && hands.slaves > 0 ? foodYield(type, hands, rules, params) : 0 }))
      .sort((a, b) => b.y - a.y || a.k - b.k);
    // Х-5б: склада нет — самый дешёвый склад, материал подвезут по ходу стройки (кладовые добычи меньше цены склада)
    const sum = (t: number) => rules.building(t, params).cost.reduce((a, n) => a + n, 0);
    if (chain === 'store' && noStore) types.sort((a, b) => sum(a.type) - sum(b.type) || a.k - b.k);
    for (const { type } of types) {
      if (!o.enabled.includes(type)) continue;
      const cost = rules.building(type, params).cost;
      if ((cost[JEWEL] ?? 0) > 0 || (!(chain === 'store' && noStore) && cost.some((n, r) => n > (o.stock[r] ?? 0)))) continue;
      const at = findPlace(type, tribe, place, P, anchors);
      if (at) return { cmd: { type: 'build', tribe, province: o.index, building: type, x: at.x, y: at.y }, prio: 'build', phase: 1 };
    }
  }
  return null;
}

/** Х-6: склады почти полны (свободно меньше STORE_LOW_PCT) — сбросить лишнее до STORE_TRASH_TO_PCT: сначала камень и
 *  дерево сверх запаса на стройки, потом кукурузу и мясо сверх «богатого» запаса еды. Золото и нефрит не трогаются. */
export function planTrash(o: ProvinceObservation, tribe: number, P: Readonly<Ai2Params>, params: Params): Planned[] {
  const { free, total } = o.stores;
  if (total === 0 || free * PCT >= total * P.STORE_LOW_PCT) return [];
  let left = Math.ceil(total * P.STORE_TRASH_TO_PCT / PCT) - free;
  let foodExtra = o.food.satiety - o.food.eatPerDay * P.FOOD_RICH_DAYS; // сытость сверх «богатого» запаса
  const out: Planned[] = [];
  for (const r of [STONE, WOOD, CORN, MEAT]) {
    const have = o.stock[r] ?? 0;
    const strength = r === CORN ? params.CORNSTRENGTH : params.MEATSTRENGTH;
    const extra = r === STONE ? have - P.STONE_WANT : r === WOOD ? have - P.WOOD_WANT : Math.floor(foodExtra / strength);
    const n = Math.min(left, extra, have);
    if (n <= 0) continue;
    out.push({ cmd: { type: 'trashResource', tribe, province: o.index, resource: r, amount: n }, prio: 'other', phase: 0 });
    left -= n;
    if (r === CORN || r === MEAT) foodExtra -= n * strength;
    if (left <= 0) break;
  }
  return out;
}
