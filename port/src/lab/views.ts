// Виды лаборатории — реестр: следующие этапы добавляют свои (провинция, Realm, панель) строкой в VIEWS.
// Вид получает сессию (состояние, модули, журнал) и рисует в свой контейнер; вызывается после каждого шага.
// Каждый вид запускается отдельно: адрес ?view=<id>&state=…

import {
  allBuildingsByType, buildingName, buildingsByType, casteName, peopleByCaste, provinceSummary, RESOURCE_NAMES, summary, timerLocked,
  type GameEvent, type GameState,
} from '../core/index.ts';
import { provinceLabFrame, provinceLabOpts, ShellLabRun, stateLabFrame, type ProvinceLabView, type ShellLabView, type StateLabView } from '../app/lab-views.ts';
import { frameToRgba } from '../view/index.ts';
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

  // Числа как на Province Info эталона (src/core/query.ts ✅): «Stored» = постройки + груз людей; склады — только
  // Store1/2/3, Mstore; люди — живые; постройки — готовые. Сырые суммы — отдельными столбцами с пометкой «сырое».
  const ps = provs.map(provinceSummary);
  const provinces = table('provinces', ['#', 'карта', 'влад.', ...RESOURCE_NAMES.map(r => `${r} (Stored)`), 'в складах', 'вмест. складов',
    'постр. готовы', 'строятся', 'люди живые', 'призраки', 'сырое: Σ stock построек', 'сырое: груз людей', 'сырое: Σ capacity всех построек'],
  ps.map(p => [p.index, p.map, p.owner, ...p.stock, p.storage.used, p.storage.total, p.buildings, p.underConstruction,
    p.people, p.ghosts, p.raw.buildingStock.join('/'), p.raw.cargo.join('/'), p.raw.capacityAll]));

  // люди по кастам (живые, все племена списков провинции): строки — провинции с людьми, столбцы — касты
  const counts = provs.map(p => {
    const m = new Map<number, number>();
    p.men.forEach((_l, tribe) => { for (const [c, n] of peopleByCaste(p, tribe)) m.set(c, (m.get(c) ?? 0) + n); });
    return m;
  });
  const castes = [...new Set(counts.flatMap(m => [...m.keys()]))].sort((x, y) => x - y);
  const people = table('people', ['#', 'влад.', ...castes.map(casteName), 'всего живых', 'призраки'],
    counts.map((m, i) => ({ m, i })).filter(r => r.m.size > 0 || ps[r.i].ghosts > 0)
      .map(({ m, i }) => [i, provs[i].owner, ...castes.map(c => m.get(c) ?? 0), [...m.values()].reduce((x, y) => x + y, 0), ps[i].ghosts]));

  // здания: провинция → готовые по типам; строящиеся — отдельно
  const byType = (m: Map<number, number>) => [...m].map(([k, v]) => `${buildingName(k)}×${v}`).join(', ');
  const buildings = table('buildings', ['#', 'влад.', 'готовые (тип × число)', 'строятся (тип × число)'],
    provs.map((p, i) => {
      const done = buildingsByType(p);
      const all = allBuildingsByType(p);
      const wip = new Map([...all].map(([k, v]) => [k, v - (done.get(k) ?? 0)] as [number, number]).filter(([, v]) => v > 0));
      return [i, p.owner, byType(done), byType(wip)];
    }).filter(r => r[2] !== '' || r[3] !== ''));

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

/** Вид-кадр оболочки (этап 6): canvas 800×600, кадр — src/app/lab-views.ts (тот же код считает кадр в node). */
function shellFrameView(id: ShellLabView, title: string): LabView {
  const runs = new WeakMap<Session, Promise<ShellLabRun>>();
  return {
    id, title,
    render(el, s) {
      let canvas = el.querySelector<HTMLCanvasElement>('canvas#frame');
      if (!canvas) {
        el.innerHTML = '<canvas id="frame" width="800" height="600" style="image-rendering:pixelated"></canvas><p id="frame-status"></p>';
        canvas = el.querySelector<HTMLCanvasElement>('canvas#frame')!;
      }
      const c = canvas, st = el.querySelector('#frame-status')!;
      if (!runs.has(s)) runs.set(s, ShellLabRun.open(s.files, id));
      runs.get(s)!.then(run => {
        const f = run.frameAt(s.ticks, s.address.dt);
        const ctx = c.getContext('2d')!, img = ctx.createImageData(f.width, f.height);
        frameToRgba(f, img.data);
        ctx.putImageData(img, 0, 0);
        st.textContent = `экран: ${run.app.shell.screen}; такт ${s.ticks}`;
        c.dataset.screen = run.app.shell.screen;
      }).catch(e => { st.textContent = String(e instanceof Error ? e.message : e); st.className = 'err'; });
    },
  };
}

