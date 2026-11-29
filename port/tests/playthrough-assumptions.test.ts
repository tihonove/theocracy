// Этап 30, критерий 6 (было — этап 13, критерий 10): сводный список допущений всех этапов реализации —
// stages/30-playthrough-2/out/assumptions-all.md — включает out/assumptions.md всех этапов 5–34, у которых он есть, и актуален:
// пересборка скриптом даёт ровно файл. Отстал (этап поправил свой assumptions.md) —
// `node stages/30-playthrough-2/src/gen-assumptions-all.ts`.
// Сводка этапа 13 (stages/13-playthrough/out/assumptions-all.md, этапы 5–20) — снимок спринта 3, здесь больше не проверяется:
// её заменила сводка этапа 30 (тот же код сборки, stages/13-playthrough/src/gen-assumptions-all.ts, с параметрами).
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildAll, CFG30, OUT, stageDocs } from '../../stages/30-playthrough-2/src/gen-assumptions-all.ts';
import { ROOT } from '../../stages/13-playthrough/src/gen-assumptions-all.ts';

/** Этапы 5–34, у которых есть out/assumptions.md — прямо по каталогу stages/. */
const withDoc = (): number[] => readdirSync(join(ROOT, 'stages'))
  .map(s => ({ s, n: Number(/^(\d+)-/.exec(s)?.[1] ?? NaN) }))
  .filter(x => x.n >= CFG30.first && x.n <= CFG30.last && existsSync(join(ROOT, 'stages', x.s, 'out/assumptions.md')))
  .map(x => x.n).sort((a, b) => a - b);

describe('сводный список допущений (stages/30-playthrough-2/out/assumptions-all.md)', () => {
  it('пересборка = файл', () => {
    expect(existsSync(OUT), 'нет файла — node stages/30-playthrough-2/src/gen-assumptions-all.ts').toBe(true);
    expect(readFileSync(OUT, 'utf8') === buildAll(), 'отстал — node stages/30-playthrough-2/src/gen-assumptions-all.ts').toBe(true);
  });

  it('этапы 5–35: собраны все, у кого есть out/assumptions.md; этапы реализации 5–29, 31–34 — все с документом', () => {
    expect([CFG30.first, CFG30.last]).toEqual([5, 35]); // число: этапы реализации порта (33, 34 — замечания человека)
    const docs = stageDocs().map(d => d.n);
    expect(docs).toEqual(withDoc());
    // у этапа 30 документ может ещё писаться — его наличие не требуем, остальные обязаны быть
    for (let n = 5; n <= 34; n++) if (n !== 30) expect(docs, `этап ${n}`).toContain(n); // число: номера этапов
    const text = readFileSync(OUT, 'utf8');
    for (const d of stageDocs()) expect(text).toContain(`## Этап ${d.stage}`);
  });

  it('сверху — «Самое важное для играющего» спринта 4, затем оглавление со счётчиками', () => {
    const text = buildAll();
    expect(text.indexOf('## Самое важное для играющего')).toBeLessThan(text.indexOf('## Оглавление'));
    expect(text).toContain('этапов 5–34');
    const player = text.slice(text.indexOf('## Самое важное для играющего'), text.indexOf('## Оглавление'));
    for (const w of ['Снято со времени сводки этапа 13', 'Звук и музыка', 'Ролики', 'Титры после YOU WIN', 'Exit', 'Туман',
      'TeamHandler', 'держатели ссылок'])
      expect(player).toContain(w);
    // закрытое в спринте 4 не числится в «Нет совсем»
    const none = player.slice(player.indexOf('**Нет совсем**'), player.indexOf('**Звук и музыка'));
    for (const w of ['Дракон', 'Палатка лагеря', 'Анимации', 'отскока лучника', 'Титры']) expect(none).not.toContain(w);
  });
});
