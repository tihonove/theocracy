// Этап 13, критерий 10: сводный список допущений всех этапов — stages/13-playthrough/out/assumptions-all.md — актуален:
// пересборка скриптом (stages/13-playthrough/src/gen-assumptions-all.ts) даёт ровно файл. Отстал (этап поправил свой
// assumptions.md) — `node stages/13-playthrough/src/gen-assumptions-all.ts` из корня репозитория.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildAll, OUT, stageDocs } from '../../stages/13-playthrough/src/gen-assumptions-all.ts';

describe('сводный список допущений (assumptions-all.md)', () => {
  it('пересборка = файл', () => {
    expect(readFileSync(OUT, 'utf8') === buildAll(), 'отстал — node stages/13-playthrough/src/gen-assumptions-all.ts').toBe(true);
  });
  it('собраны документы этапов 5…20, сверху — «Самое важное для играющего», оглавление со счётчиками', () => {
    const docs = stageDocs(), text = buildAll();
    for (const n of [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]) expect(docs.some(d => d.n === n), `этап ${n}`).toBe(true); // число: этапы реализации
    expect(text.indexOf('## Самое важное для играющего')).toBeLessThan(text.indexOf('## Оглавление'));
    for (const d of docs) expect(text).toContain(`## Этап ${d.stage}`);
    for (const w of ['Дракон', 'Лодка испанцев', 'Звук', 'Ролики', 'отскока лучника', 'Туман', 'Р-1', 'Р-2', 'Р-3', 'Р-4', 'Палатка лагеря']) expect(text).toContain(w);
  });
});
