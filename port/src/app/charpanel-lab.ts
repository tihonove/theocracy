// Вид лаборатории `charpanel` (этап 85, замечание 56): окно Character Info cVOCharPanel поверх экрана провинции — тем же кодом, что
// страница игры (окно — app/panels/windows.ts paintWindows с партией; веб-режим — середина 800×600 широкого кадра, как
// session.ts viaCenter). Состояние не меняется.
// Адрес: как у вида провинции (prov, v, x, y, panel, selmen) + man=N — чьё окно (по умолчанию — единственный выделенный);
// win=0 — окна нет (видна панель одного с портретом); down=1 — портрет нажат (фон bg/<племя>b.raw, окна ещё нет);
// fw=W — широкий кадр веб-режима (этап 53: окна поверх провинции — по центру); hover=0|1 — навели на слот (описание — текст
// предмета DESC_MI_*, как после двух движений мыши над слотом ✅ K03, K05, K16; пустой слот — описание человека).
//   view=charpanel&state=built/fb85-commander&panel=1&selmen=f8          — командир 1612 (✅ кадр A06 эталона)
//   view=charpanel&state=built/fb85-slave&panel=1&selmen=f8              — раб: только Hit Points (✅ C1)
//   view=charpanel&state=built/fb85-hero7-items&panel=1&selmen=f8        — герой 7 с предметами 5 и 9 (✅ K02)
//   view=charpanel&state=built/fb85-hero7-items&panel=1&selmen=f8&hover=0  — навели на маску: описание DESC_MI_MDL (✅ K03)
//   view=charpanel&state=built/fb85-hero7-maskoff&panel=1&selmen=f8       — маска снята щелчком: слот Alfa, Defense 56 (✅ K09)
//   view=charpanel&state=built/fb85-commander&panel=1&selmen=f8&fw=1280    — веб-режим: окно по центру широкого кадра
import type { GameState } from '../core/index.ts';
import type { FileSource, Frame } from '../view/index.ts';
import { createFrame, LOCALE_SDB } from '../view/index.ts';
import { charPanelFiles, charPanelMan, paintSide, provincePanelFiles, panelUiIdle, STUB_VALUES, type PanelCtx, CHARINFO_BUTTON } from '../view/panels/index.ts';
import { paintProvinceScreen, PROPHECY_TRIBE, type ProvinceScreen } from '../view/province/index.ts';
import type { LabView } from '../lab/views.ts';
import { PROVINCE_PARK, provinceLabOpts, provinceLabScreen, type ProvinceLabOpts } from './lab-views.ts';
import { paintWindows } from './panels/windows.ts';
import { paintProvincePointer, pointerFiles } from './panels/cursors.ts';
import { PROPHECY_START_PROVINCE } from './shell.ts';
import { centerShift, WIDE_CHROME } from './web-mode.ts';
import { AppSession } from './session.ts';

export interface CharPanelLabOpts extends ProvinceLabOpts { man?: number; win?: boolean; down?: boolean; fw?: number; hover?: number }

export function charPanelLabOpts(q: URLSearchParams): CharPanelLabOpts {
  const man = Number(q.get('man') ?? ''), fw = Number(q.get('fw') ?? '');
  return { ...provinceLabOpts(q), ...(q.get('man') && Number.isInteger(man) ? { man } : {}), ...(q.get('win') === '0' ? { win: false } : {}),
    ...(q.get('down') === '1' ? { down: true, win: false } : {}), ...(q.get('fw') && Number.isInteger(fw) && fw >= 800 ? { fw } : {}), // число: кадр не уже оригинала
    ...(q.get('hover') === '0' || q.get('hover') === '1' ? { hover: Number(q.get('hover')) } : {}) };
}

export interface CharPanelLabResult { sc: ProvinceScreen; ctx: PanelCtx; man: number | null; open: boolean }

