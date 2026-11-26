// Вид лаборатории `msgbar` (этап 24, кусок Б): полоса сообщений провинции cVOProvMsgBar с предупреждениями cWarningMsg —
// экран провинции, в полосе — сообщения по модели app/msgbar.ts. Состояние игры вид не меняет.
//   view=msgbar&state=init&msgs=provmsg_1&ticks=60   — подсказка обучения, 60 кадров показа (прокрутка «маятником»)
//   view=msgbar&state=init&msgs=provmsg_4,warning_bldplace_nonpassable&ticks=101 — предупреждение истекло, снова provmsg_4
//   view=msgbar&state=built/msgbar-governor          — без msgs: что дают условия состояния (наместник, обучение пирамиды)
// msgs — ключи .sdb по порядку (provmsg_* — срок подсказки обучения, прочие — 1000); ticks — Process 0x40 после последнего.

import type { GameState } from '../core/index.ts';
import type { FileSource, Frame, Resources } from '../view/index.ts';
import { createFrame } from '../view/index.ts';
import { msgBarTextWidth, msgBarWindow, paintMsgBarText, paintProvinceScreen } from '../view/province/index.ts';
import { C, teachesForever } from '../economy/index.ts';
import { provinceLabScreen, type ProvinceLabOpts } from './lab-views.ts';
import { msgBarEmpty, msgBarPost, msgBarScroll, msgBarShown, msgBarTick, type MsgBar } from './msgbar.ts';
import { AppSession } from './session.ts';
import { governorScan, governorWarning, govWarnIdle, TUTOR_DURATIONS } from './warnings.ts';
import type { LabView } from '../lab/views.ts';

export interface MsgBarLabOpts extends ProvinceLabOpts { msgs?: string[]; ticks?: number }

export function msgBarLabOpts(q: URLSearchParams, base: ProvinceLabOpts): MsgBarLabOpts {
  const m = q.get('msgs'), t = Number(q.get('ticks'));
  return { ...base, msgs: m ? m.split(',').filter(Boolean) : undefined, ticks: q.get('ticks') !== null && !Number.isNaN(t) ? t : undefined };
}

/** Нарисовать полосу (Paint 0x818e4f0): показываемое сообщение, сдвиг — только если строка та же, что в прошлый Process. */
export function paintMsgBar(f: Frame, res: Resources, b: MsgBar): void {
  const s = msgBarShown(b);
  if (!s) return;
  const text = 'help' in s ? s.help : res.str(s.msg.key), key = 'help' in s ? s.help : s.msg.id;
  const dx = key === b.last ? msgBarScroll(b.same, msgBarTextWidth(res, text), msgBarWindow(res).w) : msgBarScroll(0, 0, 0);
  paintMsgBarText(f, res, text, 'help' in s ? false : s.msg.red, dx);
}

/** Сообщения по условиям состояния (вид без msgs): наместник (FUN_081d86d0 на первом рабе и первой постройке не-школе / школе),
 *  пирамида «нет рабов для обучения» (FUN_081b92d0), иначе — первая подсказка обучения. */
export function stateWarnings(state: GameState, prov: number): string[] {
  const p = state.save.game.realm.provinces.items[prov];
  if (!p) return [];
  const out: string[] = [];
  const slave = (p.men[p.owner]?.singles ?? []).find(m => m.casteField === C.Slave && m.workBuilding !== undefined);
  if (slave && governorScan(p)) {
    for (const b of p.buildings) {
      const k = governorWarning(govWarnIdle(), 0, p, slave, b).key;
      if (k && !out.includes(k)) out.push(k);
    }
  }
  for (const b of p.buildings)
    if (b.school && !teachesForever(b) && (b.school.educateCount >>> 0) >= b.assignedMen[C.Slave] && !out.includes('warning_noslaveedu')) out.push('warning_noslaveedu');
  return out.length ? out : ['provmsg_1'];
}

/** Полоса вида: сообщения по порядку (часы 0), затем ticks кадров. */
export function msgBarLabBar(state: GameState, o: MsgBarLabOpts): MsgBar {
  let b = msgBarEmpty();
  for (const k of o.msgs ?? stateWarnings(state, o.prov ?? 0x19)) b = msgBarPost(b, k, TUTOR_DURATIONS[k]); // число: провинция 25 по умолчанию
  for (let i = 0; i < (o.ticks ?? 0); i++) b = msgBarTick(b);
  return b;
}

const apps = new WeakMap<FileSource, Promise<AppSession>>();

/** Кадр вида (состояние не меняется). */
export async function msgBarLabFrame(files: FileSource, state: GameState, o: MsgBarLabOpts = {}, bar?: MsgBar): Promise<Frame> {
  if (!apps.has(files)) apps.set(files, AppSession.open(files));
  const app = await apps.get(files)!;
  const sc = await provinceLabScreen(app, state, o);
  const b = bar ?? msgBarLabBar(state, o);
  const f = createFrame();
  paintProvinceScreen(f, app.res, { ...sc, bar: g => paintMsgBar(g, app.res, b) }, app.params);
  return f;
}

/** Строка состояния вида (чистая функция). */
export function msgBarStatus(state: GameState, o: MsgBarLabOpts): string {
  const b = msgBarLabBar(state, o), s = msgBarShown(b);
  return `экран: msgbar; сообщений ${b.msgs.length} [${b.msgs.map(m => `${m.key}@${m.expire}`).join(', ')}], часы ${b.clock}; ` +
    `показ: ${s ? ('help' in s ? `подсказка «${s.help}»` : s.msg.key) : '—'}, кадров ${b.same}`;
}

type FrameInto = (el: HTMLElement, frame: () => Promise<{ f: Frame; status: string; screen: string }>) => Promise<void>;
const query = (): URLSearchParams => new URLSearchParams(globalThis.location?.search ?? '');

/** Вид `msgbar`. */
export function msgBarView(frameInto: FrameInto, base: (q: URLSearchParams) => ProvinceLabOpts): LabView {
  return {
    id: 'msgbar',
    title: 'полоса сообщений провинции: предупреждения cWarningMsg (msgs=ключи, ticks=кадров) — этап 24',
    render(el, s) {
      const o = msgBarLabOpts(query(), base(query()));
      void frameInto(el, async () => ({ f: await msgBarLabFrame(s.files, s.state, o), status: `${msgBarStatus(s.state, o)}; такт ${s.state.tick}`, screen: 'msgbar' }));
    },
  };
}
