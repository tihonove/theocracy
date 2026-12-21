// Окна выхода главного меню и провинции (этап 14, кусок В): состояние в оболочке, ввод, рисование. Чистый код.
// Источники — view/panels/windows/exit.ts и stages/14-panels/src/notes/windows-exit.md. Окно Realm (cVOExit) — в стеке
// окон Realm (realm.ts).
//
//   Меню, пункт Exit (cApplication.c:4213): cConfirmVO «menu_text_confirmexit» (MoveToCenter, +0x72 = 0). Yes в оригинале —
//     выход из программы (сообщение 8); в браузере программы нет — Yes закрывает окно (решение порта, out/assumptions.md, «Окна»).
//     No / Escape — закрыть.
//   Провинция, Escape и кнопка upper/map.raw (FUN_081e72f0): нет чужих (hostilesPresent = 0) — выход в Realm сразу; иначе
//     cVOProvExit (без timeLock — провинция живёт под окном ✅ кадры). Escape (кнопка, Return) → cConfirmVO «бегство» в
//     (300, 315); Emulate → cConfirmVO «эмуляция»; Cancel (Escape) — закрыть. Yes подтверждения — команда ядра
//     provinceEscape / provinceEmulate (исполнит модуль боя) и закрыть оба окна; No — закрыть подтверждение.

import type { Command, GameState, Province } from '../../core/index.ts';
import { listEmpty } from '../../view/panels/province/hostiles.ts';
import type { Region } from '../../input/index.ts';
import type { Frame, Resources } from '../../view/index.ts';
import { paintPanel, panelRegions, panelUiIdle, settingsPanel, settingsPressed, STUB_VALUES, type Panel, type PanelCtx, type SettingsUi } from '../../view/panels/index.ts';
import { battleStatPanel, confirmPanel, pausePanel, provExitPanel, type BattleStatData, type ConfirmKind } from '../../view/panels/windows/index.ts';
import { charPanel, CHARPANEL_CLOSE } from '../../view/panels/province/charpanel.ts';
import type { Action } from '../shell.ts';

/** Открытые окна оболочки (сериализуемо; в .tsg не попадает). */
export interface WindowsState {
  /** cConfirmVO главного меню. */
  menuExit?: boolean;
  /** cVOProvExit: подтверждение поверх (null — нет); Emulate выключена. */
  provExit?: { confirm: 'escape' | 'emulate' | null; emulateOff: boolean } | null;
  /** cConfirmVO подтверждения действия панели (снос постройки — кнопка dem, cVOBldPanel::Notify 0xc3): Yes — команда. */
  confirm?: { kind: ConfirmKind; command: Command } | null;
  /** Окно итогов боя cVOBattleStat (этап 8): модально, провинция под ним стоит (свой цикл FUN_081d81d0); Ok — закрыть. */
  battleStat?: BattleStatData | null;
  /** Game Settings из провинции (кнопка sound / o; этап 16, В2 — prov-settings.ts): модально, времени не запирает. */
  settings?: SettingsUi | null;
  /** Окно паузы провинции cPausePanel (этап 69: Backspace — FUN_080ff010): свой цикл — партия стоит; Resume (кнопка,
   *  BackSpace, Return) — закрыть. */
  pause?: boolean;
  /** Этап 85 (замечание 56): окно Character Info cVOCharPanel — человек (Man.index) открытой провинции. Модально (+0x6e = 1: ввод
   *  только окну), игра под ним идёт (своего цикла нет — провинция считает кадры ✅ research.md §4); Close / Escape / пробел — закрыть. */
  charPanel?: { man: number } | null;
}
export const windowsOpen = (w: WindowsState | undefined): boolean => !!(w && (w.menuExit || w.provExit || w.confirm || w.battleStat || w.settings || w.pause || w.charPanel));

/** Окна в порядке отрисовки (последнее — верхнее, ему ввод). */
export function windowStack(w: WindowsState | undefined): Panel[] {
  const out: Panel[] = [];
  if (w?.charPanel) out.push(charPanel(w.charPanel.man)); // этап 85: окно провинции — под окнами, что откроются поверх (итоги боя)
  if (w?.battleStat) out.push(battleStatPanel(w.battleStat));
  if (w?.settings) out.push(settingsPanel(w.settings));
  if (w?.pause) out.push(pausePanel());
  if (w?.menuExit) out.push(confirmPanel('menu'));
  if (w?.confirm) out.push(confirmPanel(w.confirm.kind));
  if (w?.provExit) {
    out.push(provExitPanel(w.provExit.emulateOff));
    if (w.provExit.confirm) out.push(confirmPanel(w.provExit.confirm as ConfirmKind));
  }
  return out;
}

