// Вид лаборатории `ai2` (этап 44, критерий 5): «провинция своего ИИ в работе». Кадр провинции (вид этапа 6) — закрытая
// провинция племени своего ИИ, пока время Realm идёт, и рядом таблицы: племена своего ИИ (люди по занятости, еда, стройки,
// команды), провинция (наблюдение ai2: занятость, склад, еда, постройки и стройки) и журнал решений своего ИИ — команды
// игрока, которые он отдал, по суткам, с итогом (исполнено / не исполнено).
//
// Как в игре: хозяйство идёт в суточном проходе Realm (economy/pass.ts), решения ИИ — раз в сутки (core/step.ts
// dailyTasks); в открытой провинции время Realm заперто (сутки не идут), и свой ИИ провинцию, где игрок, не трогает
// (design.md Х-0). Поэтому вид показывает провинцию ЗАКРЫТОЙ — как её увидел бы игрок, войдя: люди стоят, постройки и
// стройки на местах, числа — из состояния.
//
// Что делает вид до первого такта (open): если ai=own — грузит карты провинций своих племён (без карты свой ИИ не строит:
// правило места игрока, assumptions.md Б-1; так же делает арена) и ставит шпиона на think: команды своих племён пишутся
// в журнал вида (состояние шпион не меняет — только читает). Слой app: модуль ai2 и сборку знает.

import { formatDay, provinceStock, RESOURCE_NAMES, buildingName, casteName, type Command, type GameEvent, type GameState } from '../core/index.ts';
import { isOwnTribe, observeProvince, OWN_TRIBES, type ProvinceObservation } from '../ai2/index.ts';
import { AI2_RULES } from '../registry.ts';
import { AI2_STATE_TRIBE } from '../../states/built/ai2.ts';
import type { Frame } from '../view/index.ts';
import type { Session } from '../lab/session.ts';
import type { LabView } from '../lab/views.ts';
import { formatAddress } from '../lab/address.ts';
import { provinceLabFrame, provinceLabOpts, type ProvinceLabOpts } from './lab-views.ts';
import { cellCenter, VIEW_NEAR, WIN_FULL } from '../view/province/index.ts';
import { timeCaption } from './economy-lab.ts';

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const cell = (k: string, v: string | number) => `<td data-k="${k}">${typeof v === 'number' ? v : esc(v)}</td>`;
const head = (xs: string[]) => `<tr>${xs.map(x => `<th>${esc(x)}</th>`).join('')}</tr>`;

/** Решение своего ИИ: команда, сутки, итог (null — такт ещё не прошёл). */
export interface Ai2Decision { day: number; tribe: number; province: number | null; cmd: Command; ok: boolean | null }

/** Журнал решений сессии: последние строки и счётчики за всё время. */
export interface Ai2Journal {
  rows: Ai2Decision[];
  total: number; executed: number; rejected: number;
  byType: Record<string, number>;
  /** Сколько провинций своих племён с загруженной картой / всего (Б-1: без карты не строит). */
  maps: { loaded: number; total: number };
}
export const JOURNAL_KEEP = 3000; // число: строк журнала в памяти вида (показ)
const JOURNAL_SHOWN = 60; // число: строк журнала на экране (показ)

const journals = new WeakMap<Session, Ai2Journal>();
/** Журнал сессии (вид открыт без open — пустой). */
export function ai2Journal(s: Session): Ai2Journal {
  let j = journals.get(s);
  if (!j) { j = { rows: [], total: 0, executed: 0, rejected: 0, byType: {}, maps: { loaded: 0, total: 0 } }; journals.set(s, j); }
  return j;
}

/** Своё ли это ai=own (составная реализация этапа 43). */
export const ownAiOn = (s: Session): boolean => s.modules.ai.impl === 'own';

/** Провинции своих племён (владелец — свой ИИ). */
export function ownProvinceList(st: Readonly<GameState>): number[] {
  return st.save.game.realm.provinces.items.flatMap((p, i) => (isOwnTribe(st, p.owner) ? [i] : []));
}

