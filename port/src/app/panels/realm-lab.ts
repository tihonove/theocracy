// Виды лаборатории панелей Realm (этап 14, кусок Б): каждое окно — отдельный вид, на любом состоянии каталога, на
// заглушках модулей. Кадр = Realm состояния + окно + курсор, тем же кодом, что страница игры (paintRealmPanels);
// считается в node (tests/realm-panels-lab.test.ts).
//   realm-settings   — Game Settings (настройки — GameState.settings или умолчания);
//   realm-storage    — Storage Limit провинции prov (по умолчанию 25); mode=1 — режим выбора (курсор priceinf);
//   realm-diplomacy  — Diplomacy; sel=<id> — выбранная держава, dialog=<действие> (declareWar, offerAlliance, …), jewels=<сумма>;
//   realm-trade      — Transportation Panel отряда unit=<индекс> (по умолчанию 0; нет отрядов — Realm без окна), dest=<провинция>;
//   realm-info       — режим выбора провинции (курсор provinf) или Province Info провинции prov (open=1), limit=1 — Storage поверх.
//   realm-trade      — (этап 16) ещё pinfo=1|2 — Province Info subject / destination поверх окна, price=1|2 — Storage Limit поверх;
//   realm-letter     — (этап 90) письмо державы о войне: sel=<держава> (по умолчанию 2 — Yaxuna), before=<отношение до, 2…5>
//                      (по умолчанию — отношение игрока к ней; война или незнакомы — 3, нейтралитет);
//   realm-trade      — (этап 80) ещё tscroll=<значение>,<бегунок> — прокрутка людей (cClient +0x74) и x бегунка ползунка;
//   realm-unitreq    — (этап 16) список своих отрядов у города провинции prov (cUnitReq), scroll=<строка>;
//   realm-unitcmd    — (этап 16) Caravan Command Panel отряда unit (по умолчанию 0) к провинции dest (по умолчанию prov); кнопки —
//                      по условиям исполнителя Realm, если он настоящий (modules=realm=original), иначе все доступны.
// Адрес: prov, px, py (курсор; по умолчанию 760, 300 — как кадры эталона).

import { MS_PER_DAY_AT_SCALE_1, type GameState } from '../../core/index.ts';
import type { FileSource, Frame } from '../../view/index.ts';
import { createFrame, paintRealm, paintRealmPointer, playerTribeOf, realmProvinceAt, realmViewOf } from '../../view/index.ts';
import { letterKey, REL, relationTo, DIP_ACTIONS, tradeFiles, tradeUiOf, diplomacyUiOf, settingsUiOf, storageUiOf, UNITCMD_KINDS, type DipAction, type PanelValues, type UnitCmdKind } from '../../view/panels/index.ts';
import { AppSession } from '../session.ts';
import { MODE_INFO, MODE_STORAGE, openLetter, paintModePointer, paintRealmPanels, realmPanelsIdle, type RealmPanelCtx, type RealmPanelsState } from './realm.ts';

export type RealmPanelLabView = 'realm-settings' | 'realm-storage' | 'realm-diplomacy' | 'realm-info' | 'realm-trade' | 'realm-unitreq' | 'realm-unitcmd' | 'realm-letter';
export const REALM_PANEL_LAB_VIEWS: readonly RealmPanelLabView[] = ['realm-settings', 'realm-storage', 'realm-diplomacy', 'realm-info', 'realm-trade', 'realm-unitreq', 'realm-unitcmd', 'realm-letter'];

export interface RealmPanelLabOpts {
  values?: PanelValues; unit?: number; dest?: number; prov?: number; sel?: number; dialog?: string; jewels?: number; mode?: number; open?: number; limit?: number;
  before?: number; px?: number; py?: number; pinfo?: number; price?: number; scroll?: number;
  /** Этап 80: прокрутка людей Transportation Panel и место бегунка (tscroll=<значение>,<бегунок>). */
  tscroll?: { scroll: number; thumb: number };
  /** Условия кнопок Caravan Command Panel (исполнитель Realm; нет — все доступны). */
  canOrder?: RealmPanelCtx['canOrder'];
}
export const REALM_LAB_PARK = { x: 760, y: 300 }; // число: курсор кадров эталона Realm (frames_realm.py REALM_PARK)
const YAXUNA = 2, LETTER_WAR = 6; // число: Yaxuna («война всем»); код письма о войне (FUN_08162390)
const PROV_25 = 0x19; // число: Halls of Freedom (сценарии эталона)

export function realmPanelLabOpts(q: URLSearchParams): RealmPanelLabOpts {
  const n = (k: string) => { const v = q.get(k); return v === null || v === '' || Number.isNaN(Number(v)) ? undefined : Number(v); };
  return { unit: n('unit'), dest: n('dest'), prov: n('prov'), sel: n('sel'), dialog: q.get('dialog') ?? undefined, jewels: n('jewels'), mode: n('mode'), open: n('open'), limit: n('limit'), before: n('before'), px: n('px'), py: n('py'),
    pinfo: n('pinfo'), price: n('price'), scroll: n('scroll'), tscroll: tscrollOf(q.get('tscroll')) };
}

