// Карта провинции целиком — cProvince::Paint 0x81d93b0 (вид 0, ближний), порядок (📖):
//   1. земля FUN_08075f40;  2. постройки, проход 1 (FUN_0813c200 → FUN_081b0bf0);
//   3. постройки, проход 2 — анимации (FUN_0813be20 → FUN_081b20f0; bldanim.ts, этап 25);
//   4. анимации карты cMapAnim — список +0x40b64 (FUN_081da360; anim.ts, этап 25);  5. люди FUN_08148720;
//   6. ufoList +0x40b80 (FUN_081da310: снаряды, вспышки/взрывы cAnimUFO, лодка cPunt);
//   7. призрак ставимой постройки (FUN_081b10a0);  8. птицы cBird — список +0x40da8 (в readable назван paintList/+0x40e00,
//      смещение — по дизассемблеру; birds.ts, stages/25-animations/out/anim-ufo.md);
//   9. человек под курсором (cProvince +0x40e44, в readable — selMan) — синяя рамка 0xff3030 1 пикс. (FUN_080991d0 / дальний
//      FUN_080992d0), если он не в постройке и рамку выделения не тянут (dragX = −1) — hover.ts (этап 84, замечание 55 ✅);
//  10. рамка выделения (SELECTBOX_R/G/B), рамка видимой области на мини-карте (VIEWBOX_*).
// Окно карты — объект вида provinceMapVO (+0x28: x, y, w, h); у ближнего вида — от 30-й строки (под верхней полосой)
// до нижней полосы ✅ (кадр province-new: земля совпала со сдвигом окна (0, 30)).

import { patchMapArrays, type Man, type MapCellEdit, type Province } from '../../core/index.ts';
import type { Frame } from '../frame.ts';
import type { Resources } from '../resources.ts';
import { animFiles, buildingFiles, paintBuildings, paintGhost, type Ghost } from './buildings.ts';
import { NEAR, type Pt, type Rect, type Scale } from './geometry.ts';
import { paintPeople, paintPeopleFar, peopleFiles, type PeopleOptions } from './people.ts';
import { fogFiles, type Visibility } from './fog.ts';
import { paintMissiles, type MissileSprite } from './missiles.ts';
import { fillBlankTiles, markMapAnims, provinceMap, TERRAIN_FAR, TERRAIN_NEAR, type ProvinceMap } from './terrain.ts';
import { mapAnimObjects, paintMapAnims, WATER_FILES, waterStep, waterTables, type AnimClock, type MapAnimObj } from './anim.ts';
import { MAP_ANIM_SPRITES } from './anim-tables.gen.ts';
import { paintTerrainCached } from './terrain-cache.ts';
import { birdFiles, birdObjects, paintBirds, type Bird } from './birds.ts';
import { hoverRect, paintHoverRect } from './hover.ts';
import { codeEnabled, paintBuildingAnims, portPhase, type EnabledOf, type PhaseOf } from './bldanim.ts';

/** Окно карты ближнего вида: под верхней полосой (30) до нижней (576) ✅ кадры провинции. */
export const MAP_WINDOW: Rect = { x: 0, y: 30, w: 800, h: 546 }; // число: окно карты — полосы 30 и 24 пикс. ✅ кадр province-new

export interface ProvinceScene {
  province: Province;
  /** Камера — левый верхний угол окна в мире (cProvince+0x40dc0/+0x40dc4 = Province.viewX/viewY). */
  view: Pt;
  win?: Rect;
  /** Ближний (вид 0) или дальний (вид 1) — cProvince+0x40b30 (Province.enterView в сохранении). */
  scale?: Scale;
  people?: PeopleOptions;
  /** Туман войны (fog.ts); нет — всё видно. */
  vis?: Visibility;
  /** Снаряды ufoList (шаг 6, только ближний вид) — даёт приложение (этап 8, missiles.ts). */
  missiles?: readonly MissileSprite[];
  /** Постройка «в руке» под курсором (шаг 7; этап 24, кусок Г — buildings.ts paintGhost); нет — не рисуется. */
  ghost?: Ghost | null;
  /** Часы анимаций (anim.ts); нет — карта неподвижна (вода — тайл как есть, анимаций карты и построек нет). */
  anim?: AnimClock;
  /** Анимации построек: подстановка включённости и фазы слоёв (сверка с эталоном); нет — по коду (bldanim.ts). */
  bldAnims?: { enabled: EnabledOf; phase: PhaseOf };
  /** Правки карты открытой провинции (GameState.mapEdits — стена М11, этап 41); нет — карта файла. */
  mapEdits?: readonly MapCellEdit[];
  /** Человек под курсором (шаг 9; этап 84 — hover.ts): рамка 0xff3030. Нет / null — рамки нет (приложение не даёт его, пока
   *  тянут рамку выделения). */
  hover?: Man | null;
  /** Этап 92: пустые тайлы карты — тайлом соседа (веб-режим, ViewMode.fillBlankTiles; terrain.ts fillBlankTiles); нет — как оригинал. */
  fillBlank?: boolean;
  /** Этап 92: фон картинки постройки, записанный цветом (1bbar-d.spn), — прозрачный (веб-режим, ViewMode.keyBuildingBackground;
   *  buildings.ts keyedBackground); нет — как оригинал (чёрный прямоугольник). */
  keyBuildingBg?: boolean;
}

/** Путь карты провинции (Province.mapFile; в сохранении — с хвостовыми пробелами/нулями). */
export const mapPath = (p: Province): string => p.mapFile.replace(/[\s\0]+$/, '');

/** Анимации карты: имя карты до точки + «anim» (cProvince 0x81c81d0: strcat(…, "anim")); файла может не быть. */
export const animPath = (p: Province): string => mapPath(p).replace(/\.[^.]*$/, '.anim');

