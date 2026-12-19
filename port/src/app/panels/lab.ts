// Виды лаборатории панелей провинции (этап 14): каждая панель — отдельный вид, на любом состоянии каталога, на
// заглушках модулей (расчётные числа — пустые места). Кадр считается в node тем же кодом (tests/panels-lab.test.ts).
//   panel-side  — боковая панель (пустая панель людей);   panel-build — сетка построек (page=1 — пирамиды);
//   panel-bld   — выделенная постройка (bld=<Building.index>; нет — своя первая, храм — если есть);
//   panel-men   — выделенные люди (men=<i,i,…>; нет — до 12 своих живых провинции);   panel-info — Province Info;
//   panel-man   — один человек cVOSelectedMan (men=<i>; нет — первый свой живой боец, иначе первый свой живой).
// Адрес: как у вида провинции (prov, v, x, y, px, py) + bld, men, page; menpage — панель людей постройки cVOBldMen (этап 16);
// mscroll, mthumb — прокрутка блока значков каст панели группы (этап 38); down — нажатая (зажатая) кнопка панели (этап 38,
// строка 20: автоповтор — например, down=mib-202 — «+» раба); iscroll=<значение>,<бегунок>,<значение>,<бегунок> — прокрутка
// списков построек и людей Province Info (этап 78, замечание 49).

import { menOf, type GameState } from '../../core/index.ts';
import type { FileSource, Frame } from '../../view/index.ts';
import { createFrame } from '../../view/index.ts';
import {
  INFO_PANEL, infoFiles, manClass, type InfoScroll, paintPanel, paintSide, panelUiIdle, provincePanelFiles, STUB_VALUES, type PanelCtx, type PanelValues, type SideChild,
} from '../../view/panels/index.ts';
import { paintProvinceScreen, PROPHECY_TRIBE } from '../../view/province/index.ts';
import { paintRealmPointer } from '../../view/realm/realm.ts';
import { AppSession } from '../session.ts';
import { PROVINCE_PARK, provinceLabScreen, type ProvinceLabOpts } from '../lab-views.ts';
import { PROPHECY_START_PROVINCE } from '../shell.ts';

export type PanelLabView = 'panel-side' | 'panel-build' | 'panel-bld' | 'panel-men' | 'panel-man' | 'panel-info' | 'panel-bldsel';
/** Виды этапа 14 (перечень panels.md §2); panel-bldsel — этап 31, Г2 (в реестре src/lab/views.ts, документ — stages/31-ui-tails-2/out). */
export const PANEL_LAB_VIEWS: readonly PanelLabView[] = ['panel-side', 'panel-build', 'panel-bld', 'panel-men', 'panel-man', 'panel-info'];
const CHILD: Record<Exclude<PanelLabView, 'panel-info'>, SideChild> = { 'panel-side': 'men', 'panel-build': 'build', 'panel-bld': 'bld', 'panel-men': 'men', 'panel-man': 'men', 'panel-bldsel': 'bldsel' };

/** values — источники чисел (лаборатория: экономика набора модулей адреса, app/economy-panels.ts; нет — заглушка). */
export interface PanelLabOpts extends ProvinceLabOpts { bld?: number; men?: number[]; page?: number; values?: PanelValues;
  /** Панель людей постройки cVOBldMen открыта на странице menpage (этап 16). */
  menPage?: number;
  /** Сдвиг боковой панели посреди выезда 0…0xa0 (этап 24, вид panel-slide: app/side-slide-lab.ts). */
  slide?: number;
  /** Постройка «в руке» (тип) — вид panel-bldsel, выбор касты cVOBuildingSelection (этап 31, Г2); адрес place=<тип>. */
  placing?: number;
  /** Прокрутка блока значков каст (этап 38, строка 19): значение ползунка mscroll=<0…каст − 3> и x бегунка mthumb=<0…104>. */
  menScroll?: { value: number; thumb: number };
  /** Нажатая кнопка панели (id элемента; этап 38, строка 20 — зажатая «+»/«−»): картинка нажатия. */
  down?: string;
  /** Прокрутка списков Province Info (этап 78): iscroll=<значение построек>,<бегунок>,<значение людей>,<бегунок>. */
  infoScroll?: InfoScroll }

