// Этап 40, кусок В (критерий 12): окно TeamHandler — бегунки ползунков окна лидеров (больше 7 командиров) и окна «одиноких»
// (больше 170) тащатся. Эталон: прогон e40-team (stages/40-shell-tails-3/src/m_team.py) — новая партия, консоль `man commander 0
// 10` (13 командиров), клавиша t → бегунок лидеров протянут из (661, 172) (team-ldr.json: y бегунка, значение, y клиента из
// памяти; кадры ldr-*); консоль `man spearman 0 150` → бегунок «одиноких» из (68, 58) (team-lonely.json, кадры lonely-*);
// затем Realm → Save (saves/e40-team/save00.tsg — то же состояние). Порт: Load того сохранения → 25 → t → те же события мыши.
import { describe, expect, it } from 'vitest';
import { teamRects, teamScrollMax, teamSlideValue, TH_FILES } from '../src/view/panels/windows/index.ts';
import { teamViewOf } from '../src/app/teamhandler.ts';
import { diffArea, dump } from './lib/panel-frames.ts';
import { hasT3, t3Do, t3Frame, t3Json, t3Loaded } from './lib/tails3.ts';

interface Row { dy: number | null; y?: number; shot?: string; thumb_y: number; value: number; max: number; client_y: number }

describe('TeamHandler: прокрутка списков ползунками', () => {
  it('формулы: значение = YY·max/0xffff, YY = y·0xffff/(H − h) & 0xffff ✅ память эталона (лидеры: H − h = 319, max 266)', () => {
    const rows = [[10, 8], [40, 33], [160, 133], [280, 233], [319, 266]] as const; // число: e40-team, team-ldr.json
    expect(rows.map(([y]) => teamSlideValue(y, 319, 266))).toEqual(rows.map(r => r[1])); // число: H − h, max
    expect([[10, 1], [40, 7], [200, 38], [400, 76], [480, 92]].map(([y]) => teamSlideValue(y!, 480, 92))).toEqual([1, 7, 38, 76, 92]); // число: «одинокие» H − h = 480, max 92
  });
  const ready = hasT3('saves', 'e40-team', 'save00.tsg') && hasT3('oracle', 'e40-team', 'lonely-p000.png');
  it.runIf(ready)('ход эталона: окно лидеров и «одиноких» — значение и кадр в каждой точке', async () => {
    const app = await t3Loaded('e40-team');
    await t3Do(app, 'rclick 421 352', 'sleep', 'sleep', 'move 320 320', 'sleep', 'key t', 'sleep', 'move 790 590', 'sleep');
    expect(app.shell.team).toBeTruthy();
    const ph = () => app.panelCtx()!;
    const v = () => teamViewOf(app.game!.state, ph().province, ph().tribe, app.shell.team!);
    const R = teamRects(ph(), v());
    expect(teamScrollMax(v(), 'ldr')).toBe(266); // число: 13 командиров·0x2e − 0x14c ✅ память
    expect(teamScrollMax(v(), 'lonely')).toBe(92); // число: 12 рядов·0x30 − 0x1e4 ✅ память
    const out: string[] = [];
    for (const [kind, x, y0, area] of [['ldr', 661, 172, R.side], ['lonely', 68, 58, { x: R.inf.x, y: R.inf.y, w: R.frame.x + R.frame.w - R.inf.x, h: R.inf.h }]] as const) {
      const rows = t3Json<Row[]>(`team-${kind}.json`).filter(r => r.dy !== null);
      await t3Do(app, `move ${x} ${y0}`, 'sleep', 'down', 'sleep');
      for (const r of rows) {
        await t3Do(app, `move ${x} ${r.y}`, 'sleep');
        const w = app.shell.team!;
        expect([kind === 'ldr' ? w.ldrThumb : w.lonelyThumb, kind === 'ldr' ? w.ldrScroll : w.lonelyScroll], `${kind} y ${r.y}`).toEqual([r.thumb_y, r.value]);
        const f = app.render();
        dump(`tails3-team-${r.shot}`, f);
        const d = diffArea(f, t3Frame('e40-team', r.shot!.replace('.png', '')), area, [{ x: x - 2, y: r.y! - 2, w: 40, h: 40 }]); // число: курсор
        out.push(`${r.shot}: ${d.residual}`);
      }
      await t3Do(app, 'up', 'sleep');
      expect(app.shell.team!.slide ?? null).toBeNull();
    }
    expect(out.filter(s => !s.endsWith(': 0'))).toEqual([]);
    expect(TH_FILES.dragbox).toBeTruthy();
  });
});
