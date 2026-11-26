// Экран провинции целиком (cVOProvince, FUN_080bc060): окно карты (cVOProvinceMap → cProvince::Paint 0x81d93b0),
// боковая панель (cVOSidePanel, 640…800 — data/panel/fopanel2.raw в (640, 30) ✅, когда открыта: Province.panelToggle
// +0x400f9 ≠ 0, FUN_080bb590 → FUN_080bf130), украшения рамки, верхняя и нижняя полосы. Курсор рисует оболочка.
// Чистый код: состояние → кадр. Камера, вид и выделение приходят снаружи (из состояния оболочки).

import { defaultParams, type GameState, type Params, type Province, type Tribe } from '../../core/index.ts';
import { blit, type Frame, type Rect } from '../frame.ts';
import type { Resources } from '../resources.ts';
import { boundView, farToNear, nearToFar, VIEW_FAR, VIEW_MAP, VIEW_NEAR, WIN_FULL, WIN_PANEL, worldPx, type ViewId } from './camera.ts';
import { computeVisibility, type Visibility } from './fog.ts';
import { FAR, NEAR, type Pt } from './geometry.ts';
import { paintBottomBar, paintCorners, paintTopBar, panelFiles, type TopBarData } from './panel.ts';
import type { PeopleOptions } from './people.ts';
import type { MissileSprite } from './missiles.ts';
import { paintProvince, provinceFiles, sceneMap, type ProvinceScene } from './scene.ts';
import { paintRadar, radarFiles, radarTerrain, rngDither, type RadarImage } from './radar.ts';
import type { ProvinceMap } from './terrain.ts';
import { animClock, type AnimClock } from './anim.ts';

export const SIDE_PANEL = 'data/panel/fopanel2.raw';
/** Курсор провинции — cSprClick над data/pointer/move.spn (✅ этап 2 refs.md: cursor-move на кадре провинции). */
export const PROVINCE_POINTER = 'data/pointer/move.spn';
export const SIDE_AT = { x: 0x280, y: 0x1e }; // число: cVOSidePanel (0x280, 0x1e, 0xa0, 0x222) — FUN_080bc060

export interface ProvinceScreen {
  province: Province;
  /** Номер провинции в коллекции Realm (для подписи и лаборатории). */
  index: number;
  view: Pt;
  viewId: ViewId;
  /** Открыта ли боковая панель (окно карты 640 вместо 800). */
  panel: boolean;
  top: TopBarData;
  people?: PeopleOptions;
  /** Чей туман войны: племена (отношения) и племя игрока, VRADIUS_PERCENT_IN_FOREST. Нет — всё видно. */
  fog?: FogContext;
  /** Содержимое боковой панели поверх её фона (панели этапа 14: view/panels/province) — до украшений рамки. */
  side?: (f: Frame) => void;
  /** Снаряды на карте (этап 8: view/province/missiles.ts; считает приложение по живому состоянию боя). */
  missiles?: readonly MissileSprite[];
  /** Поверх карты, до боковой панели и украшений рамки (этап 14: рамка выделения — конец cProvince::Paint 0x81d93b0). */
  over?: (f: Frame) => void;
  /** Часы анимаций карты (этап 25, anim.ts): из состояния — screenFromState. */
  anim?: AnimClock;
  /** Анимации построек: подстановка включённости и фазы (сверка с эталоном, scene.ts). */
  bldAnims?: ProvinceScene['bldAnims'];
}

export interface FogContext { tribes: readonly Tribe[]; playerTribe: number; forestPercent: number }

/** Племя игрока Prophecy (кампания, scenarioId = 0): 0 — в .tsg эталона playerTribe = 0 ✅; в init.dat поле = 7
 *  (значение редактора ❓), поэтому для кампании берём 0 всегда. */
export const PROPHECY_TRIBE = 0;

/** Смена вида с пересчётом камеры (FUN_081d8c30 / FUN_081d8970) и границами (BoundCoord1/2). `point` — точка окна
 *  карты, куда кликнули после кнопки «ближний» в дальнем виде. Ресурс карты провинции должен быть загружен. */
export function switchView(res: Resources, s: ProvinceScreen, to: ViewId, point?: Pt): ProvinceScreen {
  if (to === s.viewId) return s;
  const win = mapWindow(s.panel), grid = sceneMap(res, s.province).grid;
  let view = s.view;
  if (to === VIEW_FAR && s.viewId === VIEW_NEAR) view = boundView(nearToFar(s.view, win), win, worldPx(grid, true), true);
  else if (to === VIEW_NEAR && s.viewId === VIEW_FAR) view = boundView(farToNear(s.view, point ?? { x: win.w >> 1, y: win.h >> 1 }, win), win, worldPx(grid, false), false);
  return { ...s, viewId: to, view, top: { ...s.top, view: to } };
}

