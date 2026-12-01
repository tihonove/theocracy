// Вид лаборатории `realm-help` (этап 40, кусок Б): экран Realm с подсветкой провинции под курсором (FUN_081f9300 — два кадра
// подряд над ней) и строкой полосы cRealm под курсором (app/realm-help.ts). Состояние игры вид не меняет.
//   view=realm-help&state=init&at=455,385                               — провинция 32 горит, в полосе её имя «Mirror of Kauni»
//   view=realm-help&state=init&at=91,12                                 — кнопка выхода: «Exit from game»
//   view=realm-help&state=built/t40-realm-army&trade=0&at=200,200       — окно торговли отряда 0 (Tharm0): строка объекта под курсором
//   view=realm-help&state=built/t40-realm-caravan&trade=0&at=190,180    — караван лам (Tharm1): ящик груза «Trade_xesw»
// at — курсор; dest — провинция назначения окна (Tharm2 — у отряда с торговцем); trade — отряд (realm.realmUnits), окно Transportation Panel поверх (модально: подсветка — та, что была до окна,
// т. е. под `lit`, если задано: lit=x,y).

import { MS_PER_DAY_AT_SCALE_1, type GameState } from '../core/index.ts';
import { createFrame, paintRealm, paintRealmPointer, playerTribeOf, realmProvinceAt, realmViewOf, type FileSource, type Frame } from '../view/index.ts';
import { paintPanel, panelUiIdle, STUB_VALUES, tradeFiles, tradePanel, tradeUiOf, type PanelCtx } from '../view/panels/index.ts';
import { msgBarFiles } from '../view/province/index.ts';
import type { LabView } from '../lab/views.ts';
import { msgBarEmpty, msgBarHover, msgBarTick, paintMsgBar, type HelpRef } from './msgbar.ts';
import { realmHelpAt, realmHoverIdle, realmHoverLit, realmHoverStep, realmWindowHelpAt } from './realm-help.ts';
import { AppSession } from './session.ts';

export interface RealmHelpLabOpts { at?: { x: number; y: number }; lit?: { x: number; y: number }; trade?: number; dest?: number }

const pt = (s: string | null): { x: number; y: number } | undefined => {
  const a = (s ?? '').split(',').map(Number);
  return s && a.length === 2 && a.every(Number.isFinite) ? { x: a[0]!, y: a[1]! } : undefined; // число: 2 — x,y
};
export function realmHelpLabOpts(q: URLSearchParams): RealmHelpLabOpts {
  const int = (k: string) => { const t = q.get(k); return t !== null && Number.isInteger(Number(t)) ? Number(t) : undefined; };
  return { at: pt(q.get('at')), lit: pt(q.get('lit')), trade: int('trade'), dest: int('dest') };
}

const apps = new WeakMap<FileSource, Promise<AppSession>>();

/** Кадр вида: Realm (подсветка под `lit` или `at`), окно торговли (если задано), полоса со строкой под `at`, курсор. */
export async function realmHelpLabRender(files: FileSource, state: GameState, o: RealmHelpLabOpts = {}): Promise<{ f: Frame; help: HelpRef | null; lit: number | null }> {
  if (!apps.has(files)) apps.set(files, AppSession.open(files));
  const app = await apps.get(files)!;
  await app.res.load([...msgBarFiles(), ...tradeFiles()]);
  const opts = { manaGradient: app.params.MANA_GRADIENT, msAtScale1: MS_PER_DAY_AT_SCALE_1 };
  const v0 = realmViewOf(state, opts);
  const hoverAt = o.lit ?? (o.trade === undefined ? o.at : undefined);
  let h = realmHoverIdle();
  const p = hoverAt ? realmProvinceAt(app.res, v0, hoverAt.x, hoverAt.y) : null;
  for (let i = 0; i < 2; i++) h = realmHoverStep(h, p); // число: два кадра над провинцией — флаг +0x40aac
  const lit = realmHoverLit(h);
  const ctx: PanelCtx = { state, province: 0, tribe: playerTribeOf(state), res: app.res, values: STUB_VALUES, params: app.params, ui: panelUiIdle() };
  const trade = o.trade !== undefined ? tradeUiOf(state, o.trade, { CORNSTRENGTH: app.params.CORNSTRENGTH, MEATSTRENGTH: app.params.MEATSTRENGTH }, o.dest ?? -1) : null;
  const panel = trade ? tradePanel(trade) : null;
  let help: HelpRef | null = null;
  if (o.at) {
    const w = panel && trade ? realmWindowHelpAt({ panel, ctx, trade }, o.at.x, o.at.y) : undefined;
    help = panel ? w ?? null : realmHelpAt({ res: app.res, mana: state.save.game.tribes[playerTribeOf(state)]?.mana ?? [], provinceAt: (x, y) => realmProvinceAt(app.res, v0, x, y) }, o.at.x, o.at.y);
  }
  const bar = msgBarHover(msgBarTick(msgBarEmpty()), help, true);
  const f = createFrame();
  paintRealm(f, app.res, { ...realmViewOf(state, { ...opts, lit }), bar: g => paintMsgBar(g, app.res, bar) });
  if (panel) paintPanel(f, panel, ctx);
  if (o.at) paintRealmPointer(f, app.res, o.at.x, o.at.y, 0);
  return { f, help, lit };
}

type FrameInto = (el: HTMLElement, frame: () => Promise<{ f: Frame; status: string; screen: string }>) => Promise<void>;
const query = (): URLSearchParams => new URLSearchParams(globalThis.location?.search ?? '');

/** Вид `realm-help`. */
export function realmHelpView(frameInto: FrameInto): LabView {
  return {
    id: 'realm-help',
    title: 'Realm: подсветка провинции под курсором и строка полосы (at=x,y, trade=отряд, lit=x,y) — этап 40',
    render(el, s) {
      const o = realmHelpLabOpts(query());
      void frameInto(el, async () => {
        const r = await realmHelpLabRender(s.files, s.state, o);
        return { f: r.f, status: `экран: realm-help; курсор ${o.at ? `${o.at.x},${o.at.y}` : 'нет'}; горит ${r.lit ?? '—'}; строка ${r.help ? `«${r.help.text}»` : 'нет'}; такт ${s.state.tick}`, screen: 'realm-help' };
      });
    },
  };
}
