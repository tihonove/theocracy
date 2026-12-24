// Виды лаборатории — реестр: следующие этапы добавляют свои (провинция, Realm, панель) строкой в VIEWS.
// Вид получает сессию (состояние, модули, журнал) и рисует в свой контейнер; вызывается после каждого шага.
// Каждый вид запускается отдельно: адрес ?view=<id>&state=…

import {
  allBuildingsByType, buildingName, buildingsByType, casteName, peopleByCaste, provinceSummary, RESOURCE_NAMES, summary, timerLocked,
  type GameEvent, type GameState,
} from '../core/index.ts';
import { provinceLabFrame, provinceLabOpts, ShellLabRun, stateLabFrame, type ProvinceLabView, type ShellLabView, type StateLabView } from '../app/lab-views.ts';
import { frameToRgba, type Frame } from '../view/index.ts';
import { panelLabFrame, panelLabOpts, type PanelLabView } from '../app/panel-lab.ts';
import { realmPanelLabFrame, realmPanelLabOpts, type RealmPanelLabView } from '../app/panels/realm-lab.ts';
import { unitOrderCheck } from '../app/panels/realm-orders.ts';
import { panelValuesFor } from '../app/economy-panels.ts';
import { windowLabFrame, windowLabOpts, type WindowLabView } from '../app/panels/windows-lab.ts';
import { economyView } from '../app/economy-lab.ts';
import { battleStatView, combatView } from '../app/combat-lab.ts';
import { realmUnitsView } from '../app/realm-lab.ts';
import { magicPyramidView, magicView } from '../app/magic-lab.ts';
import { aiView } from '../app/ai-lab.ts';
import { missionViews } from '../app/missions/lab.ts';
import { playView } from '../app/playthrough-lab.ts';
import { soundView } from '../app/sound-lab.ts';
import { musicView } from '../app/music-lab.ts';
import { labMusicOut } from '../app/music-page.ts';
import { GAME_FILES_MODE } from './boot.ts';
import { armouryView } from '../app/armoury-lab.ts';
import { foodView } from '../app/food-lab.ts';
import { dragonView } from '../app/dragon-lab.ts';
import { puntView } from '../app/punt-lab.ts';
import { lightningView } from '../app/lightning-lab.ts';
import { battleExactView } from '../app/battle-exact-lab.ts';
import { magicExactView } from '../app/magic-exact-lab.ts';
import { slideView } from '../app/side-slide-lab.ts';
import { farOrdersView } from '../app/far-orders-lab.ts';
import { msgBarView } from '../app/msgbar-lab.ts';
import { infoHelpView } from '../app/info-help-lab.ts';
import { realmHelpView } from '../app/realm-help-lab.ts';
import { realmVisionView } from '../app/realm-vision-lab.ts';
import { realmEventsView } from '../app/realm-events-lab.ts';
import { teamLabView } from '../app/teamhandler-lab.ts';
import { tentView } from '../app/tent-lab.ts';
import { hoverView } from '../app/hover-lab.ts';
import { charPanelView } from '../app/charpanel-lab.ts';
import { helpLabView } from '../app/help-lab.ts';
import { menuButtonsLabView } from '../app/menu-buttons-lab.ts';
import { tutorialLabView } from '../app/tutorial-lab.ts';
import { ORIGIN_TITLE } from './catalog.ts';
import { animViews } from './anim-lab.ts';
import { moduleRows, type Session } from './session.ts';

