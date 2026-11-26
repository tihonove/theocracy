// Вид лаборатории `msgbar` (этап 24, кусок Б): полоса сообщений провинции cVOProvMsgBar с предупреждениями cWarningMsg —
// экран провинции, в полосе — сообщения по модели app/msgbar.ts. Состояние игры вид не меняет.
//   view=msgbar&state=init&msgs=provmsg_1&ticks=60   — подсказка обучения, 60 кадров показа (прокрутка «маятником»)
//   view=msgbar&state=init&msgs=provmsg_4,warning_bldplace_nonpassable&ticks=101 — предупреждение истекло, снова provmsg_4
//   view=msgbar&state=built/msgbar-governor          — без msgs: что дают условия состояния (наместник, обучение пирамиды)
// msgs — ключи .sdb по порядку (provmsg_* — срок подсказки обучения, прочие — 1000); ticks — Process 0x40 после последнего.
// Кусок В — подсказка под курсором (app/hover-help.ts, FUN_080bb590): at=x,y — курсор (подсказка объекта под ним ставится
//   «курсор сдвинулся», затем ticks); bld=N — боковая панель с постройкой N (иначе, если панель открыта, — панель людей):
//   view=msgbar&state=init&at=270,10                       — кнопка Province Info: «Province Info Panel (I)»
//   view=msgbar&state=built/help-pyramid-nopriest&bld=481&at=708,473&modules=magic=original — Ceremony: «No appropriate priest…»
//   кусок В2: men=индексы — панель людей (один — панель одного человека):
//   view=msgbar&state=init&bld=463&at=690,290 — блок людей фермы: «People in the Building»
//   view=msgbar&state=init&men=<индекс раба>&at=720,200 — полоса HP одного: «HP: 100/100»

import type { GameState } from '../core/index.ts';
import type { FileSource, Frame } from '../view/index.ts';
import { createFrame } from '../view/index.ts';
import { paintProvinceScreen } from '../view/province/index.ts';
import { C, teachesForever } from '../economy/index.ts';
import { provinceLabScreen, type ProvinceLabOpts } from './lab-views.ts';
import { msgBarEmpty, msgBarHover, msgBarPost, msgBarShown, msgBarTick, paintMsgBar, type MsgBar } from './msgbar.ts';
import { provinceHelp } from './hover-help.ts';
import { panelLabCtx } from './panels/lab.ts';
import { infoFiles, paintSide, provincePanelFiles, type PanelValues } from '../view/panels/index.ts';
import { paintRealmPointer } from '../view/realm/realm.ts';
import { panelValuesFor } from './economy-panels.ts';
import { withMagicValues } from './magic-values.ts';
import { AppSession } from './session.ts';
import { governorScan, governorWarning, govWarnIdle, TUTOR_DURATIONS } from './warnings.ts';
import type { LabView } from '../lab/views.ts';
import { keySelectTokens } from './keysel.ts';
import { PROPHECY_START_PROVINCE } from './shell.ts';
import { PROPHECY_TRIBE } from '../view/province/index.ts';

export interface MsgBarLabOpts extends ProvinceLabOpts { msgs?: string[]; ticks?: number;
  /** Кусок В: курсор (подсказка объекта под ним), постройка боковой панели, числа панелей (модули адреса). */
  at?: { x: number; y: number }; bld?: number; values?: PanelValues;
  /** Кусок В2: выделенные люди (панель людей / одного). */
  men?: number[];
  /** Этап 31, Г1: Alt + буква по порядку (keysel=p,shift+y): выделенные — панель людей, никого — warning_nomantype в полосе. */
  keysel?: string[] }

