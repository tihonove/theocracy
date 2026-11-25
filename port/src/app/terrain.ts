// Шов «статические данные карты» для симуляции (SimContext.terrain, core/placemen.ts): клетки карты провинции с флагами
// так, как их видит cProvince::vslot1 0x81c81d0 к моменту FUN_081ca040 (этап 7, критерий 11). Собирает приложение из
// разбора вида (файлы карты загружены Resources): байт [0] клетки + анимации карты 0xb (markMapAnims, vslot1),
// край мира 0x80 (FUN_08077f70, edgeOfWorld), клетки построек 0x40 (Place → FUN_081b2c30, маска +0x5c постройки — один
// источник с экономикой: economy/place.ts footprintCells) 📖; Place всех построек — FUN_0813c120 в cProvince::vslot1 до
// FUN_081ca040 📖.
import type { Province, ProvinceTerrain } from '../core/index.ts';
import type { Resources } from '../view/index.ts';
import { animPath, cellIndex, edgeOfWorld, inGrid, sceneMap } from '../view/province/index.ts';
import { footprintCells } from '../economy/index.ts';

const EDGE = 0x80, BUILDING = 0x40; // число: байт [0] клетки — 0x80 край мира (FUN_08077f70), 0x40 постройка (FUN_081b2c30)

/** `framed` — край мира с рамкой (cProvince +edgeMargin = 1: при входе без боя); в бою (hostilesPresent при входе) — без
 *  рамки: столбцы 0 и W−1, строки 0…5 и H−6…H−1 (FUN_08077f70(0, 2), cProvince::vslot1 0x81c81d0) 📖 этап 17. */
export function provinceTerrain(res: Resources, p: Province, framed = true): ProvinceTerrain {
  const pm = sceneMap(res, p), g = pm.grid;
  const flags = pm.flags.slice(), edge = edgeOfWorld(g, framed);
  for (let i = 0; i < flags.length; i++) if (edge[i]) flags[i] |= EDGE;
  for (const b of p.buildings) // клетки следа по маске (FUN_081b2c30)
    for (const q of footprintCells(b.type, b.x, b.y)) if (inGrid(g, q.x, q.y)) flags[cellIndex(g, q.x, q.y)] |= BUILDING;
  const a = animPath(p), anim = res.has(a) ? res.mapAnim(a) : null; // режимы старта анимаций карты — ГСЧ входа (этап 26)
  return { w: g.w, h: g.h, flags, tiles: pm.tiles, animStartModes: anim ? anim.entries.map(e => e.startMode) : [] };
}
