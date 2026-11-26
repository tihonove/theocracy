// Титры после победы (этап 30, критерий 8): как листает оригинал 📖. cMissionHandler::vslot4(2) 0x8217bc0: окно YOU WIN
// (FUN_0820f500) → ролик end.mpg (FUN_0817bbe0; порт роликов не играет — как у эталона без файла ролика: «no movie found»,
// музыка не останавливается — cCDPlayer::Stop только при найденном ролике, music-code.md §4) → титры FUN_08145920 → выход;
// дальше главное меню ✅ (С17 этапа 12, сцена win этапа 28).
// FUN_08145920 (_other/08140000-0814ffff.c:538…762) — свой цикл: кадр экрана, сообщения; любое сообщение от объекта id 5
// (cCreditBitmap) — выход. Своего FUN_081a3a70 у цикла нет — музыку он не трогает (app/session.ts musicScreen → null).
// cCreditBitmap::vslot2 0x82d1ed0 (cCreditBitmap.c:16…82), сообщения ввода:
//   клавиша (тип 8): код 0x51 (Space) → счётчик +1; код 1 (Escape) → сообщение родителю (выход); прочие — ничего;
//   мышь (тип 4): параметр 0 (нажатие левой) → счётчик +1; параметр 2 (нажатие правой — так 4/2 понимают этапы 16, 21:
//     cVOLittleSlider, cBigMap) → выход; отпускание (параметр 1) — ничего. Мышь и Escape эталоном не проверены —
//     stages/30-playthrough-2/out/assumptions.md.
// cCreditBitmap::vslot1 0x82d1fa0 (рисование): счётчик ≥ 9 → сообщение родителю (выход) — после 9-й картинки следующий кадр
// выходит в меню. Таймер FUN_081f57d0/FUN_081f5860 (+0x74) только сбрасывается — автосмены картинок нет 📖.

import type { InputEvent } from '../input/index.ts';
import { CREDITS_FILES } from '../view/index.ts';

export interface Credits {
  /** Счётчик cCreditBitmap +0x70: номер картинки (0…8). */
  index: number;
}

const SPACE = 0x51, ESCAPE = 1; // число: eKeyCode Space, Escape (cCreditBitmap::vslot2: тип 8, параметр 0x51 / 1)
const LEFT = 0, RIGHT = 2; // число: кнопки мыши (MouseEvent.button) — сообщение 4, параметр 0 / 2

export const creditsStart = (): Credits => ({ index: 0 });

/** Ввод экрана титров → новое состояние или null (выход: Escape, правая кнопка или все картинки пролистаны). */
export function creditsInput(c: Credits, e: InputEvent): Credits | null {
  let next = c.index;
  if (e.kind === 'key') {
    if (e.code === ESCAPE) return null;
    if (e.code === SPACE) next++;
  }
  else if (e.kind === 'down') {
    if (e.button === RIGHT) return null;
    if (e.button === LEFT) next++;
  }
  if (next >= CREDITS_FILES.length) return null; // vslot1: счётчик ≥ 9 — выход в том же кадре
  return next === c.index ? c : { index: next };
}
