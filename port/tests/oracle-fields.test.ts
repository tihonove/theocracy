// Критерий 10: именованные поля, прочитанные портом, против того, что ПОКАЗАЛ эталон для того же состояния.
// Числа эталона — в port/states/oracle/*.json, поле shown (кадры прогона прочитаны шрифтом игры, stages/5-core/src/ocr.ts:
// глиф засчитывается только при точном совпадении всех пикселей). Пути кадров и прогонов — там же (frames, runs).
//   X — кадры сняты в партии прямо перед сохранением X; Y — кадры сразу после загрузки X (до сохранения Y); W — перед сохранением W.
// Поля: дата (cRealm +0x83c), казна (cTribe +0x1 игрока), запасы (Σ cBuilding.stock провинции), «Storage capacity»
// (Σ stock / Σ capacity), люди по кастам (живые: doing ≠ 10), постройки по типам. Значки каст и построек не распознаём —
// сравниваем наборы чисел (мультимножества) ❓ (out/assumptions.md).
import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES, formatDay, menOf, readSave, type SaveData } from '../src/core/index.ts';
import { buildingsByType, livingByCaste, oracleStates, playerProvince, sortedCounts, stateFile, type Shown } from './lib/oracle.ts';

// Склады (vslot40 «это склад» 📖 balance/production.md §3): Store1/2/3, Mstore.
const STORES = new Set(['Store1', 'Store2', 'Store3', 'Mstore'].map(n => BUILDING_TYPES.indexOf(n)));
const sum6 = (a: number[]) => a.slice(0, 6).reduce((x, y) => x + y, 0);

function portView(s: SaveData) {
  const p = playerProvince(s);
  // «Stored» = total[r] (Province_RecountResources 📖): все постройки (в т. ч. стройки) + что несут люди (cMan.cargo)
  const stored = [0, 0, 0, 0, 0, 0];
  for (const b of p.buildings) for (let r = 0; r < 6; r++) stored[r] += b.stock[r];
  for (const l of p.men) for (const m of menOf(l)) for (let r = 0; r < 6; r++) stored[r] += m.cargo[r];
  // «Storage capacity» = Σ ресурсов в складах / Σ вместимости складов 📖
  const stores = p.buildings.filter(b => STORES.has(b.type));
  return {
    date: formatDay(s.game.realm.day),
    treasury: s.game.tribes[0].jewel,
    stored,
    storage: { used: stores.reduce((a, b) => a + sum6(b.stock), 0), total: stores.reduce((a, b) => a + b.capacity, 0) },
    people: sortedCounts(livingByCaste(p)),
    buildings: sortedCounts(buildingsByType(p, true)),
  };
}
const shownView = (s: Shown) => ({
  date: s.date, treasury: s.treasury, stored: s.stored, storage: s.storage,
  people: [...s.people].sort((a, b) => a - b), buildings: [...s.buildings].sort((a, b) => a - b),
});

const cases = oracleStates().flatMap(st =>
  (['X', 'Y', 'W'] as const).filter(k => st.shown[k]).map(k => [`${st.name} ${k}`, st, k] as const));

describe('именованные поля против экрана эталона', () => {
  it('не меньше 5 разных состояний с числами эталона', () => {
    expect(new Set(cases.map(c => c[1].name)).size).toBeGreaterThanOrEqual(5);
  });

  it.each(cases)('%s', (_n, st, k) => {
    // Y: кадры сделаны после загрузки X — показывают состояние X (Д-1 меняет только порядок членов отрядов)
    const file = k === 'Y' ? (st.files.X?.file.endsWith('.tsg') ? 'X' : 'Y') : k;
    const s = readSave(stateFile(st, file as 'X' | 'Y' | 'W'));
    expect(portView(s)).toEqual(shownView(st.shown[k]!));
  });
});
