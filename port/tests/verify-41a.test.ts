// Этап 41, кусок А (stages/41-verify-tails/out/part-a-annex.md): мелочи критерия 16.
// (а) BUILDING_GFX (вид, генератор stages/6-shell/src/province_tables.py) хранил w/h наоборот: FUN_081aff40(&рег, &маска, h, w)
//     — аргументы (h, w), как у CreateAt (+0xa0 = w, +0xa4 = h; FOOTPRINTS этапа 7). Потребитель размеров — призрак «в руке»
//     (ghostRect / paintGhost: buildingRect и maskOffset по w/h таблицы вида); у квадратных построек разницы нет.
import { describe, expect, it } from 'vitest';
import { FOOTPRINTS } from '../src/economy/index.ts';
import { BUILDING_GFX, buildingImagePos, ghostRect, NEAR } from '../src/view/province/index.ts';
import type { Resources } from '../src/view/resources.ts';

/** Ресурсы-заглушка: любой файл есть, кадр 0 — 10×10 в (0, 0). */
const RES = { has: () => true, sprite: () => ({ sprite: { frames: [{ x: 0, y: 0, width: 10, height: 10 }] }, pal: [] }) } as unknown as Resources;

describe('16а: BUILDING_GFX — размеры как у следа (FOOTPRINTS, CreateAt +0xa0/+0xa4) 📖', () => {
  it('w/h таблицы вида = w/h следа у всех 58 типов (Store1 3×2, Farm1 4×3)', () => {
    expect(BUILDING_GFX.length).toBe(FOOTPRINTS.length);
    for (const f of FOOTPRINTS) expect([BUILDING_GFX[f.type].w, BUILDING_GFX[f.type].h], f.name).toEqual([f.w, f.h]);
    expect(BUILDING_GFX.find(g => g.name === 'Store1')).toMatchObject({ w: 3, h: 2 });
    expect(BUILDING_GFX.find(g => g.name === 'Farm1')).toMatchObject({ w: 4, h: 3 });
  });
  it('призрак «в руке» неквадратной постройки встаёт туда же, где та же постройка, поставленная в ту же клетку', () => {
    const win = { x: 0, y: 0, w: 800, h: 600 }, view = { x: 0, y: 0 };
    for (const name of ['Store1', 'Farm1', 'Quarry']) {
      const f = FOOTPRINTS.find(x => x.name === name)!;
      for (const [x, y] of [[20, 40], [21, 41]]) {
        const g = ghostRect(RES, { type: f.type, tribe: 0, x, y, ok: true }, view, win, NEAR)!;
        const b = buildingImagePos({ type: f.type, x, y, w: f.w, h: f.h } as Parameters<typeof buildingImagePos>[0], NEAR);
        expect({ x: g.x, y: g.y }, `${name} (${x}, ${y})`).toEqual(b);
      }
    }
  });
});
