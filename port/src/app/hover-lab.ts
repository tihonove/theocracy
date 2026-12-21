// Вид лаборатории `hover` (этап 84, замечание 55): кто под курсором экрана провинции — рамка человека (view/province/hover.ts)
// и блок сведений в боковой панели (панель людей, PanelUi.hover), курсор по ситуации (app/panels/cursors.ts). Тем же кодом,
// что страница игры (app/hover-target.ts, session.ts hoverNow); состояние не меняется.
// Адрес: как у вида провинции (prov, v, x, y, panel, selmen) + at=x,y — точка курсора (по умолчанию — парковка на нижней
// полосе (700, 590): никого); fw=W — широкий кадр веб-режима (этап 53; окно карты шире на W − 800, панель у правого края);
// drag=1 — тянут рамку выделения (рамки под курсором нет, cProvince::Paint: dragX ≠ −1).
//   view=hover&state=built/fb84-start&at=112,184             — разведчик: рамка 20×30, блок (✅ кадр A2 oracle55)
//   view=hover&state=built/fb84-sel&selmen=f8&at=291,290     — выделенный командир сам под курсором: два блока (✅ A10)
//   view=hover&state=built/fb84-foe-sel&selmen=f8&at=288,115 — враг при выделенном своём: рамка и меч
//   view=hover&state=built/fb84-wide&fw=1280&at=1011,290      — широкий кадр
import type { GameState } from '../core/index.ts';
import type { FileSource, Frame } from '../view/index.ts';
import { createFrame } from '../view/index.ts';
import { paintSide, provincePanelFiles, panelUiIdle, STUB_VALUES, type PanelCtx } from '../view/panels/index.ts';
import { paintProvinceScreen, PROPHECY_TRIBE, type ProvinceScreen } from '../view/province/index.ts';
import type { LabView } from '../lab/views.ts';
import { PROVINCE_PARK, provinceLabOpts, provinceLabScreen, type ProvinceLabOpts } from './lab-views.ts';
import { hoverTarget, hoverUi, type HoverTarget } from './hover-target.ts';
import { paintProvincePointer, pointerFiles, provincePointerOf, type ProvPointer } from './panels/cursors.ts';
import { PROPHECY_START_PROVINCE } from './shell.ts';
import { WIDE_CHROME } from './web-mode.ts';
import { AppSession } from './session.ts';

export interface HoverLabOpts extends ProvinceLabOpts { at?: [number, number]; fw?: number; drag?: boolean }

export function hoverLabOpts(q: URLSearchParams): HoverLabOpts {
  const at = q.get('at')?.split(',').map(Number), fw = Number(q.get('fw') ?? '');
  return { ...provinceLabOpts(q), ...(at && at.length === 2 && at.every(Number.isFinite) ? { at: at as [number, number] } : {}), // число: две координаты
    ...(q.get('fw') && Number.isInteger(fw) && fw >= 800 ? { fw } : {}), ...(q.get('drag') === '1' ? { drag: true } : {}) }; // число: кадр не уже оригинала
}

export interface HoverLabResult { sc: ProvinceScreen; hover: HoverTarget; pointer: ProvPointer; at: { x: number; y: number }; ctx: PanelCtx }

/** Кто под курсором и экран с рамкой — тем же кодом, что сеанс. */
export async function hoverLabRun(app: AppSession, state: GameState, o: HoverLabOpts): Promise<HoverLabResult> {
  let sc = await provinceLabScreen(app, state, o);
  await app.res.load(pointerFiles());
  if (o.fw && o.fw !== 800) sc = { ...sc, wide: { fw: o.fw, chrome: WIDE_CHROME } }; // число: ширина кадра оригинала
  const at = o.at ? { x: o.at[0], y: o.at[1] } : PROVINCE_PARK;
  const hover = hoverTarget({ province: sc.province, view: sc.view, viewId: sc.viewId, panel: sc.panel, fw: sc.wide?.fw, people: sc.people, mana: sc.top.mana }, at);
  const g = state.save.game, selected = [...(sc.people?.selected ?? [])];
  const ctx: PanelCtx = { state, province: o.prov ?? PROPHECY_START_PROVINCE, tribe: g.scenarioId === 0 ? PROPHECY_TRIBE : g.playerTribe, res: app.res,
    values: STUB_VALUES, params: app.params, ui: { ...panelUiIdle(), selectedMen: selected, hover: hoverUi(hover) } };
  await app.res.load(provincePanelFiles(ctx, app.panels));
  const pointer = provincePointerOf(app.res, { screen: sc, pointer: at, selected, mouse: 0, drag: null, state }) ?? 'move';
  return { sc: { ...sc, hover: o.drag ? null : hover.man, side: fr => paintSide(fr, ctx, { open: true, child: 'men' }, app.panels) }, hover, pointer, at, ctx };
}

const apps = new WeakMap<FileSource, Promise<AppSession>>();
const appOf = (files: FileSource) => { if (!apps.has(files)) apps.set(files, AppSession.open(files)); return apps.get(files)!; };

/** Кадр вида и строка (состояние не меняется). */
export async function hoverLabFrame(files: FileSource, state: GameState, o: HoverLabOpts = {}): Promise<{ f: Frame; status: string; run: HoverLabResult }> {
  const app = await appOf(files);
  const run = await hoverLabRun(app, state, o);
  const f = createFrame(run.sc.wide?.fw);
  paintProvinceScreen(f, app.res, run.sc, app.params);
  paintProvincePointer(f, app.res, run.pointer, run.at.x, run.at.y, 0);
  return { f, status: hoverLabStatus(run), run };
}

export function hoverLabStatus(r: HoverLabResult): string {
  const m = r.hover.man, b = r.hover.building;
  const who = m ? `человек ${m.index} (каста ${m.caste}, племя ${m.tribe})` : b ? `постройка ${b.index} (тип ${b.type})` : 'никого';
  return `экран: hover; курсор (${r.at.x}, ${r.at.y}) — ${r.pointer}; под курсором: ${who}; рамка: ${r.sc.hover ? 'есть' : 'нет'}; ` +
    `выделены: ${r.ctx.ui.selectedMen.join(', ') || '—'}`;
}

type FrameInto = (el: HTMLElement, frame: () => Promise<{ f: Frame; status: string; screen: string }>) => Promise<void>;
const query = (): URLSearchParams => new URLSearchParams(globalThis.location?.search ?? '');

/** Вид `hover`. */
export function hoverView(frameInto: FrameInto): LabView {
  return {
    id: 'hover',
    title: 'кто под курсором: рамка и блок сведений (at=x,y, fw, drag) — этап 84',
    render(el, s) {
      const o = hoverLabOpts(query());
      void frameInto(el, async () => { const r = await hoverLabFrame(s.files, s.state, o); return { f: r.f, status: `${r.status}; такт ${s.state.tick}`, screen: 'hover' }; });
    },
  };
}
