// Вспышки выстрела и взрывы cAnimUFO (stages/25-animations/out/anim-ufo.md §2) — живое состояние провинции, в .tsg не
// пишется (cProvince::Save 0x81ec650 не трогает ufoList 📖). Единственный создатель — cBullet::vslot2 0x8257fc0 (пушка,
// мушкетёры). ГСЧ не тратят 📖. Шаг — cAnimUFO::vslot2 0x814ca70: кадр += шаг, удалить, когда кадр ≥ числа кадров спрайта
// (удаление — в том же кадре, до рисования). Рисует вид (view/province/ufoanim.ts).
//   У оригинала узел стоит в ufoList (хвост, cProvince::vslot37 0x81ee6b0). Порт держит его отдельным списком
//   ProvinceCombat.anims, чтобы не менять порядок ufoList снарядов, заклинаний, дракона и молнии (их «последний ли» в обходе
//   считается без вспышек — как было до этапа 25 ❓). Правило «шагает ли узел в кадре создания» (обход берёт следующий ДО
//   шага текущего, новый — в хвост) повторено точно: номер вставки `seq` общий у снарядов и вспышек.

import type { AnimUfo, AnimFx, Missile, ProvinceCombat } from './live.ts';

/** Число кадров спрайта (+0x38 cData_AnimBitmap) — из файлов data/bullet/*.spn (парсер этапа 2; tests/anim-ufo.test.ts
 *  сверяет с файлами) 📖. */
export const ANIM_UFO_FRAMES: Readonly<Record<AnimFx, number>> = { gunshoot: 512, musketshoot: 136, gunboom: 28, musketboom: 9 }; // число: кадров в файлах .spn
/** Режим cAnimUFO +0x18: у всех узлов cBullet::vslot2 — 1 (PutAnimBitmapAdd_I, сложение) 📖. */
export const ANIM_UFO_ADD = 1; // число: режим 1 — сложение
/** Шаг кадра вспышки выстрела (cAnimUFO(…, dir, 8)): 8 направлений в одном файле 📖. */
export const FLASH_STEP = 8; // число: шаг кадра вспышки
/** Шаг кадра взрыва (cAnimUFO(…, 0, 1)) 📖. */
export const BOOM_STEP = 1; // число: шаг кадра взрыва

/** Новый номер вставки в ufoList (общий счётчик снарядов и вспышек). */
export function nextSeq(pc: ProvinceCombat): number { pc.seq = (pc.seq ?? 0) + 1; return pc.seq; }

/** cAnimUFO::cAnimUFO 0x814ca00 + cProvince::vslot37: узел в хвост. */
export function addAnim(pc: ProvinceCombat, fx: AnimFx, x: number, y: number, frame: number, step: number): AnimUfo {
  const a: AnimUfo = { fx, frame, step, mode: ANIM_UFO_ADD, x, y, seq: nextSeq(pc) };
  (pc.anims ??= []).push(a);
  return a;
}

/** Создатель `u` шагнул в обходе ufoList. Новые узлы (с номера `from` списка вспышек) шагают в этом же кадре, если у оригинала
 *  за `u` в списке кто-то есть: `last` — `u` последний среди снарядов/заклинаний порта; вспышка, вставленная после `u`
 *  (seq больше), тоже стоит за ним 📖. Иначе — ждут следующего кадра (hold). */
export function holdNew(pc: ProvinceCombat, u: Missile, from: number, last: boolean): void {
  const list = pc.anims ?? [];
  if (list.length <= from) return;
  const behind = list.slice(0, from).some(a => a.seq > (u.seq ?? 0));
  if (last && !behind) for (let i = from; i < list.length; i++) list[i].hold = true;
}

/** cAnimUFO::vslot2 у всех узлов (после обхода снарядов; порядок шага на картинку не влияет): кадр += шаг, кадр ≥ числа
 *  кадров — удалить; ждущий кадра создания — только снять отметку 📖. */
export function animFrame(pc: ProvinceCombat): void {
  if (!pc.anims?.length) return;
  pc.anims = pc.anims.filter(a => {
    if (a.hold) { delete a.hold; return true; }
    a.frame += a.step;
    return a.frame < ANIM_UFO_FRAMES[a.fx];
  });
}