export function msgBarLabOpts(q: URLSearchParams, base: ProvinceLabOpts): MsgBarLabOpts {
  const m = q.get('msgs'), t = Number(q.get('ticks')), at = (q.get('at') ?? '').split(',').map(Number), bld = Number(q.get('bld'));
  return { ...base, msgs: m ? m.split(',').filter(Boolean) : undefined, ticks: q.get('ticks') !== null && !Number.isNaN(t) ? t : undefined,
    at: at.length === 2 && at.every(Number.isFinite) && q.get('at') ? { x: at[0], y: at[1] } : undefined, bld: q.get('bld') && Number.isFinite(bld) ? bld : undefined, // число: 2 — x,y
    men: q.get('men') ? (q.get('men') ?? '').split(',').map(Number).filter(Number.isFinite) : undefined,
    keysel: q.get('keysel') ? (q.get('keysel') ?? '').split(',').filter(Boolean) : undefined };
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

/** Полоса вида: сообщения по порядку (часы 0), затем ticks кадров. С курсором (кусок В) сообщения — только из msgs. */
/** keysel → men и предупреждения (по выделению в провинции адреса; app/keysel.ts). */
export function withKeysel(state: GameState, o: MsgBarLabOpts): MsgBarLabOpts {
  if (!o.keysel) return o;
  const prov = o.prov ?? PROPHECY_START_PROVINCE, p = state.save.game.realm.provinces.items[prov];
  if (!p) return o;
  const r = keySelectTokens(p, PROPHECY_TRIBE, o.keysel);
  return { ...o, keysel: undefined, men: r.men, msgs: [...(o.msgs ?? []), ...r.warnings] }; // keysel снят — второй вызов ничего не добавит
}

export function msgBarLabBar(state: GameState, o: MsgBarLabOpts): MsgBar {
  o = withKeysel(state, o);
  let b = msgBarEmpty();
  for (const k of o.msgs ?? (o.at ? [] : stateWarnings(state, o.prov ?? 0x19))) b = msgBarPost(b, k, TUTOR_DURATIONS[k]); // число: провинция 25 по умолчанию
  for (let i = 0; i < (o.ticks ?? 0); i++) b = msgBarTick(b);
  return b;
}

const apps = new WeakMap<FileSource, Promise<AppSession>>();

/** Кадр вида и полоса (состояние не меняется). С курсором `at` (кусок В): сообщения msgs, затем кадр FUN_080bb590 «курсор
 *  сдвинулся» (подсказка объекта под курсором, +0x7c = 10), затем ticks кадров Process. */
export async function msgBarLabRender(files: FileSource, state: GameState, o: MsgBarLabOpts = {}, bar?: MsgBar): Promise<{ f: Frame; bar: MsgBar }> {
  if (!apps.has(files)) apps.set(files, AppSession.open(files));
  const app = await apps.get(files)!;
  o = withKeysel(state, o);
  const sc = await provinceLabScreen(app, state, o);
  let b = bar ?? msgBarLabBar(state, { ...o, ticks: o.at ? 0 : o.ticks });
  let side: ((f: Frame) => void) | undefined;
  if (o.at || o.bld !== undefined || o.men) {
    const open = o.bld !== undefined || !!o.men || sc.panel;
    const c = panelLabCtx(app, state, o.bld !== undefined ? 'panel-bld' : o.men ? 'panel-men' : 'panel-side', o);
    await app.res.load([...infoFiles(), ...provincePanelFiles(c, app.panels)]);
    const st = { open, child: o.bld !== undefined ? 'bld' as const : 'men' as const };
    if (open) side = fr => paintSide(fr, c, st, app.panels);
    if (o.at && !bar) {
      const help = provinceHelp(app.res, { province: sc.province, view: sc.view, viewId: sc.viewId, panel: open, people: sc.people, mana: sc.top.mana },
        { side: st, ctx: c, panels: app.panels }, o.at);
      b = msgBarHover(b, help, true);
      for (let i = 0; i < (o.ticks ?? 0); i++) b = msgBarTick(b);
    }
    sc.panel = open;
  }
  const f = createFrame();
  paintProvinceScreen(f, app.res, { ...sc, ...(side ? { side } : {}), bar: g => paintMsgBar(g, app.res, b) }, app.params);
  if (o.at) paintRealmPointer(f, app.res, o.at.x, o.at.y, 0);
  return { f, bar: b };
}

/** Кадр вида (состояние не меняется). */
export async function msgBarLabFrame(files: FileSource, state: GameState, o: MsgBarLabOpts = {}, bar?: MsgBar): Promise<Frame> {
  return (await msgBarLabRender(files, state, o, bar)).f;
}

/** Строка состояния вида (чистая функция; полоса — из кадра, если есть). */
export function msgBarStatus(state: GameState, o: MsgBarLabOpts, bar?: MsgBar): string {
  const b = bar ?? msgBarLabBar(state, o), s = msgBarShown(b);
  return `экран: msgbar; сообщений ${b.msgs.length} [${b.msgs.map(m => `${m.key}@${m.expire}`).join(', ')}], часы ${b.clock}; ` +
    `показ: ${s ? ('help' in s ? `подсказка «${s.help}»` : s.msg.key) : '—'}, кадров ${b.same}` +
    (o.at ? `; курсор ${o.at.x},${o.at.y}: подсказка ${b.help === undefined || b.help === null ? 'нет' : `«${b.help}»`} (+0x7c ${b.helpT ?? 0})` : '');
}

type FrameInto = (el: HTMLElement, frame: () => Promise<{ f: Frame; status: string; screen: string }>) => Promise<void>;
const query = (): URLSearchParams => new URLSearchParams(globalThis.location?.search ?? '');

/** Вид `msgbar`. */
export function msgBarView(frameInto: FrameInto, base: (q: URLSearchParams) => ProvinceLabOpts): LabView {
  return {
    id: 'msgbar',
    title: 'полоса сообщений провинции: предупреждения cWarningMsg (msgs=ключи, ticks=кадров), подсказка под курсором (at=x,y, bld=N) — этап 24',
    render(el, s) {
      const o = { ...msgBarLabOpts(query(), base(query())), values: withMagicValues(panelValuesFor(s.modules, s.params), s.modules, s.params) }; // числа и подсказки панелей (Ceremony — магия)
      void frameInto(el, async () => { const r = await msgBarLabRender(s.files, s.state, o); return { f: r.f, status: `${msgBarStatus(s.state, o, r.bar)}; такт ${s.state.tick}`, screen: 'msgbar' }; });
    },
  };
}
