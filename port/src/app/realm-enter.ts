// Вход в провинцию правым кликом по карте Realm (этап 30, К6): FUN_081a9500 0x81a9500 (cBigMap, режим карты 0, правая кнопка —
// вызов с param_3 = 1, 0x81a9f16) 📖. Провинция под точкой → звук button3 (app/sound.ts), затем вход FUN_081fa470, только если
//   (владелец = игрок и realm+0x5c0 = 0 (FUN_081fcb40: счётчик осад)) или провинция «под атакой» (+0x40a31 ≠ 0)
//   (или gameInfo.flag50 ≠ 0 — сеть, в Prophecy 0);
// иначе в режиме 0 ничего не происходит (ветка режимов 1–3 — команды отрядов, здесь не она). +0x400fa ≠ 0 даёт предупреждение
// вместо входа — пишут только сценарии S3–S7, в Prophecy 0 (этап 24), не делается.
// ✅ эталон (work/0-oracle/runs/k6-new-11, k6-crash-11): новая партия, правый клик по 11 (владелец 7) и 22 (владелец 1) —
// остаёмся в Realm, Fatal нет; по своей 25 — вход.

import type { SaveData } from '../core/index.ts';

/** Пускает ли правый клик по карте Realm в провинцию `province` (FUN_081a9500, param_3 = 1) 📖. */
export function mapEnterAllowed(save: SaveData, province: number): boolean {
  const g = save.game, p = g.realm.provinces.items[province];
  if (!p) return false;
  if (p.underAttack !== 0) return true;
  return p.owner === g.playerTribe && g.realm.unk5c0 === 0;
}
