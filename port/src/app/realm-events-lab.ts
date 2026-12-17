// Вид лаборатории `realm-events` (этап 68, замечание 35): экран Realm с очередью сообщений состояния (realm.msgBar) — мерцание
// провинций с сообщением (msgCount, пульс по фазе us), строка текущего сообщения в полосе и кнопка письма, окно Message History.
// Состояние вид не меняет (Process полосы — на копии).
//   view=realm-events&state=built/re-starving                 — «Halls of Freedom: Starving», провинция 25 синеет
//   view=realm-events&state=built/re-starving&us=100000       — фаза пульса 0,1 с (синий ярок; у 0,5 с — гаснет)
//   view=realm-events&state=built/re-many&hist=1              — окно Message History со списком
//   view=realm-events&state=built/re-starving&ticks=601       — 601 Process полосы: сообщение истекло, провинция погасла
// ticks — Process полосы Realm (+10 к часам каждый; core realmMsgAge); hist=1 — окно открыто; at=x,y — курсор.

import { MS_PER_DAY_AT_SCALE_1, realmMsgAge, type GameState } from '../core/index.ts';
import { createFrame, LOCALE_SDB, paintRealm, paintRealmPointer, realmViewOf, type FileSource, type Frame } from '../view/index.ts';
import { msgHistFiles, msgHistPanel, paintPanel, panelUiIdle, STUB_VALUES, type PanelCtx } from '../view/panels/index.ts';
import { letterFiles, playerTribeOf } from '../view/index.ts';
import { msgBarFiles } from '../view/province/index.ts';
import type { LabView } from '../lab/views.ts';
import { msgBarEmpty } from './msgbar.ts';
import { paintRealmBar, realmQueueBar } from './realm-msg.ts';
import { AppSession } from './session.ts';

export interface RealmEventsLabOpts { ticks?: number; us?: number; hist?: boolean; at?: { x: number; y: number } }

export function realmEventsLabOpts(q: URLSearchParams): RealmEventsLabOpts {
  const int = (k: string) => { const t = q.get(k); return t !== null && Number.isInteger(Number(t)) && Number(t) >= 0 ? Number(t) : undefined; };
  const a = (q.get('at') ?? '').split(',').map(Number);
  return { ticks: int('ticks'), us: int('us'), hist: q.get('hist') === '1',
    at: q.get('at') && a.length === 2 && a.every(Number.isFinite) ? { x: a[0]!, y: a[1]! } : undefined }; // число: 2 — x,y
}

const BAR_STEP = 10; // число: FUN_0818c590 — часы полосы +10 за Process
const apps = new WeakMap<FileSource, Promise<AppSession>>();

/** Кадр вида; state не меняется. */
export async function realmEventsLabFrame(files: FileSource, state: GameState, o: RealmEventsLabOpts = {}): Promise<{ f: Frame; s: GameState }> {
  if (!apps.has(files)) apps.set(files, AppSession.open(files));
  const app = await apps.get(files)!;
  await app.res.load([LOCALE_SDB, ...msgBarFiles(), ...msgHistFiles(), ...letterFiles()]);
  const s = structuredClone(state);
  for (let i = 0; i < (o.ticks ?? 0); i++) realmMsgAge(s, BAR_STEP);
  const r = s.save.game.realm;
  const bar = realmQueueBar(r, msgBarEmpty(), m => r.msgBar.lists[0]!.indexOf(m) + 1);
  const f = createFrame();
  paintRealm(f, app.res, { ...realmViewOf(s, { manaGradient: app.params.MANA_GRADIENT, msAtScale1: MS_PER_DAY_AT_SCALE_1, pulseUs: o.us ?? 0 }),
    bar: g => paintRealmBar(g, app.res, bar) });
  if (o.hist) {
    const ctx: PanelCtx = { state: s, province: 0, tribe: playerTribeOf(s), res: app.res, values: STUB_VALUES, params: app.params, ui: panelUiIdle() };
    paintPanel(f, msgHistPanel(), ctx);
  }
  if (o.at) paintRealmPointer(f, app.res, o.at.x, o.at.y, 0);
  return { f, s };
}

type FrameInto = (el: HTMLElement, frame: () => Promise<{ f: Frame; status: string; screen: string }>) => Promise<void>;
const query = (): URLSearchParams => new URLSearchParams(globalThis.location?.search ?? '');

/** Вид `realm-events`. */
export function realmEventsView(frameInto: FrameInto): LabView {
  return {
    id: 'realm-events',
    title: 'Realm: сообщения о событиях — мерцание, полоса и кнопка письма, окно Message History (ticks=, us=, hist=1) — этап 68',
    render(el, st) {
      const o = realmEventsLabOpts(query());
      void frameInto(el, async () => {
        const { f, s } = await realmEventsLabFrame(st.files, st.state, o);
        const q = s.save.game.realm.msgBar, lit = s.save.game.realm.provinces.items.flatMap((p, i) => (p && p.msgCount ? [`${i}×${p.msgCount}`] : []));
        return { f, status: `экран: realm-events; сообщений ${q.lists[0]?.length ?? 0}, текущее ${q.current | 0}, кнопка письма ${q.letterButton}; мерцают ${lit.join(', ') || '—'}; окно ${o.hist ? 'открыто' : 'нет'}; такт ${st.state.tick}`, screen: 'realm-events' };
      });
    },
  };
}
