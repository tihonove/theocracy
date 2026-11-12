// Уровень 2: загрузчики TS побайтно совпадают с родной загрузкой оригинала (дампы харнесса и трасса живой игры).
// Дампы не в git: их пересоздаёт stages/2-resources/src/level2/make. Нет дампов — тест падает с этим указанием.
import { beforeAll, describe, expect, test } from 'vitest';
import { requireGameDir } from '../src/node/gamedata.ts';
import { HOWTO_LEVEL2, hasDumps, level2All, type Level2Row } from '../src/node/level2.ts';

let rows: Level2Row[] = [];
beforeAll(() => {
  requireGameDir();
  if (!hasDumps()) throw new Error(HOWTO_LEVEL2);
  rows = level2All();
}, 120_000);

describe('уровень 2: сверка с родной загрузкой', () => {
  test('все сверки совпали', () => {
    const bad = rows.filter(r => !r.ok);
    expect(bad, bad.map(r => `${r.format} ${r.file}: ${r.note}`).join('\n')).toEqual([]);
  });

  test('поток сохранения: минимум 3 файла сверены с живой загрузкой (все границы родных чтений — границы полей TS)', () => {
    const live = rows.filter(r => r.format === 'savestate' && r.way === 'живая игра (трасса)' && r.ok);
    expect(live.length).toBeGreaterThanOrEqual(3);
  });

  test('по каждому формату — минимум 3 файла, кроме форматов, где файлов меньше', () => {
    const fewer: Record<string, number> = { ini: 2, menucfg: 1, rolldemo: 1, pathlist: 2 };  // столько файлов формата всего (Prophecy)
    const by = new Map<string, number>();
    for (const r of rows) if (r.ok) by.set(r.format, (by.get(r.format) ?? 0) + 1);
    for (const f of ['text', 'mhwanh', 'sprite', 'mft', 'wav', 'sdb', 'idx', 'tdanim', 'dsc-tribe', 'dsc-forms', 'numtable', 'mapanim', 'map', 'savestate'])
      expect(by.get(f) ?? 0, f).toBeGreaterThanOrEqual(3);
    for (const [f, n] of Object.entries(fewer)) expect(by.get(f) ?? 0, f).toBe(n);
  });
});
