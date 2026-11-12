// Вид лаборатории `economy` (этап 7, критерии 4 и 8): «провинция в работе» — кадр провинции (вид этапа 6) и рядом
// таблицы экономики (здания, склад, обучение, население, наместник, события), пересчитываемые после каждого шага, и
// действия — команды ядра (assignWorkers, build, demolish, educate, buyGovernor, governor, jobSlider, enterProvince…),
// которые уходят через сессию лаборатории (Session.send → адрес `cmd=` → такт), так что сценарий воспроизводим ссылкой.
// Числа — только через адаптер app/economy-values.ts (функции модуля экономики). Слой app: вид этапа 6 не знает правил.

import { BUILDING_TYPES, PROVINCE_FRAME_US, timerLocked, type Command, type GameEvent, type GameState, type Province } from '../core/index.ts';
import { C, learnTimeOf, MSG, sizeOf, specOf } from '../economy/index.ts';
import type { Frame } from '../view/index.ts';
import type { Session } from '../lab/session.ts';
import type { LabView } from '../lab/views.ts';
import {
  buildingRows, casteLabel, governorTable, peopleTable, provinceOfQuery, schoolRows, storeTable, typeLabel, JOB_NAMES, type EconQuery,
} from './economy-values.ts';
import { provinceLabFrame, provinceLabOpts } from './lab-views.ts';
import { PROPHECY_START_PROVINCE } from './shell.ts';

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const cell = (k: string, v: string | number | null) => `<td data-k="${k}">${v === null ? '' : typeof v === 'number' ? v : esc(v)}</td>`;
const head = (xs: string[]) => `<tr>${xs.map(x => `<th>${esc(x)}</th>`).join('')}</tr>`;

/** Провинция вида: адрес `prov`; иначе открытая; иначе первая провинция игрока; иначе 25 (Ok заставки). */
export function economyProvince(s: Session, prov?: number): number {
  if (prov !== undefined) return prov;
  const st = s.state;
  if (st.screen.kind === 'province') return st.screen.province;
  const i = st.save.game.realm.provinces.items.findIndex(p => p.owner === st.save.game.playerTribe);
  return i >= 0 ? i : PROPHECY_START_PROVINCE;
}

export const economyQuery = (s: Session, prov?: number): EconQuery => ({ state: s.state, province: economyProvince(s, prov), params: s.params });

