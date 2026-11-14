// Этап 15, критерий 3: точки щелчков для кадров панелей построек с идущей экономикой (stages/15-economy-panels/src/
// frames_economy.py). Сохранения — вехи сценариев этапа 7 (work/7-economy/scenarios/<id>/<t>.tsg, манифест
// stages/7-economy/out/manifest-scenarios.sha256): в них работают рабы и мастера (Monthly ≠ 0, n(m)), идёт обучение в казарме
// (Days left), строятся лесопилка и склад с рабами (Finish in), работают каменоломня и ювелирная. Точки считает порт
// (tests/lib/bld-sets.ts: zoomTo, bldPoint — как у этапа 14): щелчок порта по точке выделяет ровно эту постройку.
// THEO_WRITE_TARGETS=1 — записать work/15-economy-panels/targets.json (вход скрипта съёмки); без него — проверить записанное.
import { describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildingAt, VIEW_NEAR, WIN_PANEL } from '../src/view/province/index.ts';
import { workDir } from './lib/data.ts';
import { bldPoint, bldScreen, bldSetReady, zoomTo, type BldTarget } from './lib/bld-sets.ts';
import { ECON_SETS } from './lib/economy-panel-sets.ts';

const FILE = join(workDir(), '15-economy-panels/targets.json');
export interface EconTargets { panelOpen: boolean; startNear: boolean; blds: BldTarget[] }

describe('точки щелчков по постройкам с идущей экономикой (этап 15)', () => {
  const all: Record<string, EconTargets> = {};
  for (const set of ECON_SETS) {
    it.skipIf(!bldSetReady(set))(set.id, async () => {
      const { res, sc: sc0 } = await bldScreen(set);
      const saved = existsSync(FILE) ? (JSON.parse(readFileSync(FILE, 'utf8')) as Record<string, EconTargets>)[set.id] : undefined;
      let sc = sc0;
      if (!process.env.THEO_WRITE_TARGETS) {
        if (!saved) return;
        expect(saved.startNear).toBe(sc0.viewId === VIEW_NEAR);
        for (const t of saved.blds) {
          const b = sc.province.buildings.find(x => x.index === t.index)!;
          const z = zoomTo(res, sc, b);
          expect(z.zoom.y + WIN_PANEL.y).toBe(t.zoom.y);
          expect(buildingAt(t, res, z.sc.province, z.sc.view, WIN_PANEL)).toBe(b);
          sc = z.sc;
        }
        return;
      }
      const blds: BldTarget[] = [];
      for (const index of set.blds) {
        const b = sc.province.buildings.find(x => x.index === index)!;
        expect(b, `${set.id}: постройка ${index}`).toBeTruthy();
        const z = zoomTo(res, sc, b);
        const p = bldPoint(res, z.sc, b);
        expect(p, `${set.id}: точка постройки ${index}`).not.toBeNull();
        expect(buildingAt(p!, res, z.sc.province, z.sc.view, WIN_PANEL)).toBe(b);
        sc = z.sc;
        blds.push({ ...p!, index: b.index, type: b.type, zoom: { x: z.zoom.x, y: z.zoom.y + WIN_PANEL.y }, ...(z.hops.length ? { hops: z.hops.map(h => ({ x: h.x, y: h.y + WIN_PANEL.y })) } : {}) });
      }
      all[set.id] = { panelOpen: sc0.panel, startNear: sc0.viewId === VIEW_NEAR, blds };
    });
  }
  it('записать targets.json (THEO_WRITE_TARGETS)', () => {
    if (!process.env.THEO_WRITE_TARGETS) return;
    const d = join(workDir(), '15-economy-panels');
    mkdirSync(d, { recursive: true });
    writeFileSync(FILE, JSON.stringify(all, null, 1) + '\n');
  });
});