export function panelLabOpts(q: URLSearchParams, base: ProvinceLabOpts): PanelLabOpts {
  const bld = q.get('bld'), men = q.get('men'), page = q.get('page'), menPage = q.get('menpage'), place = q.get('place');
  return { ...base, bld: bld ? Number(bld) : undefined, men: men ? men.split(',').map(Number).filter(n => !Number.isNaN(n)) : undefined, page: page ? Number(page) : undefined,
    menPage: menPage !== null && menPage !== '' && !Number.isNaN(Number(menPage)) ? Number(menPage) : undefined,
    placing: place !== null && place !== '' && !Number.isNaN(Number(place)) ? Number(place) : undefined,
    menScroll: q.get('mscroll') || q.get('mthumb') ? { value: Number(q.get('mscroll')) || 0, thumb: Number(q.get('mthumb')) || 0 } : undefined,
    down: q.get('down') || undefined, infoScroll: infoScrollOf(q.get('iscroll')) };
}

/** iscroll=<v0>,<t0>,<v1>,<t1> → прокрутка списков Province Info (недостающее — 0). */
function infoScrollOf(v: string | null): InfoScroll | undefined {
  if (!v) return undefined;
  const n = v.split(',').map(x => Number(x) || 0);
  return [{ value: n[0] ?? 0, thumb: n[1] ?? 0 }, { value: n[2] ?? 0, thumb: n[3] ?? 0 }];
}

const MEN_DEFAULT = 12; // число: сколько своих выделять по умолчанию (вид лаборатории ❓)
const BOSSBLD = 38; // число: тип храма (BUILDING_TYPES: Bossbld)
const SCHOOL1 = 0x13; // число: тип School1 — вид panel-bldsel по умолчанию

/** Контекст панелей для состояния каталога: выделение — из адреса или по умолчанию. */
export function panelLabCtx(app: AppSession, state: GameState, view: PanelLabView, o: PanelLabOpts): PanelCtx {
  const province = o.prov ?? PROPHECY_START_PROVINCE, g = state.save.game;
  const tribe = g.scenarioId === 0 ? PROPHECY_TRIBE : g.playerTribe;
  const p = g.realm.provinces.items[province];
  const ui = { ...panelUiIdle(), buildPage: o.page ? 1 : 0, ...(o.menPage !== undefined ? { bldMenPage: o.menPage } : {}), ...(view === 'panel-bldsel' ? { placing: o.placing ?? SCHOOL1 } : {}), ...(o.menScroll ? { menScroll: o.menScroll } : {}), ...(o.down ? { down: o.down } : {}), ...(o.infoScroll ? { infoScroll: o.infoScroll } : {}) };
  if (view === 'panel-bld' && p) {
    const own = p.buildings.filter(b => b.tribe === tribe);
    ui.selectedBuilding = o.bld ?? (own.find(b => b.type === BOSSBLD) ?? own[0] ?? p.buildings[0])?.index ?? null;
  }
  if (view === 'panel-men' && p) {
    ui.selectedMen = o.men ?? p.men.flatMap(menOf).filter(m => m.tribe === tribe && m.doing !== 10 && (m.cur[0] ?? 0) > 0).slice(0, MEN_DEFAULT).map(m => m.index); // число: 10 — призрак
  }
  if (view === 'panel-man' && p) {
    const own = p.men.flatMap(menOf).filter(m => m.tribe === tribe && m.doing !== 10 && (m.cur[0] ?? 0) > 0); // число: 10 — призрак
    const one = o.men?.[0] ?? (own.find(m => manClass(m).soldier) ?? own[0])?.index;
    ui.selectedMen = one === undefined ? [] : [one];
  }
  return { state, province, tribe, res: app.res, values: o.values ?? STUB_VALUES, params: app.params, ui };
}

const apps = new WeakMap<FileSource, Promise<AppSession>>();

/** Кадр вида панели (состояние не меняется). */
export async function panelLabFrame(files: FileSource, view: PanelLabView, state: GameState, o: PanelLabOpts = {}): Promise<Frame> {
  if (!apps.has(files)) apps.set(files, AppSession.open(files));
  const app = await apps.get(files)!;
  const sc = await provinceLabScreen(app, state, o);
  const c = panelLabCtx(app, state, view, o);
  await app.res.load([...infoFiles(), ...provincePanelFiles(c, app.panels)]);
  const f = createFrame();
  if (view === 'panel-info') paintPanel(f, INFO_PANEL, c);
  else {
    const side = { open: true, child: CHILD[view] };
    paintProvinceScreen(f, app.res, { ...sc, panel: true, ...(o.slide !== undefined ? { slide: o.slide } : {}), side: fr => paintSide(fr, c, side, app.panels),
      people: { ...sc.people, selected: new Set(c.ui.selectedMen) }, top: { ...sc.top, pressed: new Set(view === 'panel-build' ? ['build'] : []) } }, app.params);
  }
  paintRealmPointer(f, app.res, o.px ?? PROVINCE_PARK.x, o.py ?? PROVINCE_PARK.y, 0);
  return f;
}