/** Экран, панель одного и окно (если открыто и человек есть) — тем же кодом, что сеанс. */
export async function charPanelLabRun(app: AppSession, state: GameState, o: CharPanelLabOpts): Promise<CharPanelLabResult> {
  let sc = await provinceLabScreen(app, state, o);
  await app.res.load([...pointerFiles(), LOCALE_SDB]);
  if (o.fw && o.fw !== 800) sc = { ...sc, wide: { fw: o.fw, chrome: WIDE_CHROME } }; // число: ширина кадра оригинала
  const g = state.save.game, selected = [...(sc.people?.selected ?? [])];
  const ctx: PanelCtx = { state, province: o.prov ?? PROPHECY_START_PROVINCE, tribe: g.scenarioId === 0 ? PROPHECY_TRIBE : g.playerTribe, res: app.res,
    values: STUB_VALUES, params: app.params, ui: { ...panelUiIdle(), selectedMen: selected, down: o.down ? CHARINFO_BUTTON : null } };
  await app.res.load(provincePanelFiles(ctx, app.panels));
  // окно открывает только панель одного (ровно один выделенный); man= — явно (для тестов вида)
  const man = o.man ?? (selected.length === 1 ? selected[0]! : null);
  const m = man !== null ? charPanelMan(ctx, man) : null;
  if (m) await app.res.load(charPanelFiles(m)).catch(() => undefined); // файл окна не нашёлся — окно рисуется без него
  return { sc: { ...sc, side: fr => paintSide(fr, ctx, { open: true, child: 'men' }, app.panels) }, ctx, man: m ? man : null, open: !!m && o.win !== false };
}

const apps = new WeakMap<FileSource, Promise<AppSession>>();
const appOf = (files: FileSource) => { if (!apps.has(files)) apps.set(files, AppSession.open(files)); return apps.get(files)!; };

/** Окна поверх широкого кадра — в его середине 800×600 (session.ts viaCenter). */
function overCenter(f: Frame, g: (h: Frame) => void): void {
  if (f.width === 800) { g(f); return; } // число: кадр оригинала
  const t = createFrame(), cx = centerShift(f.width);
  for (let y = 0; y < t.height; y++) t.px.set(f.px.subarray(y * f.width + cx, y * f.width + cx + t.width), y * t.width);
  g(t);
  for (let y = 0; y < t.height; y++) f.px.set(t.px.subarray(y * t.width, (y + 1) * t.width), y * f.width + cx);
}

/** Кадр вида и строка (состояние не меняется). */
export async function charPanelLabFrame(files: FileSource, state: GameState, o: CharPanelLabOpts = {}): Promise<{ f: Frame; status: string; run: CharPanelLabResult }> {
  const app = await appOf(files);
  const run = await charPanelLabRun(app, state, o);
  const f = createFrame(run.sc.wide?.fw);
  paintProvinceScreen(f, app.res, run.sc, app.params);
  if (run.open && run.man !== null) overCenter(f, h => paintWindows(h, { charPanel: { man: run.man!, shown: o.hover ?? null } }, app.res, null, null, run.ctx));
  paintProvincePointer(f, app.res, 'move', PROVINCE_PARK.x + (f.width - 800), PROVINCE_PARK.y, 0); // число: парковка — у правого края нижней полосы
  return { f, status: charPanelLabStatus(run), run };
}

export function charPanelLabStatus(r: CharPanelLabResult): string {
  const m = r.man !== null ? charPanelMan(r.ctx, r.man) : null;
  const who = m ? `человек ${m.index} (каста ${m.caste}${m.heroId ? `, герой ${m.heroId}` : ''}, предметов ${m.items?.length ?? 0})` : 'никого (выделен не один)';
  return `экран: charpanel; окно: ${r.open ? 'открыто' : 'нет'}; ${who}; выделены: ${r.ctx.ui.selectedMen.join(', ') || '—'}`;
}

type FrameInto = (el: HTMLElement, frame: () => Promise<{ f: Frame; status: string; screen: string }>) => Promise<void>;
const query = (): URLSearchParams => new URLSearchParams(globalThis.location?.search ?? '');

/** Вид `charpanel`. */
export function charPanelView(frameInto: FrameInto): LabView {
  return {
    id: 'charpanel',
    title: 'окно Character Info (cVOCharPanel): man, win=0, down=1, fw, hover=0|1 — этап 85',
    render(el, s) {
      const o = charPanelLabOpts(query());
      void frameInto(el, async () => { const r = await charPanelLabFrame(s.files, s.state, o); return { f: r.f, status: `${r.status}; такт ${s.state.tick}`, screen: 'charpanel' }; });
    },
  };
}
