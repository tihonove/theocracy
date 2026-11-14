// Точки щелчков для кадров подпанелей классов постройки (stages/14-panels/src/frames_buildings.py): в каждом наборе
// (tests/lib/bld-sets.ts) — по одной своей постройке каждого типа (кроме храма — он в наборах panels-*), точка — код порта
// (view/province/hit.ts, вид при входе). Щелчок порта по точке выделяет ровно эту постройку.
// THEO_WRITE_TARGETS=1 — записать work/14-panels/targets-bld.json (вход скрипта съёмки).
import { describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildingAt, WIN_PANEL } from '../src/view/province/index.ts';
import { workDir } from './lib/data.ts';
import { BLD_SETS, bldPoint, bldScreen, bldSetReady, zoomTo, type BldTarget } from './lib/bld-sets.ts';

const FILE = join(workDir(), '14-panels/targets-bld.json');
const BOSSBLD = 38; // число: храм — кадры bld наборов panels-*
/** Точка щелчка, снятая с кадра эталона (кусок А6): лодочная у верхнего края карты — ближний вид эталона после подхода
 *  другой, чем у порта (прижатие камеры к краю карты, вид этапа 6 ❓), по точке порта щелчок мимо; крыша — по кадру
 *  bld-a4-s6/bld-461 (снят мимо, вид тот же в обоих наборах). Порт эту точку не проверяет. */
const CLICK_FIX: Readonly<Record<string, { x: number; y: number }>> = { 'bld-a4-s6/461': { x: 35, y: 175 }, 'bld-a4-s3/461': { x: 35, y: 175 } }; // число: точка на крыше по кадру

describe('точки щелчков по постройкам (кусок А4)', () => {
  const all: Record<string, { panelOpen: boolean; blds: BldTarget[] }> = {};
  for (const set of BLD_SETS) {
    it.skipIf(!bldSetReady(set))(set.id, async () => {
      const { res, sc: sc0 } = await bldScreen(set);
      if (!process.env.THEO_WRITE_TARGETS) {
        // без записи — проверить записанные точки: щелчок порта по точке после «ближнего» выделяет ту же постройку
        const saved = existsSync(FILE) ? (JSON.parse(readFileSync(FILE, 'utf8')) as Record<string, { blds: BldTarget[] }>)[set.id] : undefined;
        let sc = sc0;
        for (const t of saved?.blds ?? []) {
          const b = sc.province.buildings.find(x => x.index === t.index)!;
          const z = zoomTo(res, sc, b);
          expect(z.zoom.y + WIN_PANEL.y).toBe(t.zoom.y);
          expect(z.hops.map(h => ({ x: h.x, y: h.y + WIN_PANEL.y }))).toEqual(t.hops ?? []);
          if (!CLICK_FIX[`${set.id}/${t.index}`]) expect(buildingAt(t, res, z.sc.province, z.sc.view, WIN_PANEL)).toBe(b);
          else expect({ x: t.x, y: t.y }).toEqual(CLICK_FIX[`${set.id}/${t.index}`]);
          sc = z.sc;
        }
        return;
      }
      let sc = sc0;
      const seen = new Set<number>(), blds: BldTarget[] = [];
      for (const b of sc.province.buildings) {
        if (b.tribe !== 0 || b.type === BOSSBLD || (set.constrOnly && !b.underConstruction)) continue; // число: племя игрока 0
        const key = b.type * 2 + (b.underConstruction ? 1 : 0); // число: тип и стройка — разные подпанели
        if (seen.has(key)) continue;
        const z = zoomTo(res, sc, b);
        const p = bldPoint(res, z.sc, b);
        if (!p) continue;
        expect(buildingAt(p, res, z.sc.province, z.sc.view, WIN_PANEL)).toBe(b);
        sc = z.sc;
        seen.add(key);
        blds.push({ ...p, ...CLICK_FIX[`${set.id}/${b.index}`], index: b.index, type: b.type, zoom: { x: z.zoom.x, y: z.zoom.y + WIN_PANEL.y }, ...(z.hops.length ? { hops: z.hops.map(h => ({ x: h.x, y: h.y + WIN_PANEL.y })) } : {}) });
      }
      all[set.id] = { panelOpen: sc0.panel, blds };
      expect(blds.length).toBeGreaterThan(0);
    });
  }
  it('записать targets-bld.json (THEO_WRITE_TARGETS)', () => {
    if (!process.env.THEO_WRITE_TARGETS) return;
    const d = join(workDir(), '14-panels');
    mkdirSync(d, { recursive: true });
    writeFileSync(join(d, 'targets-bld.json'), JSON.stringify(all, null, 1) + '\n');
  });
});
