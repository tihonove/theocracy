// Окна выхода главного меню и провинции (этап 14, кусок В): состояние в оболочке, ввод, рисование. Чистый код.
// Источники — view/panels/windows/exit.ts и stages/14-panels/src/notes/windows-exit.md. Окно Realm (cVOExit) — в стеке
// окон Realm (realm.ts).
//
//   Меню, пункт Exit (cApplication.c:4213): cConfirmVO «menu_text_confirmexit» (MoveToCenter, +0x72 = 0). Yes в оригинале —
//     выход из программы (сообщение 8); в браузере программы нет — Yes закрывает окно (решение порта, assumptions-windows.md).
//     No / Escape — закрыть.
//   Провинция, Escape и кнопка upper/map.raw (FUN_081e72f0): нет чужих (hostilesPresent = 0) — выход в Realm сразу; иначе
//     cVOProvExit (без timeLock — провинция живёт под окном ✅ кадры). Escape (кнопка, Return) → cConfirmVO «бегство» в
//     (300, 315); Emulate → cConfirmVO «эмуляция»; Cancel (Escape) — закрыть. Yes подтверждения — команда ядра
//     provinceEscape / provinceEmulate (исполнит модуль боя) и закрыть оба окна; No — закрыть подтверждение.

import type { GameState, Man, ManList, Province } from '../../core/index.ts';
import type { Region } from '../../input/index.ts';
import type { Frame, Resources } from '../../view/index.ts';
import { paintPanel, panelRegions, panelUiIdle, STUB_VALUES, type Panel, type PanelCtx } from '../../view/panels/index.ts';
import { confirmPanel, provExitPanel, type ConfirmKind } from '../../view/panels/windows/index.ts';
import type { Action } from '../shell.ts';

/** Открытые окна оболочки (сериализуемо; в .tsg не попадает). */
export interface WindowsState {
  /** cConfirmVO главного меню. */
  menuExit?: boolean;
  /** cVOProvExit: подтверждение поверх (null — нет); Emulate выключена. */
  provExit?: { confirm: 'escape' | 'emulate' | null; emulateOff: boolean } | null;
}
export const windowsOpen = (w: WindowsState | undefined): boolean => !!(w && (w.menuExit || w.provExit));

/** Окна в порядке отрисовки (последнее — верхнее, ему ввод). */
export function windowStack(w: WindowsState | undefined): Panel[] {
  const out: Panel[] = [];
  if (w?.menuExit) out.push(confirmPanel('menu'));
  if (w?.provExit) {
    out.push(provExitPanel(w.provExit.emulateOff));
    if (w.provExit.confirm) out.push(confirmPanel(w.provExit.confirm as ConfirmKind));
  }
  return out;
}

/** Контекст вида окна: окна выхода состояние партии не читают (только строки .sdb и картинки). */
export function windowCtx(res: Resources, focus: string | null = null, down: string | null = null): PanelCtx {
  return { state: null as unknown as GameState, province: 0, tribe: 0, res, values: STUB_VALUES, ui: { ...panelUiIdle(), focus, down } };
}

/** Кнопки верхнего окна (модально: только они). */
export function windowRegions(w: WindowsState | undefined, res: Resources): Region[] {
  const top = windowStack(w).at(-1);
  return top ? panelRegions(top, windowCtx(res)) : [];
}

/** Нарисовать окна: верхнему — фокус и нажатая кнопка. */
export function paintWindows(f: Frame, w: WindowsState | undefined, res: Resources, focus: string | null, down: string | null): void {
  const st = windowStack(w);
  st.forEach((p, i) => paintPanel(f, p, windowCtx(res, i === st.length - 1 ? focus : null, i === st.length - 1 ? down : null)));
}

/** Где открыто окно провинции: для команды бегства/эмуляции. */
export interface ProvWho { tribe: number; province: number }

/** Сработавшие кнопки верхнего окна → новое состояние и действия оболочки. */
export function windowsFired(w: WindowsState, fired: readonly string[], who: ProvWho | null): { state: WindowsState; actions: Action[] } {
  let s: WindowsState = { ...w };
  const actions: Action[] = [];
  for (const id of fired) {
    if (s.menuExit) { if (id === 'confirm-yes' || id === 'confirm-no') s = { ...s, menuExit: false }; continue; } // Yes — выхода из программы нет
    const pe = s.provExit;
    if (!pe) continue;
    if (pe.confirm) {
      if (id === 'confirm-yes') { // 0x7c0 / 0x7bc
        if (who) actions.push({ type: 'command', command: { type: pe.confirm === 'escape' ? 'provinceEscape' : 'provinceEmulate', ...who } });
        s = { ...s, provExit: null };
      } else if (id === 'confirm-no') s = { ...s, provExit: { ...pe, confirm: null } };
      continue;
    }
    if (id === 'pexit-escape') s = { ...s, provExit: { ...pe, confirm: 'escape' } };
    else if (id === 'pexit-emulate') s = { ...s, provExit: { ...pe, confirm: 'emulate' } };
    else if (id === 'pexit-cancel') s = { ...s, provExit: null };
  }
  return { state: s, actions };
}

// ---------------------------------------------------------------- провинция: окно или выход сразу
const MAX_TRIBES = 11; // число: 11 списков людей провинции (cProvince +0x40b98, шаг 0x30)
const SKIP_TRIBE = 9; // число: племя 9 пропускается (FUN_081d7e40 — «t ≠ 9»)
const MISSION_TRIBE = 6; // число: племя 6 — Emulate выключена (FUN_08147e70(province+0x40cb8) = список 6)

const listEmpty = (l: ManList | undefined): boolean => !l || (l.groups.length === 0 && l.singles.length === 0);
const enteringTribes = (p: Province): Set<number> => {
  const out = new Set<number>();
  for (const e of p.enterPositions) for (const m of [...e.men.groups.flatMap(g => [g.leader, ...g.members]), ...e.men.singles] as Man[]) out.add(m.tribe);
  return out;
};

/**
 * hostilesPresent (cProvince vslot43 = FUN_081d7e40) 📖: есть люди игрока (список его племени или входящие отряды) и есть
 * люди другого племени t ≠ 9 (списки 0…10 или входящие). Части про миссии (провинция типа 0x2b с невыполненной миссией,
 * MissionList_AnyKeepsBattle) — у модуля миссий; списка миссий провинции (+0x40aa4) в сохранении ядра нет ❓ — не считаются.
 */
export function hostilesPresent(p: Province, player: number): boolean {
  const entering = enteringTribes(p);
  if (listEmpty(p.men[player]) && !entering.has(player)) return false;
  for (let t = 0; t < MAX_TRIBES; t++) {
    if (t === player || t === SKIP_TRIBE) continue;
    if (!listEmpty(p.men[t]) || entering.has(t)) return true;
  }
  return false;
}

/** Emulate выключена (cVOProvExit, Disable) 📖: Prophecy (scenarioId 0) и есть люди племени 6 (❓ смысл; миссии — ❓ см. выше). */
export const emulateOff = (s: GameState, p: Province): boolean => s.save.game.scenarioId === 0 && !listEmpty(p.men[MISSION_TRIBE]);
