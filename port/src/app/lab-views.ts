// Виды оболочки для лаборатории: «стартовый экран» и «заставка Prophecy» — кадр 800×600 по адресу (такты × dt).
// Чистый код (node и браузер): лаборатория (src/lab/views.ts) выводит кадр на canvas, тесты считают его в node.
// Состояние партии из каталога этим видам не нужно (экраны до загрузки партии): адрес задаёт только время.

import type { Frame, FileSource } from '../view/index.ts';
import { MENU_PROPHECY } from '../view/index.ts';
import { AppSession } from './session.ts';

export type ShellLabView = 'menu' | 'intro';

/** Прогон оболочки для вида лаборатории: открыть, привести к экрану, догонять такты. */
export class ShellLabRun {
  readonly app: AppSession;
  ticks = 0;
  private constructor(app: AppSession) { this.app = app; }

  /** menu — меню сразу после старта (курсор в 0,0, как кадр menu эталона); intro — клик по Prophecy (60, 261, как
   *  сценарий prophecy этапа 0), затем время идёт. */
  static async open(files: FileSource, view: ShellLabView): Promise<ShellLabRun> {
    const app = await AppSession.open(files);
    if (view === 'intro') {
      const b = app.lay.menu.buttons.find(x => x.id === MENU_PROPHECY)!;
      const x = 60, y = 261; // число: клик сценария prophecy этапа 0 (out/scenarios/prophecy.txt)
      if (x < b.rect.x || y < b.rect.y || x >= b.rect.x + b.rect.w || y >= b.rect.y + b.rect.h) throw new Error('клик мимо Prophecy');
      app.input({ kind: 'move', x, y });
      app.tick(0); // кадр между перемещением и нажатием (фокус кнопки — раз в кадр, см. input/buttons.ts)
      app.input({ kind: 'down', x, y, button: 0 });
      app.input({ kind: 'up', x, y, button: 0 });
      await app.settled();
    }
    return new ShellLabRun(app);
  }

  /** Догнать до t тактов по dt мкс; кадр. */
  frameAt(t: number, dtUs: number): Frame {
    for (; this.ticks < t; this.ticks++) this.app.tick(dtUs);
    return this.app.render();
  }
}

/** Кадр вида за один вызов (тесты, «кадр считается в node»). */
export async function shellLabFrame(files: FileSource, view: ShellLabView, t = 0, dtUs = 0): Promise<Frame> {
  return (await ShellLabRun.open(files, view)).frameAt(t, dtUs);
}

// ---------------------------------------------------------------- кусок Б: Realm и экраны Load/Save по состоянию каталога
import { menOf, MS_PER_DAY_AT_SCALE_1, saveTitle, type GameState } from '../core/index.ts';
import { realmViewOf, SAVE_SLOTS, renderShell, type ShellView } from '../view/index.ts';

export type StateLabView = 'realm' | 'save' | 'load';
/** Курсор видов: как на кадрах эталона (Realm — 760,300; списки — 60,560; frames.py REALM_PARK / LIST_PARK). */
export const LAB_POINTER: Record<StateLabView, { x: number; y: number }> = {
  realm: { x: 760, y: 300 }, save: { x: 60, y: 560 }, load: { x: 60, y: 560 }, // число: точки курсора кадров эталона
};

const apps = new WeakMap<FileSource, Promise<AppSession>>();

/**
 * Кадр вида по состоянию партии (не меняет его): Realm — realmViewOf; Load/Save — 10 слотов, в слоте 1 — это же
 * состояние (подпись — имя позиции из заголовка, у init.dat — мусор ✅), остальные пусты ❓ (вид лаборатории).
 */
export async function stateLabFrame(files: FileSource, view: StateLabView, state: GameState, mode?: string): Promise<Frame> {
  if (!apps.has(files)) apps.set(files, AppSession.open(files));
  const app = await apps.get(files)!;
  const ui: ShellView = {
    screen: view, pointer: LAB_POINTER[view], cursor: { frame: 0, phase: 0 }, pressed: null, scroll: app.shell.scroll, game: null,
  };
  if (view === 'realm') {
    const v = realmViewOf(state, { manaGradient: app.params.MANA_GRADIENT, msAtScale1: MS_PER_DAY_AT_SCALE_1 });
    ui.realm = mode === 'run' ? { ...v, paused: false } : v;
  } else {
    const slots: (string | null)[] = new Array(SAVE_SLOTS).fill(null);
    slots[0] = saveTitle(state.save);
    ui.saveLoad = { mode: view, slots, pressed: null, name: mode === 'name' ? slots[0] : null };
  }
  renderShell(app.frame, app.res, app.lay, ui);
  return app.frame;
}

// ---------------------------------------------------------------- кусок В: провинция, карта провинции, полосы
import { createFrame as newFrame, fill as fillFrame } from '../view/index.ts';
import {
  paintBattleButton, paintBottomBar, paintProvinceScreen, paintTopBar, panelFiles, PROVINCE_POINTER, screenFiles, screenFromState, screenPeople, switchView,
  type ProvinceScreen,
} from '../view/province/index.ts';
import { paintRealmPointer } from '../view/realm/realm.ts';
import { PROPHECY_START_PROVINCE } from './shell.ts';
import { combatFiles, combatPose } from './combat-view.ts';
import { fogEyes, manSpellLooks, spellFiles, ufoSprites } from './magic-view.ts';

