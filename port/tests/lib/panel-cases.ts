// Наборы кадров панелей провинции (stages/14-panels/src/frames_province.py): состояние каталога + камера при съёмке.
// Камера — как у этапа 6 (tests/lib/province-cases.ts): новая партия — ближний вид при входе; сохранения — дальний вид
// при входе, затем «ближний» и щелчок по ZOOM (FUN_081d8970).
import { loadGame, type GameState } from '../../src/core/index.ts';
import type { Resources } from '../../src/view/index.ts';
import { buildingRect, FAR, mapWindow, screenFiles, screenFromState, switchView, VIEW_FAR, VIEW_NEAR, type Pt, type ProvinceScreen } from '../../src/view/province/index.ts';
import { gameFile } from './data.ts';
import { loadSave, provRes } from './province-frames.ts';
import { PROVINCE } from './panel-frames.ts';

/** zoom — сохранение (вход дальним видом): «ближний» + щелчок в окне карты по точке храма (Bossbld) — так в кадре
 *  ближнего вида оказываются своя постройка и свои люди. */
export interface PanelSet { id: string; state: () => GameState; zoom: boolean }

/** Точки щелчков (work/14-panels/targets.json). */
export interface Targets {
  bld: { x: number; y: number; index: number; type: number } | null;
  man: { x: number; y: number; index: number } | null;
  group: { x0: number; y0: number; x1: number; y1: number; men: number[] } | null;
  /** Точка щелчка «ближний» в дальнем виде (экран) — null у новой партии; открыта ли боковая панель при входе. */
  zoom?: Pt | null;
  panelOpen?: boolean;
}

const BOSSBLD = 38; // число: тип постройки храма (BUILDING_TYPES: Bossbld)

/** Точка храма в окне карты дальнего вида при входе (середина прямоугольника постройки в дальнем масштабе). */
export function templeZoom(sc: ProvinceScreen): Pt {
  const b = sc.province.buildings.find(x => x.type === BOSSBLD && x.tribe === 0) ?? sc.province.buildings[0];
  const r = buildingRect(b, FAR), win = mapWindow(sc.panel);
  return { x: Math.min(win.w - 1, Math.max(0, r.x + (r.w >> 1) - sc.view.x)), y: Math.min(win.h - 1, Math.max(0, r.y + (r.h >> 1) - sc.view.y)) };
}

export const PANEL_SETS: PanelSet[] = [
  { id: 'panels-new', state: () => loadGame(gameFile('data/campaign/init.dat')), zoom: false },
  { id: 'panels-s3-built', state: () => loadSave('5-core/saves/s3-built/X.tsg'), zoom: true },
  { id: 'panels-s6-year', state: () => loadSave('5-core/saves/s6-year/X.tsg'), zoom: true },
];

export async function setScreen(set: PanelSet): Promise<{ res: Resources; sc: ProvinceScreen; state: GameState; zoom: Pt | null }> {
  const { res } = await provRes();
  const state = set.state();
  let sc = screenFromState(state, PROVINCE);
  await res.load(screenFiles(sc.province));
  let zoom: Pt | null = null;
  if (set.zoom) {
    if (sc.viewId !== VIEW_FAR) throw new Error(`${set.id}: при входе не дальний вид`);
    zoom = templeZoom(sc);
    sc = switchView(res, sc, VIEW_NEAR, zoom);
  }
  return { res, sc, state, zoom };
}
