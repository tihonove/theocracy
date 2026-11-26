// Вспышки выстрела и взрывы cAnimUFO на карте провинции (этап 25, stages/25-animations/out/anim-ufo.md §2): узел живого
// состояния боя (кадр, режим, точка мира) → спрайт для paintMissiles (missiles.ts). Вид правил не знает: что есть узел,
// решает модуль боя (src/combat/animufo.ts); здесь — только файл, кадр, точка, режим.
//   cAnimUFO::vslot3 0x814cae0: экран = точка − камера + окно + смещение кадра, отсечение по окну; режим +0x18:
//   0 → +0x34 ключ, 1 → +0x40 Add, 2 → +0x44 Sub, 3 → +0x3c Alfa (у всех узлов cBullet::vslot2 — 1); палитра — своя у .spn
//   (последний аргумент 0); тумана и тени нет 📖.

import type { BlitMode } from '../frame.ts';
import type { MissileSprite } from './missiles.ts';

/** Узел cAnimUFO так, как его видит вид (поля — ProvinceCombat.anims модуля боя). */
export interface AnimUfoNode { fx: string; frame: number; mode: number; x: number; y: number }

const DIR = 'data/bullet/';
/** Спрайты cAnimUFO (FUN_08259750 — загрузка: DAT_0866f500 gunshoot, DAT_0866f4a0 musketshoot, DAT_0866f5c0 gunboom,
 *  DAT_0866f560 musketboom) 📖. */
export const ANIM_UFO_FX = ['gunshoot', 'musketshoot', 'gunboom', 'musketboom'] as const;
/** Режим поля +0x18 → вывод cGD (таблица режимов anim-ufo.md) 📖. */
export const ANIM_UFO_MODES: readonly BlitMode[] = ['key', 'add', 'sub', 'alfa'];

export const animUfoFile = (fx: string): string => `${DIR}${fx}.spn`;
export const animUfoFiles = (): string[] => ANIM_UFO_FX.map(animUfoFile);

/** cAnimUFO::vslot3: спрайт узла (режим вне 0…3 — у оригинала ничего не рисуется → null). */
export function animUfoSprite(a: AnimUfoNode): MissileSprite | null {
  const mode = ANIM_UFO_MODES[a.mode];
  return mode ? { file: animUfoFile(a.fx), frame: a.frame, x: a.x, y: a.y, mode } : null;
}

/** Спрайты узлов по порядку списка. */
export const animUfoSprites = (list: readonly AnimUfoNode[] | undefined): MissileSprite[] =>
  (list ?? []).map(animUfoSprite).filter((s): s is MissileSprite => s !== null);
