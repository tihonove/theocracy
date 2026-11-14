// Расчётные числа панелей — места для правил этапов 7–10. Вид правил не знает: число, которого нет в состоянии
// (выработка за месяц, «Finish in», цена обучения, рождаемость…), панель берёт из источника по имени места.
// По умолчанию источника нет (заглушка) — место пустое (ничего не рисуется). Этап, который умеет считать число, даёт
// функцию (state → число) приложению (src/app/panel-values.ts), не правя панель.
//
// Новое место — строка в PanelValueMap (слияние интерфейсов, как CommandMap ядра):
//   declare module '../view/panels/values.ts' { interface PanelValueMap { 'bld.upkeep': true } }

import type { PanelCtx } from './panel.ts';

/** Имена мест расчётных чисел (значение типа не важно — это перечень имён). Раздел «Места» в out/panels.md. */
export interface PanelValueMap {
  /** Панель выделенной постройки, производящей: «Monthly Production» (cVOBldProducer) — экономика (этап 7). */
  'bld.monthlyProduction': true;
  /** Там же: «In province stores» — запас ресурса постройки в провинции (этап 7). */
  'bld.inStores': true;
  /** Готовность стройки, % (cBuilding::vslot21: нужна цена постройки из selap) — полосы панели постройки; этап 7. */
  'bld.buildPercent': true;
  /** Стройка: «Finish in N days» (cVOBldConstr) — этап 7. */
  'bld.finishIn': true;
  /** Стройка: «Need N» — сколько ресурса ещё нужно (cVOBldConstr) — этап 7. */
  'bld.need': true;
  /** Школа/дворец: дни до выпуска (School_DaysLeft; cVOGadgetNumber (0x12, 0x128) cVOBldPalace) — этап 7. */
  'bld.daysLeft': true;
  /** Драгоценности в казне провинции (FUN_081d45c0(провинция, 6, 1)) — доступность Governor/Upgrade дворца; этап 7. */
  'province.jewels': true;
  /** Province Info: «Births per year» (cVOBirthPanel) — этап 7. */
  'info.birthsPerYear': true;
  /** Province Info: «Monthly» по ресурсу (cVOJobWindow, столбец) — этап 7; ключ ресурса — в PanelCtx не передаётся,
   *  поэтому место на ресурс: 'info.monthly.<ресурс>' добавляет этап 7. */
  'info.health.villagers': true;
  'info.health.army': true;
  /** Province Info, таблица работ cVOStatisticPanel: «Monthly» строки работы j (Province_RatePerPeriod — выработка за
   *  месяц ресурса работы, FUN_08085480) — этап 7. Строки 0…6 (ресурсы 0…6); у стройки (7) и безработных (8) столбца нет. */
  'info.monthly.0': true; 'info.monthly.1': true; 'info.monthly.2': true; 'info.monthly.3': true;
  'info.monthly.4': true; 'info.monthly.5': true; 'info.monthly.6': true;
  /** Province Info, окно еды cVOFoodWindow3: сытость за месяц на едока (FoodWindow_RecalcBalance 0x808a560: выработка
   *  кукурузы/мяса · CORNSTRENGTH/MEATSTRENGTH против потребности) — люди, ламы, ягуары; 1.0 — хватает. Этап 7. */
  'info.food.people': true; 'info.food.lama': true; 'info.food.jaguar': true;
}

export type PanelValueName = keyof PanelValueMap & string;
export type ValueSource = (c: PanelCtx) => number | string | null;
export type PanelValues = Partial<Record<PanelValueName, ValueSource>>;

/** Заглушки: ни одного источника — места пусты. */
export const STUB_VALUES: PanelValues = {};

/** Все объявленные места (для документа и теста «у каждого места есть элемент или запись в assumptions.md»). */
export const VALUE_NAMES: readonly PanelValueName[] = [
  'bld.monthlyProduction', 'bld.inStores', 'bld.buildPercent', 'bld.finishIn', 'bld.need', 'bld.daysLeft', 'province.jewels', 'info.birthsPerYear', 'info.health.villagers', 'info.health.army',
  'info.monthly.0', 'info.monthly.1', 'info.monthly.2', 'info.monthly.3', 'info.monthly.4', 'info.monthly.5', 'info.monthly.6',
  'info.food.people', 'info.food.lama', 'info.food.jaguar',
];
