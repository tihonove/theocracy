// Критерий 6: всё с ❓ в коде модуля (port/src, port/states) перечислено в out/assumptions.md этапа-владельца модуля
// (src/modules.ts; ядро, платформа, лаборатория — stages/5-core, вид/ввод/приложение — stages/6-shell, …).
// Перечень генерируется: `npm run gen:assumptions` (scripts/gen-assumptions.ts); тест ловит отставание.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { assumptionsOf, block, blockIn, codeMarks, markStages, stageOf } from '../scripts/gen-assumptions.ts';

describe('допущения: ❓ в коде', () => {
  it('у этапов 5 и 6 есть ❓ в коде; файл → этап по таблице модулей', () => {
    expect(markStages()).toEqual(expect.arrayContaining(['5-core', '6-shell']));
    expect(stageOf('src/core/state.ts')).toBe('5-core');
    expect(stageOf('src/view/province/fog.ts')).toBe('6-shell');
    expect(stageOf('src/app/shell.ts')).toBe('6-shell');
    expect(stageOf('src/main.ts')).toBe('5-core');
    expect(stageOf('states/built/index.ts')).toBe('5-core');
  });
  for (const stage of markStages()) {
    it(`${stage}: перечень в out/assumptions.md совпадает с кодом`, () => {
      expect(codeMarks(stage).length).toBeGreaterThan(0);
      const got = blockIn(readFileSync(assumptionsOf(stage), 'utf8'));
      expect(got, `нет блока в ${assumptionsOf(stage)} — добавить маркеры и npm run gen:assumptions`).not.toBeNull();
      expect(got, 'перечень отстал от кода — npm run gen:assumptions').toBe(block(stage));
    });
  }
});
