// Состояние каталога этапа 78, замечание 49 (stages/78-feedback-16/out/research-49.md): «в просмотре зданий и юнитов Province
// Info не работает прокрутка». Новая партия, в своей 25 — построек и каст больше, чем видно в списках Province Info (три с
// половиной ряда по 3, 0x87 пикс.): копии своей постройки с другими типами (как этап 14, states/built/bld-classes.ts —
// готовые, без проверки места; списку Info нужны только типы) и «консольные» люди разных каст (createManObject, как
// `man <каста> 0 1` эталона; как этап 71). Правил игры здесь нет. Модуль `states` — слой sim: знает только ядро.
import { addManToList, createManObject, manIndexAllocator, readSave, saveGame, startNewGame, type Building, type GameState } from '../../src/core/index.ts';
import type { BuiltState } from './index.ts';

const HOME = 25; // число: Halls of Freedom — своя на старте Prophecy
const TRIBE = 0; // число: племя игрока
/** Типы добавленных построек (BUILDING_TYPES) — у каждого своё место в списке Info (FUN_0807f6c0, INFO_BLD_SLOT вида). */
export const FB78_BLD_TYPES: readonly number[] = [4, 5, 10, 16, 37, 21, 7, 11, 18, 1, 32, 33, 28, 31, 9, 19, 23, 24]; // число: типы построек (без шахт и пирамид — их добавки в потоке сохранения другие)
/** Касты добавленных людей (CASTES): рабочие, мастера, жрецы, прочие не-бойцы — у каждой своё место в списке (FUN_0807f4a0). */
export const FB78_CASTES: readonly number[] = [8, 14, 15, 19, 20, 30, 29, 0, 21, 22, 23, 24, 7, 31, 32]; // число: касты (как FB71_WORKERS)
const PROD = new Set([0, 21, 22, 4, 7, 11, 17]), SCHOOL = new Set([19, 23, 24, 25, 26, 27, 9, 28, 20, 29, 30, 31]), LAIR = new Set([8, 12]); // число: типы с добавками (загрузчик; как bld-classes.ts)
const ARMOURER = 6; // число: тип Armourer — cArmouryBuilding

function build(start: GameState, env: Parameters<BuiltState['build']>[1]): GameState {
  if (!env?.params) throw new Error('состояние этапа 78: нужны параметры (каталог лаборатории даёт их сам)');
  const s = startNewGame(start), p = s.save.game.realm.provinces.items[HOME]!;
  const src = p.buildings.find(b => b.tribe === TRIBE && !b.underConstruction)!;
  let next = Math.max(...p.buildings.map(b => b.index)) + 1;
  for (const type of FB78_BLD_TYPES) {
    const { progress, deposit, armoury, school, upgraded, birthTimer, pyramid, ...base } = structuredClone(src);
    void progress; void deposit; void armoury; void school; void upgraded; void birthTimer; void pyramid;
    const b: Building = { ...base, type, index: next++, workers: [], assignedMen: new Array<number>(src.assignedMen.length).fill(0) };
    if (PROD.has(type)) b.progress = 0; // добавки подклассов — как в потоке сохранения (bld-classes.ts)
    if (type === ARMOURER) b.armoury = [0, 0, 0, 0];
    if (SCHOOL.has(type) || LAIR.has(type)) b.school = { learnTimer: 0, educatedCaste: 0xf, educateCount: 0 }; // число: фермер — как bld-classes.ts
    if (LAIR.has(type)) b.birthTimer = 0;
    p.buildings.push(b);
  }
  const idx = manIndexAllocator(s.save);
  for (const caste of FB78_CASTES) addManToList(p.men[TRIBE]!, createManObject(caste, TRIBE, idx(), s.save.game.tribes[TRIBE]!.unkRect, env.params, s.rng.main));
  s.save = readSave(saveGame(s));
  return s;
}

export const FB78_STATES: readonly BuiltState[] = [
  {
    id: 'fb78-info-scroll',
    title: 'Province Info 25: списки построек и людей длиннее окна (замечание 49)',
    description: `Новая партия; в 25 добавлены готовые постройки ${FB78_BLD_TYPES.length} типов (копии своей постройки) и по человеку ` +
      `${FB78_CASTES.length} каст — списки Province Info длиннее видимых 0x87 пикс.: бегунок ползунка меньше дорожки, его можно ` +
      'тащить. Смотреть: view=play, cmd=enterProvince:province=25, клавиша i; или вид panel-info с iscroll=<значение построек>,<бегунок>,' +
      '<значение людей>,<бегунок>.',
    build,
  },
];