export function screenFiles(p: Province): string[] { return [...provinceFiles(p), ...panelFiles(), SIDE_PANEL, ...radarFiles()]; }

export const mapWindow = (panel: boolean): Rect => panel ? WIN_PANEL : WIN_FULL;

/** Экран провинции из состояния игры: камера и вид — из сохранения провинции (как при входе, «Coord1» ✅). */
export function screenFromState(s: GameState, index: number, over: Partial<ProvinceScreen> = {},
  params: Pick<Params, 'VRADIUS_PERCENT_IN_FOREST'> = defaultParams()): ProvinceScreen {
  const g = s.save.game, p = g.realm.provinces.items[index];
  // племя игрока: в .tsg — playerTribe (0 ✅); в init.dat поле = 7 (значение редактора ❓) — тогда Prophecy-племя 0
  const tribe = g.scenarioId === 0 ? PROPHECY_TRIBE : g.playerTribe;
  const t = g.tribes[tribe];
  const viewId = (p.enterView === VIEW_FAR || p.enterView === VIEW_MAP ? p.enterView : VIEW_NEAR) as ViewId; // Province.enterView
  return {
    province: p, index, view: { x: p.viewX, y: p.viewY }, viewId, panel: p.panelToggle !== 0,
    top: { day: g.realm.day, jewel: t.jewel, mana: t.mana, view: viewId }, people: { playerTribe: tribe },
    fog: { tribes: g.tribes, playerTribe: tribe, forestPercent: params.VRADIUS_PERCENT_IN_FOREST },
    anim: animClock(s, index, viewId),
    ...over,
  };
}

/** Только окно карты (земля, постройки, люди) с полосами — без курсора. */
export function paintProvinceScreen(f: Frame, res: Resources, s: ProvinceScreen, params: Pick<Params, 'MANA_GRADIENT'>): void {
  if (s.viewId === VIEW_MAP) { // вид 2: cRadarVO вместо карты и боковой панели (FUN_081d8ed0)
    const map = sceneMap(res, s.province);
    paintRadar(f, res, { map, terrain: radarImage(map), province: s.province, vis: screenVisibility(res, s),
      playerTribe: s.fog?.playerTribe ?? s.people?.playerTribe ?? 0, tribes: s.fog?.tribes ?? [] });
    paintTopBar(f, res, s.top, params);
    paintBottomBar(f, res);
    return;
  }
  const win = mapWindow(s.panel);
  paintProvince(f, res, { province: s.province, view: s.view, win, scale: s.viewId === VIEW_FAR ? FAR : NEAR, people: s.people, vis: screenVisibility(res, s), missiles: s.missiles, anim: s.anim, bldAnims: s.bldAnims });
  s.over?.(f);
  if (s.panel) { paintSidePanel(f, res); s.side?.(f); }
  paintCorners(f, res);
  paintTopBar(f, res, s.top, params);
  paintBottomBar(f, res);
}

const radarCache = new WeakMap<ProvinceMap, RadarImage>();
/** Земля радара строится один раз при входе (FUN_08124a80 → FUN_08125e80); ГСЧ-сдвиг — с зерна (❓ rngDither). */
function radarImage(map: ProvinceMap): RadarImage {
  let r = radarCache.get(map);
  if (!r) { r = radarTerrain(map, rngDither()); radarCache.set(map, r); }
  return r;
}

const visCache = new WeakMap<object, { ctx: FogContext; vis: Visibility }>();
/** Видимость экрана (fog.ts): считается при первом рисовании провинции и кэшируется по объекту провинции. */
export function screenVisibility(res: Resources, s: ProvinceScreen): Visibility | undefined {
  if (!s.fog) return undefined;
  const c = visCache.get(s.province);
  if (c && c.ctx.tribes === s.fog.tribes && c.ctx.playerTribe === s.fog.playerTribe && c.ctx.forestPercent === s.fog.forestPercent) return c.vis;
  const m = sceneMap(res, s.province);
  const vis = computeVisibility({ province: s.province, terrain: m.flags, grid: m.grid, tribes: s.fog.tribes, playerTribe: s.fog.playerTribe,
    params: { VRADIUS_PERCENT_IN_FOREST: s.fog.forestPercent } });
  visCache.set(s.province, { ctx: s.fog, vis });
  return vis;
}

export function paintSidePanel(f: Frame, res: Resources): void {
  const img = res.image(SIDE_PANEL);
  blit(f, img, SIDE_AT.x, SIDE_AT.y, img.pal, 'copy', { x: SIDE_AT.x, y: SIDE_AT.y, w: WIN_FULL.w - SIDE_AT.x, h: WIN_FULL.h });
}
