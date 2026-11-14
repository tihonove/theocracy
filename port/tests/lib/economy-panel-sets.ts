// Наборы кадров этапа 15 (stages/15-economy-panels/src/frames_economy.py): веха сценария этапа 7 + постройки, по которым
// щёлкнуть. Камера — вид при входе из Realm; время в провинции стоит — числа экономики = файлу сохранения.
import type { BldSet } from './bld-sets.ts';

export interface EconSet extends BldSet { blds: readonly number[]; why: string }

export const ECON_SETS: readonly EconSet[] = [
  { id: 'econ-build-t1', save: '7-economy/scenarios/e7-build/t1.tsg', blds: [464, 474, 475, 468, 629, 714], // число: Building.index (probe)
    why: 'лесопилка 8 рабов (3), ферма 4 раба + 2 мастера (8), казарма 1 раб — обучение (Days left 79), склад (Monthly склада), стройки лесопилки (Finish in 99) и склада (464)' },
  { id: 'econ-jewel-t2', save: '7-economy/scenarios/e7-jewel/t2.tsg', blds: [629, 464], // число: Building.index
    why: 'ювелирная: 1 ювелир + 5 рабов, золото и нефрит (Monthly 11, рецепт); лесопилка' },
  { id: 'econ-quarry-t2', save: '7-economy/scenarios/e7-quarry/t2.tsg', blds: [476], // число: Building.index
    why: 'каменоломня 8 рабов (шахта: Monthly = min(выработка, запас), процент месторождения)' },
];
