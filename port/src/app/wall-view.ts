// Обрушение стены М11 cWallDestruct на кадре провинции (этап 51, кусок К): живое состояние миссий (Province.wallUfo,
// missions/descr/m11.ts) → спрайт вида снарядов (view/province/missiles.ts paintMissiles — шаг «--paintufo» cProvince::Paint
// 0x81d93b0, только ближний вид).
//   cWallDestruct::vslot3 0x8215700 📖: кадр +0x10 картинки DAT_08662f40 (cData_AnimBitmap «data/8/walldestruct.sp0»,
//   cMission_WallChecker.c — статический инициализатор) в (точка +0x14/+0x18 − камера + окно карты) + смещение кадра, отсечение
//   окном карты; вывод — cGD vtable +0x40 (PutAnimBitmapAdd_I: сложение с насыщением), последний аргумент 0 — своя палитра
//   файла. Тумана нет (vslot3 видимость не спрашивает).

import type { Province } from '../core/index.ts';
import type { MissileSprite } from '../view/province/index.ts';

export const WALL_DESTRUCT = 'data/8/walldestruct.sp0';

/** Спрайт cWallDestruct провинции (нет объекта — пусто). */
export function wallSprites(p: Province): MissileSprite[] {
  const u = p.wallUfo;
  return u ? [{ file: WALL_DESTRUCT, frame: u.counter, x: u.x, y: u.y, mode: 'add' }] : [];
}

export const wallFiles = (): string[] => [WALL_DESTRUCT];
