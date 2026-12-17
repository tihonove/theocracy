// Окно паузы провинции cPausePanel (этап 69: Backspace в провинции — FUN_081e2330 case 0x36, не сетевая игра → FUN_080ff010).
// Чистый код. Источник — theocracy.real 📖 (FUN_080ff010 cProvince.c; статическая инициализация 0x811…: pause_btn, pause_title,
// data/realm/panel/pausepanel.raw; cPausePanel.c, cVOResumeButt.c); ✅ кадр эталона x69_oracle.py pause.png — tests/hotkeys-69-pause-frame.test.ts:
//   окно cVOBitmap pausepanel.raw (+0x74 = 1 — AMask), размер — картинки (DAT_085a6a80/84: 199×116), MoveToCenter (дважды) —
//     по центру экрана (место из конструктора (0x84, 0x84) центровка переписывает);
//   cTextBox (0, 0x23, ширина окна, 0x1e) — строка pause_title, big_black.mft, по центру (FUN_0816d6b0(…, 0));
//   кнопка cVOResumeButt (cVOAButton) в (0x48, 0x4f): data/provinfo/g1.raw / g1b.raw, надпись pause_btn (small_black.mft),
//     звук button1.wav. cVOResumeButt::Process: клавиша BackSpace (0x36) или Return (0x48) — сообщение родителю; щелчок —
//     cVOAButton (тоже сообщение). cPausePanel::Notify — любое сообщение: +0x1f0 := 0 — цикл окна кончается.
//   Окно — свой цикл (как итоги боя): партия стоит, пока его не закроют; звук на время окна — громкость 0 (SoundCard vslot
//     0x24), после — средняя прежних L/R (у порта не приглушается ❓ — out/differences.md этапа 69).

import type { Panel } from '../panel.ts';
import { BIG_BLACK, centered, G1, G1B, paintTextBox, SMALL_BLACK } from '../realm/common.ts';

export const PAUSE_BG = 'data/realm/panel/pausepanel.raw';
const SIZE = { w: 199, h: 116 }; // число: pausepanel.raw 199×116 (заголовок mhwanh) — размер окна = картинки (DAT_085a6a80, DAT_085a6a84)
const TITLE = { x: 0, y: 0x23, h: 0x1e }; // число: cTextBox (0, 0x23, w, 0x1e)
export const PAUSE_BUTTON_AT = { x: 0x48, y: 0x4f }; // число: cVOAButton (0x48, 0x4f)
const KEY_BACKSPACE = 0x36, KEY_RETURN = 0x48; // число: eKeyCode — cVOResumeButt::Process (0x36, 0x48)

/** Окно паузы (по центру кадра 800×600). Кнопка `pause-resume` — закрыть. */
export function pausePanel(): Panel {
  return {
    id: 'pause', rect: { ...centered(SIZE.w, SIZE.h), ...SIZE }, source: 'cPausePanel (FUN_080ff010; cVOResumeButt::Process 0x82d0460)',
    elements: () => [
      { kind: 'image', x: 0, y: 0, img: PAUSE_BG, mode: 'key' },
      { kind: 'custom', files: () => [BIG_BLACK],
        paint: (f, c, at) => paintTextBox(f, c.res.font(BIG_BLACK), c.res.str('pause_title'), { x: at.x + TITLE.x, y: at.y + TITLE.y, w: SIZE.w, h: TITLE.h }, 0) },
      { kind: 'button', id: 'pause-resume', x: PAUSE_BUTTON_AT.x, y: PAUSE_BUTTON_AT.y, img: G1, pressedImg: G1B, hotkey: KEY_BACKSPACE, extraHotkeys: [KEY_RETURN],
        ui: 'pause-resume', label: { font: SMALL_BLACK, text: c => c.res.str('pause_btn') } },
    ],
  };
}

export const pauseFiles = (): string[] => [PAUSE_BG, G1, G1B, BIG_BLACK, SMALL_BLACK];
