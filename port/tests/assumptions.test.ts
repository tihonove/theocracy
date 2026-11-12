// Критерий 6: всё с ❓ в коде модуля (port/src, port/states) перечислено в stages/5-core/out/assumptions.md.
// Перечень генерируется: `npm run gen:assumptions` (scripts/gen-assumptions.ts); тест ловит отставание.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { ASSUMPTIONS, block, blockIn, codeMarks } from '../scripts/gen-assumptions.ts';

describe('допущения: ❓ в коде', () => {
  it('перечень в assumptions.md совпадает с кодом', () => {
    expect(codeMarks().length).toBeGreaterThan(0);
    const got = blockIn(readFileSync(ASSUMPTIONS, 'utf8'));
    expect(got, 'нет блока — npm run gen:assumptions').not.toBeNull();
    expect(got, 'перечень отстал от кода — npm run gen:assumptions').toBe(block());
  });
});
