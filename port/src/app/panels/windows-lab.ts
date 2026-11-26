// Виды лаборатории окон (этап 14, кусок В): каждое окно — отдельный вид, на любом состоянии каталога, на заглушках модулей;
// кадр считается в node (tests/windows-lab.test.ts) тем же кодом, что страница игры.
//   win-exit-realm  — Realm + cVOExit;
//   win-exit-prov   — провинция prov (по умолчанию 25) + cVOProvExit; confirm=escape|emulate — подтверждение; off=1 — Emulate
//                     выключена (по умолчанию — как в состоянии: люди племени 6); confirm=demote|demote2 — вместо окна выхода
//                     подтверждение «понизить» cConfirmVO BLDTEXT_DemoteConfirm / …2 (этап 16; Yes — команда menOrder demote);
//   win-exit-menu   — главное меню + cConfirmVO;
//   win-editrow     — экран Save + окно имени: text (по умолчанию дата партии), pos, first, ins=0 (замена), pulse (0…155);
//   win-cursor      — провинция prov + курсор по ситуации (src/app/panels/cursors.ts): sel=<Man.index,…>, px, py, mouse=2|3.
// Адрес: px, py — курсор.

import type { GameState } from '../../core/index.ts';
import { formatDay, saveTitle } from '../../core/index.ts';
import type { FileSource, Frame } from '../../view/index.ts';
import { createFrame, paintRealm, paintRealmPointer, realmViewOf, renderShell, SAVE_SLOTS } from '../../view/index.ts';
import { MS_PER_DAY_AT_SCALE_1 } from '../../core/index.ts';
import { paintPanel } from '../../view/panels/index.ts';
import { editRowOf, exitFiles, paintEditRow, realmExitPanel, EDIT_BG, EDIT_FONT } from '../../view/panels/windows/index.ts';
import { paintProvinceScreen } from '../../view/province/index.ts';
import { provinceLabScreen, type ProvinceLabOpts } from '../lab-views.ts';
import { AppSession } from '../session.ts';
import { emulateOff, paintWindows, windowCtx, type WindowsState } from './windows.ts';
import { paintProvincePointer, provincePointerOf, pointerFiles } from './cursors.ts';

export type WindowLabView = 'win-exit-realm' | 'win-exit-prov' | 'win-exit-menu' | 'win-editrow' | 'win-cursor';
export const WINDOW_LAB_VIEWS: readonly WindowLabView[] = ['win-exit-realm', 'win-exit-prov', 'win-exit-menu', 'win-editrow', 'win-cursor'];

export interface WindowLabOpts extends ProvinceLabOpts { confirm?: string; off?: number; text?: string; pos?: number; first?: number; ins?: number; pulse?: number; sel?: number[]; mouse?: number }
const PARK = { realm: { x: 760, y: 300 }, prov: { x: 700, y: 590 }, menu: { x: 760, y: 560 }, save: { x: 60, y: 560 } }; // число: курсор кадров эталона (frames_realm.py)
const PROV_25 = 0x19; // число: Halls of Freedom
const DEMOTE_CODE = 0x24; // число: труба приказа «понизить» (как panels-v1-frames; окно её не показывает)

export function windowLabOpts(q: URLSearchParams): WindowLabOpts {
  const n = (k: string) => { const v = q.get(k); return v === null || v === '' || Number.isNaN(Number(v)) ? undefined : Number(v); };
  const sel = q.get('sel');
  return { prov: n('prov'), v: n('v'), x: n('x'), y: n('y'), panel: n('panel'), px: n('px'), py: n('py'), confirm: q.get('confirm') ?? undefined,
    off: n('off'), text: q.get('text') ?? undefined, pos: n('pos'), first: n('first'), ins: n('ins'), pulse: n('pulse'), mouse: n('mouse'),
    sel: sel ? sel.split(',').map(Number).filter(x => !Number.isNaN(x)) : undefined };
}

const apps = new WeakMap<FileSource, Promise<AppSession>>();

/** Кадр вида (состояние не меняется). */
export async function windowLabFrame(files: FileSource, view: WindowLabView, state: GameState, o: WindowLabOpts = {}): Promise<Frame> {
  if (!apps.has(files)) apps.set(files, AppSession.open(files));
  const app = await apps.get(files)!;
  await app.res.load([...exitFiles(), EDIT_FONT, EDIT_BG, ...pointerFiles()]);
  const f = createFrame();
  const at = (d: { x: number; y: number }) => ({ x: o.px ?? d.x, y: o.py ?? d.y });
  switch (view) {
    case 'win-exit-realm': {
      paintRealm(f, app.res, realmViewOf(state, { manaGradient: app.params.MANA_GRADIENT, msAtScale1: MS_PER_DAY_AT_SCALE_1 }));
      paintPanel(f, realmExitPanel(), windowCtx(app.res));
      const p = at(PARK.realm); paintRealmPointer(f, app.res, p.x, p.y, 0);
      return f;
    }
    case 'win-exit-prov': case 'win-cursor': {
      const prov = o.prov ?? PROV_25;
      const sc = await provinceLabScreen(app, state, o);
      const p = at(view === 'win-cursor' ? { x: 400, y: 300 } : PARK.prov); // число: курсор вида курсоров — середина экрана
      if (view === 'win-cursor') {
        const sel = new Set(o.sel ?? []);
        paintProvinceScreen(f, app.res, { ...sc, people: { ...sc.people, selected: sel } }, app.params);
        const kind = provincePointerOf(app.res, { screen: { ...sc, people: { ...sc.people, selected: sel } }, pointer: p, selected: [...sel], mouse: o.mouse ?? 0, drag: null, state });
        paintProvincePointer(f, app.res, kind ?? 'move', p.x, p.y, 0);
        return f;
      }
      paintProvinceScreen(f, app.res, sc, app.params);
      const c = o.confirm === 'escape' || o.confirm === 'emulate' ? o.confirm : null;
      const w: WindowsState = o.confirm === 'demote' || o.confirm === 'demote2'
        ? { confirm: { kind: o.confirm, command: { type: 'menOrder', tribe: 0, province: prov, men: [], order: 'demote', code: DEMOTE_CODE } } }
        : { provExit: { confirm: c, emulateOff: o.off !== undefined ? o.off !== 0 : emulateOff(state, state.save.game.realm.provinces.items[prov]) } };
      paintWindows(f, w, app.res, null, null);
      paintRealmPointer(f, app.res, p.x, p.y, 0);
      return f;
    }
    case 'win-exit-menu': {
      const p = at(PARK.menu);
      renderShell(f, app.res, app.lay, { screen: 'menu', pointer: p, cursor: { frame: 0, phase: 0 }, pressed: null, scroll: app.shell.scroll, game: null,
        overlay: { paint: g => paintWindows(g, { menuExit: true }, app.res, null, null) } });
      return f;
    }
    case 'win-editrow': {
      const text = o.text ?? formatDay(state.save.game.realm.day);
      const r = editRowOf(text);
      const row = { ...r, pos: Math.min(text.length, o.pos ?? 0), first: o.first ?? 0, insert: o.ins !== 0 };
      const slots: (string | null)[] = new Array(SAVE_SLOTS).fill(null);
      slots[0] = saveTitle(state.save);
      renderShell(f, app.res, app.lay, { screen: 'save', pointer: at(PARK.save), cursor: { frame: 0, phase: 0 }, pressed: null, scroll: app.shell.scroll, game: null,
        saveLoad: { mode: 'save', slots, pressed: null, name: text, paintName: (g, rect) => paintEditRow(g, app.res, rect, row, o.pulse ?? 0) } });
      return f;
    }
  }
}
