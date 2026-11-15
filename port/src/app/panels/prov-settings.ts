// Game Settings из провинции (этап 16, кусок В2; критерии 7, 8). Чистый код.
//
// Открытие: кнопка верхней полосы провинции sound.raw (0x6c, 3; сообщение 0xba, клавиша o — +0x12798 = 0x1a, FUN_080bc060)
// → cVOProvince::Notify case 0xba (cVOProvince.c, 0x80c0f3a): new cOptionsPanel, FUN_08166950(p, 0) — аргумент 0: поле +0x78 = 0,
// времени не запирает (в Realm — 1: timeLock, cRealmMenu::Notify 0x8191d20); то же окно, что в Realm (view/panels/realm/settings.ts),
// MoveToCenter → (119, 102) ✅ кадры v2-modal.
//
// Модальность (критерий 8). Оба места открытия ставят окну +0x6e = 1 и вешают его в хвост детей корня экрана
// (раскрытый cIntuition::AddRequester(p, true): cRealmMenu::Notify 0x8191d20, cVOProvince::Notify 0x80c0f3a; Storage Limit —
// FUN_081ac4b0, обе ветки). cVObject::ProcessTree (libmvos 0x8cb80) обходит детей с хвоста и после ребёнка с +0x6e ≠ 0
// останавливается — событие (мышь, клавиши, кадр 0x40) до карты, полос и кнопок под окном не доходит. То есть Settings и
// Storage Limit **модальны** (запись этапа 14 «не модальны» — ошибка разбора). ✅ эталон (набор v2-modal): под открытым окном
// кнопка Info, клавиши p / o / i, правый клик по провинции (под окном и вне его), курсор у края карты провинции — ничего.
//
// Ввод окна (cOptionsPanel::Process 0x816a930, Notify 0x816a990): OK (id 0) и клавиши o / Escape / Return — записать настройки
// (+0x51 и .gamesettings, FUN_0817b230) и закрыть; флажки, строки сообщений, громкости — сразу; Scroll — только при OK.

import type { GameSettings } from '../../core/index.ts';
import type { InputEvent } from '../../input/index.ts';
import {
  KEY_ESCAPE, KEY_RETURN, panelAction, SETTINGS_HOTKEY, settingsClick, settingsCommit, settingsDragValue, settingsKnobAt,
  settingsPanel, settingsSlide, type PanelCtx, type SettingsUi,
} from '../../view/panels/index.ts';

/** Действие оболочки: настройки сразу в состояние; write — OK (ещё +0x51 и файл .gamesettings). */
export interface SettingsAction { type: 'settings'; settings: GameSettings; write: boolean }

/** Кнопка верхней полосы провинции, открывающая окно (provinceBarRegions: `prov-${id}`). */
export const PROV_SETTINGS_BUTTON = 'prov-sound';

/**
 * Событие ввода при открытом окне Settings (окно модально — больше никто его не получает). fired — сработавшие кнопки окна
 * (регионы settingsPanel). Возвращает окно (null — закрыто) и действия.
 */
export function settingsWindowInput(u: SettingsUi, e: InputEvent, fired: readonly string[], c: PanelCtx): { ui: SettingsUi | null; actions: SettingsAction[] } {
  const actions: SettingsAction[] = [];
  const panel = settingsPanel(u);
  let s: SettingsUi | null = u;
  const close = (x: SettingsUi) => { actions.push({ type: 'settings', settings: settingsCommit(x), write: true }); return null; };
  for (const id of fired) {
    if (!s) break;
    const a = panelAction(panel, c, id);
    if (!a) continue;
    if (a.ui === 'settings-ok') s = close(s);
    else if (a.ui === 'settings-click') {
      const n = settingsClick(s, id);
      if (n) { s = n; actions.push({ type: 'settings', settings: n.settings, write: false }); } // Notify 0x816a990 — сразу
    }
  }
  if (s && e.kind === 'key' && !fired.length && (e.code === SETTINGS_HOTKEY || e.code === KEY_ESCAPE || e.code === KEY_RETURN)) s = close(s); // Process 0x816a930
  if (s && e.kind === 'down' && e.button === 0) { const k = settingsKnobAt(c, s, e.x, e.y); if (k) s = { ...s, drag: k }; } // cVODragBox
  else if (s?.drag && (e.kind === 'move' || e.kind === 'up')) {
    let ns = settingsSlide(s, s.drag.slider, settingsDragValue(c, s.drag, e.x));
    if (e.kind === 'up') ns = { ...ns, drag: null };
    if (ns.settings !== s.settings) actions.push({ type: 'settings', settings: ns.settings, write: false });
    s = ns;
  }
  return { ui: s, actions };
}