/** Контекст вида окна: окна выхода состояние партии не читают (только строки .sdb и картинки). Этап 85: окну Character Info нужна
 *  партия — `game` (контекст панелей провинции: состояние, провинция, племя); нет — окно рисует только то, что без человека. */
export function windowCtx(res: Resources, focus: string | null = null, down: string | null = null, game?: PanelCtx | null): PanelCtx {
  const g = game ? { state: game.state, province: game.province, tribe: game.tribe, params: game.params } : { state: null as unknown as GameState, province: 0, tribe: 0 };
  return { ...g, res, values: STUB_VALUES, ui: { ...panelUiIdle(), focus, down } };
}

/** Кнопки верхнего окна (модально: только они). */
export function windowRegions(w: WindowsState | undefined, res: Resources, game?: PanelCtx | null): Region[] {
  const top = windowStack(w).at(-1);
  return top ? panelRegions(top, windowCtx(res, null, null, game)) : [];
}

/** Нарисовать окна: верхнему — фокус и нажатая кнопка. */
export function paintWindows(f: Frame, w: WindowsState | undefined, res: Resources, focus: string | null, down: string | null, game?: PanelCtx | null): void {
  const st = windowStack(w);
  st.forEach((p, i) => {
    const c = windowCtx(res, i === st.length - 1 ? focus : null, i === st.length - 1 ? down : null, game);
    paintPanel(f, p, p.id === 'settings' && w?.settings ? { ...c, ui: { ...c.ui, pressed: settingsPressed(w.settings) } } : c); // флажки и столбцы строк
  });
}

/** Где открыто окно провинции: для команды бегства/эмуляции. */
export interface ProvWho { tribe: number; province: number }

/** Сработавшие кнопки верхнего окна → новое состояние и действия оболочки. */
export function windowsFired(w: WindowsState, fired: readonly string[], who: ProvWho | null): { state: WindowsState; actions: Action[] } {
  let s: WindowsState = { ...w };
  const actions: Action[] = [];
  for (const id of fired) {
    if (s.pause && !s.menuExit && !s.confirm && !s.provExit) { if (id === 'pause-resume') s = { ...s, pause: false }; continue; } // этап 69: cPausePanel::Notify
    if (s.battleStat && !s.menuExit && !s.confirm && !s.provExit) { if (id === 'bstat-ok') s = { ...s, battleStat: null }; continue; } // этап 8
    if (s.charPanel && !s.menuExit && !s.confirm && !s.provExit) { if (id === CHARPANEL_CLOSE) s = { ...s, charPanel: null }; continue; } // этап 85: Notify 99 → +0x4c = 1
    if (s.menuExit) { if (id === 'confirm-yes' || id === 'confirm-no') s = { ...s, menuExit: false }; continue; } // Yes — выхода из программы нет
    if (s.confirm) { // Yes (0x29a → 0xc4): FUN_080fa880 убирает подпанели, снос vtable+0xf8 — команда ядра; No — закрыть
      if (id === 'confirm-yes') actions.push({ type: 'command', command: s.confirm.command });
      if (id === 'confirm-yes' || id === 'confirm-no') s = { ...s, confirm: null };
      continue;
    }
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
const MISSION_TRIBE = 6; // число: племя 6 — Emulate выключена (FUN_08147e70(province+0x40cb8) = список 6)

/** hostilesPresent (FUN_081d7e40) — в виде панелей (нужна и панели постройки). */
export { hostilesPresent } from '../../view/panels/province/hostiles.ts';

/** Emulate выключена (cVOProvExit, Disable) 📖: Prophecy (scenarioId 0) и есть люди племени 6 (❓ смысл; миссии — ❓ см. выше). */
export const emulateOff = (s: GameState, p: Province): boolean => s.save.game.scenarioId === 0 && !listEmpty(p.men[MISSION_TRIBE]);