/** tscroll=<значение>,<бегунок> → прокрутка людей и место бегунка (неполное или не числа — нет). */
function tscrollOf(v: string | null): { scroll: number; thumb: number } | undefined {
  const a = (v ?? '').split(',').map(Number);
  return a.length === 2 && a.every(x => Number.isInteger(x) && x >= 0) ? { scroll: a[0]!, thumb: a[1]! } : undefined; // число: два числа адреса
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
      const i = o.unit ?? 0, u = state.save.game.realm.realmUnits.items[i];
      if (!u) return r;
      const t = { ...tradeUiOf(state, i, params ?? { CORNSTRENGTH: 1, MEATSTRENGTH: 1 }, o.dest ?? -1), ...o.tscroll }; // число: без параметров ❓
      const at = (k: number | undefined) => (k === 1 ? t.subject : k === 2 ? t.province : -1); // число: 1 — subject, 2 — destination
      const pi = at(o.pinfo), pr = at(o.price);
      return { ...r, trade: t, tradeInfo: pi >= 0 ? pi : null, tradeStorage: pr >= 0 ? storageUiOf(state, pr) : null };
    }
    case 'realm-unitreq': {
      const units = unitsAtTown(state, prov, tribe);
      return units.length ? { ...r, unitReq: { units, scroll: Math.max(0, Math.min(o.scroll ?? 0, units.length - 1)) } } : r;
    }
    case 'realm-unitcmd': {
      const unit = o.unit ?? 0, dest = o.dest ?? prov;
      if (!state.save.game.realm.realmUnits.items[unit] || !state.save.game.realm.provinces.items[dest]) return r;
      const enabled = Object.fromEntries(UNITCMD_KINDS.map(k => [k, o.canOrder ? o.canOrder(unit, dest, k) : true])) as Record<UnitCmdKind, boolean>;
      return { ...r, unitCmd: { unit, province: dest, enabled } };
    }
    case 'realm-letter': {
      const other = o.sel ?? YAXUNA, rel = o.before ?? relationTo(state, tribe, other), l = { tribe: other, code: LETTER_WAR, before: rel };
      return openLetter(r, letterKey(l) ? l : { ...l, before: REL.neutral }, null);
    }
    case 'realm-info':
      if (!o.open) return { ...r, mode: MODE_INFO };
      return { ...r, info: prov, storage: o.limit ? storageUiOf(state, prov) : null };
  }
}

/** Свои отряды, стоящие у города провинции (точка отряда = точка города; cUnitReq по клику в город). */
function unitsAtTown(state: GameState, prov: number, tribe: number): number[] {
  const r = state.save.game.realm, c = r.crosses.items[r.provinces.items[prov]?.town ?? -1]?.fields;
  if (!c) return [];
  return r.realmUnits.items.flatMap((u, i) => (u.fields[UNIT_F.tribe] === tribe && u.fields[UNIT_F.x] === c[0] && u.fields[UNIT_F.y] === c[1] ? [i] : []));
}
const UNIT_F = { tribe: 4, x: 10, y: 11 }; // число: поля записи cRealmUnit (+0x20, +0x52, +0x56)

const apps = new WeakMap<FileSource, Promise<AppSession>>();

/** Кадр вида (состояние не меняется). */
export async function realmPanelLabFrame(files: FileSource, view: RealmPanelLabView, state: GameState, o: RealmPanelLabOpts = {}): Promise<Frame> {
  if (!apps.has(files)) apps.set(files, AppSession.open(files));
  const app = await apps.get(files)!;
  const r = realmPanelLabState(view, state, o, app.params);
  const v = realmViewOf(state, { manaGradient: app.params.MANA_GRADIENT, msAtScale1: MS_PER_DAY_AT_SCALE_1, sel: r.sel }); // этап 34: выделение
  const c: RealmPanelCtx = {
    state, res: app.res, tribe: playerTribeOf(state), params: app.params, values: o.values,
    provinceAt: (x, y) => realmProvinceAt(app.res, v, x, y), onMap: () => true,
  };
  if (r.trade) await app.res.load(tradeFiles(r.trade)); // этап 10: иконки каст отряда (data/icon/*) — по составу
  const f = createFrame();
  paintRealm(f, app.res, v);
  paintRealmPanels(f, r, c, null);
  const px = o.px ?? REALM_LAB_PARK.x, py = o.py ?? REALM_LAB_PARK.y;
  if (!paintModePointer(f, app.res, r, px, py)) paintRealmPointer(f, app.res, px, py, 0);
  return f;
}
