// Снаряды на карте провинции — «НЛО» ufoList (cProvince::Paint 0x81d93b0, шаг 6: FUN_081da310 — vslot3 каждого cUFO с
// окном карты provinceMapVO+0x28 и камерой +0x40dc0), только ближний вид. Вид правил не знает: что и где рисовать,
// даёт приложение (src/app/combat-view.ts считает место и направление по живому состоянию боя ядра).
//   cArrow::vslot3 0x8257690 (так же cSpear, cRocket): кадр data/bullet/<вид>.spn номер = направление +0x42 (32 направления,
//     FUN_08146500), PutAnimBitmap (vslot 0x34, прозрачный 0) в (точка +0x20/+0x24 − камера + окно) + смещение кадра 📖;
//   cBullet (мушкет, пушка): data/8/bullet/bullet.raw (2×2) в ту же точку ❓ (vslot3 cBullet не разобран — как cArrow
//     без направления); вспышки gunshoot/musketshoot, взрывы gunboom/musketboom — cAnimUFO, ufoanim.ts (этап 25).

import { blit, type BlitMode, type Frame } from '../frame.ts';
import type { Resources } from '../resources.ts';
import type { Pt, Rect } from './geometry.ts';

export const ARROW_SPN = 'data/bullet/arrow.spn';
export const SPEAR_SPN = 'data/bullet/spear.spn';
export const ROCKET_SPN = 'data/bullet/rocket.spn';
export const BULLET_RAW = 'data/8/bullet/bullet.raw';
/** Палитра экрана — у спрайтов снарядов своей нет (SPR1 ❓ как у знаков жрецов) — people.ts SCREEN_PALETTE. */
const SCREEN_PALETTE = 'data/8/pointer.raw';

export const missileFiles = (): string[] => [ARROW_SPN, SPEAR_SPN, ROCKET_SPN, BULLET_RAW, SCREEN_PALETTE];

/** Что нарисовать: файл (.spn — кадр `frame`; .raw — картинка) в точке мира ближнего вида (x, y). */
export interface MissileSprite {
  file: string; frame: number; x: number; y: number;
  /** Палитра — картинка .raw (у кадров .sp0 заклинаний своей нет: data/spell/<имя>.raw 1×1 с палитрой, этап 9). */
  pal?: string;
  /** Режим вывода (по умолчанию key — как cArrow::vslot3). */
  mode?: BlitMode;
}

/** FUN_081da310 → cUFO::vslot3: снаряды по порядку списка. */
export function paintMissiles(f: Frame, res: Resources, list: readonly MissileSprite[], view: Pt, win: Rect): void {
  for (const u of list) {
    if (!res.has(u.file)) continue;
    const sx = u.x - view.x + win.x, sy = u.y - view.y + win.y;
    if (u.file.endsWith('.raw')) { const img = res.image(u.file); blit(f, img, sx, sy, img.pal, 'key', win); continue; }
    const s = res.sprite(u.file), fr = s.sprite.frames[u.frame];
    if (!fr) continue;
    const pal = u.pal && res.has(u.pal) ? res.image(u.pal).pal : s.pal[0] ?? (res.has(SCREEN_PALETTE) ? res.image(SCREEN_PALETTE).pal : undefined);
    if (pal) blit(f, fr, sx + fr.x, sy + fr.y, pal, u.mode ?? 'key', win);
  }
}
