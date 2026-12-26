// Дракон М6 на кадре провинции (этап 23): живое состояние боя (ufoList, combat/dragon.ts) → спрайты вида снарядов
// (view/province/missiles.ts paintMissiles: кадр .spn в точке мира ближнего вида + смещение кадра, прозрачный 0).
// Наложение у всей семьи — сложение с насыщением, PutAnimBitmapAdd (cGD vtable +0x40: call *0x40 в 0x817863c, 0x8179cb3,
// 0x817923b) ✅ кадры эталона: спрайты тёмные, на экране — полупрозрачное сияние (этап 103, замечание 63; с ключом — чёрный дракон).
//   cDragon::vslot3 0x8178200: состояние 5 («нет») не рисуется; иначе кадр +0x7c анимации [состояние][направление]
//     (data/8/dragon/<состояние>_<направление>.spn) в точке +0x24/+0x28 📖;
//   cDragonBall::vslot3 0x8179810: кадр +0x10 по модулю числа кадров ball.spn в точке +0x24/+0x28 📖;
//   cDragonSplash::vslot3 0x8178e60: кадр +0x10 splash.spn в точке +0x14/+0x18 📖 (палитра — своя у .spn: последний аргумент вызова 0).
// Слой app: модуль боя не правится, читаются его типы живого состояния.

import type { Province } from '../core/index.ts';
import { DRAGON_BALL, DRAGON_BALL_FILE, DRAGON_FILES, DRAGON_SPLASH_FILE, DSTATE, isDragonUfo, type DragonUfo } from '../combat/index.ts';
import type { MissileSprite } from '../view/province/index.ts';

/** Спрайт объекта семьи дракона или null (дракон в состоянии «нет» — невидим). */
export function dragonSprite(u: DragonUfo): MissileSprite | null {
  if (u.kind === 'dragon') {
    if (u.state === DSTATE.none) return null;
    const file = DRAGON_FILES[u.state]?.[u.dir];
    return file ? { file, frame: u.frame, x: u.x, y: u.y, mode: 'add' } : null;
  }
  if (u.kind === 'ball') return { file: DRAGON_BALL_FILE, frame: u.frame % DRAGON_BALL.length, x: u.x, y: u.y, mode: 'add' };
  return { file: DRAGON_SPLASH_FILE, frame: u.frame, x: u.x, y: u.y, mode: 'add' };
}

/** Есть ли в провинции дракон, шар или взрыв. */
export const hasDragon = (p: Province): boolean => (p.combat?.ufos ?? []).some(isDragonUfo);

/** Файлы дракона (22 .spn, ~15 МБ) — грузятся, только когда он есть в провинции. */
export const dragonFiles = (): string[] => [...DRAGON_FILES.flat(), DRAGON_BALL_FILE, DRAGON_SPLASH_FILE];
