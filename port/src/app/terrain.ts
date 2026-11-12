// Шов «статические данные карты» для симуляции (SimContext.terrain, core/placemen.ts): клетки карты провинции с флагами
// так, как их видит cProvince::vslot1 0x81c81d0 к моменту FUN_081ca040 (этап 7, критерий 11). Собирает приложение из
// разбора вида (файлы карты загружены Resources): байт [0] клетки + анимации карты 0xb (markMapAnims, vslot1),
// край мира 0x80 (FUN_08077f70, edgeOfWorld), клетки построек 0x40 (Place → FUN_081b2c30, маска +0x5c постройки) ❓
// (что постройки уже стоят к FUN_081ca040 — предположение: их Place — при загрузке провинции).
import type { Province, ProvinceTerrain } from '../core/index.ts';
import type { Resources } from '../view/index.ts';
import { BUILDING_GFX, cellIndex, edgeOfWorld, sceneMap } from '../view/province/index.ts';

const EDGE = 0x80, BUILDING = 0x40; // число: байт [0] клетки — 0x80 край мира (FUN_08077f70), 0x40 постройка (FUN_081b2c30)

export function provinceTerrain(res: Resources, p: Province): ProvinceTerrain {
  const pm = sceneMap(res, p), g = pm.grid;
  const flags = pm.flags.slice(), edge = edgeOfWorld(g);
  for (let i = 0; i < flags.length; i++) if (edge[i]) flags[i] |= EDGE;
  for (const b of p.buildings) { // клетки занятых по маске: строки «влево-вниз», столбцы «вправо-вниз» (fog.ts, FUN_081b2c30)
    const mask = BUILDING_GFX[b.type]?.mask ?? [];
    let row = { x: b.x, y: b.y };
    for (let r = 0; r < b.h; r++) {
      let q = row;
      for (let c = 0; c < b.w; c++) {
        if (mask[r * b.w + c] && q.x >= 0 && q.y >= 0 && q.y < g.h && q.x < g.w + (q.y & 1)) flags[cellIndex(g, q.x, q.y)] |= BUILDING;
        q = { x: q.x + (q.y & 1 ? 0 : 1), y: q.y + 1 };
      }
      row = { x: row.x - (row.y & 1 ? 1 : 0), y: row.y + 1 };
    }
  }
  return { w: g.w, h: g.h, flags, tiles: pm.tiles };
}
