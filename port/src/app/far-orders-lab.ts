// Вид лаборатории `far-orders` (этап 24, кусок Е): выделение и приказ в дальнем виде — кадр экрана провинции с выделенными
// (цвет выделенных своих 0x85a1fc0) и строка: кто выделен (порядок ячеек набора SelectedMen — порядок откликов), команда
// manSelect, которую пошлёт оболочка, и команды приказа правой кнопкой. Вид состояние не меняет.
// Адрес: как у вида провинции (prov, v — по умолчанию 1 дальний, x, y, panel, px, py) +
//   sel=x0,y0,x1,y1 — рамка левой кнопкой от (x0, y0) до (x1, y1) (точки экрана; меньше порога 4×4 — щелчок в (x0, y0));
//   add=1 — с Shift (команда 0xd / 10); order=x,y — правая кнопка в точке экрана (FUN_081e0510 событие 2).
//   view=far-orders&state=built/far-select&sel=436,256,512,302&order=92,292 — рамка и приказ записи build-1 этапа 21

import type { Command, GameState } from '../core/index.ts';
import type { FileSource, Frame } from '../view/index.ts';
import { createFrame as newFrame } from '../view/index.ts';
import { mapWindow, paintProvinceScreen, sceneMap, type ProvinceScreen } from '../view/province/index.ts';
import type { LabView } from '../lab/views.ts';
import { ordersAt } from './combat-orders.ts';
import { provinceLabOpts, provinceLabScreen, type ProvinceLabOpts } from './lab-views.ts';
import { provInputIdle, provMouseDown, provMouseUp, type ProvCamLike, type ProvinceCtx } from './province-input.ts';
import { AppSession } from './session.ts';
import { manSelectOf } from './shell.ts';

export interface FarOrdersOpts extends ProvinceLabOpts { sel?: [number, number, number, number]; add?: boolean; order?: [number, number] }

export function farOrdersOpts(q: URLSearchParams): FarOrdersOpts {
  const base = provinceLabOpts(q);
  const nums = (k: string, n: number) => { const v = q.get(k)?.split(',').map(Number); return v && v.length === n && v.every(Number.isFinite) ? v : undefined; };
  const sel = nums('sel', 4) as FarOrdersOpts['sel'], order = nums('order', 2) as FarOrdersOpts['order']; // число: 4 и 2 — координаты рамки и точки адреса
  return { ...base, v: base.v ?? 1, ...(sel ? { sel } : {}), ...(order ? { order } : {}), ...(q.get('add') === '1' ? { add: true } : {}) }; // число: вид 1 — дальний
}

export interface FarOrdersResult { sc: ProvinceScreen; selected: number[]; slots: (number | null)[]; select: Command | null; orders: Command[] }

const SHIFT = 1; // число: бит Shift квалификатора
const LEFT = 0; // число: левая кнопка

/** Выделение рамкой/щелчком и приказ — тем же кодом, что ввод оболочки (province-input.ts, combat-orders.ts). */
export async function farOrdersRun(app: AppSession, state: GameState, o: FarOrdersOpts): Promise<FarOrdersResult> {
  const sc = await provinceLabScreen(app, state, o);
  const playerTribe = sc.people?.playerTribe ?? 0, index = state.save.game.realm.provinces.items.indexOf(sc.province);
  const ctx: ProvinceCtx = { res: app.res, province: sc.province, grid: sceneMap(app.res, sc.province).grid, playerTribe, speed: state.save.game.settings51 };
  let cam: ProvCamLike = { view: sc.view, viewId: sc.viewId, panel: sc.panel, selectedMen: [], selectedBuilding: null, input: provInputIdle() };
  let select: Command | null = null;
  if (o.sel) {
    const [x0, y0, x1, y1] = o.sel;
    cam = provMouseDown(cam, { x: x0, y: y0 }, LEFT, ctx);
    cam = provMouseUp(cam, { x: x1, y: y1 }, LEFT, o.add ? SHIFT : 0, ctx);
    select = manSelectOf(playerTribe, index, cam.selectedMen);
  }
  const orders = o.order ? ordersAt({ res: app.res, province: sc.province, index, playerTribe, grid: ctx.grid, tribes: state.save.game.tribes },
    cam.selectedMen, { x: o.order[0], y: o.order[1] }, cam.view, mapWindow(cam.panel), cam.viewId === 1) : []; // число: вид 1 — дальний
  return { sc: { ...sc, people: { ...sc.people, selected: new Set(cam.selectedMen) } }, selected: cam.selectedMen, slots: cam.selSlots ?? cam.selectedMen, select, orders };
}

const apps = new WeakMap<FileSource, Promise<AppSession>>();
const appOf = (files: FileSource) => { if (!apps.has(files)) apps.set(files, AppSession.open(files)); return apps.get(files)!; };

/** Кадр вида и строка (состояние не меняется). */
export async function farOrdersFrame(files: FileSource, state: GameState, o: FarOrdersOpts = {}): Promise<{ f: Frame; status: string; run: FarOrdersResult }> {
  const app = await appOf(files);
  const run = await farOrdersRun(app, state, o);
  const f = newFrame();
  paintProvinceScreen(f, app.res, run.sc, app.params);
  return { f, status: farOrdersStatus(run), run };
}

/** Строка вида: выделенные (первые 12 — по порядку набора), manSelect, приказ. */
export function farOrdersStatus(r: FarOrdersResult): string {
  const N = 12; // число: сколько выделенных показать
  const sel = r.selected.length ? `${r.selected.length}: ${r.selected.slice(0, N).join(', ')}${r.selected.length > N ? ' …' : ''}` : 'никого';
  const ord = r.orders.length ? `${r.orders.length} × ${[...new Set(r.orders.map(c => c.type))].join('/')}${r.orders[0] && 'building' in r.orders[0] ? ` → здание ${r.orders[0].building}` : ''}` : '—';
  return `экран: far-orders; вид ${r.sc.viewId}; выделено ${sel}; manSelect: ${r.select ? 'да' : '—'}; приказ: ${ord}`;
}

type FrameInto = (el: HTMLElement, frame: () => Promise<{ f: Frame; status: string; screen: string }>) => Promise<void>;
const query = (): URLSearchParams => new URLSearchParams(globalThis.location?.search ?? '');

/** Вид `far-orders`. */
export function farOrdersView(frameInto: FrameInto): LabView {
  return {
    id: 'far-orders',
    title: 'выделение и приказ в дальнем виде (sel=x0,y0,x1,y1, add=1, order=x,y) — этап 24',
    render(el, s) {
      const o = farOrdersOpts(query());
      void frameInto(el, async () => { const r = await farOrdersFrame(s.files, s.state, o); return { f: r.f, status: `${r.status}; такт ${s.state.tick}`, screen: 'far-orders' }; });
    },
  };
}
