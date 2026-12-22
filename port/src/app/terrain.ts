// Шов «статические данные карты» для симуляции (SimContext.terrain, core/placemen.ts): клетки карты провинции с флагами
// так, как их видит cProvince::vslot1 0x81c81d0 к моменту FUN_081ca040 (этап 7, критерий 11). Собирает приложение из
// разбора вида (файлы карты загружены Resources): байт [0] клетки + анимации карты 0xb (markMapAnims, vslot1),
// край мира 0x80 (FUN_08077f70, edgeOfWorld), клетки построек 0x40 (Place → FUN_081b2c30, маска +0x5c постройки — один
// источник с экономикой: economy/place.ts footprintCells) 📖; Place всех построек — FUN_0813c120 в cProvince::vslot1 до
// FUN_081ca040 📖.
import { sameBytes, type Province, type ProvinceTerrain } from '../core/index.ts';
import type { Resources } from '../view/index.ts';
import { animPath, cellIndex, edgeOfWorld, inGrid, markMapAnims, sceneMap, type ProvinceMap } from '../view/province/index.ts';
import { footprintCells } from '../economy/index.ts';

const EDGE = 0x80, BUILDING = 0x40; // число: байт [0] клетки — 0x80 край мира (FUN_08077f70), 0x40 постройка (FUN_081b2c30)

/** `framed` — край мира с рамкой (cProvince +edgeMargin = 1: при входе без боя); в бою (hostilesPresent при входе) — без
 *  рамки: столбцы 0 и W−1, строки 0…5 и H−6…H−1 (FUN_08077f70(0, 2), cProvince::vslot1 0x81c81d0) 📖 этап 17. */
export function provinceTerrain(res: Resources, p: Province, framed = true): ProvinceTerrain {
  const pm = sceneMap(res, p), g = pm.grid;
  const a = animPath(p), anim = res.has(a) ? res.mapAnim(a) : null; // режимы старта анимаций карты — ГСЧ входа (этап 26)
  return { w: g.w, h: g.h, flags: terrainFlags(framed ? pm.flags : unframedAnims(pm, anim), g, framed, p.buildings), tiles: pm.tiles, animStartModes: anim ? anim.entries.map(e => e.startMode) : [] };
}

/** Вход с врагами — край без рамки, и анимации в полосе рамки тоже ставят своей клетке тип 0xb (cProvince::vslot1 0x81c81d0, после
 *  FUN_08077f70); sceneMap считает их с рамкой ✅ p26a: клетки (85, 10) и (11, 41), 16 вызовов ГСЧ земли радара (этап 88). */
const unframed = new WeakMap<Uint8Array, Uint8Array>();
function unframedAnims(pm: ProvinceMap, anim: ReturnType<Resources['mapAnim']> | null): Uint8Array {
  let f = unframed.get(pm.flags);
  if (!f) unframed.set(pm.flags, f = markMapAnims(pm, anim, false).flags);
  return f;
}

/** Байты клеток: карта + край мира + следы построек. Этап 72 (замечание 42, скорость): шов зовут на каждом кадре провинции
 *  (и чаще), а меняется это редко — поэтому результат запоминается по СОДЕРЖИМОМУ входа (байты карты, размер, рамка, тип и
 *  клетка каждой постройки по порядку) и отдаётся копией: совпало всё, от чего он зависит, — он тот же; пропустить смену
 *  нельзя. Кэш — в модуле, не в состоянии. */
function terrainFlags(src: Uint8Array, g: { w: number; h: number }, framed: boolean, buildings: Province['buildings']): Uint8Array {
  for (let i = 0; i < memo.length; i++) {
    const e = memo[i];
    if (e.w !== g.w || e.h !== g.h || e.framed !== framed || e.blds.length !== buildings.length * BLD_KEY) continue;
    let same = true;
    for (let k = 0, j = 0; k < buildings.length && same; k++, j += BLD_KEY) {
      const b = buildings[k];
      same = e.blds[j] === b.type && e.blds[j + 1] === b.x && e.blds[j + 2] === b.y; // число: поля ключа тип, x, y
    }
    if (!same || !sameBytes(e.src, src)) continue;
    if (i) { memo.splice(i, 1); memo.unshift(e); }
    terrainStats.hits++;
    return e.flags.slice();
  }
  const flags = src.slice(), edge = edgeOfWorld(g, framed);
  for (let i = 0; i < flags.length; i++) if (edge[i]) flags[i] |= EDGE;
  for (const b of buildings) // клетки следа по маске (FUN_081b2c30)
    for (const q of footprintCells(b.type, b.x, b.y)) if (inGrid(g, q.x, q.y)) flags[cellIndex(g, q.x, q.y)] |= BUILDING;
  const blds: number[] = [];
  for (const b of buildings) blds.push(b.type, b.x, b.y);
  memo.unshift({ w: g.w, h: g.h, framed, src: src.slice(), blds, flags: flags.slice() });
  if (memo.length > MEMO) memo.length = MEMO;
  terrainStats.builds++;
  return flags;
}
const BLD_KEY = 3; // число: тип, x, y постройки в ключе
const MEMO = 4; // число: местностей в кэше (как TYPE_CACHE сетки боя)
interface TerrainMemo { w: number; h: number; framed: boolean; src: Uint8Array; blds: number[]; flags: Uint8Array }
const memo: TerrainMemo[] = [];
const terrainStats = { builds: 0, hits: 0 };
/** Счётчики кэша местности (страж сложности, тесты): сколько раз построена и сколько взята из кэша. */
export const terrainCounters = (): { builds: number; hits: number } => ({ ...terrainStats });
