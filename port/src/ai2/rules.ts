// Знание правил игры, нужное своему ИИ (что производит постройка, сколько в ней мест, чему учит, сколько стоит; сколько
// едят люди; сколько места в складах). Формулы и таблицы — у модуля экономики (этап 7): ai2 его не импортирует (границы
// модулей), знание приходит из сборки (src/registry.ts) значением этого типа — как делегат оригинального ИИ. Так игрок знает
// правила из руководства и панелей; своих чисел и формул у ai2 нет.

import type { Params, Province } from '../core/index.ts';

/** Цепочка хозяйства (design.md §2.7, «порядок цепочек»): по производимому ресурсу у добывающих, по назначению у прочих.
 *  Жилья в игре нет: рождение идёт от взрослых и больниц (economy/food.ts birthStep) — больницы здесь `heal`. */
export type Chain =
  | 'food' | 'wood' | 'stone' | 'gold' | 'jade' | 'jewel'
  | 'store' | 'school' | 'barrack' | 'palace' | 'heal' | 'animal' | 'pyramid' | 'armoury' | 'other';

export const CHAINS: readonly Chain[] = [
  'food', 'wood', 'stone', 'gold', 'jade', 'jewel', 'store', 'school', 'barrack', 'palace', 'heal', 'animal', 'pyramid', 'armoury', 'other',
];

/** Свойства типа постройки (из таблицы экономики и selap.txt). */
export interface BuildingRule {
  chain: Chain;
  /** Производимый ресурс (индекс RESOURCE_NAMES); null — не производит. */
  resource: number | null;
  /** Каста мастера добычи (кроме раба); null — нет. */
  master: number | null;
  /** Мест (*_ROOM_FOR_PEOPLE). */
  room: number;
  /** Цена стройки по ресурсам (длина RESOURCES). */
  cost: readonly number[];
  /** Касты, которым здесь учат. */
  learns: readonly number[];
}

export interface Rules {
  building(type: number, params: Params): BuildingRule;
  /** Сытости в сутки, которую съедают едоки провинции (люди, ламы, ягуары владельца; FoodWindow_RecalcBalance). */
  eatPerDay(p: Province): number;
  /** Свободно в готовых складах (storeFreeSpace экономики). */
  storeFree(p: Province, params: Params): number;
}

/** Без знания правил (тесты на заглушках): всё «прочее», мест 0, едят 0. */
export const noRules: Rules = {
  building: () => ({ chain: 'other', resource: null, master: null, room: 0, cost: [], learns: [] }),
  eatPerDay: () => 0,
  storeFree: () => 0,
};