/** Все файлы, нужные для рисования провинции. */
export function provinceFiles(p: Province): string[] {
  return [mapPath(p), animPath(p), TERRAIN_NEAR, TERRAIN_FAR, ...buildingFiles(p.buildings), ...animFiles(p.buildings), ...peopleFiles(p), ...fogFiles(),
    ...WATER_FILES, ...(MAP_ANIM_SPRITES[animPath(p)] ?? []), ...birdFiles()];
}

const maps = new WeakMap<object, ProvinceMap>();
const patched = new WeakMap<ProvinceMap, Map<string, ProvinceMap>>();
/** Карта провинции для рисования: файл карты (кэш по ресурсу) и правки карты открытой провинции поверх (кэш по содержимому
 *  правок; core/mapedit.ts — байт [0] и тайл клетки, как их пишет FUN_08215c30). */
export function sceneMap(res: Resources, p: Province, edits: readonly MapCellEdit[] = []): ProvinceMap {
  const m = res.map(mapPath(p));
  let pm = maps.get(m);
  if (!pm) {
    const a = animPath(p);
    pm = markMapAnims(provinceMap(m), res.has(a) ? res.mapAnim(a) : null);
    maps.set(m, pm);
  }
  if (!edits.length) return pm;
  let byKey = patched.get(pm);
  if (!byKey) { byKey = new Map(); patched.set(pm, byKey); }
  const key = edits.map(e => `${e.x},${e.y},${e.type},${e.tile}`).join(';');
  let q = byKey.get(key);
  if (!q) { const a = patchMapArrays(pm.grid.w, pm.grid.h, pm.flags, pm.tiles, edits); q = { grid: pm.grid, flags: a.flags, tiles: a.tiles }; byKey.set(key, q); }
  return q;
}

/** Живые объекты входа: анимации карты и птицы — один розыгрыш на копии ГСЧ входа (cProvince::vslot1: +0x3d1, затем +0xa7a). */
export interface SceneLive { anims: MapAnimObj[]; birds: Bird[] }
const liveObjs = new WeakMap<ProvinceMap, Map<string, SceneLive>>();
/** Объекты входа провинции (кэш по карте и состоянию ГСЧ входа). Без ГСЧ входа — старты анимаций 0, птиц нет. */
export function sceneLive(res: Resources, p: Province, clock?: AnimClock): SceneLive {
  const pm = sceneMap(res, p), a = animPath(p), anim = res.has(a) ? res.mapAnim(a) : null;
  let m = liveObjs.get(pm);
  if (!m) { m = new Map(); liveObjs.set(pm, m); }
  const r = clock?.prepRng, key = `${a}|${r ? `${r.count}:${r.x}` : '-'}`;
  let o = m.get(key);
  if (!o) {
    const rng = r ? { ...r } : undefined;
    o = { anims: mapAnimObjects(res, anim, rng), birds: rng ? birdObjects(res, pm.grid, rng) : [] };
    m.set(key, o);
  }
  return o;
}
/** Объекты анимаций карты провинции (sceneLive). */
export const sceneMapAnims = (res: Resources, p: Province, clock?: AnimClock): MapAnimObj[] => sceneLive(res, p, clock).anims;

export function paintProvince(f: Frame, res: Resources, s: ProvinceScene): void {
  const win = s.win ?? MAP_WINDOW, scale = s.scale ?? NEAR, near = scale.id === 'near';
  const map0 = sceneMap(res, s.province, s.mapEdits), map = s.fillBlank ? fillBlankTiles(map0) : map0; // этап 92: веб-режим
  const water = s.anim && near ? { tables: waterTables(res), step: waterStep(s.anim.water) } : undefined;
  paintTerrainCached(f, res, map, s.view, win, scale, false, s.vis, water); // этап 52: буфер земли (те же пиксели, что paintTerrain)
  paintBuildings(f, res, s.province.buildings, s.view, win, scale, false, s.vis?.litBuilding, s.keyBuildingBg); // этап 92: веб-режим
  if (near && s.anim && !s.anim.hostiles) {
    const a = s.bldAnims ?? { enabled: codeEnabled(s.province), phase: portPhase(s.anim.frames) };
    paintBuildingAnims(f, res, s.province.buildings, s.view, win, a.enabled, a.phase, s.vis?.litBuilding);
  }
  if (near) {
    const live = s.anim ? sceneLive(res, s.province, s.anim) : undefined;
    if (live) paintMapAnims(f, res, live.anims, s.anim!.frames, map.grid, s.view, win, s.vis);
    paintPeople(f, res, s.province, s.view, win, s.people);
    if (s.missiles) paintMissiles(f, res, s.missiles, s.view, win, map.grid, s.vis, map.flags); // этап 71: flags — корни Nature3 (ground)
    if (s.ghost) paintGhost(f, res, s.ghost, s.view, win, scale); // 7. призрак ставимой постройки (FUN_081b10a0; этап 24, кусок Г)
    if (live) paintBirds(f, res, live.birds, s.anim!.frames, map.grid, s.view, win, s.vis); // 8. птицы (birds.ts)
  } else {
    paintPeopleFar(f, s.province, s.view, win, s.people);
    if (s.ghost) paintGhost(f, res, s.ghost, s.view, win, scale); // шаг 7 (дальний вид: FUN_081b1ae0 сразу после людей FUN_08148d00)
  }
  const hr = s.hover ? hoverRect(s.hover, s.view, win, !near, s.people?.pose) : null; // 9. человек под курсором (этап 84)
  if (hr) paintHoverRect(f, hr, win);
}
