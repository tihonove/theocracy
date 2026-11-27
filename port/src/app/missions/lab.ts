// Виды лаборатории этапа 12 (окна миссий, список миссий, высадка испанцев): каждый — на любом состоянии каталога и любом наборе
// модулей (окна — вид, данные — чистые функции модуля миссий над состоянием; модуль не обязан быть «в наборе»). Кадр считается
// в node тем же кодом, что страница игры (tests/missions-lab.test.ts). Адреса — stages/12-missions/out/how-to-run.md.
//   mission-info       — окно cVOMissionInfo: text=<ключ .sdb> или m=<1…11>&kind=info|s|e|f|i[&early=1]; без них — последнее
//                        окно из журнала сессии (missionInfo), иначе mission03_info; scroll=<пикс. от начала свитка> (50);
//   mission-outcome    — окно итога миссии m (3) с result=1 (успех, text_e) | 2 (провал, text_f), early=1 — ветка «1»;
//   mission-objectives — провинция prov + окно целей по первой миссии её списка (objectives модуля миссий); нет — только провинция;
//   mission-landing    — Realm: отряды на карте (испанцы — палитра 6 спрайта отряда); таблица испанских отрядов — вид missions;
//   mission-gameend    — окно конца партии code=0 (SPAIN) | 1 (AZTEC) | 2 (YOU WIN);
//   mission-credits    — этап 30: титры после YOU WIN, картинка page=1…9 (1) с указателем там, где он на кадрах эталона;
//   missions           — таблицы: 12 миссий обработчика, таймеры, испанцы, списки провинций.

import { formatDay, MS_PER_DAY_AT_SCALE_1, type GameEvent, type GameState } from '../../core/index.ts';
import {
  createFrame, CREDITS_FILES, gameOverFiles, gameOverLayout, LOCALE_SDB, paintCredits, paintGameOver, paintRealm, paintRealmPointer, realmViewOf, scrollStart, type FileSource, type Frame,
} from '../../view/index.ts';
import { paintProvinceScreen } from '../../view/province/index.ts';
import { paintPanel } from '../../view/panels/index.ts';
import { missionInfoFiles, missionInfoLayout, missionImage, objectivesFiles, objectivesPanel, paintMissionInfo } from '../../view/missions/index.ts';
import {
  ACTIVE, COMPLETE, DESCR, FIRST_TIME, INITIALIZED, landingsLeft, MISSION_COUNT, provinceList, SPAIN, TIME_ACTIVE, T_ARMED, T_FIRED, T_MISSION,
  textKey, infoKey, windowOf,
} from '../../missions/index.ts';
import { AppSession } from '../session.ts';
import { provinceLabOpts, provinceLabScreen, PROVINCE_PARK, type ProvinceLabOpts } from '../lab-views.ts';
import { objectivesOf } from './windows.ts';
import type { LabView } from '../../lab/views.ts';
import type { Session } from '../../lab/session.ts';

export type MissionLabView = 'mission-info' | 'mission-outcome' | 'mission-objectives' | 'mission-landing' | 'mission-gameend';
export const MISSION_LAB_VIEWS: readonly MissionLabView[] = ['mission-info', 'mission-outcome', 'mission-objectives', 'mission-landing', 'mission-gameend'];

export interface MissionLabOpts extends ProvinceLabOpts { text?: string; m?: number; kind?: string; early?: number; result?: number; code?: number; scroll?: number; page?: number }
const SCROLL_DEFAULT = 50; // число: пикс. от начала свитка — видны первые строки (как кадры брифингов эталона: свиток −286…−308)
const PROV_DEFAULT = 11; // число: провинция 11 — М8 активна с первых суток
const REALM_PARK = { x: 760, y: 300 }; // число: курсор кадров эталона Realm (frames_realm.py)
const INFO_PARK = { x: 760, y: 300 }; // число: то же место — вне свитка и кнопок

export function missionLabOpts(q: URLSearchParams): MissionLabOpts {
  const n = (k: string) => { const v = q.get(k); return v === null || v === '' || Number.isNaN(Number(v)) ? undefined : Number(v); };
  return { ...provinceLabOpts(q), text: q.get('text') ?? undefined, m: n('m'), kind: q.get('kind') ?? undefined, early: n('early'), result: n('result'), code: n('code'), scroll: n('scroll'), page: n('page') };
}

/** Ключ текста окна по адресу (и журналу сессии для mission-info). */
export function infoTextOf(view: MissionLabView, o: MissionLabOpts, log: readonly GameEvent[] = []): string {
  if (o.text) return o.text;
  if (view === 'mission-outcome') return textKey(o.m ?? 3, o.result === 1 ? 'text_e' : 'text_f', o.early === 1); // число: М3 по умолчанию
  if (o.m !== undefined) return !o.kind || o.kind === 'info' ? infoKey(o.m) : textKey(o.m, `text_${o.kind}`, o.early === 1);
  const last = [...log].reverse().find(e => e.type === 'missionInfo');
  return last && last.type === 'missionInfo' ? last.text : infoKey(3); // число: М3 — окно активации
}

