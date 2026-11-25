// Лодка испанцев cPunt на кадре провинции (этап 23): живое состояние миссий (Province.punts, missions/punt.ts) → спрайты
// вида снарядов (view/province/missiles.ts paintMissiles — шаг «--paintufo» cProvince::Paint 0x81d93b0, только ближний вид).
//   cPunt::vslot3 0x817a490 📖: кадр +0xc punt_anim.spn — PutAnimBitmap (cGD vtable +0x34, прозрачный 0), затем тот же
//   кадр punt_shadow.spn — PutAnimBitmapSub (cGD vtable +0x44: экран − источник по каналам), оба в (точка +0x10/+0x14 −
//   камера + окно карты) + смещение кадра; отсечение — окном карты. Палитры — свои у .spn.
// Порядок в ufoList: лодка встаёт в конец списка в конце входа — раньше снарядов и заклинаний кадра, поэтому рисуется первой.

import type { Province } from '../core/index.ts';
import type { Punt } from '../missions/index.ts';
import type { MissileSprite } from '../view/province/index.ts';

export const PUNT_ANIM = 'data/8/punt/punt_anim.spn';
export const PUNT_SHADOW = 'data/8/punt/punt_shadow.spn';

/** Два спрайта лодки: корпус (ключ) и тень (вычитание). */
export const puntSprite = (u: Punt): MissileSprite[] => [
  { file: PUNT_ANIM, frame: u.frame, x: u.x, y: u.y, mode: 'key' },
  { file: PUNT_SHADOW, frame: u.frame, x: u.x, y: u.y, mode: 'sub' },
];

/** Спрайты лодок провинции по порядку ufoList. */
export const puntSprites = (p: Province): MissileSprite[] => (p.punts ?? []).flatMap(puntSprite);

/** Есть ли лодка (файлы грузятся, только когда она есть). */
export const hasPunt = (p: Province): boolean => (p.punts?.length ?? 0) > 0;

export const puntFiles = (): string[] => [PUNT_ANIM, PUNT_SHADOW];
