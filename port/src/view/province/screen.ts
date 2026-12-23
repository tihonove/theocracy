// Экран провинции целиком (cVOProvince, FUN_080bc060): окно карты (cVOProvinceMap → cProvince::Paint 0x81d93b0),
// боковая панель (cVOSidePanel, 640…800 — data/panel/fopanel2.raw в (640, 30) ✅, когда открыта: Province.panelToggle
// +0x400f9 ≠ 0, FUN_080bb590 → FUN_080bf130), украшения рамки, верхняя и нижняя полосы. Курсор рисует оболочка.
// Чистый код: состояние → кадр. Камера, вид и выделение приходят снаружи (из состояния оболочки).

import { defaultParams, mapEditsOf, type GameState, type MapCellEdit, type Man, type Params, type Province, type Tribe } from '../../core/index.ts';
import { blit, createFrame, fill, type Frame, type Rect } from '../frame.ts';
import type { Resources } from '../resources.ts';
import { boundView, farToNear, nearToFar, VIEW_FAR, VIEW_MAP, VIEW_NEAR, WIN_FULL, WIN_PANEL, worldPx, type ViewId } from './camera.ts';
import { appearHide, computeVisibility, fogKey, manInForest, manSight, type FogEye, type Visibility } from './fog.ts';
import { liveVisibility, type LiveFog } from '../../core/fog.ts';
import { FAR, NEAR, type Pt } from './geometry.ts';
import { paintBattleButton, paintBottomBar, paintCorners, paintTopBar, panelFiles, type TopBarData, type WideChrome } from './panel.ts';
import { msgBarFiles } from './msgbar.ts';
import type { PeopleOptions } from './people.ts';
import type { MissileSprite } from './missiles.ts';
import type { Ghost } from './buildings.ts';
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
  /** Выезд боковой панели (этап 24, кусок Д): сдвиг панели вправо от её места 0…0xa0 (cVOSidePanel +0x11d32) — он же
   *  прибавка к ширине окна карты (cVOProvinceMap +0x7e). Нет — панель на месте по `panel`. */
  slide?: number;
  top: TopBarData;
  people?: PeopleOptions;
  /** Чей туман войны: племена (отношения) и племя игрока, VRADIUS_PERCENT_IN_FOREST. Нет — всё видно. */
  fog?: FogContext;
  /** Содержимое боковой панели поверх её фона (панели этапа 14: view/panels/province) — до украшений рамки. */
  side?: (f: Frame) => void;
  /** Снаряды на карте (этап 8: view/province/missiles.ts; считает приложение по живому состоянию боя). */
  missiles?: readonly MissileSprite[];
  /** Постройка «в руке» под курсором (этап 24, кусок Г: buildings.ts paintGhost). */
  ghost?: Ghost | null;
  /** Поверх карты, до боковой панели и украшений рамки (этап 14: рамка выделения — конец cProvince::Paint 0x81d93b0). */
  over?: (f: Frame) => void;
  /** Текст нижней полосы сообщений (cVOProvMsgBar: предупреждения и подсказки — этап 24, view/province/msgbar.ts) — поверх
   *  fopanel3.raw. */
  bar?: (f: Frame) => void;
  /** Часы анимаций карты (этап 25, anim.ts): из состояния — screenFromState. */
  anim?: AnimClock;
  /** Анимации построек: подстановка включённости и фазы (сверка с эталоном, scene.ts). */
  bldAnims?: ProvinceScene['bldAnims'];
  /** Правки карты открытой провинции (GameState.mapEdits: стена М11 — FUN_08215c30, этап 41); нет — карта файла. */
  mapEdits?: readonly MapCellEdit[];
  /** Этап 92 (замечание 59): пустые тайлы — тайлом соседа (веб-режим, ViewMode.fillBlankTiles); нет — как оригинал (чёрный ромб). */
  fillBlank?: boolean;
  /** Этап 92: фон картинки постройки цветом (1bbar-d.spn) — прозрачный (веб-режим, ViewMode.keyBuildingBackground). */
  keyBuildingBg?: boolean;
  /** Этап 53 (веб): широкий кадр fw × 600 — окно карты на всю ширину, панель и правая часть полос — к правому краю
   *  (dx = fw − 800), вид 2 — по центру; полосы режутся по `chrome` (числа — у приложения). Нет — кадр оригинала 800. */
  wide?: WideScreen;
  /** Этап 84: человек под курсором (cProvince +0x40e44) — рамка шага 9 cProvince::Paint (scene.ts, hover.ts). */
  hover?: Man | null;
}