/** До первого такта: карты своих провинций (Б-1) и шпион на think своих племён. При ai ≠ own — ничего (как было). */
export async function openAi2(s: Session): Promise<void> {
  const j = ai2Journal(s);
  if (!ownAiOn(s)) return;
  const provs = ownProvinceList(s.state);
  for (const i of provs) await s.world.prepare(i);
  j.maps = { loaded: provs.filter(i => s.world.terrain(i) !== null).length, total: provs.length };
  const ai = s.modules.ai, think = ai.think.bind(ai);
  const pending: Ai2Decision[] = [];
  s.modules.ai = {
    ...ai,
    think(obs, ctx) {
      const out = think(obs, ctx);
      if (obs.tribe < OWN_TRIBES && isOwnTribe(obs.state, obs.tribe)) for (const cmd of out) {
        const province = (cmd as { province?: number }).province;
        pending.push({ day: obs.state.save.game.realm.day, tribe: obs.tribe, province: province ?? null, cmd, ok: null });
      }
      return out;
    },
  };
  s.observers.push(() => {
    if (!pending.length) return;
    const bad = new Set(s.last.flatMap(e => (e.type === 'unhandled' ? [(e as GameEvent & { command: Command }).command] : [])));
    for (const d of pending) {
      d.ok = !bad.has(d.cmd);
      j.total++;
      if (d.ok) j.executed++; else j.rejected++;
      j.byType[d.cmd.type] = (j.byType[d.cmd.type] ?? 0) + 1;
      j.rows.push(d);
    }
    if (j.rows.length > JOURNAL_KEEP) j.rows.splice(0, j.rows.length - JOURNAL_KEEP);
    pending.length = 0;
  });
}

/** Племя вида: адрес `tribe`, если это свой ИИ; иначе племя, которое портит состояние каталога этапа 44; иначе первое своё. */
export function ai2Tribe(s: Session): number {
  const t = s.address.tribe;
  if (isOwnTribe(s.state, t)) return t;
  const id = s.entry.id.replace(/^built\//, '');
  const k = AI2_STATE_TRIBE[id];
  if (k !== undefined) return k;
  for (let x = 0; x < OWN_TRIBES; x++) if (isOwnTribe(s.state, x)) return x;
  return t;
}

/** Провинция вида: адрес `prov`; иначе первая провинция племени вида; нет своих — первая провинция. */
export function ai2Province(s: Session, prov?: number): number {
  if (prov !== undefined) return prov;
  const t = ai2Tribe(s), P = s.state.save.game.realm.provinces.items;
  const i = P.findIndex(p => p.owner === t);
  return i >= 0 ? i : 0;
}

/** Текст команды для журнала. */
export function commandText(c: Command): string {
  const x = c as Command & Record<string, number>;
  switch (c.type) {
    case 'assignWorkers': return `постройка ${x.building}: ${casteName(x.caste)} → ${x.count}`;
    case 'educate': return `школа ${x.building}: учить ${casteName(x.caste)} (${x.count})`;
    case 'build': return `${buildingName(x.building)} в (${x.x}, ${x.y})`;
    case 'trashResource': return `сбросить ${RESOURCE_NAMES[x.resource] ?? x.resource} ${x.amount}`;
    default: return JSON.stringify(c);
  }
}

const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);
const obsOf = (s: Session, tribe: number, i: number): ProvinceObservation => observeProvince(s.state, tribe, i, { rules: AI2_RULES, params: s.params });

/** Адрес вида с другой провинцией/племенем (ссылки таблиц). */
function link(s: Session, prov: number, tribe: number): string {
  return `${formatAddress({ ...s.address, t: 0, cmds: [], tribe })}&prov=${prov}`;
}