/** События экономики в журнале лаборатории. */
export const ECON_EVENTS: ReadonlySet<string> = new Set(['economyMessage', 'born', 'educated', 'starved', 'provinceLost', 'unhandled', 'warning']);
const MSG_NAME = new Map<number, string>(Object.entries(MSG).map(([k, v]) => [v, k]));
export function econEventText(e: GameEvent): string {
  const { type, ...rest } = e as GameEvent & Record<string, unknown>;
  const extra = type === 'economyMessage' ? ` (${MSG_NAME.get(rest.code as number) ?? '?'})` : '';
  return `${type}${extra} ${Object.entries(rest).map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : String(v)}`).join(' ')}`;
}

/** Подпись о времени: что сейчас считает экономика (честно — что в открытой провинции выработки нет). */
export function timeCaption(st: GameState): string {
  if (st.screen.kind === 'province')
    return `Открыта провинция ${st.screen.province} (кадров ${st.screen.frames}): время Realm заперто — выработки, стройки, ` +
      'обучения, еды и рождений нет; при входе провинция догнала время (Emulate за сегодня). В кадре ходят только ' +
      'носильщики и работники (место, груз) 📖 economy/frame.ts. Сутки — после выхода в Realm.';
  return `Realm: время ${timerLocked(st.timer) ? 'заперто (пауза)' : 'идёт'}. После каждых суток — проход провинций ` +
    '(FUN_081faba0): выработка, стройка, обучение, еда, лечение, рождение, наместник 📖 economy/pass.ts. Провинция закрыта — люди не ходят.';
}

/** Таблицы вида (чистая функция — тестируется в node). */
export function economyTablesHtml(s: Session, prov?: number): string {
  const q = economyQuery(s, prov), p = provinceOfQuery(q), st = s.state;
  if (!p) return `<p id="econ-error" class="err">нет провинции ${q.province}</p>`;
  const impl = s.modules.economy.impl;
  const g = st.save.game;
  const top = `<p id="econ-head">провинция <b id="econ-prov">${q.province}</b> (владелец ${p.owner}, игрок ${g.playerTribe}); ` +
    `экономика: <b id="econ-impl">${esc(impl)}</b>${impl === 'stub' ? ' — заглушка: числа считаются, но время ничего не меняет' : ''}; ` +
    `такт <b id="econ-tick">${st.tick}</b></p><p id="econ-time">${esc(timeCaption(st))}</p>`;

  const rows = buildingRows(q).map(r => `<tr data-b="${r.index}">${cell('index', r.index)}${cell('type', r.type)}${cell('state', r.state)}` +
    `${cell('slaves', r.slaves)}<td><button data-act="workers" data-building="${r.index}" data-caste="${C.Slave}" data-delta="1">+</button>` +
    `<button data-act="workers" data-building="${r.index}" data-caste="${C.Slave}" data-delta="-1">−</button></td>` +
    `${cell('masterCaste', r.masterCaste)}${cell('masters', r.masters)}<td>${r.masters === '' ? '' :
      `<button data-act="workers" data-building="${r.index}" data-caste="${masterOf(p, r.index)}" data-delta="1">+</button>` +
      `<button data-act="workers" data-building="${r.index}" data-caste="${masterOf(p, r.index)}" data-delta="-1">−</button>`}</td>` +
    `${cell('room', r.room)}${cell('monthly', r.monthly)}${cell('inStores', r.inStores)}${cell('stock', r.stock)}${cell('need', r.need)}` +
    `${cell('percent', r.percent)}${cell('finishIn', r.finishIn)}${cell('deposit', r.deposit)}` +
    `<td>${r.state === 'снесено' ? '' : `<button data-act="demolish" data-building="${r.index}">снести</button>`}</td></tr>`).join('');
  const buildings = `<h3>здания</h3><table id="econ-buildings">${head(['#', 'тип', 'состояние', 'рабы n(m)', '', 'мастер', 'мастера n(m)', '',
    'мест', 'Monthly Production', 'In province stores', 'Locally stored', 'Need', 'готово %', 'Finish in', 'месторождение', ''])}${rows}</table>`;

  const sto = storeTable(q)!;
  const res = ['corn', 'meat', 'wood', 'stone', 'gold', 'jade', 'jewel'];
  const store = `<h3>склад</h3><table id="econ-store">${head(['', ...res])}` +
    `<tr data-row="stored"><th>Stored</th>${sto.stored.map((n, r) => cell(res[r], n)).join('')}</tr>` +
    `<tr data-row="inStores"><th>в складах</th>${sto.inStores.map((n, r) => cell(res[r], n)).join('')}</tr></table>` +
    `<p id="econ-capacity">Storage capacity: <b data-k="used">${sto.used}</b> / <b data-k="total">${sto.total}</b></p>` +
    `<table id="econ-stores">${head(['#', 'склад', 'запас', 'занято', 'вместимость'])}${sto.stores.map(x =>
      `<tr data-b="${x.index}">${cell('index', x.index)}${cell('type', x.type)}${cell('stock', x.stock)}${cell('used', x.used)}${cell('capacity', x.capacity)}</tr>`).join('')}</table>`;

  const school = `<h3>обучение</h3><table id="econ-school">${head(['#', 'школа', 'учит', 'ученики n(m)', 'Days left', 'уровень %', 'срок, сут.', 'счётчик'])}` +
    schoolRows(q).map(r => `<tr data-b="${r.index}">${cell('index', r.index)}${cell('type', r.type)}${cell('caste', r.caste)}${cell('students', r.students)}` +
      `${cell('daysLeft', r.daysLeft)}${cell('level', r.level)}${cell('term', r.term)}${cell('count', r.count)}</tr>`).join('') + '</table>';

  const pt = peopleTable(q)!;
  const people = `<h3>население</h3><table id="econ-people">${head(['живых', 'взрослых', 'Births per year', 'накопитель', 'на рождение', 'голодных', 'раненых', 'сытость (ср.)', 'призраков', 'пустых суток', 'больница'])}` +
    `<tr>${cell('alive', pt.alive)}${cell('adults', pt.adults)}${cell('birthsPerYear', pt.birthsPerYear)}${cell('birthAcc', pt.birthAcc)}${cell('birthUnit', pt.birthUnit)}` +
    `${cell('hungry', pt.hungry)}${cell('wounded', pt.wounded)}${cell('avgFood', pt.avgFood)}${cell('ghosts', pt.ghosts)}${cell('emptyDays', pt.emptyDays)}${cell('hospital', pt.hospital)}</tr></table>` +
    `<table id="econ-castes">${head(pt.byCaste.map(([c]) => c))}<tr>${pt.byCaste.map(([c, n]) => cell(c, n)).join('')}</tr></table>`;

  const gv = governorTable(q)!;
  const governor = `<h3>наместник</h3><p id="econ-governor">наместник: <b data-k="has">${gv.has ? 'есть' : 'нет'}</b>, ` +
    `<b data-k="on">${gv.on ? 'включён' : 'выключен'}</b>; квоты обучения: ${esc(gv.quotas.map(([c, n]) => `${c} ${n}`).join(', ') || '—')}</p>` +
    `<table id="econ-jobs">${head(['работа', 'вес (сотые %)', 'включена', 'замок', 'рабов (цель)', 'мастеров (цель)', 'ползунок'])}` +
    gv.jobs.map(j => `<tr data-job="${j.type}">${cell('name', j.name)}${cell('value', j.value)}${cell('enabled', j.enabled)}${cell('locked', j.locked ? 'да' : '')}` +
      `${cell('slaves', j.slaves)}${cell('masters', j.masters)}<td><input type="number" min="0" max="10000" step="500" value="${j.value}" data-job-input="${j.type}">` + // число: шаг ползунка в лаборатории (своё) и предел веса cJobHandler::SetJob
      `<button data-act="jobSlider" data-job="${j.type}">задать</button></td></tr>`).join('') + '</table>';

  const ev = s.log.flatMap(r => r.events.filter(e => ECON_EVENTS.has(e.type) && provinceMatch(e, q.province)).map(e => ({ tick: r.tick, e })));
  const events = `<h3>события экономики</h3><ul id="econ-events">${ev.slice(-EVENTS_SHOWN).reverse()
    .map(x => `<li>такт ${x.tick}: ${esc(econEventText(x.e))}</li>`).join('')}</ul>`;
  return `${top}${buildings}${store}${school}${people}${governor}${events}`;
}
const EVENTS_SHOWN = 40; // число: строк журнала событий в виде (своё)
const provinceMatch = (e: GameEvent, prov: number): boolean => {
  const x = (e as unknown as { province?: number }).province;
  return x === undefined || x === prov;
};
function masterOf(p: Province, index: number): number {
  const b = p.buildings.find(x => x.index === index)!;
  return specOf(b.type).prod?.master ?? C.none;
}

// ---------------------------------------------------------------- действия: элементы управления → команда ядра

/** Типы, которые можно поставить (есть размер и цена — sizeOf). */
export const BUILDABLE: readonly number[] = BUILDING_TYPES.map((_, t) => t).filter(t => sizeOf(t) !== null);

/** Касты, которым учит здание (learnTime ≠ 0). */
export function castesTaught(type: number, s: Session): number[] {
  const learn = specOf(type).learn ?? {};
  return Object.keys(learn).map(Number).filter(c => learnTimeOf(type, c, s.params, 1) !== 0);
}

/** Форма действий (HTML). */
export function economyControlsHtml(s: Session, prov?: number): string {
  const q = economyQuery(s, prov), p = provinceOfQuery(q);
  if (!p) return '';
  const opt = (v: number, t: string) => `<option value="${v}">${esc(t)}</option>`;
  const blds = p.buildings.map(b => opt(b.index, `${b.index} ${typeLabel(b.type)}`)).join('');
  const schools = p.buildings.filter(b => b.school).map(b => opt(b.index, `${b.index} ${typeLabel(b.type)}`)).join('');
  const castes = [...new Set(p.buildings.flatMap(b => castesTaught(b.type, s)))].sort((a, b) => a - b);
  const workers = [C.Slave, C.Farmer, C.Woodc, C.Miner, C.Kezmuves, C.Builder];
  const inProv = s.state.screen.kind === 'province';
  return `<div id="econ-controls">
