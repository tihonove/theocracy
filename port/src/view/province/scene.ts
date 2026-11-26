// Карта провинции целиком — cProvince::Paint 0x81d93b0 (вид 0, ближний), порядок (📖):
//   1. земля FUN_08075f40;  2. постройки, проход 1 (FUN_0813c200 → FUN_081b0bf0);
//   3. постройки, проход 2 — анимации (FUN_0813be20 → FUN_081b20f0; в порте не рисуются, Д-39);
//   4. объекты списка +0x40e08 (FUN_081da360: анимации карты, ❓ в порте нет);  5. люди FUN_08148720;
//   6. «НЛО» (FUN_081da310: птицы data/8/bird*.sp1 и т. п., летают по настоящему времени — в порте нет);
//   7. призрак ставимой постройки (FUN_081b10a0);  8. список эффектов +0x40e00;
//   9. выделенный человек — красная рамка 0xff3030 (FUN_080991d0) — только пока тянут рамку (dragX = −1 — нет) ❓;
//  10. рамка выделения (SELECTBOX_R/G/B), рамка видимой области на мини-карте (VIEWBOX_*).
// Окно карты — объект вида provinceMapVO (+0x28: x, y, w, h); у ближнего вида — от 30-й строки (под верхней полосой)
// до нижней полосы ✅ (кадр province-new: земля совпала со сдвигом окна (0, 30)).

import type { Province } from '../../core/index.ts';
import type { Frame } from '../frame.ts';
import type { Resources } from '../resources.ts';
import { animFiles, buildingFiles, paintBuildings, paintGhost, type Ghost } from './buildings.ts';
import { NEAR, type Pt, type Rect, type Scale } from './geometry.ts';
import { paintPeople, paintPeopleFar, peopleFiles, type PeopleOptions } from './people.ts';
import { fogFiles, type Visibility } from './fog.ts';
import { paintMissiles, type MissileSprite } from './missiles.ts';
import { markMapAnims, paintTerrain, provinceMap, TERRAIN_FAR, TERRAIN_NEAR, type ProvinceMap } from './terrain.ts';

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
}

/** Путь карты провинции (Province.mapFile; в сохранении — с хвостовыми пробелами/нулями). */
export const mapPath = (p: Province): string => p.mapFile.replace(/[\s\0]+$/, '');

/** Анимации карты: имя карты до точки + «anim» (cProvince 0x81c81d0: strcat(…, "anim")); файла может не быть. */
export const animPath = (p: Province): string => mapPath(p).replace(/\.[^.]*$/, '.anim');

/** Все файлы, нужные для рисования провинции. */
export function provinceFiles(p: Province): string[] {
  return [mapPath(p), animPath(p), TERRAIN_NEAR, TERRAIN_FAR, ...buildingFiles(p.buildings), ...animFiles(p.buildings), ...peopleFiles(p), ...fogFiles()];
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

export function paintProvince(f: Frame, res: Resources, s: ProvinceScene): void {
  const win = s.win ?? MAP_WINDOW, scale = s.scale ?? NEAR;
  paintTerrain(f, res, sceneMap(res, s.province), s.view, win, scale, false, s.vis);
  paintBuildings(f, res, s.province.buildings, s.view, win, scale, false, s.vis?.litBuilding);
  if (scale.id === 'near') { paintPeople(f, res, s.province, s.view, win, s.people); if (s.missiles) paintMissiles(f, res, s.missiles, s.view, win); }
  else paintPeopleFar(f, s.province, s.view, win, s.people);
  if (s.ghost) paintGhost(f, res, s.ghost, s.view, win, scale); // шаг 7 (дальний вид: FUN_081b1ae0 сразу после людей FUN_08148d00)
}