/** Таблицы вида (чистая функция — тестируется в node). */
export function ai2TablesHtml(s: Session, prov?: number): string {
  const st = s.state, g = st.save.game, P = g.realm.provinces.items, j = ai2Journal(s);
  const tribe = ai2Tribe(s), i = ai2Province(s, prov), p = P[i];
  if (!p) return `<p id="ai2-error" class="err">нет провинции ${i}</p>`;
  const impl = s.modules.ai.impl;
  const top = `<p id="ai2-head">сутки <b id="ai2-day">${formatDay(g.realm.day)}</b> (${g.realm.day}); такт ${st.tick}; ИИ: <b id="ai2-impl">${esc(impl)}</b>` +
    `${impl === 'own' ? '' : ' — не свой: журнал пуст (адрес: modules=…,ai=own)'}; экономика: ${esc(s.modules.economy.impl)}; ` +
    `племя <b id="ai2-tribe">${tribe}</b>; провинция <b id="ai2-prov">${i}</b> (владелец ${p.owner}); карт своих провинций: ` +
    `<b id="ai2-maps">${j.maps.loaded}/${j.maps.total}</b> (без карты свой ИИ не строит — Б-1)</p>` +
    `<p id="ai2-time">${esc(timeCaption(st))} Свой ИИ решает раз в сутки; провинция — раз в ECON_PERIOD суток (Х-0).</p>`;

  // племена своего ИИ
  const tribes: string[] = [];
  for (let t = 0; t < OWN_TRIBES; t++) {
    if (!isOwnTribe(st, t)) continue;
    const mine = P.flatMap((q, k) => (q.owner === t ? [k] : []));
    const os = mine.map(k => obsOf(s, t, k));
    const occ = (f: 'work' | 'study' | 'squad' | 'idle') => sum(os.map(o => o.occupation[f]));
    const days = os.flatMap(o => (o.food.days === null ? [] : [o.food.days]));
    const cmds = j.rows.filter(r => r.tribe === t).length;
    tribes.push(`<tr data-tribe="${t}"${t === tribe ? ' class="sel"' : ''}><td><a href="${esc(link(s, mine[0] ?? i, t))}">${t}</a></td>` +
      `${cell('provinces', mine.length)}${cell('people', sum(os.map(o => o.people)))}${cell('work', occ('work'))}${cell('study', occ('study'))}` +
      `${cell('squad', occ('squad'))}${cell('idle', occ('idle'))}${cell('foodMin', days.length ? Math.min(...days) : '—')}` +
      `${cell('constructions', sum(os.map(o => o.construction.length)))}${cell('commands', cmds)}</tr>`);
  }
  const tribeTable = `<h3>племена своего ИИ</h3><table id="ai2-tribes">${head(['племя', 'провинций', 'люди', 'работают', 'учатся', 'отряды', 'без дела', 'еды на сут. (мин.)', 'строек', 'команд (в журнале)'])}${tribes.join('')}</table>`;

  // провинции племени — ссылки
  const provLinks = `<p id="ai2-provs">провинции племени ${tribe}: ${P.flatMap((q, k) => (q.owner === tribe ? [k] : []))
    .map(k => (k === i ? `<b>${k}</b>` : `<a href="${esc(link(s, k, tribe))}">${k}</a>`)).join(' ')}</p>`;

  // провинция: наблюдение своего ИИ
  const o = obsOf(s, p.owner, i);
  const stock = provinceStock(p);
  const prov0 = `<h3>провинция ${i} (наблюдение ai2)</h3>` +
    `<table id="ai2-occupation">${head(['люди', 'работают', 'учатся', 'отряды', 'без дела', 'рабов без дела', 'еды съедают в сут.', 'запас (сытость)', 'на сут.'])}<tr>` +
    `${cell('people', o.people)}${cell('work', o.occupation.work)}${cell('study', o.occupation.study)}${cell('squad', o.occupation.squad)}` +
    `${cell('idle', o.occupation.idle)}${cell('idleSlaves', o.idleSlaves)}${cell('eat', o.food.eatPerDay)}${cell('satiety', o.food.satiety)}` +
    `${cell('days', o.food.days ?? '—')}</tr></table>` +
    `<table id="ai2-stock">${head(['', ...RESOURCE_NAMES, 'склады: занято / вместимость'])}<tr><th>Stored</th>` +
    `${stock.map((n, r) => cell(RESOURCE_NAMES[r], n)).join('')}${cell('stores', `${o.stores.used} / ${o.stores.total}`)}</tr></table>`;
  const blds = `<table id="ai2-buildings">${head(['#', 'тип', 'цепочка', 'состояние', 'назначено', 'мест'])}` +
    o.buildings.map(b => `<tr data-b="${b.building}">${cell('index', b.building)}${cell('type', buildingName(b.type))}${cell('chain', b.chain)}` +
      `${cell('state', b.construction ? `стройка, осталось ${sum(b.needLeft)}` : b.educates !== null ? `учит ${casteName(b.educates)}` : 'готово')}` +
      `${cell('assigned', sum(b.assigned))}${cell('room', b.room)}</tr>`).join('') + '</table>';

  // журнал решений
  const rows = j.rows.filter(r => r.tribe === tribe).slice(-JOURNAL_SHOWN).reverse();
  const types = Object.entries(j.byType).map(([k, n]) => `${k} ${n}`).join(', ') || '—';
  const journal = `<h3>решения своего ИИ (племя ${tribe}, новые сверху)</h3>` +
    `<p id="ai2-counts">всего команд своих племён <b data-k="total">${j.total}</b>: исполнено <b data-k="executed">${j.executed}</b>, ` +
    `не исполнено <b data-k="rejected">${j.rejected}</b>; по видам: <span data-k="types">${esc(types)}</span></p>` +
    `<table id="ai2-journal">${head(['сутки', 'провинция', 'команда', 'подробно', 'итог'])}` +
    rows.map(r => `<tr data-type="${esc(r.cmd.type)}"${r.province === i ? ' class="here"' : ''}>${cell('day', formatDay(r.day))}` +
      `${cell('province', r.province ?? '—')}${cell('type', r.cmd.type)}${cell('text', commandText(r.cmd))}` +
      `${cell('ok', r.ok === null ? '…' : r.ok ? 'исполнено' : 'не исполнено')}</tr>`).join('') + '</table>';
  return top + tribeTable + provLinks + prov0 + blds + journal;
}

