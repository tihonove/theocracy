// Вид лаборатории `panel-slide` (этап 24, кусок Д): выезд боковой панели провинции — кадр экрана провинции с панелью и
// окном карты на промежуточном месте (app/side-slide.ts: cVOSidePanel::vslot2 0x080fd1e0, cVOProvinceMap::vslot2 0x080bfff0)
// и строка фазы (сдвиг, ширина окна, звук slider3 кадра). Вид состояние не меняет.
// Адрес: как у вида провинции (prov, v, x, y, px, py) + phase — кадров после нажатия (0 — нажали, кадра ещё не было),
// dir — open | close (нет — переключение от Province.panelToggle состояния: видна → уезжает), slide — сдвиг напрямую (0…160),
// child — men | build | bld (ребёнок панели, едет с ней).
//   view=panel-slide&state=built/slide-hidden&phase=5           — панель на полпути (сдвиг 85, окно 725)
//   view=panel-slide&state=built/slide-shown&phase=3&child=build — сетка построек уезжает (сдвиг 45)

import type { GameState } from '../core/index.ts';
import type { FileSource, Frame } from '../view/index.ts';
import { mapWindow } from '../view/province/index.ts';
import type { LabView } from '../lab/views.ts';
import { panelLabFrame, panelLabOpts, type PanelLabOpts, type PanelLabView } from './panel-lab.ts';
import { provinceLabOpts } from './lab-views.ts';
import { PROPHECY_START_PROVINCE } from './shell.ts';
import { SLIDE_PATH, slideFrame, slideOff, slideToggle, sliding, type SlideCam, type SlideSound } from './side-slide.ts';

export interface SlideLabOpts extends PanelLabOpts { phase?: number; dir?: 'open' | 'close'; child?: 'men' | 'build' | 'bld' }

export function slideLabOpts(q: URLSearchParams): SlideLabOpts {
  const base = panelLabOpts(q, provinceLabOpts(q));
  const n = (k: string) => { const v = q.get(k); return v === null || v === '' || Number.isNaN(Number(v)) ? undefined : Number(v); };
  const dir = q.get('dir'), child = q.get('child'), slide = n('slide');
  return { ...base, phase: n('phase'), ...(slide !== undefined ? { slide } : {}),
    ...(dir === 'open' || dir === 'close' ? { dir } : {}), ...(child === 'men' || child === 'build' || child === 'bld' ? { child } : {}) };
}

/** Фазы выезда: кадр k после нажатия — сдвиг, ширина окна карты, звук кадра (k = 0 — нажали, кадров ещё не было). */
export interface SlidePhase { k: number; off: number; win: number; sound: SlideSound[]; moving: boolean }

/** Все фазы выезда от `panel` (видна до нажатия) до остановки. */
export function slidePhases(panel: boolean): SlidePhase[] {
  let c: SlideCam = slideToggle<SlideCam>({ panel }, !panel);
  const out: SlidePhase[] = [{ k: 0, off: slideOff(c), win: mapWindow(c.panel, slideOff(c)).w, sound: [], moving: true }];
  for (let k = 1; sliding(c); k++) {
    const r = slideFrame(c);
    c = r.cam;
    out.push({ k, off: slideOff(c), win: mapWindow(c.panel, slideOff(c)).w, sound: r.sound, moving: sliding(c) });
  }
  return out;
}

/** Панель видна до нажатия: dir адреса, иначе Province.panelToggle состояния. */
export function slideFrom(state: GameState, o: SlideLabOpts): boolean {
  if (o.dir) return o.dir === 'close';
  const p = state.save.game.realm.provinces.items[o.prov ?? PROPHECY_START_PROVINCE];
  return (p?.panelToggle ?? 0) !== 0;
}

/** Сдвиг панели для адреса: slide напрямую или фаза phase (за последней фазой — конечное место). */
export function slideOffsetOf(state: GameState, o: SlideLabOpts): number {
  if (o.slide !== undefined) return Math.max(0, Math.min(SLIDE_PATH, Math.trunc(o.slide)));
  const ph = slidePhases(slideFrom(state, o));
  return ph[Math.max(0, Math.min(ph.length - 1, Math.trunc(o.phase ?? 0)))].off;
}

const CHILD_VIEW: Record<NonNullable<SlideLabOpts['child']>, PanelLabView> = { men: 'panel-side', build: 'panel-build', bld: 'panel-bld' };

/** Кадр вида (состояние не меняется). */
export async function slideLabFrame(files: FileSource, state: GameState, o: SlideLabOpts = {}): Promise<Frame> {
  return panelLabFrame(files, CHILD_VIEW[o.child ?? 'men'], state, { ...o, slide: slideOffsetOf(state, o) });
}

/** Строка состояния вида: фаза, сдвиг, окно карты, звук кадра (чистая функция — тестируется в node). */
export function slideStatus(state: GameState, o: SlideLabOpts): string {
  const from = slideFrom(state, o), off = slideOffsetOf(state, o);
  const all = slidePhases(from), ph = o.slide === undefined ? all[Math.max(0, Math.min(all.length - 1, Math.trunc(o.phase ?? 0)))] : undefined;
  return `экран: panel-slide; панель ${from ? 'уезжает' : 'приезжает'}; ${ph ? `кадр ${ph.k}: ` : ''}сдвиг ${off}, окно карты ${mapWindow(true, off).w}` +
    `${ph ? `, slider3: ${ph.sound.join('+') || '—'}${ph.moving ? '' : ' (стоит)'}` : ''}`;
}

type FrameInto = (el: HTMLElement, frame: () => Promise<{ f: Frame; status: string; screen: string }>) => Promise<void>;
const query = (): URLSearchParams => new URLSearchParams(globalThis.location?.search ?? '');

/** Вид `panel-slide`. */
export function slideView(frameInto: FrameInto): LabView {
  return {
    id: 'panel-slide',
    title: 'выезд боковой панели (phase=кадр, dir=open|close, child=men|build|bld) — этап 24',
    render(el, s) {
      const o = slideLabOpts(query());
      void frameInto(el, async () => ({ f: await slideLabFrame(s.files, s.state, o), status: `${slideStatus(s.state, o)}; такт ${s.state.tick}`, screen: 'panel-slide' }));
    },
  };
}
