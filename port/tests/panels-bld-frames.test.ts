// Подпанели классов постройки против кадров эталона (этап 14, кусок А4; критерии 7 и 10). Кадры —
// stages/14-panels/src/frames_buildings.py (наборы tests/lib/bld-sets.ts; кадр bld-<индекс постройки>), точки —
// tests/panels-bld-targets.test.ts. Сверяется боковая панель (640, 30, 160×546); маски — поля расчётных чисел правил
// (bldValueRects: места 'bld.*' — у порта заглушка, поле пустое), остаток — записанное число (out/scenarios.md).
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { workDir } from './lib/data.ts';
import { BLD_SETS, bldSetReady } from './lib/bld-sets.ts';
import { diffArea, dump, panelCtx, panelFrame, SIDE_AREA, sideFrame } from './lib/panel-frames.ts';
import { loadSave } from './lib/province-frames.ts';
import { bldValueRects, BUILDING_TYPES_OF, subPanelsOf } from '../src/view/panels/index.ts';
import type { BldTarget } from './lib/bld-sets.ts';
import { paintWindows, windowStack, type WindowsState } from '../src/app/panels/windows.ts';
import { createFrame, rgb565, type Frame } from '../src/view/index.ts';
import { exitFiles } from '../src/view/panels/windows/index.ts';

const TARGETS = join(workDir(), '14-panels/targets-bld.json');
const targets = (): Record<string, { blds: BldTarget[] }> => (existsSync(TARGETS) ? JSON.parse(readFileSync(TARGETS, 'utf8')) : {});

/** Остатки (пикс.) по кадру «набор/bld-<индекс>»; нет записи — 0. */
export const RESIDUAL_BLD: Readonly<Record<string, number>> = { // число: записанные остатки (out/scenarios.md)
  // стройка лесопилки: у эталона внутри 4 раба (счётчик slave, перевозчики 4, MIB «4(8)»), у порта 8 — в сохранении список
  // +0x94 и menInside = 8. Число MIB — снимок списка +0x94 при выделении (FUN_080e16f0 из vslot6; vslot2 MIB пустой), список
  // при загрузке берётся из сохранения как есть (cBuilding 0x81b5110). Прогон s14a6-constr-time: выделение через ~1, 16 и
  // 46 с после входа — всё время 4 ✅: четверо выходят из постройки в первую секунду кадров провинции (люди живут и при
  // стоящем календаре — правила этапов 7–8); гипотеза «кадр снят поздно» отвергнута. Порт показывает состояние сохранения.
  'bld-s1-orders/bld-629': 155,
  'bld-s2-days/bld-629': 158,
};
/** Кадры, где щелчок эталона постройку не выделил (боковая панель пустая): точка у края окна дальнего вида / под человеком. */
const MISSED: ReadonlySet<string> = new Set([]);

describe('подпанели классов постройки против кадров эталона', () => {
  const all = targets();
  for (const set of BLD_SETS) {
    const t = all[set.id];
    for (const b of t?.blds ?? []) {
      const key = `${set.id}/bld-${b.index}`;
      const ready = !MISSED.has(key) && bldSetReady(set) && existsSync(join(workDir(), '14-panels/frames', set.id, `bld-${b.index}.png`));
      it.skipIf(!ready)(`${key} (${BUILDING_TYPES_OF(b.type)})`, async () => {
        const state = loadSave(set.save);
        const c = await panelCtx(state, { selectedBuilding: b.index });
        const f = await sideFrame(c, { open: true, child: 'bld' });
        dump(`${set.id}-bld-${b.index}`, f);
        const masks = bldValueRects(c).map(v => ({ x: SIDE_AREA.x + v.rect.x, y: SIDE_AREA.y + v.rect.y, w: v.rect.w, h: v.rect.h }));
        const d = diffArea(f, panelFrame(set.id, `bld-${b.index}`), SIDE_AREA, masks);
        const bld = state.save.game.realm.provinces.items[c.province]!.buildings.find(x => x.index === b.index)!;
        console.log(`${key} ${BUILDING_TYPES_OF(b.type)} [${subPanelsOf(bld).join(',')}]: ${d.matched}/${d.total}, маски ${d.masked}, остаток ${d.residual} ${JSON.stringify(d.box)}`);
        expect(d.residual).toBe(RESIDUAL_BLD[key] ?? 0);
      });
    }
  }
});

/** Фон — кадр эталона (под окном живёт провинция), поверх — окна порта (как tests/windows-exit.test.ts). */
function frameOf(ref: { width: number; height: number; rgba: Uint8Array }): Frame {
  const f = createFrame();
  for (let i = 0; i < f.px.length; i++) f.px[i] = rgb565(ref.rgba[i * 4], ref.rgba[i * 4 + 1], ref.rgba[i * 4 + 2]); // число: RGBA
  return f;
}

// Снос (кусок А6): кнопка dem последней постройки набора → окно cConfirmVO «BLDTEXT_DemConfirm» по центру (cVOBldPanel::Notify
// 0xc3, MoveToCenter) — кадр dem-<индекс>; Escape (No) — окна нет, кадр dem-<индекс>-no. Сверяется прямоугольник окна.
describe('окно подтверждения сноса против кадров эталона', () => {
  const all = targets();
  for (const set of BLD_SETS.filter(s => s.id.startsWith('bld-a4-'))) {
    const last = all[set.id]?.blds.at(-1);
    const dir = join(workDir(), '14-panels/frames', set.id);
    const ready = !!last && existsSync(join(dir, `dem-${last.index}.png`));
    it.skipIf(!ready)(`${set.id}/dem-${last?.index}: окно — 100 % прямоугольника; после Escape окна нет`, async () => {
      const state = loadSave(set.save);
      const c = await panelCtx(state, { selectedBuilding: last!.index });
      await c.res.load(exitFiles());
      const w: WindowsState = { confirm: { kind: 'demolish', command: { type: 'demolish', tribe: 0, province: c.province, building: last!.index } } };
      const ref = panelFrame(set.id, `dem-${last!.index}`), f = frameOf(ref);
      paintWindows(f, w, c.res, null, null);
      const rect = windowStack(w).at(-1)!.rect;
      const d = diffArea(f, ref, rect);
      expect(d.residual, JSON.stringify(d.box)).toBe(0);
      const no = panelFrame(set.id, `dem-${last!.index}-no`);
      expect(diffArea(f, no, rect).residual).toBeGreaterThan(1000); // число: окна на кадре после Escape нет
    });
  }
});
