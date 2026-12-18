// Снаряды на карте провинции — «НЛО» ufoList (cProvince::Paint 0x81d93b0, шаг 6: FUN_081da310 — vslot3 каждого cUFO с
// окном карты provinceMapVO+0x28 и камерой +0x40dc0), только ближний вид. Вид правил не знает: что и где рисовать,
// даёт приложение (src/app/combat-view.ts считает место и направление по живому состоянию боя ядра).
//   cArrow::vslot3 0x8257690 (так же cSpear, cRocket): кадр data/bullet/<вид>.spn номер = направление +0x42 (32 направления,
//     FUN_08146500), PutAnimBitmap (vslot 0x34, прозрачный 0) в (точка +0x20/+0x24 − камера + окно) + смещение кадра 📖;
//   cBullet (мушкет, пушка): data/8/bullet/bullet.raw (2×2) в ту же точку ❓ (vslot3 cBullet не разобран — как cArrow
//     без направления); вспышки gunshoot/musketshoot, взрывы gunboom/musketboom — cAnimUFO, ufoanim.ts (этап 25).

import { blit, type BlitMode, type Frame } from '../frame.ts';
import type { Resources } from '../resources.ts';
import { cellIndex, type Grid, type Pt, type Rect } from './geometry.ts';
import { manCellAt } from './anim.ts';
import { cellVisible, manToCell, type Visibility } from './fog.ts';
import { PASSABLE } from './tables.gen.ts';
import { edgeOfWorld } from './terrain.ts';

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
  /** Рисовать, только если клетка карты под точкой в карте и видна (u32 [4] & 0x1fff ≠ 0 — счётчик глаз) — как
   *  cMapAnim::vslot3 (anim.ts paintMapAnims); у звёзд Stars1 (cSpell_Stars1::vslot9 0x8266fa0, этап 71). */
  onCell?: boolean;
  /** Точка проверки клетки (`onCell`), если не точка рисования: у Moon1 — цель (+0x361, +0x365 − 15), а рисуется — posX/posY
   *  (cSpell_Moon1::vslot9 0x8262120, этап 71). */
  cellAt?: { x: number; y: number };
  /** С `onCell`: ещё и «можно встать» по байту [0] клетки (DAT_084c9320; край мира — байт | 0x80 — нет) — корни Nature3
   *  (cSpell_Nature3::vslot9 0x826de90, этап 71). Нет байтов карты — не проверяется. */
  ground?: boolean;
}

const edges = new WeakMap<Grid, Uint8Array>();
/** Клетка карты под точкой мира — земля (DAT_084c9320 ≠ 0, не край мира). */
export function onGroundCell(x: number, y: number, grid: Grid, flags: Uint8Array): boolean {
  const m = manCellAt(x, y), c = manToCell(m.x, m.y), i = cellIndex(grid, c.x, c.y);
  let e = edges.get(grid);
  if (!e) { e = edgeOfWorld(grid); edges.set(grid, e); }
  return !e[i] && !!PASSABLE[flags[i] ?? 0];
}

/** Клетка карты под точкой мира в карте и видна (cSpell_Stars1::vslot9 0x8266fa0: клетка людей ⌊(8y ± 5x)/0xa0⌋ → клетка
 *  карты DAT_0865a420; 0 ≤ X < W, 0 ≤ Y < H; (клетка+4) & 0x1fff ≠ 0). Отрицательная клетка людей — нет (у оригинала индекс
 *  таблицы читался бы вне границ ❓; такие точки — за барьером края мира). Нет карты — проверки нет. */
export function onVisibleCell(x: number, y: number, grid: Grid | undefined, vis: Visibility | undefined): boolean {
  if (!grid) return true;
  const m = manCellAt(x, y);
  if (m.x < 0 || m.y < 0) return false;
  const c = manToCell(m.x, m.y);
  if (c.x < 0 || c.x >= grid.w || c.y < 0 || c.y >= grid.h) return false;
  return cellVisible(vis, cellIndex(grid, c.x, c.y));
}

/** FUN_081da310 → cUFO::vslot3: снаряды по порядку списка. `grid`/`vis` — сетка карты и туман для спрайтов с `onCell`;
 *  `flags` — байты [0] клеток карты (для `ground`). */
export function paintMissiles(f: Frame, res: Resources, list: readonly MissileSprite[], view: Pt, win: Rect, grid?: Grid, vis?: Visibility, flags?: Uint8Array): void {
  for (const u of list) {
    if (!res.has(u.file)) continue;
    if (u.onCell && !onVisibleCell((u.cellAt ?? u).x, (u.cellAt ?? u).y, grid, vis)) continue;
    if (u.onCell && u.ground && grid && flags && !onGroundCell((u.cellAt ?? u).x, (u.cellAt ?? u).y, grid, flags)) continue;
    const sx = u.x - view.x + win.x, sy = u.y - view.y + win.y;
    if (u.file.endsWith('.raw')) { const img = res.image(u.file); blit(f, img, sx, sy, img.pal, 'key', win); continue; }
    const s = res.sprite(u.file), fr = s.sprite.frames[u.frame];
    if (!fr) continue;
    const pal = u.pal && res.has(u.pal) ? res.image(u.pal).pal : s.pal[0] ?? (res.has(SCREEN_PALETTE) ? res.image(SCREEN_PALETTE).pal : undefined);
    if (pal) blit(f, fr, sx + fr.x, sy + fr.y, pal, u.mode ?? 'key', win);
  }
}
