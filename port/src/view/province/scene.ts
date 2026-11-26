// Карта провинции целиком — cProvince::Paint 0x81d93b0 (вид 0, ближний), порядок (📖):
//   1. земля FUN_08075f40;  2. постройки, проход 1 (FUN_0813c200 → FUN_081b0bf0);
//   3. постройки, проход 2 — анимации (FUN_0813be20 → FUN_081b20f0; в порте не рисуются, Д-39);
//   4. анимации карты cMapAnim — список +0x40b64 (FUN_081da360; anim.ts, этап 25);  5. люди FUN_08148720;
//   6. ufoList +0x40b80 (FUN_081da310: снаряды, вспышки/взрывы cAnimUFO, лодка cPunt);
//   7. призрак ставимой постройки (FUN_081b10a0);  8. птицы — список +0x40da8 (в readable назван paintList/+0x40e00,
//      смещение — по дизассемблеру; stages/25-animations/out/anim-ufo.md);
//   9. выделенный человек — красная рамка 0xff3030 (FUN_080991d0) — только пока тянут рамку (dragX = −1 — нет) ❓;
//  10. рамка выделения (SELECTBOX_R/G/B), рамка видимой области на мини-карте (VIEWBOX_*).
// Окно карты — объект вида provinceMapVO (+0x28: x, y, w, h); у ближнего вида — от 30-й строки (под верхней полосой)
// до нижней полосы ✅ (кадр province-new: земля совпала со сдвигом окна (0, 30)).

import type { Province } from '../../core/index.ts';
import type { Frame } from '../frame.ts';
import type { Resources } from '../resources.ts';
import { animFiles, buildingFiles, paintBuildings } from './buildings.ts';
import { NEAR, type Pt, type Rect, type Scale } from './geometry.ts';
import { paintPeople, paintPeopleFar, peopleFiles, type PeopleOptions } from './people.ts';
import { fogFiles, type Visibility } from './fog.ts';
import { paintMissiles, type MissileSprite } from './missiles.ts';
import { markMapAnims, paintTerrain, provinceMap, TERRAIN_FAR, TERRAIN_NEAR, type ProvinceMap } from './terrain.ts';
import { mapAnimObjects, paintMapAnims, WATER_FILES, waterStep, waterTables, type AnimClock, type MapAnimObj } from './anim.ts';
import { MAP_ANIM_SPRITES } from './anim-tables.gen.ts';
import type { MapAnim } from '@loaders/formats/mapanim.ts';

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
  /** Часы анимаций (anim.ts); нет — карта неподвижна (вода — тайл как есть, анимаций карты нет). */
  anim?: AnimClock;
}

/** Путь карты провинции (Province.mapFile; в сохранении — с хвостовыми пробелами/нулями). */
export const mapPath = (p: Province): string => p.mapFile.replace(/[\s\0]+$/, '');

/** Анимации карты: имя карты до точки + «anim» (cProvince 0x81c81d0: strcat(…, "anim")); файла может не быть. */
export const animPath = (p: Province): string => mapPath(p).replace(/\.[^.]*$/, '.anim');

/** Все файлы, нужные для рисования провинции. */
export function provinceFiles(p: Province): string[] {
  return [mapPath(p), animPath(p), TERRAIN_NEAR, TERRAIN_FAR, ...buildingFiles(p.buildings), ...animFiles(p.buildings), ...peopleFiles(p), ...fogFiles(),
    ...WATER_FILES, ...(MAP_ANIM_SPRITES[animPath(p)] ?? [])];
}

const maps = new WeakMap<object, ProvinceMap>();
export function sceneMap(res: Resources, p: Province): ProvinceMap {
  const m = res.map(mapPath(p));
  let pm = maps.get(m);
  if (!pm) {
    const a = animPath(p);
    pm = markMapAnims(provinceMap(m), res.has(a) ? res.mapAnim(a) : null);
    maps.set(m, pm);
  }
  return pm;
}

const animObjs = new WeakMap<MapAnim, Map<string, MapAnimObj[]>>();
/** Объекты анимаций карты провинции (кэш по файлу .anim и состоянию ГСЧ входа). */
export function sceneMapAnims(res: Resources, p: Province, clock?: AnimClock): MapAnimObj[] {
  const a = animPath(p), anim = res.has(a) ? res.mapAnim(a) : null;
  if (!anim) return [];
  let m = animObjs.get(anim);
  if (!m) { m = new Map(); animObjs.set(anim, m); }
  const r = clock?.prepRng, key = r ? `${r.count}:${r.x}` : '-';
  let o = m.get(key);
  if (!o) { o = mapAnimObjects(res, anim, r ? { ...r } : undefined); m.set(key, o); }
  return o;
}

export function paintProvince(f: Frame, res: Resources, s: ProvinceScene): void {
  const win = s.win ?? MAP_WINDOW, scale = s.scale ?? NEAR, map = sceneMap(res, s.province), near = scale.id === 'near';
  const water = s.anim && near ? { tables: waterTables(res), step: waterStep(s.anim.water) } : undefined;
  paintTerrain(f, res, map, s.view, win, scale, false, s.vis, water);
  paintBuildings(f, res, s.province.buildings, s.view, win, scale, false, s.vis?.litBuilding);
  if (near) {
    if (s.anim) paintMapAnims(f, res, sceneMapAnims(res, s.province, s.anim), s.anim.frames, map.grid, s.view, win, s.vis);
    paintPeople(f, res, s.province, s.view, win, s.people);
    if (s.missiles) paintMissiles(f, res, s.missiles, s.view, win);
  } else paintPeopleFar(f, s.province, s.view, win, s.people);
}
