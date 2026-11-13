// Панели провинции против кадров эталона (этап 14): кадр порта (панель на фоне боковой панели / экрана) и сравнение
// области панели с кадром эталона. Кадры: work/14-panels/frames/<набор>/<кадр>.png (stages/14-panels/src/frames_province.py)
// и кадры build этапа 6 (work/6-shell/frames/province-*/build.png — та же панель построек).
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import { defaultParams, type GameState } from '../../src/core/index.ts';
import { createFrame, frameToRgba, LOCALE_SDB, type Frame, type Rect } from '../../src/view/index.ts';
import { framePng } from '../../src/view/node/png.ts';
import { paintCorners, paintSidePanel, panelFiles as stripFiles, SIDE_PANEL } from '../../src/view/province/index.ts';
import {
  INFO_PANEL, infoFiles, paintPanel, panelUiIdle, paintSide, provincePanelFiles, sidePanels, STUB_VALUES,
  type PanelCtx, type PanelUi, type SideState,
} from '../../src/view/panels/index.ts';
import { provRes } from './province-frames.ts';
import { workDir } from './data.ts';

export const RECREATE_PANEL_FRAMES = 'python3 -I stages/14-panels/src/frames_province.py shoot  (из корня репозитория; живой эталон, блокировку берёт сам)';
export const PROVINCE = 0x19; // число: провинция 25 — Halls of Freedom (frames.py этапа 6)

export function panelFrame(set: string, name: string): { width: number; height: number; rgba: Uint8Array } {
  const p = set.startsWith('province-') ? join(workDir(), '6-shell/frames', set, `${name}.png`) : join(workDir(), '14-panels/frames', set, `${name}.png`);
  if (!existsSync(p)) throw new Error(`Нет кадра эталона ${p}. Пересоздать: ${RECREATE_PANEL_FRAMES}`);
  const b = readFileSync(p);
  return decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
}

export async function panelCtx(state: GameState, ui: Partial<PanelUi> = {}): Promise<PanelCtx> {
  const { res, params } = await provRes();
  const c: PanelCtx = { state, province: PROVINCE, tribe: 0, res, values: STUB_VALUES, params: params ?? undefined, ui: { ...panelUiIdle(), ...ui } };
  await res.load([LOCALE_SDB, SIDE_PANEL, ...stripFiles(), ...provincePanelFiles(c), ...infoFiles()]);
  return c;
}

/** Боковая панель с ребёнком на чёрном экране + украшения рамки (они поверх панели — d2 в (768, 521)). */
export async function sideFrame(c: PanelCtx, side: SideState): Promise<Frame> {
  const f = createFrame();
  paintSidePanel(f, c.res);
  const { params } = await provRes();
  paintSide(f, c, side, sidePanels(params ?? defaultParams()));
  paintCorners(f, c.res);
  return f;
}

export function infoFrame(c: PanelCtx): Frame {
  const f = createFrame();
  paintPanel(f, INFO_PANEL, c);
  return f;
}

/** Область боковой панели (без полос): (640, 30) — (800, 576). */
export const SIDE_AREA: Rect = { x: 0x280, y: 0x1e, w: 0xa0, h: 0x222 }; // число: cVOSidePanel (0x280, 0x1e, 0xa0, 0x222)

export interface Diff { total: number; matched: number; residual: number; box: Rect | null; masked: number }

/** Сравнение области кадра порта с кадром эталона (RGB), маски — не считаются. */
export function diffArea(f: Frame, ref: { width: number; rgba: Uint8Array }, area: Rect, masks: Rect[] = []): Diff {
  const a = frameToRgba(f);
  let total = 0, matched = 0, masked = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  for (let y = area.y; y < area.y + area.h; y++) for (let x = area.x; x < area.x + area.w; x++) {
    if (masks.some(m => x >= m.x && y >= m.y && x < m.x + m.w && y < m.y + m.h)) { masked++; continue; }
    total++;
    const i = (y * f.width + x) * 4, j = (y * ref.width + x) * 4; // число: RGBA
    if (a[i] === ref.rgba[j] && a[i + 1] === ref.rgba[j + 1] && a[i + 2] === ref.rgba[j + 2]) matched++;
    else { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  }
  return { total, matched, residual: total - matched, masked, box: x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 } };
}

/** Отладка: PNG порта рядом (THEO_PANEL_DUMP=каталог). */
export function dump(name: string, f: Frame): void {
  const d = process.env.THEO_PANEL_DUMP;
  if (!d) return;
  mkdirSync(d, { recursive: true });
  writeFileSync(join(d, `${name}.png`), framePng(f));
}
