// Критерий 10: именованные поля, прочитанные портом, против того, что ПОКАЗАЛ эталон для того же состояния.
// Числа эталона — в port/states/oracle/*.json, поле shown (кадры прогона прочитаны шрифтом игры, stages/5-core/src/ocr.ts:
// глиф засчитывается только при точном совпадении всех пикселей). Пути кадров и прогонов — там же (frames, runs).
//   X — кадры сняты в партии прямо перед сохранением X; Y — кадры сразу после загрузки X (до сохранения Y); W — перед сохранением W.
// Поля: дата (cRealm +0x83c), казна (cTribe +0x1 игрока), «Stored» (Σ cBuilding.stock + Σ cMan.cargo провинции),
// «Storage capacity» (склады: Σ stock / Σ capacity), люди по кастам (живые: doing ≠ 10), постройки по типам. Значки каст и построек не распознаём —
// сравниваем наборы чисел (мультимножества) ❓ (out/assumptions.md).
import { describe, expect, it } from 'vitest';
import {
  allBuildingsByType, allPeopleByCaste, buildingsByType, cargoStock, CASTES, homeProvince, peopleByCaste, provinceInfo, provinceSummary,
  readSave, type SaveData,
} from '../src/core/index.ts';
import { oracleStates, sortedCounts, stateFile, type Shown } from './lib/oracle.ts';

// Числа порта — только функции ядра (src/core/query.ts, provinceInfo); своего расчёта у теста нет.
function portView(s: SaveData) {
  const v = provinceInfo(s, 0);
  return { ...v, people: sortedCounts(v.people), buildings: sortedCounts(v.buildings) };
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

  it('правила «как на экране» не пустые: сырые суммы на образцах эталона дают другие числа', () => {
    // призраки, строящиеся, вместимость не-складов — у каждого правила есть состояние, где оно меняет число.
    // Груз людей (cMan.cargo) во ВСЕХ образцах эталона = 0: правило «Stored += груз» только 📖 (production.md §3),
    // эталоном не проверено (out/assumptions.md). Тест это фиксирует: появится образец с грузом — пересмотреть.
    const seen = { cargo: false, ghost: false, wip: false, capacity: false };
    for (const [, st, k] of cases) {
      const s = readSave(stateFile(st, (k === 'Y' ? 'X' : k) as 'X' | 'W'));
      const p = homeProvince(s, 0), sm = provinceSummary(p, 0);
      const total = (m: Map<number, number>) => [...m.values()].reduce((a, b) => a + b, 0);
      if (cargoStock(p).some(x => x > 0)) seen.cargo = true;
      if (total(allPeopleByCaste(p, 0)) > total(peopleByCaste(p, 0))) seen.ghost = true;
      if (total(allBuildingsByType(p)) > total(buildingsByType(p))) seen.wip = true;
      if (sm.raw.capacityAll !== sm.storage.total) seen.capacity = true;
    }
    expect(seen).toEqual({ cargo: false, ghost: true, wip: true, capacity: true });
  });

  it('s4-console: мана племени игрока (cTribe +0x34, Д-38) и +20 рабов — как ответила консоль эталона', () => {
    const st = oracleStates().find(s => s.name === 'oracle/s4-console')!;
    const prev = oracleStates().find(s => s.name === 'oracle/s3-built')!;
    const lines = st.console ?? [];
    const mana = ['sun', 'moon', 'stars', 'nature', 'soul'].map(sp => {
      const m = lines.map(l => l.match(new RegExp(`^console\\| Mana of ${sp} sphere : (\\d+)\\.`))).find(Boolean);
      if (!m) throw new Error(`нет ответа консоли про ${sp}`);
      return Number(m[1]);
    });
    const created = Number(lines.map(l => l.match(/^console\| (\d+) men created\./)).find(Boolean)?.[1]);
    const s = readSave(stateFile(st, 'X')), p = readSave(stateFile(prev, 'X'));
    expect(s.game.tribes[0].mana).toEqual(mana);
    const by = (x: SaveData) => peopleByCaste(homeProvince(x, 0), 0);
    const living = (x: SaveData) => [...by(x).values()].reduce((a, b) => a + b, 0);
    expect(living(s) - living(p)).toBe(created);
    const slave = CASTES.indexOf('Slave');
    expect((by(s).get(slave) ?? 0) - (by(p).get(slave) ?? 0)).toBe(created);
  });
});
