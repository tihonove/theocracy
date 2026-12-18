// Этап 74, критерий 3: перечень сохранений tests/save-manifest.json и правило отбора (tests/lib/save-manifest.ts).
// Без файлов игры и без work/ — идёт в CI-наборе. Сам перечень против work/ проверяют tests/save.test.ts и economy-place.test.ts.
import { describe, expect, it } from 'vitest';
import { familyOf, PINNED, readManifest, RULE, selectSaves, type PoolFile } from './lib/save-manifest.ts';

const f = (path: string, sha256: string, size: number, day: number | null = 1): PoolFile => ({ path, sha256, size, day });

describe('правило отбора', () => {
  it('семья: префикс прогона эталона, 0-oracle/saves, этап/подкаталог', () => {
    expect(familyOf('0-oracle/runs/s8-econ-x/save/save00.tsg')).toBe('0-oracle/runs/s8');
    expect(familyOf('0-oracle/runs/level2-a/save/save00.tsg')).toBe('0-oracle/runs/level2');
    expect(familyOf('0-oracle/saves/p/save00.tsg')).toBe('0-oracle/saves');
    expect(familyOf('7-economy/scenarios/e7-food/before.tsg')).toBe('7-economy/scenarios');
    expect(familyOf('human-saves/save00.tsg')).toBe('human-saves');
  });

  it('дубликаты по sha256 — один раз, представитель — путь человека; пометки со всех копий', () => {
    const pool = [
      f('0-oracle/runs/s8-a/save/save00.tsg', 'h1', 100, 5),
      f('human-saves/save01.tsg', 'h1', 100, 5),
      f('0-oracle/runs/x39-human/save/save00.tsg', 'h2', 300, 9),
    ];
    const m = selectSaves(pool, `'s8-a'`, {});
    expect(m.pool).toMatchObject({ files: 3, unique: 2 });
    const e = m.entries.find(x => x.sha256 === 'h1')!;
    expect(e.path).toBe('human-saves/save01.tsg');
    expect(e.why).toContain('человек');
    expect(e.why).toContain('ссылка: s8-a');
    expect(m.entries.map(x => x.path)).toEqual([...m.entries.map(x => x.path)].sort());
  });

  it('от семьи — самый большой, самая поздняя и самая ранняя дата; остальное — нет; нечитаемые — не берутся', () => {
    const pool = [
      f('0-oracle/runs/s9-a/save/save00.tsg', 'a', 10, 50),
      f('0-oracle/runs/s9-b/save/save00.tsg', 'b', 99, 40),
      f('0-oracle/runs/s9-c/save/save00.tsg', 'c', 20, 10),
      f('0-oracle/runs/s9-d/save/save00.tsg', 'd', 30, 70),
      f('0-oracle/runs/s9-e/save/save00.tsg', 'e', 999, null),
    ];
    const m = selectSaves(pool, '', {});
    expect(m.entries.map(x => x.sha256)).toEqual(['b', 'c', 'd']);
    expect(m.pool.unreadable).toEqual(['0-oracle/runs/s9-e/save/save00.tsg']);
  });

  it('ссылка — имя прогона между разделителями; часть имени — не ссылка', () => {
    const pool = [f('0-oracle/runs/s9-a/save/save00.tsg', 'a', 10), f('0-oracle/runs/s9-ab/save/save00.tsg', 'b', 5),
      f('0-oracle/runs/s9-abc/save/save00.tsg', 'c', 7)];
    const m = selectSaves(pool, `join(RUNS, 's9-abc', 'save')`, {});
    expect(m.entries.filter(x => x.why.some(w => w.startsWith('ссылка'))).map(x => x.sha256)).toEqual(['c']);
  });

  it('закреплённый — в перечне с причиной и представителем копий; нет в пуле — ошибка с именем', () => {
    const pin = { '0-oracle/runs/s9-z/save/save00.tsg': 'нужен тесту' };
    const pool = [f('0-oracle/runs/s9-a/save/save00.tsg', 'a', 50, 5), f('0-oracle/runs/s9-b/save/save00.tsg', 'b', 1, 6),
      f('0-oracle/runs/s9-c/save/save00.tsg', 'b', 1, 6), f('0-oracle/runs/s9-z/save/save00.tsg', 'b', 1, 6), f('0-oracle/runs/s9-y/save/save00.tsg', 'y', 2, 1)];
    const m = selectSaves(pool, '', pin);
    expect(m.entries.find(x => x.sha256 === 'b')).toMatchObject({ path: '0-oracle/runs/s9-z/save/save00.tsg' });
    expect(m.entries.find(x => x.sha256 === 'b')!.why).toContain('закреплён: нужен тесту');
    expect(() => selectSaves([f('0-oracle/runs/s9-a/save/save00.tsg', 'a', 1)], '')).toThrow(Object.keys(PINNED)[0]);
  });
});

describe('tests/save-manifest.json', () => {
  const m = readManifest();
  it('правило в шапке — текущее; пути и sha256 без повторов, по сортировке; у каждого — причина', () => {
    expect(m.rule).toBe(RULE);
    const paths = m.entries.map(e => e.path);
    expect(paths).toEqual([...paths].sort());
    expect(new Set(paths).size).toBe(paths.length);
    expect(new Set(m.entries.map(e => e.sha256)).size).toBe(paths.length);
    for (const e of m.entries) {
      expect(e.sha256, e.path).toMatch(/^[0-9a-f]{64}$/);
      expect(e.size, e.path).toBeGreaterThan(0);
      expect(e.why.length, e.path).toBeGreaterThan(0);
      expect(e.path, e.path).toMatch(/\.tsg$/);
    }
  });
  it('в перечне: сохранения человека (x39-human, human-saves), закреплённые, семьи прогонов эталона', () => {
    const human = m.entries.filter(e => e.why.includes('человек')).map(e => e.path);
    expect(human.some(p => p.startsWith('0-oracle/runs/x39-human/'))).toBe(true);
    expect(human.length).toBeGreaterThanOrEqual(10); // число: 10 сохранений человека (work/human-saves/manifest.sha256)
    for (const p of Object.keys(PINNED)) expect(m.entries.map(e => e.path)).toContain(p);
    expect(m.pool.families).toBeGreaterThanOrEqual(50); // число: семей в пуле на 2026-12-18 — 100
  });
  it('размер перечня ограничен: не больше 400 файлов и 250 МБ (время теста save.test.ts — research.md этапа 74)', () => {
    expect(m.entries.length).toBeLessThanOrEqual(400); // число: файлов
    expect(m.entries.reduce((a, e) => a + e.size, 0)).toBeLessThanOrEqual(250e6); // число: байт
  });
});
