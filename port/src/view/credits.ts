// Титры (этап 30, критерий 8) — экран FUN_08145920 📖: свой cScreen 800×600 с курсором cSprClick DAT_086456a0 (move.spn —
// как у окна конца партии), один объект cCreditBitmap (id 5) во весь экран. Его рисование cCreditBitmap::vslot1 0x82d1fa0:
// счётчик +0x70 < 9 → картинка DAT_085c0cc0 + 0x4c·счётчик в (0,0) без прозрачности (vslot +0x18 экрана, режим 0); картинки —
// статическая инициализация 0x8145xxx (_other/08140000-0814ffff.c:818…834): data/credits/1.raw … 9.raw.
// Кадры ✅ work/28-verify-late/scenes/win/run-after-end-0…8.png = work/12-missions/scenarios/after-win/{win-ok,credits-0…7}.png
// (tests/credits.test.ts). Кто листает — app/credits.ts.

import { blit, type Frame } from './frame.ts';
import type { Resources } from './resources.ts';

/** Картинки титров по порядку (DAT_085c0cc0 … DAT_085c0f20, шаг 0x4c). */
export const CREDITS_FILES: readonly string[] = Array.from({ length: 9 }, (_, i) => `data/credits/${i + 1}.raw`); // число: 9 картинок (счётчик < 9 в vslot1)

/** Кадр титров: картинка `index` (0…8) во весь экран. Не загружена или index вне 0…8 — кадр не трогается (false). */
export function paintCredits(f: Frame, res: Resources, index: number): boolean {
  const path = CREDITS_FILES[index];
  if (!path || !res.has(path)) return false;
  const img = res.image(path);
  blit(f, img, 0, 0, img.pal, 'copy');
  return true;
}