/** Этап 53: ширина кадра провинции и разрезы полос (stages/53-wide-screen/out/design.md §2–3). */
export interface WideScreen { fw: number; chrome: WideChrome }

export interface FogContext {
  tribes: readonly Tribe[]; playerTribe: number; forestPercent: number;
  /** Круги Nature1 (живое состояние магии; кладёт приложение). */
  eyes?: readonly FogEye[];
}

/** Племя игрока Prophecy (кампания, scenarioId = 0): 0 — в .tsg эталона playerTribe = 0 ✅; в init.dat поле = 7
 *  (значение редактора ❓), поэтому для кампании берём 0 всегда. */
export const PROPHECY_TRIBE = 0;

/** Смена вида с пересчётом камеры (FUN_081d8c30 / FUN_081d8970) и границами (BoundCoord1/2). `point` — точка окна
 *  карты, куда кликнули после кнопки «ближний» в дальнем виде. Ресурс карты провинции должен быть загружен. */
export function switchView(res: Resources, s: ProvinceScreen, to: ViewId, point?: Pt): ProvinceScreen {
  if (to === s.viewId) return s;
  const win = mapWindow(s.panel, s.slide, s.wide?.fw), grid = sceneMap(res, s.province).grid;
  let view = s.view;
  if (to === VIEW_FAR && s.viewId === VIEW_NEAR) view = boundView(nearToFar(s.view, win), win, worldPx(grid, true), true);
  else if (to === VIEW_NEAR && s.viewId === VIEW_FAR) view = boundView(farToNear(s.view, point ?? { x: win.w >> 1, y: win.h >> 1 }, win), win, worldPx(grid, false), false);
  return { ...s, viewId: to, view, top: { ...s.top, view: to } };
}

export function screenFiles(p: Province): string[] { return [...provinceFiles(p), ...panelFiles(), SIDE_PANEL, ...radarFiles(), ...msgBarFiles()]; }

/** Окно карты (cVOProvinceMap): с панелью 640, без — 800; во время выезда — 640 + сдвиг панели (vslot2 0x80bfff0: ширина
 *  +0x70 + +0x7e). Этап 53: `fw` — ширина кадра (веб; 800 — оригинал): окно шире на fw − 800. */
export const mapWindow = (panel: boolean, slide?: number, fw = WIN_FULL.w): Rect => {
  const r = slide === undefined ? (panel ? WIN_PANEL : WIN_FULL) : { ...WIN_PANEL, w: WIN_PANEL.w + slide };
  return fw === WIN_FULL.w ? r : { ...r, w: r.w + fw - WIN_FULL.w };
};

/** Сдвиг боковой панели: во время выезда — `slide`, иначе 0 (на месте) или ширина панели (уехала). */
export const sideOffset = (panel: boolean, slide?: number): number => slide ?? (panel ? 0 : WIN_FULL.w - SIDE_AT.x);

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
    ...(mapEditsOf(s, index).length ? { mapEdits: mapEditsOf(s, index) } : {}),
    ...over,
  };
}