/** Камера кадра: адрес (v, x, y, panel) как у вида `province`; чего нет — ближний вид без боковой панели, в центре — последняя
 *  стройка племени в провинции (что ИИ сейчас строит), иначе его первая постройка (камера сохранения у провинций ИИ —
 *  где придётся). */
export function ai2Camera(s: Session, prov: number, o: ProvinceLabOpts = {}): ProvinceLabOpts {
  const p = s.state.save.game.realm.provinces.items[prov];
  const out: ProvinceLabOpts = { ...o, prov, v: o.v ?? VIEW_NEAR, panel: o.panel ?? 0 };
  if (!p || o.x !== undefined || o.y !== undefined || out.v !== VIEW_NEAR) return out;
  const mine = p.buildings.filter(b => b.tribe === p.owner && !b.unkB9);
  const b = mine.filter(x => x.underConstruction).at(-1) ?? mine[0];
  if (!b) return out;
  const c = cellCenter(b.x, b.y);
  return { ...out, x: Math.max(0, c.x - (WIN_FULL.w >> 1)), y: Math.max(0, c.y - (WIN_FULL.h >> 1)) };
}

type FrameInto = (el: HTMLElement, frame: () => Promise<{ f: Frame; status: string; screen: string }>) => Promise<void>;
const query = (): URLSearchParams => new URLSearchParams(globalThis.location?.search ?? '');

/** Вид `ai2`: кадр закрытой провинции своего ИИ слева, таблицы справа; адрес prov (и v, x, y — как у `province`), tribe. */
export function ai2View(frameInto: FrameInto): LabView {
  const busy = new WeakSet<HTMLElement>(), skipped = new WeakSet<HTMLElement>();
  const view: LabView = {
    id: 'ai2',
    title: 'свой ИИ: провинция в хозяйстве (ai=own)',
    open: openAi2,
    render(el, s) {
      const o = provinceLabOpts(query());
      if (!el.querySelector('#ai2-wrap'))
        el.innerHTML = '<div id="ai2-wrap" style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-start">' +
          '<div id="ai2-frame"></div><div id="ai2-tables"></div></div>';
      el.querySelector<HTMLElement>('#ai2-tables')!.innerHTML = ai2TablesHtml(s, o.prov);
      // кадр — не чаще, чем успевает считаться: пока прошлый не готов (первый грузит сотни файлов), новый не начинаем —
      // иначе при «пуске» каждый шаг лаборатории заново просит те же файлы (ERR_INSUFFICIENT_RESOURCES в браузере)
      if (busy.has(el)) { skipped.add(el); return; }
      busy.add(el);
      skipped.delete(el);
      const prov = ai2Province(s, o.prov);
      void frameInto(el.querySelector<HTMLElement>('#ai2-frame')!, async () => ({
        f: await provinceLabFrame(s.files, 'province', s.state, ai2Camera(s, prov, o)),
        status: `свой ИИ: провинция ${prov}; сутки ${s.state.save.game.realm.day}; такт ${s.state.tick}`, screen: 'ai2',
      })).finally(() => { busy.delete(el); if (skipped.has(el)) view.render(el, s); }); // пропущенный шаг — дорисовать
    },
  };
  return view;
}