<form data-act="assign">назначить: здание <select name="building">${blds}</select> каста <select name="caste">${workers.map(c => opt(c, casteLabel(c))).join('')}</select>
 сколько <input name="count" type="number" min="0" value="8" size="3"> <button>assignWorkers</button></form>
<form data-act="build">построить: <select name="type">${BUILDABLE.map(t => opt(t, typeLabel(t))).join('')}</select> x <input name="x" type="number" value="60" size="3"> y <input name="y" type="number" value="44" size="3"> <button>build</button></form>
<form data-act="demolish">снести: <select name="building">${blds}</select> <button>demolish</button></form>
<form data-act="educate">учить: школа <select name="building">${schools}</select> каста <select name="caste">${castes.map(c => opt(c, casteLabel(c))).join('')}</select>
 сколько (пирамиды) <input name="count" type="number" min="0" value="1" size="3"> <button>educate</button></form>
<p><button data-act="buyGovernor">купить наместника</button> <button data-act="governorOn">включить наместника</button> <button data-act="governorOff">выключить</button>
 · время: <button data-act="resume">пуск Realm</button> <button data-act="pause">пауза Realm</button>
 · ${inProv ? '<button data-act="leave">выйти в Realm</button>' : `<button data-act="enter">войти в провинцию ${q.province} (кадры)</button>`}</p>
