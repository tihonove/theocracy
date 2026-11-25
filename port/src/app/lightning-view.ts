// Молния cLightningUFO на кадре провинции (этап 23): живое состояние боя (ufoList, combat/lightning.ts) → спрайт вида
// снарядов (view/province/missiles.ts paintMissiles: кадр .sp0 в точке мира ближнего вида + смещение кадра).
//   cLightningUFO::vslot3 0x820de60 📖: кадр +0xc анимации light.sp0 (@0x865f2c0) в точке +0x10/+0x14 со сдвигом рамки
//     кадра (+0x40 [кадр].x/y), отсечение по окну; вывод — vslot +0x40 поверхности с последним аргументом 0 (как у
//     cDragon/cDragonSplash: прозрачный 0, без таблицы смешения — у заклинаний cSpell там таблица @0x86412fc).
//   Палитра — своей у light.sp0 нет (.raw в data/spell нет) ❓: берётся палитра экрана, как у снарядов без своей.
// Слой app: модуль боя не правится, читаются его типы живого состояния.

import { LIGHTNING_FILE, type LightningUfo } from '../combat/index.ts';
import type { MissileSprite } from '../view/province/index.ts';

/** Спрайт молнии: кадр +0xc в точке +0x10/+0x14. */
export const lightningSprite = (u: LightningUfo): MissileSprite => ({ file: LIGHTNING_FILE, frame: u.lightning, x: u.x, y: u.y });

/** Файл анимации молнии (light.sp0, 31 КБ) — грузится с экраном провинции всегда: молния появляется посреди боя. */
export const lightningFiles = (): string[] => [LIGHTNING_FILE];