/** Только окно карты (земля, постройки, люди) с полосами — без курсора. Этап 53: `s.wide` — кадр шире 800 (design.md §3). */
export function paintProvinceScreen(f: Frame, res: Resources, s: ProvinceScreen, params: Pick<Params, 'MANA_GRADIENT'>): void {
  const fw = s.wide?.fw ?? WIN_FULL.w, dx = fw - WIN_FULL.w, bars = s.wide && { dx, chrome: s.wide.chrome };
  if (s.viewId === VIEW_MAP) { // вид 2: cRadarVO вместо карты и боковой панели (FUN_081d8ed0)
    const map = sceneMap(res, s.province, s.mapEdits);
    const t = bars ? classicScratch() : f; // этап 53: пергамент 800×546 — по центру широкого кадра, бока чёрные
    paintRadar(t, res, { map, terrain: radarImage(map), province: s.province, vis: screenVisibility(res, s),
      playerTribe: s.fog?.playerTribe ?? s.people?.playerTribe ?? 0, tribes: s.fog?.tribes ?? [], sight: screenPeople(res, s)?.sight });
    if (t !== f) pasteCentered(f, t, WIN_FULL);
    paintTopBar(f, res, s.top, params, bars);
    paintBottomBar(f, res, bars);
    s.bar?.(f);
    paintBattleButton(f, res, s.top, bars); // этап 81: ребёнок нижней полосы — после её текста
    return;
  }
  const win = mapWindow(s.panel, s.slide, fw), off = sideOffset(s.panel, s.slide);
  if (dx) blackOutsideWorld(f, res, s, win); // этап 53: окно шире мира (дальний вид малых карт) — за краем мира чёрное
  paintProvince(f, res, { province: s.province, view: s.view, win, scale: s.viewId === VIEW_FAR ? FAR : NEAR, people: screenPeople(res, s), vis: screenVisibility(res, s), missiles: s.missiles, ghost: s.ghost, anim: s.anim, bldAnims: s.bldAnims, mapEdits: s.mapEdits, hover: s.hover, fillBlank: s.fillBlank, keyBuildingBg: s.keyBuildingBg });
  s.over?.(f);
  if (off === 0 && !dx) { paintSidePanel(f, res); s.side?.(f); }
  else if (SIDE_AT.x + off < WIN_FULL.w) paintSlidingPanel(f, res, s.side, off + dx, fw); // этап 53: в широком кадре — от правого края
  paintCorners(f, res, bars);
  paintTopBar(f, res, s.top, params, bars);
  paintBottomBar(f, res, bars);
  s.bar?.(f);
  paintBattleButton(f, res, s.top, bars); // этап 81: ребёнок нижней полосы — после её текста
}

/** Этап 53: черновой кадр оригинала 800×600 (вид 2, боковая панель широкого кадра) — один на модуль. */
let scratch: Frame | null = null;
const classicScratch = (): Frame => (scratch ??= createFrame());

/** Строки окна `r` чернового кадра 800 — в широкий кадр по центру, бока этих строк — чёрные (design.md §3: вид 2). */
function pasteCentered(f: Frame, t: Frame, r: Rect): void {
  const cx = (f.width - t.width) >> 1;
  for (let y = r.y; y < r.y + r.h; y++) {
    const row = y * f.width;
    f.px.fill(0, row, row + cx);
    f.px.set(t.px.subarray(y * t.width, (y + 1) * t.width), row + cx);
    f.px.fill(0, row + cx + t.width, row + f.width);
  }
}

/** Этап 53: столбцы окна карты вне мира вида (x мира < 0 или ≥ ширины мира — worldPx) — чёрные до земли: окно шире мира бывает
 *  только в широком кадре (дальний вид малых карт: map13 при fw > 1224 и др.), клетки вне сетки не рисуются — там остался бы
 *  прошлый кадр (design.md §1). */
function blackOutsideWorld(f: Frame, res: Resources, s: ProvinceScreen, win: Rect): void {
  const world = worldPx(sceneMap(res, s.province, s.mapEdits).grid, s.viewId === VIEW_FAR);
  const left = Math.min(win.w, -s.view.x), right = Math.min(win.w, world.w - s.view.x); // отрицательная ширина — пусто (fill)
  fill(f, 0, { x: win.x, y: win.y, w: left, h: win.h });
  fill(f, 0, { x: win.x + right, y: win.y, w: win.w - right, h: win.h });
}

const radarCache = new WeakMap<ProvinceMap, RadarImage>();
/** Земля радара строится один раз при входе (FUN_08124a80 → FUN_08125e80); ГСЧ-сдвиг — с зерна (❓ rngDither). */
function radarImage(map: ProvinceMap): RadarImage {
  let r = radarCache.get(map);
  if (!r) { r = radarTerrain(map, rngDither()); radarCache.set(map, r); }
  return r;
}

const visCache = new WeakMap<object, { ctx: FogContext; key: string; map: ProvinceMap; vis: Visibility; live?: LiveFog; liveFrame?: number }>();
/** Видимость экрана (fog.ts): кэш по объекту провинции, пересчёт — когда сменился ключ fogKey (места и обзор своих, постройки,
 *  круги Nature1). У оригинала счётчики меняются по событиям (шаг человека — снятие и постановка, FUN_080759b0 ±1); порт
 *  пересчитывает сумму кругов по текущим местам — этап 33, замечание 2 (до этапа кэш жил до смены числа построек, и туман
 *  не менялся, пока свои шли). Поставленная постройка видима сразу ✅ кадр tent 07-far-placed (этап 24). */
