// Состояния каталога этапа 14, кусок А4 (подпанели классов постройки): в провинцию 25 стартового состояния добавлены
// готовые постройки других классов — копия своей лесопилки (Hut) с другим типом и новым Building.index (+0x17 📖), как
// ставит консоль эталона (`building <имя>` + Shift — cBuilding::vslot10). Смотреть: вид panel-bld лаборатории с bld=<индекс>
// (индексы — в описании; без bld выделяется храм). Правил игры здесь нет.
import type { Building, GameState, Province } from '../../src/core/index.ts';
import type { BuiltState } from './index.ts';

const PROV_25 = 0x19; // число: провинция 25 (Halls of Freedom)
const TRIBE = 0; // число: племя игрока Prophecy
const HUT = 17; // число: тип Hut (BUILDING_TYPES)
const PROD = new Set([0, 21, 22, 4, 7, 11, 17]), SCHOOL = new Set([19, 23, 24, 25, 26, 27, 9, 28, 20, 29, 30, 31]), LAIR = new Set([8, 12]); // число: типы с добавками (загрузчик)
const ARMOURER = 6; // число: тип Armourer — cArmouryBuilding
const p25 = (s: GameState): Province => s.save.game.realm.provinces.items[PROV_25];

/** Добавить копии лесопилки с типами types; индексы — после наибольшего. */
function addTypes(s: GameState, types: readonly number[], over: Partial<Building> = {}): GameState {
  const p = p25(s), src = p.buildings.find(x => x.type === HUT && x.tribe === TRIBE) ?? p.buildings.find(x => x.tribe === TRIBE)!;
  let next = Math.max(...p.buildings.map(b => b.index)) + 1;
  for (const type of types) {
    const { progress, deposit, armoury, school, upgraded, birthTimer, pyramid, ...base } = structuredClone(src);
    void progress; void deposit; void armoury; void school; void upgraded; void birthTimer; void pyramid;
    const b: Building = { ...base, type, index: next++, workers: [], assignedMen: new Array<number>(src.assignedMen.length).fill(0), ...over };
    // добавки подклассов — как в потоке сохранения (загрузчик savestate/building.ts: prod / armoury / school / lair)
    if (PROD.has(type)) b.progress = 0;
    if (type === ARMOURER) b.armoury = [0, 0, 0, 0];
    if (SCHOOL.has(type) || LAIR.has(type)) b.school = { learnTimer: 0, educatedCaste: 0xf, educateCount: 0 }; // число: обучаемая каста — фермер (0xf; как у новой School3 ✅ кадр a4-s6)
    if (LAIR.has(type)) b.birthTimer = 0;
    p.buildings.push(b);
  }
  return s;
}

export const BLD_CLASS_STATES: readonly BuiltState[] = [
  {
    id: 'panels-bld-schools',
    title: 'Школы и казармы (обучение)',
    description: 'В провинцию 25 добавлены School3 (тип 24, радио пяти каст) и Barracka1 (тип 30, радио трёх; лучник недоступен — ' +
      'нет Blacksmith) — индексы 478 и 479 (после наибольшего). Подпанель cVOBldSchool (vtable+0xac / +0xb0).',
    build: s => addTypes(s, [24, 30]), // число: типы School3, Barracka1
  },
  {
    id: 'panels-bld-work',
    title: 'Ювелирная, склад, кузницы, госпиталь, загон, особая',
    description: 'В провинцию 25 добавлены Goldsmith1 (4), Store2 (32), Blacksmith (5), Armourer (6), Hosp1 (10), Lamal (12), Mhut1 (47) — ' +
      'индексы 478…484. Подпанели cVOBldProcessor, …Store, …Weap, …HWeap, …Hosp, …Animal, cVOBldSuper.',
    build: s => addTypes(s, [4, 32, 5, 6, 10, 12, 47]), // число: типы построек (BUILDING_TYPES)
  },
  {
    id: 'panels-bld-construction-hut',
    title: 'Стройка лесопилки',
    description: 'В провинцию 25 добавлена лесопилка (Hut, тип 17) со стройкой (+0xb8 = 1 📖), needLeft[2] = 20 (+0x148 📖): ' +
      'подпанель cVOBldConstr — строка «дерево» с полосой доли (HUT_WOOD − 20) / HUT_WOOD. Индекс 478.',
    build: s => addTypes(s, [HUT], { underConstruction: 1, stage: 0, needLeft: [0, 0, 20, 0, 0, 0, 0] }), // число: 20 — своё значение остатка
  },
];