/** Вид-кадр по состоянию каталога (этап 6, кусок Б): Realm, «Save Game», «Load Game». Адрес `mode=run` — у Realm
 *  время пущено (кнопка Pause отжата), у Save — `mode=name` (окно имени). Кадр — stateLabFrame (тот же код в node). */
function stateFrameView(id: StateLabView, title: string): LabView {
  return {
    id, title,
    render(el, s) {
      let canvas = el.querySelector<HTMLCanvasElement>('canvas#frame');
      if (!canvas) {
        el.innerHTML = '<canvas id="frame" width="800" height="600" style="image-rendering:pixelated"></canvas><p id="frame-status"></p>';
        canvas = el.querySelector<HTMLCanvasElement>('canvas#frame')!;
      }
      const c = canvas, st = el.querySelector('#frame-status')!;
      const mode = new URLSearchParams(globalThis.location?.search ?? '').get('mode') ?? undefined;
      stateLabFrame(s.files, id, s.state, mode).then(f => {
        const ctx = c.getContext('2d')!, img = ctx.createImageData(f.width, f.height);
        frameToRgba(f, img.data);
        ctx.putImageData(img, 0, 0);
        st.textContent = `экран: ${id}; такт ${s.state.tick}`;
        c.dataset.screen = id;
      }).catch(e => { st.textContent = String(e instanceof Error ? e.message : e); st.className = 'err'; });
    },
  };
}

/** Вид-кадр провинции (этап 6, кусок В): адрес prov, v (0 ближний / 1 дальний), x, y (камера), panel, px, py (курсор) —
 *  src/app/lab-views.ts provinceLabOpts. Кадр — provinceLabFrame (тот же код в node). */
function provinceFrameView(id: ProvinceLabView, title: string): LabView {
  return {
    id, title,
    render(el, s) {
      let canvas = el.querySelector<HTMLCanvasElement>('canvas#frame');
      if (!canvas) {
        el.innerHTML = '<canvas id="frame" width="800" height="600" style="image-rendering:pixelated"></canvas><p id="frame-status"></p>';
        canvas = el.querySelector<HTMLCanvasElement>('canvas#frame')!;
      }
      const c = canvas, st = el.querySelector('#frame-status')!;
      const o = provinceLabOpts(new URLSearchParams(globalThis.location?.search ?? ''));
      provinceLabFrame(s.files, id, s.state, o).then(f => {
        const ctx = c.getContext('2d')!, img = ctx.createImageData(f.width, f.height);
        frameToRgba(f, img.data);
        ctx.putImageData(img, 0, 0);
        st.textContent = `экран: ${id}; провинция ${o.prov ?? 25}; такт ${s.state.tick}`;
        c.dataset.screen = id;
      }).catch(e => { st.textContent = String(e instanceof Error ? e.message : e); st.className = 'err'; });
    },
  };
}

/** Реестр видов. Новый вид — строка здесь (модуль вида импортирует только ядро). */
export const VIEWS: LabView[] = [
  tableView,
  shellFrameView('menu', 'стартовый экран'),
  shellFrameView('intro', 'заставка Prophecy'),
  stateFrameView('realm', 'Realm'),
  stateFrameView('save', 'экран сохранения'),
  stateFrameView('load', 'экран загрузки'),
  provinceFrameView('province', 'провинция'),
  provinceFrameView('panels', 'полосы провинции: дата, драгоценности, мана'),
];

export function findView(id: string): LabView | undefined { return VIEWS.find(v => v.id === id); }
