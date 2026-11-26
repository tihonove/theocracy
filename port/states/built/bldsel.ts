// Состояния каталога этапа 31, кусок Г2 — выбор касты ставящейся постройки (cVOBuildingSelection 0x80fb1e0, вид panel-bldsel).
// Лучник казармы доступен, если в провинции есть готовая кузница (FUN_081ecad0(провинция, 5, 1): тип 5, не стройка, не снос) —
// состояния ставят кузницу на место склада Mstore №466 провинции 25 init.dat (правка поля type; у кузницы и склада в потоке
// сохранения тех же полей — проверяет lab-catalog: saveGame → loadGame). Правил игры здесь нет.
import { BUILDING_TYPES, type GameState } from '../../src/core/index.ts';
import type { BuiltState } from './index.ts';

const PROV_25 = 0x19; // число: провинция 25 (Halls of Freedom)
const MSTORE = 466; // число: Building.index склада Mstore init.dat (провинция 25, племя 0)
function blacksmith(s: GameState, building: boolean): GameState {
  const b = s.save.game.realm.provinces.items[PROV_25]!.buildings.find(x => x.index === MSTORE);
  if (!b || BUILDING_TYPES[b.type] !== 'Mstore') throw new Error(`нет склада Mstore №${MSTORE} в провинции 25`);
  b.type = BUILDING_TYPES.indexOf('Blacksmith');
  b.underConstruction = building ? 1 : 0;
  return s;
}

export const BLDSEL_STATES: readonly BuiltState[] = [
  {
    id: 'bldsel-blacksmith',
    title: 'Выбор касты казармы: готовая кузница — лучник доступен',
    description: `Склад Mstore №${MSTORE} провинции 25 — готовая кузница (Blacksmith, тип 5). Панель выбора касты казармы (FUN_080fbb70): ` +
      'кнопка лучника обычная, подсказка HTLE_GT_Bld_SelectManPic6. 📖 (кадр эталона — без кузницы). Адрес: view=panel-bldsel&state=built/bldsel-blacksmith&place=9.',
    build: s => blacksmith(s, false),
  },
  {
    id: 'bldsel-blacksmith-building',
    title: 'Выбор касты казармы: кузница строится — лучник недоступен',
    description: `То же, кузница №${MSTORE} — стройка (underConstruction = 1): FUN_081ecad0(·, 5, 1) её не считает — лучник бледный (Alfa), ` +
      'подсказка _SelectManPic6_Not. 📖 Адрес: view=panel-bldsel&state=built/bldsel-blacksmith-building&place=31.',
    build: s => blacksmith(s, true),
  },
];