const apps = new WeakMap<FileSource, Promise<AppSession>>();
const appOf = (files: FileSource): Promise<AppSession> => { if (!apps.has(files)) apps.set(files, AppSession.open(files)); return apps.get(files)!; };

/** Кадр вида (состояние не меняется); log — события сессии (для mission-info без адреса текста). */
export async function missionLabFrame(files: FileSource, view: MissionLabView, state: GameState, o: MissionLabOpts = {}, log: readonly GameEvent[] = []): Promise<Frame> {
  const app = await appOf(files), res = app.res, f = createFrame();
  await res.load([LOCALE_SDB]);
  const park = { x: o.px ?? INFO_PARK.x, y: o.py ?? INFO_PARK.y };
  switch (view) {
    case 'mission-info': case 'mission-outcome': {
      const text = infoTextOf(view, o, log), images = windowOf(text).map(missionImage) as unknown as readonly [string, string];
      await res.load(missionInfoFiles(res, text, images));
      const layout = missionInfoLayout(res, text), s0 = scrollStart();
      paintMissionInfo(f, res, { images, layout, scroll: { ...s0, scroll: Math.min(layout.scrollEnd, s0.scroll + (o.scroll ?? SCROLL_DEFAULT)) }, pressed: null });
      paintRealmPointer(f, res, park.x, park.y, 0);
      return f;
    }
    case 'mission-gameend': {
      const code = o.code ?? 1; // число: AZTEC по умолчанию
      await res.load(gameOverFiles(res, code));
      const layout = gameOverLayout(res, code), s0 = scrollStart();
      paintGameOver(f, res, code, layout, { ...s0, scroll: Math.min(layout.scrollEnd, s0.scroll + (o.scroll ?? SCROLL_DEFAULT)) }, null);
      paintRealmPointer(f, res, park.x, park.y, 0);
      return f;
    }
    case 'mission-objectives': {
      const prov = o.prov ?? PROV_DEFAULT;
      const d = objectivesOf(state, prov);
      const sc = await provinceLabScreen(app, state, { ...o, prov });
      await res.load(objectivesFiles());
      paintProvinceScreen(f, res, d ? { ...sc, top: { ...sc.top, disabled: new Set<string>() } } : sc, app.params);
      if (d) paintPanel(f, objectivesPanel(d), { state, province: prov, tribe: 0, res, values: app.values(), params: app.params,
        ui: { selectedMen: [], selectedBuilding: null, pressed: [], down: null, buildPage: 0 } });
      paintRealmPointer(f, res, o.px ?? PROVINCE_PARK.x, o.py ?? PROVINCE_PARK.y, 0);
      return f;
    }
    case 'mission-landing': {
      paintRealm(f, res, realmViewOf(state, { manaGradient: app.params.MANA_GRADIENT, msAtScale1: MS_PER_DAY_AT_SCALE_1 }));
      paintRealmPointer(f, res, o.px ?? REALM_PARK.x, o.py ?? REALM_PARK.y, 0);
      return f;
    }
  }
}

const CREDITS_PARK = { x: 463, y: 537 }; // число: указатель на кадрах титров эталона (work/28-verify-late/scenes/win/run-after-end-*.png)

/** Этап 30: кадр титров — картинка page (1…9; вне — ближайшая) во весь экран и указатель (app/credits.ts, view/credits.ts). */
export async function creditsLabFrame(files: FileSource, o: MissionLabOpts = {}): Promise<Frame> {
  const app = await appOf(files), res = app.res, f = createFrame();
  await res.load(CREDITS_FILES);
  const i = Math.min(CREDITS_FILES.length, Math.max(1, Math.trunc(o.page ?? 1))) - 1;
  paintCredits(f, res, i);
  paintRealmPointer(f, res, o.px ?? CREDITS_PARK.x, o.py ?? CREDITS_PARK.y, 0);
  return f;
}