export type ProvinceLabView = 'province' | 'panels' | 'minimap';
/** Параметры адреса вида провинции: prov — номер провинции (по умолчанию 25); v — 0 ближний / 1 дальний / 2 карта (нет — как в
 *  сохранении); x, y — камера (нет — из сохранения или пересчёт при смене вида); panel — 0/1 боковая панель;
 *  px, py — курсор (по умолчанию 700, 590 — как кадры эталона, frames.py PARK). */
export interface ProvinceLabOpts {
  prov?: number; v?: number; x?: number; y?: number; panel?: number; px?: number; py?: number;
  /** Этап 69: выделенные люди — `selmen=f8` (у кого бит 0x80 поля +0xf8, как пишет его оригинал в .tsg) или `selmen=i,j,…` (номера). */
  selmen?: 'f8' | number[];
}
export const PROVINCE_PARK = { x: 700, y: 590 }; // число: frames.py PARK — курсор на нижней полосе (кадры province-*)

export function provinceLabOpts(q: URLSearchParams): ProvinceLabOpts {
  const n = (k: string) => { const v = q.get(k); return v === null || v === '' || Number.isNaN(Number(v)) ? undefined : Number(v); };
  const sq = q.get('selmen'), sel = sq === 'f8' ? 'f8' as const : sq ? sq.split(',').map(Number).filter(Number.isInteger) : undefined;
  return { prov: n('prov'), v: n('v'), x: n('x'), y: n('y'), panel: n('panel'), px: n('px'), py: n('py'), ...(sel ? { selmen: sel } : {}) };
}

/** Экран провинции по состоянию и параметрам адреса (файлы загружаются). */
export async function provinceLabScreen(app: AppSession, state: GameState, o: ProvinceLabOpts = {}): Promise<ProvinceScreen> {
  let sc = screenFromState(state, o.prov ?? PROPHECY_START_PROVINCE);
  await app.res.load([...screenFiles(sc.province), ...combatFiles(sc.province), ...spellFiles(), PROVINCE_POINTER]);
  sc = { ...sc, people: { ...sc.people, pose: combatPose }, fog: sc.fog && { ...sc.fog, eyes: fogEyes(sc.province) }, missiles: [] }; // этап 8: поза и снаряды из живого состояния боя; этап 9: заклинания (magic-view.ts)
  sc = { ...sc, missiles: ufoSprites(sc.province, undefined, screenPeople(app.res, sc)?.sight, app.params) }; // этап 51: Stars2/Sun2 — только видимый жрец; этап 71: Params — угасание Soul1
  sc = { ...sc, people: { ...sc.people, spell: manSpellLooks(sc.province, app.params) } }; // этап 71: эффект заклинания на людях (cMan +0x1b0)
  if (o.panel !== undefined) sc = { ...sc, panel: o.panel !== 0 };
  if (o.v === 0 || o.v === 1 || o.v === 2) sc = switchView(app.res, sc, o.v); // число: виды 0, 1, 2 (cProvince+0x40b30)
  if (o.x !== undefined || o.y !== undefined) sc = { ...sc, view: { x: o.x ?? sc.view.x, y: o.y ?? sc.view.y } };
  if (o.selmen) sc = { ...sc, people: { ...sc.people, selected: labSelection(sc.province, o.selmen) } };
  return sc;
}

/** Выделенные адреса `selmen` (этап 69): f8 — люди с битом 0x80 поля +0xf8 (SelectedMen.Add 0x81c053b ставит его 📖). */
export function labSelection(p: ProvinceScreen['province'], sel: 'f8' | number[]): Set<number> {
  if (sel !== 'f8') return new Set(sel);
  return new Set(p.men.flatMap(menOf).filter(m => m.unkF8 & SEL_BIT).map(m => m.index));
}
const SEL_BIT = 0x80; // число: бит «выделен» поля +0xf8 (SelectedMen.Add 0x81c053b)

/**
 * Кадр вида провинции (не меняет состояние): province — экран провинции целиком (карта, постройки, люди, полосы,
 * курсор); minimap — карта провинции (вид 2: пергамент, радар, люди — view/province/radar.ts); panels — только полосы (дата, драгоценности, кувшины маны, кнопки; нижняя полоса) на чёрном.
 */
export async function provinceLabFrame(files: FileSource, view: ProvinceLabView, state: GameState, o: ProvinceLabOpts = {}): Promise<Frame> {
  if (!apps.has(files)) apps.set(files, AppSession.open(files));
  const app = await apps.get(files)!;
  let sc = await provinceLabScreen(app, state, o);
  const f = newFrame();
  if (view === 'minimap') sc = switchView(app.res, sc, 2); // число: вид 2 — карта провинции
  if (view === 'province' || view === 'minimap') paintProvinceScreen(f, app.res, sc, app.params);
  else {
    await app.res.load(panelFiles());
    fillFrame(f, 0);
    paintTopBar(f, app.res, sc.top, app.params);
    paintBottomBar(f, app.res);
    paintBattleButton(f, app.res, sc.top); // этап 81: кнопка боя — на нижней полосе
  }
  paintRealmPointer(f, app.res, o.px ?? PROVINCE_PARK.x, o.py ?? PROVINCE_PARK.y, 0);
  return f;
}
