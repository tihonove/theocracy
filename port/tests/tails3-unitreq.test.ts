// Этап 40, кусок В (критерий 12): список отрядов cUnitReq больше 5 строк — бегунок ползунка тащится (cVODragBox / cVOSlider;
// разбор — src/view/panels/realm/unitreq.ts, «ползунок»). Эталон: прогон e40-unitreq (stages/40-shell-tails-3/src/m_unitreq.py) —
// сохранение built/trade-seven (7 отрядов у 25; saves/trade-seven/save00.tsg) → щелчок по отрядам (422, 357) → бегунок взят в
// (506, 250) и протянут по y; кадры ur<dy>, значение — строки «UNIT CMD NOTIFY» журнала (unitreq-drag.json).
// Порт: те же события мыши через AppSession, кадр окна (290 × 179) против кадра эталона (маска — курсор), прокрутка = значению.
import { describe, expect, it } from 'vitest';
import { UNITREQ_AT, UNITREQ_SIZE, unitReqDragTo, unitReqThumb, type UnitReqUi } from '../src/view/panels/index.ts';
import { diffArea, dump } from './lib/panel-frames.ts';
import { hasT3, t3Do, t3Frame, t3Json, t3Loaded } from './lib/tails3.ts';

const LIST = { ...UNITREQ_AT, ...UNITREQ_SIZE };
const X = 506, Y0 = 250; // число: точка взятия бегунка (m_unitreq.py)
interface Row { dy: number; y: number; last_notify: string | null; shot: string }

describe('cUnitReq: перетаскивание бегунка (7 отрядов)', () => {
  it('формулы: высота (h − 4)·5/n, значение по y, бегунок по значению (n = 7, 6, 5)', () => {
    const u = (n: number, o: Partial<UnitReqUi> = {}): UnitReqUi => ({ units: Array.from({ length: n }, (_, i) => i), scroll: 0, ...o });
    expect(unitReqThumb(u(7))).toEqual({ y: 2, w: 7, h: 90 }); // число: (0x83 − 4)·5/7 = 90, вверху
    expect(unitReqThumb(u(7, { scroll: 1 })).y).toBe(20); // число: ((1·0xffff/2) & 0xffff)·37/0xffff + 2
    expect(unitReqThumb(u(7, { scroll: 2 })).y).toBe(39); // число: низ — 2 + 37
    const g = (n: number, y: number) => unitReqDragTo(u(n, { drag: 15 }), y); // число: точка взятия 15 (y 250 − верх бегунка 235)
    expect([250, 268, 270, 286, 290, 400].map(y => g(7, y).scroll)).toEqual([0, 0, 1, 1, 2, 2]); // ✅ эталон e40-unitreq
    expect(g(6, 400).scroll).toBe(1); // число: n = 6 — диапазон 1
    expect(g(5, 400).scroll).toBe(0); // n = 5 — бегунок во всю высоту, хода нет
  });
  it.runIf(hasT3('saves', 'trade-seven', 'save00.tsg') && hasT3('oracle', 'e40-unitreq', 'urmp000.png'))('ход эталона: значение и кадр окна в каждой точке', async () => {
    const app = await t3Loaded('trade-seven');
    await t3Do(app, 'click 422 357', 'sleep', 'move 760 560', 'sleep');
    expect(app.shell.realmPanels?.unitReq?.units.length).toBe(7); // число: 7 отрядов
    await t3Do(app, `move ${X} ${Y0}`, 'sleep', 'down', 'sleep');
    const rows = t3Json<Row[]>('unitreq-drag.json');
    const got: string[] = [];
    for (const r of rows) {
      await t3Do(app, `move ${X} ${r.y}`, 'sleep');
      const u = app.shell.realmPanels!.unitReq!;
      expect(u.scroll, `y ${r.y}`).toBe(Number(r.last_notify ?? 0));
      const f = app.render();
      dump(`tails3-unitreq-${r.shot}`, f);
      const d = diffArea(f, t3Frame('e40-unitreq', r.shot.replace('.png', '')), LIST, [{ x: X - 2, y: r.y - 2, w: 40, h: 40 }]); // число: курсор эталона и порта
      got.push(`${r.shot}: ${d.residual}`);
    }
    await t3Do(app, 'up', 'sleep');
    expect(app.shell.realmPanels!.unitReq!.drag ?? null).toBeNull();
    expect(got).toEqual(rows.map(r => `${r.shot}: 0`));
  });
});
