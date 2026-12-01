// Стройка своего ИИ (stages/44-ai2-economy/out/design.md, правила Х-5 и Х-6): какой цепочки не хватает, какую постройку
// ставить и куда; сброс лишнего, когда склады полны. Чистые функции «наблюдение провинции → команды». Ставит тем же
// путём, что игрок (`build`): тип — из разрешённых в провинции (кнопки панели), цена — из запасов провинции, место —
// проверкой правил игры (`Rules.placer`, cBuilding::vslot5 с полями карты у построек ИИ). Карты нет — не строит.

import { BUILDING_TYPES, type Params } from '../core/index.ts';
import { CORN, JEWEL, MEAT, STONE, WOOD, type Planned } from './labour.ts';
import type { ProvinceObservation } from './observe.ts';
import { PCT, type Ai2Params, type BuildChain } from './params.ts';
import type { Rules } from './rules.ts';

/** Проверка места: тип, клетка, племя → код ошибки (0 — можно). */
export type Placer = (type: number, x: number, y: number, tribe: number) => number;

const typeOf = (name: string): number => BUILDING_TYPES.indexOf(name as (typeof BUILDING_TYPES)[number]);

/** Х-5: нужна ли цепочка `chain` провинции `o` (food — по итогу расстановки: еды мало из-за мест). */
export function chainNeeded(chain: BuildChain, o: ProvinceObservation, P: Readonly<Ai2Params>, foodShort: boolean, hungry = false): boolean {
  if (hungry && chain !== 'food') return false; // голодной провинции некем строить ничего, кроме еды
  const has = (c: string) => o.chains[c as keyof typeof o.chains].built + o.chains[c as keyof typeof o.chains].building > 0;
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
export function findPlace(o: ProvinceObservation, type: number, tribe: number, place: Placer, P: Readonly<Ai2Params>,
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

/** Х-5: что строить в провинции — первая нужная цепочка по BUILD_ORDER, первый её тип, разрешённый в провинции, без цены
 *  в драгоценностях (их несёт только строитель — Building_ConstructStep), на который хватает запасов и есть место. */
export function planBuild(o: ProvinceObservation, tribe: number, P: Readonly<Ai2Params>, rules: Rules, params: Params,
  labour: { foodShort: boolean; hungry: boolean }, place: Placer | null, anchors: readonly { x: number; y: number }[]): Planned | null {
  if (!place || o.buildings.filter(b => b.construction).length >= P.MAX_CONSTRUCTIONS) return null;
  for (const chain of P.BUILD_ORDER) {
    if (!chainNeeded(chain, o, P, labour.foodShort, labour.hungry)) continue;
    for (const name of P.BUILD_TYPES[chain]) {
      const type = typeOf(name);
      if (type < 0 || !o.enabled.includes(type)) continue;
      const cost = rules.building(type, params).cost;
      if ((cost[JEWEL] ?? 0) > 0 || cost.some((n, r) => n > (o.stock[r] ?? 0))) continue;
      const at = findPlace(o, type, tribe, place, P, anchors);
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
