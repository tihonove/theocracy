// Виды лаборатории — реестр: следующие этапы добавляют свои (провинция, Realm, панель) строкой в VIEWS.
// Вид получает сессию (состояние, модули, журнал) и рисует в свой контейнер; вызывается после каждого шага.
// Каждый вид запускается отдельно: адрес ?view=<id>&state=…

import {
  buildingName, casteName, menOf, provinceSummary, RESOURCE_NAMES, summary, timerLocked,
  type GameEvent, type GameState,
} from '../core/index.ts';
import { ORIGIN_TITLE } from './catalog.ts';
import { moduleRows, type Session } from './session.ts';

export interface LabView {
  id: string;
  title: string;
  /** Подходит ли состояние (по умолчанию — любое). */
  accepts?(s: GameState): boolean;
  /** Нарисовать сессию в контейнер (вызывается заново после каждого шага). */
  render(el: HTMLElement, s: Session): void;
}

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const td = (x: string | number) => `<td>${typeof x === 'number' ? x : esc(x)}</td>`;
const th = (x: string) => `<th>${esc(x)}</th>`;
const table = (id: string, head: string[], rows: (string | number)[][]) =>
  `<table id="${id}"><tr>${head.map(th).join('')}</tr>${rows.map(r => `<tr>${r.map(td).join('')}</tr>`).join('')}</table>`;

export function formatEvent(e: GameEvent): string {
  const { type, ...rest } = e as GameEvent & Record<string, unknown>;
  const f = Object.entries(rest).map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : String(v)}`).join(' ');
  return f ? `${type} ${f}` : type;
}

/** Вид «состояние таблицами»: HTML (чистая функция — тестируется в node). */
export function stateTablesHtml(s: Session): string {
  const st = s.state, g = st.save.game, a = s.address;
  const sm = summary(st.save, a.tribe);
  const provs = g.realm.provinces.items;
  const screen = st.screen.kind === 'realm' ? 'Realm' : `провинция ${st.screen.province} (кадров ${st.screen.frames})`;
  const head = `<p id="summary">дата <b id="date">${sm.date}</b> (день ${sm.day}); казна ${sm.treasury}; мана ${sm.mana.join('/')}` +
    ` (племя ${a.tribe}); провинций ${provs.length}</p>
<p id="clock">такт <b id="tick">${st.tick}</b> (шаг ${a.dt} мкс); время Realm ${timerLocked(st.timer) ? 'заперто' : 'идёт'}` +
    ` (запираний ${st.timer.locks}, накоплено ${st.timer.elapsedUs} мкс); мс на сутки ${g.realm.msPerDay}; экран ${screen}; партия ${st.flow}</p>
<p id="state-info">состояние <b>${esc(s.entry.id)}${s.variant ? '@' + esc(s.variant) : ''}</b> — ${esc(ORIGIN_TITLE[s.entry.origin])}: ${esc(s.entry.description)}</p>`;

  const mods = table('modules', ['аспект', 'реализация', ''], moduleRows(s.modules).map(r => [r.aspect, r.impl, r.stub ? 'заглушка' : 'настоящий']));

  const tribes = table('tribes', ['племя', 'казна', 'мана Sun', 'Moon', 'Stars', 'Nature', 'Soul', 'провинций'],
    g.tribes.map((t, i) => [i, t.jewel, ...t.mana, provs.filter(p => p.owner === i).length]));

  const ps = provs.map(provinceSummary);
  const provinces = table('provinces', ['#', 'карта', 'влад.', ...RESOURCE_NAMES, 'вмест.', 'постр.', 'люди'],
    ps.map(p => [p.index, p.map, p.owner, ...p.stock, p.capacity, p.buildings, p.people]));

  // люди по кастам: строки — провинции с людьми, столбцы — касты, что встречаются
  const counts = provs.map(p => {
    const m = new Map<number, number>();
    for (const l of p.men) for (const x of menOf(l)) m.set(x.caste, (m.get(x.caste) ?? 0) + 1);
    return m;
  });
  const castes = [...new Set(counts.flatMap(m => [...m.keys()]))].sort((x, y) => x - y);
  const people = table('people', ['#', 'влад.', ...castes.map(casteName), 'всего'],
    counts.map((m, i) => ({ m, i })).filter(r => r.m.size > 0)
      .map(({ m, i }) => [i, provs[i].owner, ...castes.map(c => m.get(c) ?? 0), [...m.values()].reduce((x, y) => x + y, 0)]));

  // здания: провинция → тип × число
  const buildings = table('buildings', ['#', 'влад.', 'здания (тип × число; строятся)'],
    provs.map((p, i) => {
      const m = new Map<string, number>();
      for (const b of p.buildings) m.set(buildingName(b.type), (m.get(buildingName(b.type)) ?? 0) + 1);
      const building = p.buildings.filter(b => b.underConstruction).length;
      return [i, p.owner, [...m].map(([k, v]) => `${k}×${v}`).join(', ') + (building ? `; строятся ${building}` : '')];
    }).filter(r => r[2] !== ''));

  const last = s.last.length ? s.last.map(formatEvent).join('; ') : '—';
  const log = s.log.slice(-40).reverse().map(r => `<li>такт ${r.tick}: ${esc(r.events.map(formatEvent).join('; '))}</li>`).join('');
  return `${head}
<h2>модули</h2>${mods}
<h2>племена</h2>${tribes}
<h2>провинции и склады</h2>${provinces}
<h2>люди по кастам</h2>${people}
<h2>здания</h2>${buildings}
<h2>события</h2><p id="events-last">такт ${st.tick}: ${esc(last)}</p><ul id="events">${log}</ul>`;
}

export const tableView: LabView = {
  id: 'table',
  title: 'состояние таблицами',
  render(el, s) { el.innerHTML = stateTablesHtml(s); },
};

/** Реестр видов. Новый вид — строка здесь (модуль вида импортирует только ядро). */
export const VIEWS: LabView[] = [tableView];

export function findView(id: string): LabView | undefined { return VIEWS.find(v => v.id === id); }
