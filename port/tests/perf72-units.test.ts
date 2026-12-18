// Этап 72 (замечание 42, скорость): быстрые пути, которым нужен свой тест — сравнение байтов словами (core/bytes.ts: выровненные,
// невыровненные, хвост) и поиск свободного номера человека по битовой карте (economy/men.ts freeManIndex: ответ — как у Set,
// и прежний путь, когда заняты все номера карты). Без файлов игры.
import { describe, expect, it } from 'vitest';
import { sameBytes, type SaveData } from '../src/core/index.ts';
import { freeManIndex, usedManIndices } from '../src/economy/index.ts';

const slow = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);

describe('этап 72: sameBytes — как побайтное сравнение', () => {
  it('выровненные, невыровненные, хвост, разная длина, тот же массив', () => {
    const buf = new Uint8Array(64).map((_, i) => (i * 7) & 0xff); // число: своё
    const cases: [Uint8Array, Uint8Array][] = [];
    for (const len of [0, 1, 3, 4, 5, 17, 32]) { // число: длины — с хвостом и без
      const a = buf.slice(0, len), b = buf.slice(0, len);
      cases.push([a, b]);
      if (len) { const c = b.slice(); c[len - 1] ^= 1; cases.push([a, c]); const d = b.slice(); d[0] ^= 1; cases.push([a, d]); }
      cases.push([buf.subarray(1, 1 + len), buf.slice(1, 1 + len)]); // невыровненный
      cases.push([buf.subarray(1, 1 + len), buf.subarray(2, 2 + len)]);
    }
    cases.push([buf.slice(0, 4), buf.slice(0, 5)], [buf, buf]); // число: длины
    for (const [a, b] of cases) expect(sameBytes(a, b)).toBe(slow(a, b));
  });
});

/** Сохранение из одних списков людей (поля, которые читает usedManIndices). */
function save(indices: number[]): SaveData {
  const men = { groups: [], singles: indices.map(index => ({ index })) };
  return { game: { realm: { provinces: { items: [{ men: [men], enterPositions: [] }] }, realmUnits: { items: [] } }, empireAI: [] } } as unknown as SaveData;
}
const viaSet = (s: SaveData) => { const u = usedManIndices(s); let i = 1; while (u.has(i)) i++; return i; };

describe('этап 72: freeManIndex — как поиск по Set', () => {
  it('дыры, пусто, номер 0, номера за картой', () => {
    for (const ix of [[], [1, 2, 3], [2, 3], [0, 1, 5], [1, 70000], [70000]]) // число: номера людей
      expect(freeManIndex(save(ix)), JSON.stringify(ix)).toBe(viaSet(save(ix)));
  });
  it('заняты все номера карты 1…0xffff — прежний путь (Set) за её пределом', () => {
    const all = Array.from({ length: 0xffff + 2 }, (_, i) => i + 1); // число: 1…0x10001
    expect(freeManIndex(save(all))).toBe(0x10002); // число: первый свободный
  });
});

// ------------------------------------------------------------------ занятость сетки: словарь людей ManIndex
import { ManIndex, refreshOccupancy, occupancyCounters, type MenGrid } from '../src/combat/index.ts';
import type { Man, Province } from '../src/core/index.ts';

const W = 4, H = 4, MX = 3; // число: маленькая карта, клетка карты — 3 клетки людей
const grid = (byIndex: Map<number, Man>): MenGrid => {
  const w = W * MX, h = H * MX, n = h * w + (h >> 1) + 1;
  return { W, H, map: new Uint8Array(W * H + H), w, h, type: new Uint8Array(n), occ: new Int32Array(n), used: [], byIndex };
};
const man = (index: number, x: number, y: number): Man => ({ index, x, y, building: 0, doing: 0 }) as unknown as Man;
const prov = (lists: Man[][]): Province => ({ men: lists.map(singles => ({ groups: [], singles })) }) as unknown as Province;
const snap = (g: MenGrid) => ({ occ: Array.from(g.occ), by: [...g.byIndex.entries()].map(([k, m]) => [k, m.index, m.x]) });

describe('этап 72: refreshOccupancy со словарём ManIndex — как с обычным Map (заново каждый раз)', () => {
  it('те же люди — словарь не строится заново; смена списков, номера или правка словаря снаружи — строится, итог тот же', () => {
    const a = man(5, 1, 1), b = man(7, 2, 3), c = man(9, 4, 4);
    const p = prov([[a, b], [c]]);
    const gi = grid(new ManIndex()), gm = grid(new Map());
    const both = () => { refreshOccupancy(gi, p); refreshOccupancy(gm, p); expect(snap(gi)).toEqual(snap(gm)); };
    both();
    const r0 = occupancyCounters().rebuilds;
    both(); // ничего не менялось: у ManIndex перестроения нет (у Map — есть)
    expect(occupancyCounters().rebuilds - r0).toBe(1); // число: только у обычного Map
    a.x = 3; both(); // сдвиг — занятость новая, словарь тот же
    p.men[1].singles.push(man(11, 5, 5)); both(); // новый человек
    p.men[0].singles.reverse(); both(); // другой порядок
    b.index = 8; both(); // другой номер у того же человека
    gi.byIndex.set(99, c); gm.byIndex.set(99, c); both(); // правка словаря снаружи (как drop.ts / capture.ts)
    gi.byIndex.delete(5); gm.byIndex.delete(5); both();
    p.men[0].singles.pop(); both(); // меньше людей
  });
});
