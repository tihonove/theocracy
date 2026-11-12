// Уровень 2: загрузчики TS побайтно совпадают с родной загрузкой оригинала (дампы харнесса и трасса живой игры).
// Дампы не в git: их пересоздаёт stages/2-resources/src/level2/make. Нет дампов — тест падает с этим указанием.
import { beforeAll, describe, expect, test } from 'vitest';
import { requireGameDir } from '../src/node/gamedata.ts';
import { EXCEPTIONS, HOWTO_LEVEL2, hasDumps, level2All, type Level2Row } from '../src/node/level2.ts';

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

  test('исключения (hero.cfg, mitem.cfg): родной разбор падает с Fatal — подтверждено харнессом', () => {
    expect(EXCEPTIONS.map(e => e.file).sort()).toEqual(['data/hero.cfg', 'data/mitem.cfg']);
    for (const e of EXCEPTIONS) expect(e.confirmed, e.file).toBe(true);
  });

  test('.map: обращения LoadFull в живой игре — на границах полей TS у всех 44 карт', () => {
    const live = rows.filter(r => r.format === 'map' && r.way === 'живая игра (трасса)');
    expect(live.length).toBe(44);
    for (const r of live) expect(r.ok, `${r.file}: ${r.note}`).toBe(true);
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