export interface LabView {
  id: string;
  title: string;
  /** Подходит ли состояние (по умолчанию — любое). */
  accepts?(s: GameState): boolean;
  /** Нарисовать сессию в контейнер (вызывается заново после каждого шага). */
  render(el: HTMLElement, s: Session): void;
  /** До первого такта сессии (openSession `before`): поставить наблюдателей шага (этап 26 — сверка с записью эталона). */
  open?(s: Session): Promise<void> | void;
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
  const log = s.log.slice(-40).reverse() // число: строк журнала на странице
    .map(r => `<li>такт ${r.tick}: ${esc(r.events.map(formatEvent).join('; '))}</li>`).join('');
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

/** Кадр вида в контейнер: canvas#frame 800×600 (создаётся при первом вызове) и строка состояния #frame-status. Кадр
 *  считает `frame` (тот же код, что в node); ошибка — в строку состояния. Вызывается после каждого шага лаборатории. */
export function renderFrameInto(el: HTMLElement, frame: () => Promise<{ f: Frame; status: string; screen: string }>): Promise<void> {
  let canvas = el.querySelector<HTMLCanvasElement>('canvas#frame');
  if (!canvas) {
    el.innerHTML = '<canvas id="frame" width="800" height="600" style="image-rendering:pixelated"></canvas><p id="frame-status"></p>';
    canvas = el.querySelector<HTMLCanvasElement>('canvas#frame')!;
  }
  const c = canvas, st = el.querySelector('#frame-status')!;
  return frame().then(({ f, status, screen }) => {
    if (c.width !== f.width || c.height !== f.height) { c.width = f.width; c.height = f.height; } // этап 84: широкий кадр веб-режима (вид hover, fw)
    const ctx = c.getContext('2d')!, img = ctx.createImageData(f.width, f.height);
    frameToRgba(f, img.data);
    ctx.putImageData(img, 0, 0);
    st.textContent = status;
    c.dataset.screen = screen;
  }).catch(e => { st.textContent = String(e instanceof Error ? e.message : e); st.className = 'err'; });
}

const query = (): URLSearchParams => new URLSearchParams(globalThis.location?.search ?? '');

/** Вид-кадр оболочки (этап 6): кадр — src/app/lab-views.ts (тот же код считает кадр в node). */
function shellFrameView(id: ShellLabView, title: string): LabView {
  const runs = new WeakMap<Session, Promise<ShellLabRun>>();
  return {
    id, title,
    render(el, s) {
      if (!runs.has(s)) runs.set(s, ShellLabRun.open(s.files, id));
      void renderFrameInto(el, async () => {
        const run = await runs.get(s)!;
        return { f: run.frameAt(s.ticks, s.address.dt), status: `экран: ${run.app.shell.screen}; такт ${s.ticks}`, screen: run.app.shell.screen };
      });
    },
  };
}

/** Вид-кадр по состоянию каталога (этап 6, кусок Б): Realm, «Save Game», «Load Game». Адрес `mode=run` — у Realm
 *  время пущено (кнопка Pause отжата), у Save — `mode=name` (окно имени). Кадр — stateLabFrame (тот же код в node). */
function stateFrameView(id: StateLabView, title: string): LabView {
  return {
    id, title,
    render(el, s) {
      const mode = query().get('mode') ?? undefined;
      void renderFrameInto(el, async () => ({ f: await stateLabFrame(s.files, id, s.state, mode), status: `экран: ${id}; такт ${s.state.tick}`, screen: id }));
    },
  };
}

/** Вид-кадр провинции (этап 6, кусок В): адрес prov, v (0 ближний / 1 дальний), x, y (камера), panel, px, py (курсор) —
 *  src/app/lab-views.ts provinceLabOpts. Кадр — provinceLabFrame (тот же код в node). */
function provinceFrameView(id: ProvinceLabView, title: string): LabView {
  return {
    id, title,
    render(el, s) {
      const o = provinceLabOpts(query());
      void renderFrameInto(el, async () => ({
        f: await provinceLabFrame(s.files, id, s.state, o), status: `экран: ${id}; провинция ${o.prov ?? 25}; такт ${s.state.tick}`, screen: id, // число: 25 — провинция строки статуса по умолчанию
      }));
    },
  };
}

/** Вид панели провинции (этап 14): адрес — как у вида провинции + bld, men, page (src/app/panel-lab.ts). */
function panelFrameView(id: PanelLabView, title: string): LabView {
  return {
    id, title,
    render(el, s) {
      const q = query(), o = { ...panelLabOpts(q, provinceLabOpts(q)), values: panelValuesFor(s.modules, s.params) };
      void renderFrameInto(el, async () => ({ f: await panelLabFrame(s.files, id, s.state, o), status: `экран: ${id}; провинция ${o.prov ?? 25}; такт ${s.state.tick}`, screen: id })); // число: 25 — провинция строки статуса по умолчанию
    },
  };
}

/** Вид окна Realm (этап 14, кусок Б): адрес prov, sel, dialog, jewels, mode, open, limit, px, py (src/app/panels/realm-lab.ts). */
function realmPanelView(id: RealmPanelLabView, title: string): LabView {
  return {
    id, title,
    render(el, s) {
      const o = { ...realmPanelLabOpts(query()), values: panelValuesFor(s.modules, s.params), canOrder: unitOrderCheck(s.state, s.modules, s.params) }; // canOrder — этап 16
      void renderFrameInto(el, async () => ({ f: await realmPanelLabFrame(s.files, id, s.state, o), status: `экран: ${id}; такт ${s.state.tick}`, screen: id }));
    },
  };
}

/** Вид окна (этап 14, кусок В): адрес prov, confirm, off, text, pos, first, ins, pulse, sel, mouse, px, py (src/app/panels/windows-lab.ts). */
function windowView(id: WindowLabView, title: string): LabView {
  return {
    id, title,
    render(el, s) {
      const o = windowLabOpts(query());
      void renderFrameInto(el, async () => ({ f: await windowLabFrame(s.files, id, s.state, o), status: `экран: ${id}; такт ${s.state.tick}`, screen: id }));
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
  provinceFrameView('minimap', 'карта провинции (вид 2, «мини-карта»)'),
  provinceFrameView('panels', 'полосы провинции: дата, драгоценности, мана'),
  panelFrameView('panel-side', 'боковая панель провинции (пустая)'),
  panelFrameView('panel-build', 'панель построек 3×7 (page=1 — пирамиды)'),
  panelFrameView('panel-bld', 'панель выделенной постройки (bld=…)'),
  panelFrameView('panel-men', 'панель выделенных людей (men=…)'),
  panelFrameView('panel-man', 'панель одного человека cVOSelectedMan (men=…)'),
  panelFrameView('panel-info', 'Province Info'),
  panelFrameView('panel-bldsel', 'выбор касты ставящейся постройки cVOBuildingSelection (place=тип: 19 School1, 23 School2, 9 Barrack1, 31 Barracka2) — этап 31, Г2'),
  realmPanelView('realm-settings', 'Realm: Game Settings'),
  realmPanelView('realm-storage', 'Realm: Storage Limit (mode=1 — выбор провинции)'),
  realmPanelView('realm-diplomacy', 'Realm: Diplomacy (sel=…, dialog=…)'),
  realmPanelView('realm-trade', 'Realm: Transportation Panel (unit=…, dest=…)'),
  realmPanelView('realm-info', 'Realm: Info — выбор провинции (open=1 — Province Info, limit=1)'),
  realmPanelView('realm-unitreq', 'Realm: список отрядов в точке cUnitReq (prov=…, scroll=…) — этап 16'),
  realmPanelView('realm-unitcmd', 'Realm: Caravan Command Panel cUnitCMDReq (unit=…, dest=…) — этап 16'),
  realmPanelView('realm-letter', 'Realm: письмо державы о войне cDipTextBox (sel=держава, before=2…5) — этап 90'),
  windowView('win-exit-realm', 'окно выхода Realm (cVOExit)'),
  windowView('win-exit-prov', 'окно выхода провинции (cVOProvExit; confirm=escape|emulate, off=1; confirm=demote|demote2 — окно «понизить» этапа 16)'),
  windowView('win-exit-menu', 'окно выхода главного меню (cConfirmVO)'),
  windowView('win-editrow', 'окно имени сохранения: строка cVOEditRow (text, pos, first, ins=0, pulse)'),
  windowView('win-cursor', 'курсор провинции по ситуации (sel=…, px, py, mouse=2)'),
  economyView(renderFrameInto), // этап 7: src/app/economy-lab.ts
  combatView(renderFrameInto), battleStatView(renderFrameInto), // этап 8: src/app/combat-lab.ts
  realmUnitsView, // этап 10: src/app/realm-lab.ts
  magicView(renderFrameInto), magicPyramidView(renderFrameInto), // этап 9: src/app/magic-lab.ts
  aiView(renderFrameInto), // этап 11: src/app/ai-lab.ts
  ...missionViews(renderFrameInto), // этап 12: src/app/missions/lab.ts
  playView(renderFrameInto), // этап 13: src/app/playthrough-lab.ts (полная игра)
  soundView(), // этап 21: src/app/sound-lab.ts (звук: события такта, журнал звуков, каналы)
  musicView(() => labMusicOut(GAME_FILES_MODE, (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/')), // этап 22: src/app/music-lab.ts (музыка: режим cCDPlayer, журнал CD)
  armouryView(renderFrameInto), // этап 23: src/app/armoury-lab.ts (оружейная в цикле, Wonderbow)
  foodView(renderFrameInto), // этап 24, кусок А: src/app/food-lab.ts (окно еды Province Info отдельно)
  dragonView(renderFrameInto), // этап 23: src/app/dragon-lab.ts (дракон М6)
  puntView(renderFrameInto), // этап 23: src/app/punt-lab.ts (лодка испанцев у берега)
  lightningView(renderFrameInto), // этап 23: src/app/lightning-lab.ts (молния Spears of Lightning в бою)
  battleExactView(renderFrameInto), // этап 26: src/app/battle-exact-lab.ts (бой против записи эталона кадр в кадр)
  magicExactView(renderFrameInto), // этап 27: src/app/magic-exact-lab.ts (заклинание против записи эталона кадр в кадр)
  slideView(renderFrameInto), // этап 24: src/app/side-slide-lab.ts (выезд боковой панели)
  farOrdersView(renderFrameInto), // этап 24, кусок Е: src/app/far-orders-lab.ts (выделение и приказ в дальнем виде)
  msgBarView(renderFrameInto, provinceLabOpts), // этап 24, кусок Б: src/app/msgbar-lab.ts (полоса сообщений: предупреждения cWarningMsg)
  infoHelpView(renderFrameInto), // этап 31, кусок Б: src/app/info-help-lab.ts (полоса подсказок Province Info)
  realmHelpView(renderFrameInto), // этап 40, кусок Б: src/app/realm-help-lab.ts (подсветка под курсором и полоса Realm)
  realmVisionView(renderFrameInto), // этап 94: src/app/realm-vision-lab.ts (провинции, открытые игроку)
  realmEventsView(renderFrameInto), // этап 68: src/app/realm-events-lab.ts (сообщения о событиях: мерцание, полоса, Message History)
  teamLabView(renderFrameInto), // этап 32, кусок Б: src/app/teamhandler-lab.ts (окно построений TeamHandler)
  tentView(renderFrameInto), // этап 24, кусок Г: src/app/tent-lab.ts (палатка/постройка «в руке» под курсором)
  hoverView(renderFrameInto), // этап 84, замечание 55: src/app/hover-lab.ts (рамка и блок сведений того, кто под курсором)
  charPanelView(renderFrameInto), // этап 85, замечание 56: src/app/charpanel-lab.ts (окно Character Info)
  helpLabView(renderFrameInto), // этап 96: src/app/help-lab.ts (экран справки, Shift+F1)
  menuButtonsLabView(renderFrameInto), // этап 98: src/app/menu-buttons-lab.ts (нижние кнопки меню: Help, Credits, Intro)
  tutorialLabView(renderFrameInto), // этап 97: src/app/tutorial-lab.ts (экран выбора урока, субтитры)
  ...animViews(renderFrameInto), // этап 25: src/lab/anim-lab.ts (живая карта: вода, cMapAnim, птицы, постройки, cAnimUFO, жрец)
];

export function findView(id: string): LabView | undefined { return VIEWS.find(v => v.id === id); }
