// Виды лаборатории панелей Realm (этап 14, кусок Б): каждое окно — отдельный вид, на любом состоянии каталога, на
// заглушках модулей. Кадр = Realm состояния + окно + курсор, тем же кодом, что страница игры (paintRealmPanels);
// считается в node (tests/realm-panels-lab.test.ts).
//   realm-settings   — Game Settings (настройки — GameState.settings или умолчания);
//   realm-storage    — Storage Limit провинции prov (по умолчанию 25); mode=1 — режим выбора (курсор priceinf);
//   realm-diplomacy  — Diplomacy; sel=<id> — выбранная держава, dialog=<действие> (declareWar, offerAlliance, …), jewels=<сумма>;
//   realm-trade      — Transportation Panel отряда unit=<индекс> (по умолчанию 0; нет отрядов — Realm без окна), dest=<провинция>;
//   realm-info       — режим выбора провинции (курсор provinf) или Province Info провинции prov (open=1), limit=1 — Storage поверх.
// Адрес: prov, px, py (курсор; по умолчанию 760, 300 — как кадры эталона).

import { MS_PER_DAY_AT_SCALE_1, type GameState } from '../../core/index.ts';
import type { FileSource, Frame } from '../../view/index.ts';
import { createFrame, paintRealm, paintRealmPointer, playerTribeOf, realmProvinceAt, realmViewOf } from '../../view/index.ts';
import { DIP_ACTIONS, tradeFiles, tradeUiOf, diplomacyUiOf, settingsUiOf, storageUiOf, type DipAction, type PanelValues } from '../../view/panels/index.ts';
import { AppSession } from '../session.ts';
import { MODE_INFO, MODE_STORAGE, paintModePointer, paintRealmPanels, realmPanelsIdle, type RealmPanelCtx, type RealmPanelsState } from './realm.ts';

export type RealmPanelLabView = 'realm-settings' | 'realm-storage' | 'realm-diplomacy' | 'realm-info' | 'realm-trade';
export const REALM_PANEL_LAB_VIEWS: readonly RealmPanelLabView[] = ['realm-settings', 'realm-storage', 'realm-diplomacy', 'realm-info', 'realm-trade'];

export interface RealmPanelLabOpts { values?: PanelValues; unit?: number; dest?: number; prov?: number; sel?: number; dialog?: string; jewels?: number; mode?: number; open?: number; limit?: number; px?: number; py?: number }
export const REALM_LAB_PARK = { x: 760, y: 300 }; // число: курсор кадров эталона Realm (frames_realm.py REALM_PARK)
const PROV_25 = 0x19; // число: Halls of Freedom (сценарии эталона)

export function realmPanelLabOpts(q: URLSearchParams): RealmPanelLabOpts {
  const n = (k: string) => { const v = q.get(k); return v === null || v === '' || Number.isNaN(Number(v)) ? undefined : Number(v); };
  return { unit: n('unit'), dest: n('dest'), prov: n('prov'), sel: n('sel'), dialog: q.get('dialog') ?? undefined, jewels: n('jewels'), mode: n('mode'), open: n('open'), limit: n('limit'), px: n('px'), py: n('py') };
}

/** Состояние окон для вида (из адреса). */
export function realmPanelLabState(view: RealmPanelLabView, state: GameState, o: RealmPanelLabOpts, params?: { CORNSTRENGTH: number; MEATSTRENGTH: number }): RealmPanelsState {
  const r = realmPanelsIdle(), prov = o.prov ?? PROV_25, tribe = playerTribeOf(state);
  switch (view) {
    case 'realm-settings': return { ...r, settings: settingsUiOf(state) };
    case 'realm-storage': return o.mode ? { ...r, mode: MODE_STORAGE } : { ...r, storage: storageUiOf(state, prov) };
    case 'realm-diplomacy': {
      const u = diplomacyUiOf(state, tribe);
      const action = o.dialog && o.dialog in DIP_ACTIONS ? o.dialog as DipAction : null;
      return { ...r, diplomacy: { ...u, sel: o.sel ?? (action ? u.tribes[0] ?? -1 : -1), dialog: action ? { action, jewels: o.jewels ?? 0, speed: 0, delay: 0 } : null } };
    }
    case 'realm-trade': {
      const i = o.unit ?? 0;
      if (!state.save.game.realm.realmUnits.items[i]) return r;
      return { ...r, trade: tradeUiOf(state, i, params ?? { CORNSTRENGTH: 1, MEATSTRENGTH: 1 }, o.dest ?? -1) }; // число: без параметров ❓
    }
    case 'realm-info':
      if (!o.open) return { ...r, mode: MODE_INFO };
      return { ...r, info: prov, storage: o.limit ? storageUiOf(state, prov) : null };
  }
}

const apps = new WeakMap<FileSource, Promise<AppSession>>();

/** Кадр вида (состояние не меняется). */
export async function realmPanelLabFrame(files: FileSource, view: RealmPanelLabView, state: GameState, o: RealmPanelLabOpts = {}): Promise<Frame> {
  if (!apps.has(files)) apps.set(files, AppSession.open(files));
  const app = await apps.get(files)!;
  const v = realmViewOf(state, { manaGradient: app.params.MANA_GRADIENT, msAtScale1: MS_PER_DAY_AT_SCALE_1 });
  const c: RealmPanelCtx = {
    state, res: app.res, tribe: playerTribeOf(state), params: app.params, values: o.values,
    provinceAt: (x, y) => realmProvinceAt(app.res, v, x, y), onMap: () => true,
  };
  const r = realmPanelLabState(view, state, o, app.params);
  if (r.trade) await app.res.load(tradeFiles(r.trade)); // этап 10: иконки каст отряда (data/icon/*) — по составу
  const f = createFrame();
  paintRealm(f, app.res, v);
  paintRealmPanels(f, r, c, null);
  const px = o.px ?? REALM_LAB_PARK.x, py = o.py ?? REALM_LAB_PARK.y;
  if (!paintModePointer(f, app.res, r, px, py)) paintRealmPointer(f, app.res, px, py, 0);
  return f;
}
