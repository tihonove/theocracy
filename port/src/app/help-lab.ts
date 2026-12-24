// Вид лаборатории `help` (этап 96): экран справки FUN_08131400 тем же кодом, что страница игры (app/help.ts, view/help). Состояние
// партии не нужно и не меняется: подходит любое. Тексты и картинки — из файлов игры, расшифровка — здесь же, в браузере.
//   menu=N — раздел (0 GAMEPLAY … 7 DIPLOMACY); sub=N — пункт подменю; y=-N — прокрутка; down=back|forward|exit — нажатая кнопка;
//   fw=W — широкий кадр веб-режима (экран по центру, бока чёрные)
//   view=help&state=init                      — оглавление (✅ A02 эталона)
//   view=help&state=init&menu=0&sub=5         — Hotkeys (✅ A05);  &y=-300 — прокручена
//   view=help&state=init&menu=5&sub=1         — Buildings: картинки (✅ A18)
import { createFrame, LOCALE_SDB, paintRealmPointer, Resources, type FileSource, type Frame } from '../view/index.ts';
import { HELP_BUTTONS, helpBaseFiles, helpConfigPath, helpMenu, helpPage, helpSub, loadHelpConfig, paintHelp } from '../view/help/index.ts';
import type { LabView } from '../lab/views.ts';
import { helpAt, helpView } from './help.ts';
import { pointerFiles } from './panels/cursors.ts';
import { composeCenter } from '../view/realm/wide.ts';

export interface HelpLabOpts { menu?: number; sub?: number; y?: number; down?: string; fw?: number }
export const HELP_PARK = { x: 400, y: 590 }; // число: курсор — под панелью, как на кадрах эталона (oracle96.py PARK)

export function helpLabOpts(q: URLSearchParams): HelpLabOpts {
  const int = (k: string) => { const v = q.get(k); return v !== null && /^-?\d+$/.test(v) ? Number(v) : undefined; };
  const down = HELP_BUTTONS.find(b => b.id === `help-${q.get('down')}`)?.id, fw = int('fw');
  return { menu: int('menu'), sub: int('sub'), y: int('y'), down, ...(fw !== undefined && fw >= 800 ? { fw } : {}) }; // число: не уже кадра оригинала
}

const cache = new WeakMap<FileSource, Resources>();
export async function helpLabFrame(files: FileSource, o: HelpLabOpts = {}): Promise<{ f: Frame; status: string }> {
  let res = cache.get(files);
  if (!res) cache.set(files, res = new Resources(files));
  await res.load([LOCALE_SDB, ...pointerFiles()]);
  await res.load(helpBaseFiles(res));
  const m = o.menu === undefined ? undefined : helpMenu(res)[o.menu], path = m ? helpConfigPath(m.file) : null;
  if (path) await loadHelpConfig(res, path, false);
  const s = o.sub === undefined ? undefined : helpSub(res, path)[o.sub], page = s ? helpConfigPath(s.file) : null;
  const missing = page ? await loadHelpConfig(res, page, true) : [];
  const h = helpAt({ menu: m ? o.menu! : null, sub: path, subSel: s ? o.sub! : null, page, y: o.y ?? 0 }, res), v = helpView(h, res);
  const f = createFrame();
  paintHelp(f, res, { ...v, pressed: o.down ?? null });
  paintRealmPointer(f, res, HELP_PARK.x, HELP_PARK.y, 0);
  const pg = helpPage(res, page);
  const status = `экран: help; раздел: ${m?.text ?? '—'}; страница: ${s?.text ?? '—'}; элементов ${pg?.elements.length ?? 0}, высота ${pg?.h ?? 0}, прокрутка ${v.y}, ползунок ${v.value}`
    + (missing.length || pg?.errors.length ? `; нет файлов: ${missing.join(', ')}; ${pg?.errors.join('; ')}` : '');
  if (!o.fw || o.fw === f.width) return { f, status };
  const w = createFrame(o.fw, f.height);
  composeCenter(w, f, null);
  return { f: w, status };
}

type FrameInto = (el: HTMLElement, frame: () => Promise<{ f: Frame; status: string; screen: string }>) => Promise<void>;
export function helpLabView(frameInto: FrameInto): LabView {
  return {
    id: 'help',
    title: 'экран справки (Shift+F1): menu, sub, y, down=back|forward|exit, fw — этап 96',
    render(el, s) {
      const o = helpLabOpts(new URLSearchParams(globalThis.location?.search ?? ''));
      void frameInto(el, async () => ({ ...await helpLabFrame(s.files, o), screen: 'help' }));
    },
  };
}
