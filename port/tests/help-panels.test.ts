// Этап 24, кусок В2: подсказки под курсором на панелях провинции против памяти эталона. Записи —
// stages/24-ui-tails/src/help_panels.py (work/24-ui-tails/help-panels/<сцена>.json): в сцене набора этапа 14 курсор обходит
// сетку точек боковой панели (шаг 12), для каждой — строка полосы +0x78 (GetHelpText фокуса). Порт: то же состояние
// (сохранение набора, выделенная постройка / сетка построек) → provinceHelp в той же точке. Расхождения — по сценам,
// записанное число (out/scenarios.md, кусок В2); THEO_HELP_LOG=1 — таблица «эталон → порт» с рамками точек.
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { workDir } from './lib/data.ts';
import { BLD_SETS } from './lib/bld-sets.ts';
import { panelCtx } from './lib/panel-frames.ts';
import { loadSave } from './lib/province-frames.ts';
import { provinceHelp } from '../src/app/hover-help.ts';
import { economyPanelValues } from '../src/app/economy-panels.ts';
import { magicPanelValues } from '../src/app/magic-values.ts';
import { screenFiles, screenFromState } from '../src/view/province/index.ts';
import { sidePanels, type SideChild } from '../src/view/panels/index.ts';
import { defaultParams } from '../src/core/index.ts';

const DIR = join(workDir(), '24-ui-tails/help-panels');
interface Scan { scene: string; set: string; building?: number; build?: number; selection?: string; points: [number, number, string | null][] }
const scans = (): Scan[] => (existsSync(DIR) ? readdirSync(DIR).filter(f => f.endsWith('.json')).map(f => JSON.parse(readFileSync(join(DIR, f), 'utf8')) as Scan) : []);

/** Записанные расхождения по сцене (точек); нет записи — 0. */
export const HELP_MISMATCH: Readonly<Record<string, number>> = {}; // число: out/scenarios.md, кусок В2

/** Сравнить одну сцену: точки, где строка порта ≠ строке эталона (null и «NULL» — одно и то же для полосы? нет: разные указатели). */
async function compare(s: Scan): Promise<{ bad: number; table: string[] }> {
  const set = BLD_SETS.find(x => x.id === s.set);
  if (!set) return { bad: 0, table: [`${s.scene}: набор ${s.set} порт не воспроизводит`] };
  const state = loadSave(set.save);
  const params = defaultParams();
  const child: SideChild = s.build !== undefined ? 'build' : 'bld';
  const c = await panelCtx(state, { selectedBuilding: s.building ?? null, buildPage: s.build ?? 0 });
  c.values = { ...economyPanelValues(params), ...magicPanelValues(params) };
  const sc = screenFromState(state, c.province);
  await c.res.load(screenFiles(sc.province));
  const hs = { province: sc.province, view: sc.view, viewId: sc.viewId, panel: true, people: sc.people, mana: sc.top.mana };
  const side = { side: { open: true, child }, ctx: c, panels: sidePanels(params) };
  const groups = new Map<string, { n: number; x0: number; y0: number; x1: number; y1: number }>();
  let bad = 0;
  for (const [x, y, ref] of s.points) {
    const got = provinceHelp(c.res, hs, side, { x, y })?.text ?? null;
    if (got === ref) continue;
    bad++;
    const k = `«${ref}» ← порт «${got}»`, g = groups.get(k) ?? { n: 0, x0: x, y0: y, x1: x, y1: y };
    g.n++; g.x0 = Math.min(g.x0, x); g.y0 = Math.min(g.y0, y); g.x1 = Math.max(g.x1, x); g.y1 = Math.max(g.y1, y);
    groups.set(k, g);
  }
  return { bad, table: [...groups].map(([k, g]) => `  ${k}: ${g.n} точ. (${g.x0},${g.y0})…(${g.x1},${g.y1})`) };
}

describe('подсказки панелей провинции против памяти эталона (help_panels.py)', () => {
  const all = scans();
  it.skipIf(all.length > 0)('нет записей — пропуск (python3 -I stages/24-ui-tails/src/help_panels.py scan)', () => undefined);
  for (const s of all) {
    it(`${s.scene}: строка полосы в каждой точке = эталону (записанные расхождения — ${HELP_MISMATCH[s.scene] ?? 0})`, async () => {
      const r = await compare(s);
      if (process.env.THEO_HELP_LOG) console.log(`${s.scene}: ${r.bad}/${s.points.length}\n${r.table.join('\n')}`);
      expect(r.bad, r.table.join('\n')).toBe(HELP_MISMATCH[s.scene] ?? 0);
    }, 120_000);
  }
});
