// Панели провинции (этап 14): боковая панель и её дети, Province Info. Реестр: ребёнок боковой панели → панель.
import { panelFiles, paintPanel, type Panel, type PanelCtx } from '../panel.ts';
import type { Frame } from '../../frame.ts';
import { defaultParams } from '../../../core/index.ts';
import { BUILD_FILES, BUILD_PANEL } from './build.ts';
import { BLD_FILES, BLD_PANEL } from './building.ts';
import { MAN_FILES, MAN_ICONS } from './man.ts';
import { MEN_FILES, menPanel, type SumLineParams } from './men.ts';
import { BLDSEL_FILES, BLDSEL_PANEL } from './bld-select.ts';
import type { SideChild, SideState } from './side.ts';

export * from './side.ts';
export * from './build.ts';
export * from './building.ts';
export * from './men.ts';
export * from './man.ts';
export * from './man-extra.ts';
export * from './palace.ts';
export * from './bld-common.ts';
export * from './bld-classes.ts';
export * from './bld-constr.ts';
export * from './bld-school.ts';
export * from './bld-work.ts';
export * from './bld-other.ts';
export * from './bld-men.ts';
export * from './info.ts';
export * from './info-windows.ts';
export * from './tables.gen.ts';
export * from './bld-select.ts';
export * from './charpanel.ts';

/** Панели боковой панели по ребёнку. Этапы 7–10 расширяют их через extendPanel (out/panels.md). */
export type SidePanels = Record<SideChild, Panel>;
export const sidePanels = (params: SumLineParams): SidePanels => ({ men: menPanel(params), build: BUILD_PANEL, bld: BLD_PANEL, bldsel: BLDSEL_PANEL });
export const SIDE_PANELS: SidePanels = sidePanels(defaultParams());

/** Панель, которую сейчас показывает боковая (null — боковая скрыта). */
export const sidePanelOf = (s: SideState, panels: SidePanels = SIDE_PANELS): Panel | null => (s.open ? panels[s.child] : null);

/** Содержимое боковой панели поверх фона (порядок: фон — view/province/screen.ts, затем ребёнок). */
export function paintSide(f: Frame, c: PanelCtx, s: SideState, panels: SidePanels = SIDE_PANELS): void {
  const p = sidePanelOf(s, panels);
  if (p) paintPanel(f, p, c);
}

/** Все файлы панелей провинции для предзагрузки при входе. */
export function provincePanelFiles(c: PanelCtx, panels: SidePanels = SIDE_PANELS): string[] {
  return [...new Set([...Object.values(panels).flatMap(p => panelFiles(p, c)), ...BUILD_FILES, ...BLDSEL_FILES, ...BLD_FILES, ...MEN_FILES, ...MAN_FILES, ...MAN_ICONS])];
}
