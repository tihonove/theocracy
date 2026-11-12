// Д-1: шаг загрузки оригинала над моделью (port/src/core/save/normalize.ts) — свойства без эталона.
// Сверка с байтами оригинала — save-oracle.test.ts.
import { describe, expect, it } from 'vitest';
import { loadNormalize, menOf, readSave, saveTitle, withTitle, writeSave, type ManList, type SaveData } from '../src/core/index.ts';
import { gameFile } from './lib/data.ts';

const allLists = (s: SaveData): ManList[] => [
  ...s.game.realm.provinces.items.flatMap(p => [...p.men, ...p.enterPositions.map(e => e.men)]),
  ...s.game.realm.realmUnits.items.map(u => u.men),
  ...s.game.empireAI.flatMap(a => (a ? [a.men] : [])),
];

describe('loadNormalize (Д-1: cManList::Load кладёт членов отряда в голову списка 📖 FUN_08147540)', () => {
  const init = readSave(gameFile('data/campaign/init.dat'));
  const n = loadNormalize(init);

  it('члены каждого отряда — в обратном порядке; лидеры, одиночки и число людей — как были', () => {
    const a = allLists(init), b = allLists(n);
    expect(b.length).toBe(a.length);
    let groups = 0;
    a.forEach((l, i) => {
      expect(b[i].singles).toEqual(l.singles);
      expect(b[i].groups.map(g => g.leader)).toEqual(l.groups.map(g => g.leader));
      l.groups.forEach((g, j) => { expect(b[i].groups[j].members).toEqual([...g.members].reverse()); groups++; });
      expect(menOf(b[i]).length).toBe(menOf(l).length);
    });
    expect(groups).toBeGreaterThan(50);
  });

  it('период 2: два шага — исходная модель и исходные байты', () => {
    expect(loadNormalize(n)).toEqual(init);
    expect(writeSave(loadNormalize(n))).toEqual(gameFile('data/campaign/init.dat'));
  });

  it('вход не меняется (чистая функция)', () => {
    const before = writeSave(init);
    loadNormalize(init);
    expect(writeSave(init)).toEqual(before);
  });

  it('вне cManList ничего не трогает', () => {
    const strip = (s: SaveData) => JSON.stringify(s, (k, v) => (k === 'members' ? undefined : v));
    expect(strip(n)).toBe(strip(init));
  });

  it('withTitle: имя + \\0 + нули, 64 байта', () => {
    const t = withTitle(init, '1419/07/04');
    expect(saveTitle(t)).toBe('1419/07/04');
    expect(t.title.length).toBe(64);
    expect(t.title.slice(10).every(x => x === 0)).toBe(true);
    expect(saveTitle(withTitle(init, 'x'.repeat(100))).length).toBe(63);
  });
});