// ---------------------------------------------------------------- таблицы обработчика (вид missions)
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const table = (id: string, head: string[], rows: (string | number)[][]) =>
  `<table id="${id}"><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map(c => `<td>${esc(String(c))}</td>`).join('')}</tr>`).join('')}</table>`;
const UNIT_TRIBE = 4, UNIT_ARMY = 12; // число: поля записи cRealmUnit — племя (+0x20), армия-число (+0x04; src/realm/model.ts F)
const TIMERS = ['Dragon0', 'Dragon1', 'Spain0', 'Spain1'];

/** HTML: миссии, таймеры, испанцы, списки миссий провинций (чистая функция — тестируется в node). */
export function missionTablesHtml(s: GameState): string {
  const h = s.save.game.missions, live = s.missionsLive;
  const missions = table('missions-list', ['№', 'имя (ключ)', 'провинция', 'срок', 'complete', 'active', 'initialized', 'timeIsActive', 'firstTime', 'finished', 'endDelay'],
    Array.from({ length: MISSION_COUNT }, (_, i) => {
      const m = h.missions[i], d = DESCR[i], l = live?.missions[i];
      return [i + 1, d.name, d.province, m.flags[TIME_ACTIVE] ? formatDay(m.day) : '—', m.flags[COMPLETE], m.flags[ACTIVE], m.flags[INITIALIZED],
        m.flags[TIME_ACTIVE], m.flags[FIRST_TIME], l ? (l.finished ? 1 : 0) : '—', l ? l.endDelay : '—'];
    }));
  const timers = table('missions-timers', ['#', 'таймер', 'дата', 'missionNo', 'fired', 'armed', 'высадок осталось'],
    h.timers.map((t, k) => [k, TIMERS[k] ?? '?', t.flags[T_ARMED] ? formatDay(t.day) : '—', t.flags[T_MISSION], t.flags[T_FIRED], t.flags[T_ARMED], k >= 2 ? landingsLeft(t) : ''])); // число: таймеры 2, 3 — испанские
  const r = s.save.game.realm;
  const spain = table('missions-spain', ['отряд', 'армия', 'точка', 'провинция'],
    r.realmUnits.items.map((u, i) => ({ u, i })).filter(({ u }) => u.fields[UNIT_TRIBE] === SPAIN)
      .map(({ u, i }) => [i, u.fields[UNIT_ARMY], `${u.fields[10]},${u.fields[11]}`, u.province - 1])); // число: поля 10, 11 — точка (view/realm)
  const lists = table('missions-provinces', ['провинция', 'владелец', 'миссии списка'],
    r.provinces.items.map((p, i) => [i, p.owner, provinceList(s, i).join(' ')]).filter(x => x[2] !== ''));
  return `<p id="missions-summary">обработчик: сутки ${formatDay(h.day)}; высадок испанцев (realm+0x838) <b id="spain-landed">${r.unk838}</b>; ` +
    `испанских провинций ${r.provinces.items.filter(p => p.owner === SPAIN).length}; открытая провинция ${live?.list ? live.province : '—'}</p>` +
    `<h2>миссии</h2>${missions}<h2>таймеры</h2>${timers}<h2>испанские отряды Realm</h2>${spain}<h2>списки миссий провинций</h2>${lists}`;
}

type FrameInto = (el: HTMLElement, frame: () => Promise<{ f: Frame; status: string; screen: string }>) => Promise<void>;
const query = (): URLSearchParams => new URLSearchParams(globalThis.location?.search ?? '');

/** Виды этапа для реестра лаборатории (src/lab/views.ts). */
export function missionViews(frameInto: FrameInto): LabView[] {
  const TITLES: Record<MissionLabView, string> = {
    'mission-info': 'миссии: окно брифинга / окна миссии (text=…, m=…&kind=…; без них — последнее из журнала)',
    'mission-outcome': 'миссии: окно итога (m=…, result=1 успех / 2 провал)',
    'mission-objectives': 'миссии: окно целей в провинции (prov=…)',
    'mission-landing': 'миссии: высадка испанцев на Realm (карта с отрядами)',
    'mission-gameend': 'миссии: конец партии (code=0 SPAIN / 1 AZTEC / 2 YOU WIN)',
  };
  const frames = MISSION_LAB_VIEWS.map((id): LabView => ({
    id, title: TITLES[id],
    render(el: HTMLElement, s: Session) {
      const o = missionLabOpts(query()), log = (s.log ?? []).flatMap(r => r.events);
      void frameInto(el, async () => ({
        f: await missionLabFrame(s.files, id, s.state, o, log),
        status: `экран: ${id}${id === 'mission-info' || id === 'mission-outcome' ? `; текст ${infoTextOf(id, o, log)}` : ''}; дата ${formatDay(s.state.save.game.realm.day)}; такт ${s.state.tick}`,
        screen: id,
      }));
    },
  }));
  const credits: LabView = { // этап 30: титры после YOU WIN (в игре: окно YOU WIN → Ok → 9 картинок по Space → меню)
    id: 'mission-credits', title: 'миссии: титры после победы (page=1…9)',
    render(el: HTMLElement, s: Session) {
      const o = missionLabOpts(query());
      void frameInto(el, async () => ({ f: await creditsLabFrame(s.files, o), status: `экран: mission-credits; картинка ${Math.min(CREDITS_FILES.length, Math.max(1, o.page ?? 1))} из ${CREDITS_FILES.length}`, screen: 'mission-credits' }));
    },
  };
  const list: LabView = { id: 'missions', title: 'миссии: список миссий, таймеры, испанцы (таблицы)', render(el, s) { el.innerHTML = missionTablesHtml(s.state); } };
  return [list, ...frames, credits];
}
