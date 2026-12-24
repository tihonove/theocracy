// Вид лаборатории `menu-buttons` (этап 98): стартовое меню и нижние кнопки — тем же кодом, что страница игры (AppSession: ввод →
// оболочка → действие → экран). Состояние партии не нужно и не меняется: подходит любое.
// Адрес: do=… — что сделать в меню; mode=web — веб-режим (кадр fw, по умолчанию 1422; серые пункты); at=x,y — где курсор в конце
// (по умолчанию — парковка (600, 590), как на кадрах эталона oracle98.py).
//   view=menu-buttons&state=init                         — меню (✅ кадр M00 эталона)
//   view=menu-buttons&state=init&do=down-help            — Help нажата, курсор на ней (✅ M02-down-help); down-credits, down-intro
//   view=menu-buttons&state=init&do=help                 — справка, открытая пунктом Help (✅ H01-help-park)
//   view=menu-buttons&state=init&do=help-hotkeys         — справка из меню: GAMEPLAY → Hotkeys (✅ H03-hotkeys)
//   view=menu-buttons&state=init&do=credits              — титры, открытые пунктом Credits: картинка 1 (✅ C01-credits-1-park)
//   view=menu-buttons&state=init&do=credits-9            — титры: Space ×8 — картинка 9 (✅ C10-credits-9)
//   view=menu-buttons&state=init&do=intro                — щелчок Intro без ролика: меню как было (✅ M11-after-intro = M00);
//                                                           do=intro-video — ролик «есть»: очередь intro (ролик играет страница)
//   view=menu-buttons&state=init&mode=web                — меню веб-режима: Help, Credits, Intro не серые
import type { FileSource, Frame } from '../view/index.ts';
import type { LabView } from '../lab/views.ts';
import { centerShift } from './web-mode.ts';
import { AppSession } from './session.ts';
import { helpMenu, helpSub } from '../view/help/index.ts';
import { PLAY_MODULES, REGISTRY } from '../registry.ts';
import { memoryStore } from '../platform/store.ts';

export const MENU_LAB_DO = ['', 'down-help', 'down-credits', 'down-intro', 'help', 'help-hotkeys', 'credits', 'credits-9', 'intro', 'intro-video'] as const;
const CREDITS_LAST = 8; // число: Space до 9-й картинки (9 картинок data/credits, view/credits.ts)
export type MenuLabDo = typeof MENU_LAB_DO[number];
export interface MenuLabOpts { do?: MenuLabDo; web?: boolean; fw?: number; at?: [number, number] }
export const MENU_PARK: readonly [number, number] = [600, 590]; // число: курсор в стороне от пунктов (oracle98.py PARK)
const WEB_W = 1422; // число: ширина кадра веб-режима по умолчанию (как в тестах этапов 53, 96)
const SPACE = 0x51; // число: eKeyCode Space (cCreditBitmap::vslot2)
const SETTLE_US = 600_000, FRAME_US = 16_667; // число: ≈ 0,6 с до кадра (пауза oracle98.py); мкс кадра

export function menuLabOpts(q: URLSearchParams): MenuLabOpts {
  const d = q.get('do') ?? '', at = q.get('at')?.split(',').map(Number), fw = Number(q.get('fw') ?? '');
  return {
    ...(MENU_LAB_DO.includes(d as MenuLabDo) && d ? { do: d as MenuLabDo } : {}),
    ...(q.get('mode') === 'web' ? { web: true } : {}),
    ...(q.get('fw') && Number.isInteger(fw) && fw >= 800 ? { fw } : {}), // число: не уже кадра оригинала
    ...(at && at.length === 2 && at.every(Number.isFinite) ? { at: at as [number, number] } : {}), // число: две координаты
  };
}

/** Кадр и строка состояния: новый сеанс в меню, ввод по `do`, курсор в `at`. */
export async function menuLabFrame(files: FileSource, o: MenuLabOpts = {}): Promise<{ f: Frame; status: string; app: AppSession }> {
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, memoryStore(), undefined, { mode: o.web ? 'web' : 'classic' });
  if (o.web) app.resize(o.fw ?? WEB_W);
  const cx = centerShift(app.frameWidth());
  const ev = (kind: 'move' | 'down' | 'up', x: number, y: number) => { app.input(kind === 'move' ? { kind, x: x + cx, y } : { kind, x: x + cx, y, button: 0 }); app.tick(0); };
  const mid = (r: { x: number; y: number; w: number; h: number }) => [r.x + (r.w >> 1), r.y + (r.h >> 1)] as const;
  const click = async (p: readonly [number, number]) => { ev('move', ...p); ev('down', ...p); ev('up', ...p); await app.settled(); };
  const item = (id: string) => mid(app.lay.menu.buttons.find(b => b.id === id)!.rect);
  let at: readonly [number, number] = o.at ?? MENU_PARK;
  const d = o.do ?? '';
  if (d.startsWith('down-')) { const p = item(d.slice('down-'.length)); ev('move', ...p); ev('down', ...p); at = o.at ?? p; }
  else if (d.startsWith('help')) {
    await click(item('help'));
    if (d === 'help-hotkeys' && app.help) {
      await click(mid(helpMenu(app.res)[0]!.rect));
      const s = helpSub(app.res, app.help.sub).find(x => x.text === 'Hotkeys');
      if (s) await click(mid(s.rect));
    }
  }
  else if (d.startsWith('intro')) {
    if (d === 'intro-video') app.enableVideos(() => true); // лаборатория роликов не играет — видна очередь (строка состояния)
    await click(item('intro'));
  }
  else if (d.startsWith('credits')) {
    await click(item('credits'));
    if (d === 'credits-9') for (let i = 0; i < CREDITS_LAST; i++) app.input({ kind: 'key', code: SPACE, qualifier: 0 });
  }
  ev('move', ...at);
  await app.settled();
  for (let t = 0; t < SETTLE_US; t += FRAME_US) app.tick(FRAME_US);
  const f = app.render();
  const status = `экран: ${app.help ? 'help' : app.credits ? `credits ${app.credits.index + 1}` : app.shell.screen}; режим: ${o.web ? 'web' : 'classic'}; do: ${d || '—'}; нажата: ${app.shell.buttons.armed ?? '—'}`
    + `${app.videoNow() ? `; ролик: ${app.videoNow()}` : ''}; серые: ${[...app.lay.menu.disabled?.ids ?? []].join(',') || '—'}${app.help ? `; страница: ${app.help.page ?? '—'}` : ''}`;
  return { f, status, app };
}

type FrameInto = (el: HTMLElement, frame: () => Promise<{ f: Frame; status: string; screen: string }>) => Promise<void>;
export function menuButtonsLabView(frameInto: FrameInto): LabView {
  return {
    id: 'menu-buttons',
    title: 'стартовое меню: нижние кнопки (do=down-help|down-credits|down-intro|help|help-hotkeys|credits|credits-9|intro|intro-video, mode=web, at) — этап 98',
    render(el, s) {
      const o = menuLabOpts(new URLSearchParams(globalThis.location?.search ?? ''));
      void frameInto(el, async () => { const { f, status } = await menuLabFrame(s.files, o); return { f, status, screen: 'menu-buttons' }; });
    },
  };
}
