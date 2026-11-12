// Проверки с живым эталоном — только `npm run check:full` (THEO_FULL=1). Эталон запускать через блокировку этапа 0
// (stages/0-oracle/out/lock, out/run). Сюда следующие куски кладут: снятие сохранений из разных моментов партии,
// «загрузка → сохранение» оригинала против порта (Д-1), именованные поля против экрана эталона, сценарии.
import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot } from '../../src/platform/node/gamedir.ts';

describe('эталон (check:full)', () => {
  it('команда эталона на месте', () => {
    expect(existsSync(join(repoRoot, 'stages/0-oracle/out/run'))).toBe(true);
    expect(existsSync(join(repoRoot, 'stages/0-oracle/out/lock'))).toBe(true);
  });
  // сохранения эталона, Д-1, именованные поля — по записям в tests/save-oracle, oracle-fields, scenario-oracle;
  // с живым эталоном — tests/full/oracle-save.test.ts (Д-13 и пересъёмка С1)
});
