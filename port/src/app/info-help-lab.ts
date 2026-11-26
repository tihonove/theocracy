// Вид лаборатории `info-help` (этап 31, кусок Б): экран Province Info со своей полосой — подсказка объекта под курсором
// (app/info-help.ts, дерево объектов — view/panels/province/info-help.ts). Состояние игры вид не меняет.
//   view=info-help&state=init&at=100,70                           — здоровье: «Health status of your villagers and army»
//   view=info-help&state=init&at=720,290                          — обучение (недоступно): «Number of Farmers being educated»
//   view=info-help&state=built/panels-info-governor&at=55,257     — наместник включён: «Disable governor»; at=60,330 — ползунки
//   view=info-help&state=built/msgbar-governor&at=55,257          — наместник есть, выключен: «Enable governor»
//   view=info-help&state=built/food-animals&at=600,350&modules=economy=original — строка лам окна еды (длинная — «маятник»)
//   view=info-help&state=built/panels-man-squads&at=456,123       — список людей: имя первого человека места
// at — курсор (подсказка ставится «курсор сдвинулся»), ticks — Process полосы после этого (длинная строка — «маятник» после 0x14),
// prov — провинция (нет — 25), gov=0|1 — подменить governorOn провинции для кадра.

import type { GameState } from '../core/index.ts';
import { createFrame, type FileSource, type Frame } from '../view/index.ts';
import { INFO_PANEL, infoFiles, paintPanel, type PanelCtx } from '../view/panels/index.ts';
import { msgBarFiles } from '../view/province/index.ts';
import { paintRealmPointer } from '../view/realm/realm.ts';
import { infoFocusPath, infoHelpTree } from '../view/panels/province/info-help.ts';
import type { LabView } from '../lab/views.ts';
import { panelValuesFor } from './economy-panels.ts';
import { infoBarFrame, infoBarOpen, infoHelpAt } from './info-help.ts';
import { msgBarShown, paintMsgBar, type MsgBar } from './msgbar.ts';
import { panelLabCtx, panelLabOpts, type PanelLabOpts } from './panels/lab.ts';
import { provinceLabOpts } from './lab-views.ts';
import { AppSession } from './session.ts';

export interface InfoHelpLabOpts extends PanelLabOpts { at?: { x: number; y: number }; ticks?: number; gov?: number }

export function infoHelpLabOpts(q: URLSearchParams): InfoHelpLabOpts {
  const at = (q.get('at') ?? '').split(',').map(Number), t = Number(q.get('ticks')), gov = q.get('gov');
  return { ...panelLabOpts(q, provinceLabOpts(q)),
    at: q.get('at') && at.length === 2 && at.every(Number.isFinite) ? { x: at[0]!, y: at[1]! } : undefined, // число: 2 — x,y
    ticks: q.get('ticks') !== null && Number.isFinite(t) ? t : undefined, gov: gov === '0' || gov === '1' ? Number(gov) : undefined };
}

/** Состояние с подменённым governorOn одной провинции (копия по пути; исходное не меняется). */
export function withGovernor(s: GameState, prov: number, on: number): GameState {
  const r = s.save.game.realm, items = r.provinces.items.map((p, i) => (i === prov ? { ...p, governorOn: on } : p));
  return { ...s, save: { ...s.save, game: { ...s.save.game, realm: { ...r, provinces: { ...r.provinces, items } } } } };
}

/** Полоса Info после открытия: кадр с курсором в `at` («сдвинулся»), затем ticks кадров (курсор стоит). */
export function infoHelpLabBar(c: PanelCtx, o: InfoHelpLabOpts): MsgBar {
  let b = infoBarOpen(0);
  const h = o.at ? infoHelpAt(c, o.at) : null;
  if (o.at) b = infoBarFrame(b, h, true);
  for (let i = 0; i < (o.ticks ?? 0); i++) b = infoBarFrame(b, h, false);
  return b;
}

const apps = new WeakMap<FileSource, Promise<AppSession>>();

/** Кадр вида: Province Info, полоса с подсказкой, курсор. */
export async function infoHelpLabRender(files: FileSource, state: GameState, o: InfoHelpLabOpts = {}, values?: PanelCtx['values']):
  Promise<{ f: Frame; bar: MsgBar; ctx: PanelCtx }> {
  if (!apps.has(files)) apps.set(files, AppSession.open(files));
  const app = await apps.get(files)!;
  const st = o.gov === undefined ? state : withGovernor(state, o.prov ?? 0x19, o.gov); // число: провинция 25 по умолчанию (panelLabCtx)
  const c = panelLabCtx(app, st, 'panel-info', { ...o, ...(values ? { values } : {}) });
  await app.res.load([...infoFiles(), ...msgBarFiles()]);
  const bar = infoHelpLabBar(c, o);
  const f = createFrame();
  paintPanel(f, INFO_PANEL, c);
  paintMsgBar(f, app.res, bar);
  if (o.at) paintRealmPointer(f, app.res, o.at.x, o.at.y, 0);
  return { f, bar, ctx: c };
}

/** Строка состояния вида (что под курсором: путь объектов дерева и строка полосы). */
export function infoHelpStatus(c: PanelCtx, o: InfoHelpLabOpts, bar: MsgBar): string {
  const path = o.at ? infoFocusPath(infoHelpTree(c), o.at.x, o.at.y).map(n => n.id).join(' › ') : '—';
  const s = msgBarShown(bar);
  return `экран: info-help; провинция ${c.province}; курсор ${o.at ? `${o.at.x},${o.at.y}` : 'нет'}; объект ${path}; ` +
    `подсказка ${bar.help ? `«${bar.help}»` : 'нет'} (+0x7c ${bar.helpT ?? 0}, +0x84 ${bar.same}); показ: ${s ? ('help' in s ? `«${s.help}»` : s.msg.key) : '—'}`;
}

type FrameInto = (el: HTMLElement, frame: () => Promise<{ f: Frame; status: string; screen: string }>) => Promise<void>;
const query = (): URLSearchParams => new URLSearchParams(globalThis.location?.search ?? '');

/** Вид `info-help`. */
export function infoHelpView(frameInto: FrameInto): LabView {
  return {
    id: 'info-help',
    title: 'полоса подсказок Province Info: строка объекта под курсором (at=x,y, ticks, gov=0|1) — этап 31',
    render(el, s) {
      const o = infoHelpLabOpts(query());
      void frameInto(el, async () => {
        const r = await infoHelpLabRender(s.files, s.state, o, panelValuesFor(s.modules, s.params));
        return { f: r.f, status: `${infoHelpStatus(r.ctx, o, r.bar)}; такт ${s.state.tick}`, screen: 'info-help' };
      });
    },
  };
}
