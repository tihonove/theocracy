// Вид лаборатории `teamhandler` (этап 32, кусок Б): окно построений TeamHandler (FUN_08180230) отдельно — на любом
// состоянии каталога; правила окна — app/teamhandler.ts, вид — view/panels/windows/teamhandler.ts. Состояние игры вид не меняет.
//   view=teamhandler&state=init                                   — без лидера: окно «одиноких» (кадр эталона none ✅)
//   view=teamhandler&state=init&leader=768                        — герой №768: сетка строя, радио (кадр эталона hero ✅)
//   view=teamhandler&state=init&leader=768&at=100,12              — курсор на кнопке строя 1: «Formation 1 (F9)»
//   view=teamhandler&state=built/team-hero-squad&leader=768       — герой с отрядом в сетке; другие — states/built/team.ts
// leader — лидер окна (Man.index; нет — без лидера), at — курсор (полоса — строка объекта под ним), blink=0|1 — фаза
// мигания выделения лидера, drag — кого тащат (указатель cSprMan), prov — провинция (нет — 25).

import type { GameState } from '../core/index.ts';
import { createFrame, type FileSource, type Frame } from '../view/index.ts';
import { paintPanel, type PanelCtx } from '../view/panels/index.ts';
import { paintManPointer, teamFiles, teamFocusPath, teamPanel, teamPressed, teamTree } from '../view/panels/windows/index.ts';
import { paintRealmPointer } from '../view/realm/realm.ts';
import type { LabView } from '../lab/views.ts';
import { panelLabCtx, panelLabOpts, type PanelLabOpts } from './panels/lab.ts';
import { provinceLabOpts } from './lab-views.ts';
import { AppSession } from './session.ts';
import { teamDragMan, teamHelpText, teamThumbsAt, teamViewOf, type TeamWin } from './teamhandler.ts';

export interface TeamLabOpts extends PanelLabOpts { leader?: number; at?: { x: number; y: number }; blink?: boolean; drag?: number; ldrY?: number; lonelyY?: number }

export function teamLabOpts(q: URLSearchParams): TeamLabOpts {
  const at = (q.get('at') ?? '').split(',').map(Number), num = (k: string) => { const v = Number(q.get(k)); return q.get(k) !== null && Number.isFinite(v) ? v : undefined; };
  return { ...panelLabOpts(q, provinceLabOpts(q)), leader: num('leader'), drag: num('drag'), blink: q.get('blink') === '1', ldrY: num('ldry'), lonelyY: num('lonelyy'),
    at: q.get('at') && at.length === 2 && at.every(Number.isFinite) ? { x: at[0]!, y: at[1]! } : undefined }; // число: 2 — x,y
}

const apps = new WeakMap<FileSource, Promise<AppSession>>();

/** Кадр вида: окно, строка полосы под курсором, курсор (move.spn или человек, которого тащат). */
export async function teamLabRender(files: FileSource, state: GameState, o: TeamLabOpts = {}): Promise<{ f: Frame; ctx: PanelCtx; win: TeamWin; help: string | null }> {
  if (!apps.has(files)) apps.set(files, AppSession.open(files));
  const app = await apps.get(files)!;
  const c = panelLabCtx(app, state, 'panel-info', o);
  await app.res.load(teamFiles());
  const win0: TeamWin = { leader: o.leader ?? 0, drag: o.drag ?? 0, blink: !!o.blink, ldrScroll: 0, lonelyScroll: 0 };
  const win = teamThumbsAt(c, state, win0, o.ldrY, o.lonelyY); // этап 40: бегунки ползунков (ldry=, lonelyy= — y бегунка)
  const v0 = teamViewOf(state, c.province, c.tribe, win), help = o.at ? teamHelpText(c, v0, o.at.x, o.at.y) : null;
  const v = { ...v0, help };
  const f = createFrame();
  paintPanel(f, teamPanel(v), { ...c, ui: { ...c.ui, pressed: teamPressed(v) } });
  if (o.at) {
    const m = teamDragMan(state, c.province, win);
    if (m) paintManPointer(f, c, m, o.at.x, o.at.y); else paintRealmPointer(f, app.res, o.at.x, o.at.y, 0);
  }
  return { f, ctx: c, win, help };
}

/** Строка состояния: лидер, что показано, объект под курсором и строка полосы. */
export function teamLabStatus(c: PanelCtx, o: TeamLabOpts, win: TeamWin, help: string | null): string {
  const v = teamViewOf(c.state, c.province, c.tribe, win);
  const path = o.at ? teamFocusPath(teamTree(c, v), o.at.x, o.at.y).map(n => n.id).join(' › ') : '—';
  return `экран: teamhandler; провинция ${c.province}; лидер ${v.leader ? `№${v.leader.index}` : 'нет'}; ` +
    `${v.leader && v.leads ? `сетка ${v.gridNo + 1}, шаблон ${v.template}, подчинённых ${v.inferiors}` : `«одиноких» ${v.lonely.length}`}; ` +
    `командиров ${v.leaders.length}; курсор ${o.at ? `${o.at.x},${o.at.y}` : 'нет'}; объект ${path}; полоса ${help ? `«${help}»` : '—'}`;
}

type FrameInto = (el: HTMLElement, frame: () => Promise<{ f: Frame; status: string; screen: string }>) => Promise<void>;
const query = (): URLSearchParams => new URLSearchParams(globalThis.location?.search ?? '');

/** Вид `teamhandler`. */
export function teamLabView(frameInto: FrameInto): LabView {
  return {
    id: 'teamhandler',
    title: 'окно построений TeamHandler (leader=№, at=x,y, blink=0|1, drag=№, ldry=y, lonelyy=y — бегунки) — этапы 32, 40',
    render(el, s) {
      const o = teamLabOpts(query());
      void frameInto(el, async () => {
        const r = await teamLabRender(s.files, s.state, o);
        return { f: r.f, status: `${teamLabStatus(r.ctx, o, r.win, r.help)}; такт ${s.state.tick}`, screen: 'teamhandler' };
      });
    },
  };
}
