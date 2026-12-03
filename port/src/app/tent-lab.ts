// Вид лаборатории `tent-hand` (этап 24, кусок Г): постройка «в руке» под курсором — кадр экрана провинции с призраком
// (view/province/buildings.ts paintGhost: FUN_081b10a0 / FUN_081b1ae0) и строка: клетка (FUN_081dcb50 — shell.ts ghostCell),
// код места (cBuilding::vslot5 — economy/place.ts) и что сделает щелчок (годно — команда build; нельзя — cWarningMsg, постройка
// остаётся в руке, FUN_081e0510 case 5). Вид состояние не меняет.
// Адрес: как у вида провинции (prov, v, x, y, panel) + at=x,y — точка курсора (по умолчанию — середина окна карты),
// type — тип постройки (по умолчанию 52 — Tent, лагерь клавишей l).
//   view=tent-hand&state=built/tent-near&at=350,480   — годное место (✅ кадр tent 01)
//   view=tent-hand&state=built/tent-near&at=200,480   — «Cannot close down areas» (✅ tent 02/03)
//   view=tent-hand&state=built/tent-far&at=300,480    — дальний вид (✅ tent 05)

import type { Command, GameState } from '../core/index.ts';
import type { FileSource, Frame } from '../view/index.ts';
import { createFrame as newFrame } from '../view/index.ts';
import { ghostFiles, mapWindow, paintProvinceScreen, VIEW_MAP, type Ghost, type ProvinceScreen } from '../view/province/index.ts';
import type { LabView } from '../lab/views.ts';
import { mapFlags, placeError, PLACE_WARNING } from '../economy/index.ts';
import { provinceLabOpts, provinceLabScreen, type ProvinceLabOpts } from './lab-views.ts';
import { ghostStage, TENT } from './panels.ts';
import { AppSession } from './session.ts';
import { ghostCell } from './shell.ts';
import { provinceTerrain } from './terrain.ts';

export interface TentLabOpts extends ProvinceLabOpts { at?: [number, number]; type?: number }

export function tentLabOpts(q: URLSearchParams): TentLabOpts {
  const at = q.get('at')?.split(',').map(Number), type = Number(q.get('type') ?? '');
  return { ...provinceLabOpts(q), ...(at && at.length === 2 && at.every(Number.isFinite) ? { at: at as [number, number] } : {}), // число: две координаты
    ...(q.get('type') && Number.isInteger(type) ? { type } : {}) };
}

export interface TentLabResult { sc: ProvinceScreen; ghost: Ghost | null; code: number; click: Command | null }

/** Призрак в точке курсора и ответ щелчка — тем же кодом, что сеанс (session.ts ghostOf / placeErrorAt, shell.ts). */
export async function tentLabRun(app: AppSession, state: GameState, o: TentLabOpts): Promise<TentLabResult> {
  const sc = await provinceLabScreen(app, state, o), type = o.type ?? TENT;
  await app.res.load(ghostFiles(type, ghostStage(type)));
  const win = mapWindow(sc.panel, sc.slide), at = o.at ?? [win.x + (win.w >> 1), win.y + (win.h >> 1)];
  const p = { x: at[0], y: at[1] };
  const inside = p.x >= win.x && p.y >= win.y && p.x < win.x + win.w && p.y < win.y + win.h;
  if (!inside || sc.viewId === VIEW_MAP) return { sc, ghost: null, code: 0, click: null };
  const cell = ghostCell(type, p, sc.view, win, sc.viewId), tribe = sc.people?.playerTribe ?? 0;
  const t = provinceTerrain(app.res, sc.province, true);
  const code = placeError(state, sc.province, { type, x: cell.x, y: cell.y, tribe }, t, mapFlags(t, sc.province), app.params);
  const ghost: Ghost = { type, tribe, ...cell, ok: code === 0, stage: ghostStage(type) };
  const province = state.save.game.realm.provinces.items.indexOf(sc.province);
  return { sc: { ...sc, ghost }, ghost, code, click: code === 0 ? { type: 'build', tribe, province, building: type, x: cell.x, y: cell.y } : null };
}

const apps = new WeakMap<FileSource, Promise<AppSession>>();
const appOf = (files: FileSource) => { if (!apps.has(files)) apps.set(files, AppSession.open(files)); return apps.get(files)!; };

/** Кадр вида и строка (состояние не меняется). */
export async function tentLabFrame(files: FileSource, state: GameState, o: TentLabOpts = {}): Promise<{ f: Frame; status: string; run: TentLabResult }> {
  const app = await appOf(files);
  const run = await tentLabRun(app, state, o);
  const f = newFrame();
  paintProvinceScreen(f, app.res, run.sc, app.params);
  return { f, status: tentLabStatus(run), run };
}

/** Строка вида: клетка, код места, что сделает щелчок. */
export function tentLabStatus(r: TentLabResult): string {
  if (!r.ghost) return 'экран: tent-hand; курсор вне окна карты (placingOnMap = 0) — призрака нет';
  const g = r.ghost, w = PLACE_WARNING[r.code];
  return `экран: tent-hand; тип ${g.type}, клетка (${g.x}, ${g.y}); место: ${g.ok ? 'годно' : `нельзя (${r.code}: ${w?.text ?? '?'})`}; ` +
    `щелчок: ${r.click ? `build (${g.x}, ${g.y}) — из руки` : `${w?.key ?? '?'} в полосу, cannot — в руке`}`;
}

type FrameInto = (el: HTMLElement, frame: () => Promise<{ f: Frame; status: string; screen: string }>) => Promise<void>;
const query = (): URLSearchParams => new URLSearchParams(globalThis.location?.search ?? '');

/** Вид `tent-hand`. */
export function tentView(frameInto: FrameInto): LabView {
  return {
    id: 'tent-hand',
    title: 'постройка «в руке» под курсором (at=x,y, type) — этап 24',
    render(el, s) {
      const o = tentLabOpts(query());
      void frameInto(el, async () => { const r = await tentLabFrame(s.files, s.state, o); return { f: r.f, status: `${r.status}; такт ${s.state.tick}`, screen: 'tent-hand' }; });
    },
  };
}
