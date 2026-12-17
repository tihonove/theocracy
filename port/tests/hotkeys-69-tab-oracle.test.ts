// Этап 69: Tab / Return / f против записи эталона (stages/69-hotkeys/src/x69_oracle.py → work/69-hotkeys/x69/cam-*.json, сжато —
// tests/data/oracle-69-x.json «cam»; sha256 — stages/69-hotkeys/out/manifest-x69.sha256). Сеанс: новая партия → 25 → отряды A, B
// (g) → рамка вокруг обоих (выделены командиры и одиночки) → Tab, Tab, Return, f; после каждой клавиши, когда камера встала, —
// камера (cProvince +0x40dc0) и счётчик Tab (+0x40e40). Порт: те же клетки людей → рамка (menInSelection, SelectedMen.Add —
// app/selection.ts) → счётчик −1 → tabStep / enterCell / focusCell → скорость FUN_081e74d0 (cycleScroll) → камера после кадров
// прокрутки (FUN_081e76e0: камера += скорость, скорость /2 — деление C) — равна камере эталона.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadGame, placeVoidMen, type Man } from '../src/core/index.ts';
import { provinceTerrain } from '../src/app/terrain.ts';
import { cycleScroll, enterCell, focusCell, tabStep } from '../src/app/keygroups.ts';
import { selAdd, selCompact, type SelSlots } from '../src/app/selection.ts';
import { TAB_IDX_NONE } from '../src/app/shell.ts';
import { FAR, mapWindow, menInSelection, NEAR, screenFiles, screenFromState } from '../src/view/province/index.ts';
import { provRes } from './lib/province-frames.ts';
import { gameFile } from './lib/data.ts';

interface Cam { rect: [number, number, number, number]; view0: [number, number]; tab0: number; steps: { key: string; view: [number, number]; tab: number }[]; columns: string[]; men: number[][] }
const X = JSON.parse(readFileSync(new URL('./data/oracle-69-x.json', import.meta.url), 'utf8')) as { cam: Cam };
const HOME = 25, TRIBE = 0; // число: провинция и племя игрока
/** Путь камеры за кадры прокрутки: скорость, скорость/2, … (деление C) — сумма. */
const travel = (m: number) => { let t = 0; for (; m; m = Math.trunc(m / 2)) t += m; return t; }; // число: /2

describe('Tab / Return / f против эталона (x69_oracle.py, cam-*)', () => {
  it('рамка → те же выделенные; счётчик −1; Tab — 0, 1; Return — тот же; f — средняя клетка; камера — как у эталона', async () => {
    const C = X.cam, col = (k: string) => C.columns.indexOf(k);
    const s = loadGame(gameFile('data/campaign/init.dat'));
    const { res } = await provRes();
    await res.load(screenFiles(screenFromState(s, HOME).province));
    placeVoidMen(s.save, HOME, provinceTerrain(res, s.save.game.realm.provinces.items[HOME]));
    const p = s.save.game.realm.provinces.items[HOME]!, l = p.men[TRIBE]!;
    const all = [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles];
    const byIndex = new Map<number, Man>(all.map(m => [m.index, m]));
    const leaderOf = new Map<number, number>(), want: number[] = [];
    for (const r of C.men) {
      const m = byIndex.get(r[col('index')]!);
      if (!m) continue;
      m.x = r[col('x')]!; m.y = r[col('y')]!; m.building = r[col('building')]!; m.doing = r[col('doing')]!; m.dir = r[col('dir')]!;
      if (r[col('leader')]! > 0) leaderOf.set(m.index, r[col('leader')]!);
      if (r[col('selected')]) want.push(m.index);
    }
    for (const g of l.groups) g.members = all.filter(m => leaderOf.get(m.index) === g.leader.index);
    const inSquad = new Set(l.groups.flatMap(g => g.members));
    l.singles = all.filter(m => !l.groups.some(g => g.leader === m) && !inSquad.has(m));
    // рамка: точки кадра эталона → мир (панель скрыта — окно карты 800 × 546 с y = 30)
    const win = mapWindow(false), [x0, y0, x1, y1] = C.rect;
    let v = { x: C.view0[0], y: C.view0[1] };
    let slots: SelSlots = [];
    for (const m of menInSelection({ x: x0 - win.x + v.x, y: y0 - win.y + v.y, w: x1 - x0, h: y1 - y0 }, p, TRIBE)) slots = selAdd(slots, m, p);
    expect([...selCompact(slots)].sort((a, b) => a - b)).toEqual([...want].sort((a, b) => a - b));
    expect(C.tab0).toBe(TAB_IDX_NONE); // SelectedMen.Add (FUN_081c03f0) — счётчик −1 ✅
    let idx = TAB_IDX_NONE;
    for (const st of C.steps) {
      let cell: { x: number; y: number } | null;
      if (st.key === 'Tab') { const t = tabStep(p, TRIBE, slots, idx)!; idx = t.idx; cell = t.cell; }
      else if (st.key === 'Return') cell = enterCell(p, TRIBE, slots, idx);
      else cell = focusCell(p, TRIBE, slots, null);
      const mv = cycleScroll(cell!, v, win, false, NEAR, FAR)!;
      v = { x: v.x + travel(mv.x), y: v.y + travel(mv.y) };
      expect({ key: st.key, tab: idx, view: [v.x, v.y] }).toEqual({ key: st.key, tab: st.tab, view: st.view });
    }
  }, 120_000);
});