export function screenVisibility(res: Resources, s: ProvinceScreen): Visibility | undefined {
  if (!s.fog) return undefined;
  const c = visCache.get(s.province), key = fogKey({ province: s.province, tribes: s.fog.tribes, playerTribe: s.fog.playerTribe, eyes: s.fog.eyes });
  const m = sceneMap(res, s.province, s.mapEdits);
  const lf = s.province.fogLive;
  // этап 51 (кусок Т): живой туман симуляции (счёт по событиям — засветка построек по кольцу зависит от порядка шагов), если он
  // о том же: та же сетка и тот же ключ (места своих, постройки, круги Nature1)
  if (lf && lf.key === key && lf.count.length === m.grid.w * m.grid.h + (m.grid.h >> 1)) {
    if (c && c.live === lf && c.liveFrame === lf.frame && c.key === key && c.map === m) return c.vis;
    const vis = liveVisibility(lf, m.grid);
    visCache.set(s.province, { ctx: s.fog, key, map: m, vis, live: lf, liveFrame: lf.frame });
    return vis;
  }
  if (c && !c.live && c.ctx.tribes === s.fog.tribes && c.ctx.forestPercent === s.fog.forestPercent && c.key === key && c.map === m) return c.vis;
  const vis = computeVisibility({ province: s.province, terrain: m.flags, grid: m.grid, tribes: s.fog.tribes, playerTribe: s.fog.playerTribe,
    params: { VRADIUS_PERCENT_IN_FOREST: s.fog.forestPercent }, eyes: s.fog.eyes });
  visCache.set(s.province, { ctx: s.fog, key, map: m, vis });
  return vis;
}

/** Люди экрана с видимостью (этап 33, замечания 9 и 10): кто виден игроку (Man_IsVisibleToPlayer — fog.ts manSight;
 *  невидимость — из позы, нет — как при Appear), кто в лесу (+0xe8 — флажок), счётчик кадров для флажков. Без тумана — как есть. */
export function screenPeople(res: Resources, s: ProvinceScreen): PeopleOptions | undefined {
  const fog = s.fog;
  if (!fog) return s.people;
  const vis = screenVisibility(res, s), map = sceneMap(res, s.province, s.mapEdits), pose = s.people?.pose;
  const forest = (m: Man) => manInForest(m, map.flags, map.grid);
  // hideTime: живое состояние боя; на клетке леса у оригинала не меньше 1 (cMan::Process каждый кадр: hideTime = 0 и лес →
  // 1, кроме касты 5 — formulas.ts hideTick) — тот же инвариант и для тех, кого такт боя не ведёт (работник экономики)
  const hideOf = (m: Man) => { const a = appearHide(m, forest(m)), h = pose?.(m)?.hide; return h ? { hideTime: Math.max(h.hideTime, a.hideTime), revealTime: h.revealTime } : a; };
  const sight = (m: Man) => manSight(m, hideOf(m), vis, fog.tribes, fog.playerTribe);
  return { ...s.people, sight, forest, tick: s.anim?.frames ?? 0 };
}

/** Панель посреди выезда (cVOSidePanel на (0x280 + сдвиг, 0x1e), её дети — с ней, отсечение по экрану): панель с ребёнком
 *  рисуется на своём месте в черновой кадр 800×600 и переносится со сдвигом. Этап 53: `fw` — ширина кадра (панель широкого
 *  кадра — всегда этим путём, сдвиг + fw − 800). */
function paintSlidingPanel(f: Frame, res: Resources, side: ((f: Frame) => void) | undefined, off: number, fw: number): void {
  const t = classicScratch();
  paintSidePanel(t, res);
  side?.(t);
  const x0 = SIDE_AT.x + off, w = fw - x0, y1 = Math.min(f.height, SIDE_AT.y + WIN_FULL.h);
  for (let y = SIDE_AT.y; y < y1; y++) f.px.set(t.px.subarray(y * t.width + SIDE_AT.x, y * t.width + SIDE_AT.x + w), y * f.width + x0);
}

export function paintSidePanel(f: Frame, res: Resources): void {
  const img = res.image(SIDE_PANEL);
  blit(f, img, SIDE_AT.x, SIDE_AT.y, img.pal, 'copy', { x: SIDE_AT.x, y: SIDE_AT.y, w: WIN_FULL.w - SIDE_AT.x, h: WIN_FULL.h });
}
