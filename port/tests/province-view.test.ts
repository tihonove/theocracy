// Экран провинции против кадров эталона (кусок В этапа 6, критерий 9). Кадры — stages/6-shell/src/frames.py, наборы
// province-new (новая партия: Ok заставки → провинция 25) и province-<состояние> (сохранение каталога oracle/<состояние>@X:
// Load → Realm → правый клик по своей провинции). Нет кадра — тест падает с путём и командой пересоздания.
//
// Камера каждого кадра — по коду, не подбором: при входе — из сохранения («Coord1» журнала эталона ✅), смена вида —
// camera.ts (FUN_081d8c30 / FUN_081d8970 с точкой ZOOM, по которой кликает сценарий). Поза людей — подбором (Д-39);
// маски — tests/lib/province-frames.ts; случаи и допуски — tests/lib/province-cases.ts. Туман войны — view/province/fog.ts
// (FUN_080759b0, FUN_08075f40 / FUN_08076d50): до него дальний вид сходился на 88–90 %, с ним — 99,3–99,8 %.
import { describe, expect, it } from 'vitest';
import { cases, UFO } from './lib/province-cases.ts';
import { verdict } from './lib/province-frames.ts';

describe('экран провинции против кадров эталона', () => {
  for (const c of cases) {
    it(`${c.set}/${c.frame}`, async () => {
      const { v } = await verdict(await c.screen(), c.set, c.frame);
      console.log(`${c.set}/${c.frame}: совпало ${v.matched}/${v.total} (${(100 * v.matched / v.total).toFixed(3)}%), маски ${JSON.stringify(v.masked)}, остаток ${v.residual} (туман ${v.fog}, интерфейс ${v.ui}) ${JSON.stringify(v.residualBox)}, людей ${v.men} — ${c.why}`);
      // остаток — ровно записанное и объяснённое число (scenarios.md), не «не больше порога»
      expect(v.residual, c.why).toBe(c.residual);
      // полосы, украшения рамки, боковая панель, курсор — 100 % (вне маски бегущей строки)
      expect(v.ui).toBe(0);
      if (c.frame.startsWith('near')) expect(v.fog).toBeLessThanOrEqual(UFO);
    }, 120_000); // число: подбор поз людей — до минуты на кадр
  }
});

describe('выделение человека против кадров эталона (province-select)', () => {
  // select.raw под выделенным (ближний вид) и цвет точки выделенного своего (дальний) — с выделением остаток кадра
  // меньше, чем без него, и равен остатку кадра до выделения (НЛО, идущие люди) ✅
  for (const frame of ['select', 'select-far']) {
    it(frame, async () => {
      const c = cases.find(x => x.set === 'province-select' && x.frame === frame)!;
      const sc = await c.screen();
      const a = (await verdict(sc, c.set, c.frame)).v;
      const b = (await verdict({ ...sc, people: { ...sc.people, selected: new Set<number>() } }, c.set, c.frame)).v;
      console.log(`province-select/${frame}: с выделением ${a.residual}, без — ${b.residual}`);
      expect(a.residual).toBeLessThan(b.residual);
    }, 120_000); // число: подбор поз людей
  }
});