<p id="econ-action-status"></p></div>`;
}

/** Команда по действию вида: act — data-act кнопки/формы, f — поля (data-* и input). null — нечего слать. */
export function actionCommand(s: Session, act: string, f: Record<string, string>, prov?: number): Command | null {
  const q = economyQuery(s, prov), p = provinceOfQuery(q);
  if (!p) return null;
  const n = (k: string): number => Math.trunc(Number(f[k] ?? 0));
  const base = { tribe: p.owner, province: q.province };
  switch (act) {
    case 'workers': {
      const b = p.buildings.find(x => x.index === n('building'));
      if (!b) return null;
      return { type: 'assignWorkers', ...base, building: b.index, caste: n('caste'), count: Math.max(0, b.assignedMen[n('caste')] + n('delta')) };
    }
    case 'assign': return { type: 'assignWorkers', ...base, building: n('building'), caste: n('caste'), count: Math.max(0, n('count')) };
    case 'build': return { type: 'build', ...base, building: n('type'), x: n('x'), y: n('y') };
    case 'demolish': return { type: 'demolish', ...base, building: n('building') };
    case 'educate': return { type: 'educate', ...base, building: n('building'), caste: n('caste'), count: n('count') };
    case 'buyGovernor': {
      const palace = p.buildings.find(b => BUILDING_TYPES[b.type] === 'Bossbld');
      return palace ? { type: 'buyGovernor', ...base, building: palace.index } : null;
    }
    case 'governorOn': return { type: 'governor', ...base, on: true };
    case 'governorOff': return { type: 'governor', ...base, on: false };
    case 'jobSlider': return { type: 'jobSlider', ...base, job: n('job'), value: n('value') };
    case 'resume': return { type: 'resume' };
    case 'pause': return { type: 'pause' };
    case 'enter': return { type: 'enterProvince', province: q.province };
    case 'leave': return { type: 'leaveProvince' };
  }
  return null;
}

/** Исполнить действие: команда → Session.send (адрес `cmd=`) → один такт лаборатории. Вернёт команду и события такта. */
export async function runAction(s: Session, act: string, f: Record<string, string>, prov?: number): Promise<{ cmd: Command | null; events: GameEvent[] }> {
  const cmd = actionCommand(s, act, f, prov);
  if (!cmd) return { cmd, events: [] };
  await s.send(cmd);
  return { cmd, events: s.step() };
}

/** Имена работ для подписи (cJob). */
export { JOB_NAMES };

// ---------------------------------------------------------------- вид лаборатории

type FrameInto = (el: HTMLElement, frame: () => Promise<{ f: Frame; status: string; screen: string }>) => Promise<void>;
const query = (): URLSearchParams => new URLSearchParams(globalThis.location?.search ?? '');

/** Поля действия из DOM: data-* кнопки, поля формы, у ползунка — соседнее поле. */
function fieldsOf(t: HTMLElement): { act: string; f: Record<string, string> } | null {
  const form = t.closest('form[data-act]') as HTMLFormElement | null;
  const btn = t.closest('[data-act]') as HTMLElement | null;
  const host = form ?? btn;
  if (!host) return null;
  const f: Record<string, string> = Object.fromEntries(Object.entries(host.dataset).map(([k, v]) => [k, v ?? '']));
  if (form) for (const x of Array.from(form.querySelectorAll<HTMLInputElement>('[name]'))) f[x.name] = x.value;
  if (host.dataset.act === 'jobSlider') f.value = host.parentElement?.querySelector<HTMLInputElement>('[data-job-input]')?.value ?? '0';
  return { act: host.dataset.act!, f };
}

/** Вид `economy`: кадр провинции слева, действия и таблицы справа. Адрес: prov, v, x, y, panel, px, py — как у `province`. */
export function economyView(frameInto: FrameInto): LabView {
  const bound = new WeakSet<HTMLElement>();
  const controls = new WeakMap<HTMLElement, string>();
  const view: LabView = {
    id: 'economy',
    title: 'экономика: провинция в работе',
    render(el, s) {
      const o = provinceLabOpts(query());
      if (!bound.has(el)) {
        bound.add(el);
        el.innerHTML = '<div id="econ-wrap" style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-start">' +
          '<div id="econ-frame"></div><div id="econ-side"><div id="econ-ctl"></div><div id="econ-tables"></div></div></div>';
        const act = async (ev: Event) => {
          const x = fieldsOf(ev.target as HTMLElement);
          if (!x) return;
          ev.preventDefault();
          const st = el.querySelector('#econ-action-status');
          try {
            const r = await runAction(s, x.act, x.f, o.prov);
            const bad = r.events.filter(e => e.type === 'unhandled');
            if (st) st.textContent = r.cmd ? `${r.cmd.type}: ${bad.length ? econEventText(bad[0]) : 'исполнено'}` : 'нечего слать';
          } catch (e) { if (st) st.textContent = String(e instanceof Error ? e.message : e); }
          el.dispatchEvent(new CustomEvent('lab:changed', { bubbles: true }));
          view.render(el, s);
        };
        el.addEventListener('submit', ev => void act(ev));
        el.addEventListener('click', ev => { if ((ev.target as HTMLElement).closest('form')) return; void act(ev); });
      }
      // формы — заново только при изменении (иначе при «пуске» выбор в списках сбрасывался бы каждый кадр)
      const ctl = el.querySelector<HTMLElement>('#econ-ctl')!, html = economyControlsHtml(s, o.prov);
      if (controls.get(ctl) !== html) { controls.set(ctl, html); ctl.innerHTML = html; }
      el.querySelector<HTMLElement>('#econ-tables')!.innerHTML = economyTablesHtml(s, o.prov);
      const prov = economyProvince(s, o.prov);
      void frameInto(el.querySelector<HTMLElement>('#econ-frame')!, async () => ({
        f: await provinceLabFrame(s.files, 'province', s.state, { ...o, prov }),
        status: `провинция ${prov}; такт ${s.state.tick} (шаг ${s.address.dt} мкс${s.address.dt === PROVINCE_FRAME_US ? ' — кадр провинции' : ''})`,
        screen: 'economy',
      }));
    },
  };
  return view;
}
