// Caravan Command Panel — cUnitCMDReq (этап 16, кусок Б). Чистый код. Разбор — stages/16-panels-rest/out/assumptions.md, «Б».
//
// Открывается: выделен свой отряд (режим карты 3 «eUnitCMD», cBigMap::vslot2 0x81a96f0) → правый клик по провинции →
// FUN_081a9500(…, 0) → FUN_081ab710(точка, провинция): если у провинции +0x400fa = 0 — окно для ПЕРВОГО выделенного отряда
// (FUN_082cc030(DAT_085becd8, 0)), иначе — предупреждение cWarningMsg (в сохранении флага нет ❓ — не делаем).
// Место — FUN_081ae3e0: всегда (0xb4, 0x78) (точка клика и границы (0, 0, 0x30c, 500) не используются).
// Фон data/realm/4gombos/4gombos.raw (cVOBitmap, +0x74 = 1 — AMask); дети в порядке вставки: четыре cVOAButton (0x1e + 0x36k,
// 0x1b) с сообщениями 1…4 и Cancel (0x6a, 0x55; g1/g1b, текст, сообщение 5). Время: построитель запирает (FUN_081f93f0),
// деструктор 0x82d8c20 отпирает (FUN_081f9430) и снимает выделение (FUN_0812de40).
// Серые кнопки (CreateDPal + +0x135 = 1): 3 — отряд на дороге (+0x10 = 0), или !FUN_0812dc50, или провинция отряда = цели,
// или торговцев нет (FUN_0812db50 = +0xc); 1 — !FUN_0812db60; 2 — !FUN_0812dbe0; 4 — !FUN_0812dca0. Условия — исполнитель
// Realm (canOrder, src/realm/commands.ts); вид получает их готовыми (enabled).
// Notify 0x82d8d00: 1 — GoTown + Wait (unitGo), 2 — cUCMDTenting (unitTent), 3 — «TRADE»: Transportation Panel (отряд,
// провинция) — FUN_08196c70, 4 — cUCMDEnter (unitEnter); любое сообщение закрывает окно (+0x4c = 1).

import type { Command } from '../../../core/index.ts';
import type { Element, Panel } from '../panel.ts';
import { G1, G1B, SMALL_BLACK } from './common.ts';
import { KEY_ESCAPE } from './settings.ts';

const D = 'data/realm/4gombos/';
export const UNITCMD_BG = `${D}4gombos.raw`; // DAT_085be760
/** Кнопки 1…4: картинки (DAT_085be6a0/640, 5e0/580, 520/4c0, 460/400) — у кнопки 3 «4.raw», у 4 — «3.raw». */
const BTN = [[`${D}1.raw`, `${D}1b.raw`], [`${D}2.raw`, `${D}2b.raw`], [`${D}4.raw`, `${D}4b.raw`], [`${D}3.raw`, `${D}3b.raw`]] as const;
export const UNITCMD_AT = { x: 0xb4, y: 0x78 }; // число: FUN_081ae3e0
const BTN_X = [0x1e, 0x54, 0x8a, 0xc0], BTN_Y = 0x1b; // число: FUN_081ab710 (local_64…local_7c)
const CANCEL = { x: 0x6a, y: 0x55, msg: 5 }; // число: FUN_081ab710 (local_8c, local_88), сообщение 5
export const UNITCMD_KINDS = ['go', 'tent', 'trade', 'enter'] as const;
export type UnitCmdKind = typeof UNITCMD_KINDS[number];
/** Строки +0x50 кнопок (FUN_081ab710: объекты +0x78, +0x168, +0x258, +0x348 → +0xc8, +0x1b8, +0x2a8, +0x398; Cancel +0x438 →
 *  +0x488); у фона окна строки нет (+0x50 = 0) — этап 40, кусок Б. */
export const UNITCMD_HELP: Readonly<Record<UnitCmdKind | 'cancel', string>> = {
  go: 'HTLE_GoThereAndWait', tent: 'HTLE_GoThereAndEnter', trade: 'HTLE_Tradehere', enter: 'HTLE_Attack', cancel: 'HTLE_Cancel',
};

export interface UnitCmdUi {
  /** Отряд (индекс в realm.realmUnits) и провинция под кликом. */
  unit: number;
  province: number;
  /** Доступность кнопок 1…4 (go, tent, trade, enter) — по условиям исполнителя Realm; нет исполнителя — все доступны ❓. */
  enabled: Record<UnitCmdKind, boolean>;
}

/** Команды кнопок 1, 2, 4 (исполнитель Realm; серую кнопку он и сам отклоняет). */
const ORDER: Partial<Record<UnitCmdKind, (tribe: number, u: UnitCmdUi) => Command>> = {
  go: (tribe, u) => ({ type: 'unitGo', tribe, unit: u.unit, province: u.province }),
  tent: (tribe, u) => ({ type: 'unitTent', tribe, unit: u.unit, province: u.province }),
  enter: (tribe, u) => ({ type: 'unitEnter', tribe, unit: u.unit, province: u.province }),
};

export function unitCmdPanel(u: UnitCmdUi): Panel {
  return {
    id: 'unitcmd',
    rect: { ...UNITCMD_AT, w: 266, h: 116 }, // число: размер 4gombos.raw
    source: 'cUnitCMDReq: FUN_081ab710 (построитель), Paint 0x82d8f80, Notify 0x82d8d00, ~cUnitCMDReq 0x82d8c20',
    elements: () => {
      const out: Element[] = [{ kind: 'image', x: 0, y: 0, img: UNITCMD_BG, mode: 'key' }];
      UNITCMD_KINDS.forEach((k, i) => out.push({
        kind: 'button', id: `unitcmd-${k}`, x: BTN_X[i], y: BTN_Y, img: BTN[i][0], pressedImg: BTN[i][1], msg: i + 1, ui: `unitcmd-${k}`,
        disabled: () => !u.enabled[k], help: c => c.res.str(UNITCMD_HELP[k]),
        command: ORDER[k] && (c => ORDER[k]!(c.tribe, u)),
      }));
      out.push({ kind: 'button', id: 'unitcmd-cancel', x: CANCEL.x, y: CANCEL.y, img: G1, pressedImg: G1B, msg: CANCEL.msg, ui: 'unitcmd-cancel',
        hotkey: KEY_ESCAPE, // этап 89, замечание 58: +0x438 + 0xbc = 1 (Escape), модификатор +0xc0 = 0 (FUN_081ab710); у кнопок 1…4 клавиш нет
        label: { font: SMALL_BLACK, text: c => c.res.str('HTLE_Cancel') }, help: c => c.res.str(UNITCMD_HELP.cancel) });
      return out;
    },
  };
}

export const unitCmdFiles = (): string[] => [UNITCMD_BG, ...BTN.flat(), G1, G1B, SMALL_BLACK];
