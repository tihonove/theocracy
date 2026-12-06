// Этап 49, критерий 7 (было — этап 30, критерий 6; до него — этап 13, критерий 10): сводный список допущений всех этапов
// реализации — stages/49-playthrough-3/out/assumptions-all.md — включает out/assumptions.md всех этапов 5–55, у которых он есть,
// и актуален: пересборка скриптом даёт ровно файл. Отстал (этап поправил свой assumptions.md) —
// `node stages/49-playthrough-3/src/gen-assumptions-all.ts`.
// Сводки этапов 13 (5–20) и 30 (5–37) — снимки спринтов 3 и 4, здесь больше не проверяются; их скрипты не тронуты.
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildAll, CFG49, OUT, ROOT, stageDocs } from '../../stages/49-playthrough-3/src/gen-assumptions-all.ts';

/** Этапы 5–55, у которых есть out/assumptions.md — прямо по каталогу stages/. */
const withDoc = (): number[] => readdirSync(join(ROOT, 'stages'))
  .map(s => ({ s, n: Number(/^(\d+)-/.exec(s)?.[1] ?? NaN) }))
  .filter(x => x.n >= CFG49.first && x.n <= CFG49.last && existsSync(join(ROOT, 'stages', x.s, 'out/assumptions.md')))
  .map(x => x.n).sort((a, b) => a - b);

describe('сводный список допущений (stages/49-playthrough-3/out/assumptions-all.md)', () => {
  it('пересборка = файл', () => {
    expect(existsSync(OUT), 'нет файла — node stages/49-playthrough-3/src/gen-assumptions-all.ts').toBe(true);
    expect(readFileSync(OUT, 'utf8') === buildAll(), 'отстал — node stages/49-playthrough-3/src/gen-assumptions-all.ts').toBe(true);
  });

  it('этапы 5–55: собраны все, у кого есть out/assumptions.md; 42–46 и 48 — без документа (остановлен, отложены, не заведён)', () => {
    expect([CFG49.first, CFG49.last]).toEqual([5, 55]); // число: этапы реализации порта (по спринт 5)
    const docs = stageDocs().map(d => d.n);
    expect(docs).toEqual(withDoc());
    // число: номера этапов — без документа в main только 42 (остановлен), 43–46 (свой ИИ отложен), 48 (не заведён)
    for (let n = 5; n <= 55; n++) if (![42, 43, 44, 45, 46, 48].includes(n)) expect(docs, `этап ${n}`).toContain(n);
    const text = readFileSync(OUT, 'utf8');
    for (const d of stageDocs()) expect(text).toContain(`## Этап ${d.stage}`);
  });

  it('сверху — «Самое важное для играющего» спринта 5, затем оглавление со счётчиками', () => {
    const text = buildAll();
    expect(text.indexOf('## Самое важное для играющего')).toBeLessThan(text.indexOf('## Оглавление'));
    expect(text).toContain('этапов 5–55');
    const player = text.slice(text.indexOf('## Самое важное для играющего'), text.indexOf('## Оглавление'));
    for (const w of ['Снято в спринте 5', 'Вход и выход из провинции', 'Логово лам', 'Веб-режим', 'Свой ИИ', 'этап 42 остановлен',
      'Остаток этапа 51', 'Ролики', 'Exit'])
      expect(player).toContain(w);
    // закрытое в спринте 5 не числится в «Нет совсем»
    const none = player.slice(player.indexOf('**Нет совсем**'), player.indexOf('**Веб-режим'));
    for (const w of ['Подсказки полосы Realm', 'Stars3', 'TeamHandler']) expect(none).not.toContain(w);
  });
});
