// Этап 69: кнопка боя провинции cVOBattleButton (клавиша w) — слой оболочки (вид + ввод), симуляцию не трогает.
// Источник — theocracy.real 📖 (cVOBattleButton.c, cVOProvince.c, cMan.c), эталоном не сверено ❓:
//   кнопка cVOAButton (0x262, 2) от нижней полосы cVOProvMsgBar (её ребёнок, cVOProvince::vslot2 — этап 81: на экране (610, 578),
//     view/province/panel.ts BATTLE_BUTTON) data/panel/battle0.raw / battle1.raw, сообщение 0xc4, горячая клавиша w (+0x12efc = 0x22),
//     подсказка battle_button (FUN_080bc060 → cVOBattleButton 0x80c1690); подписана на «battleonposition»;
//   «battleonposition» шлёт урон человеку (FUN_08097860 / FUN_08097c90 / FUN_08098180, после FUN_080988c0(−урон)), если
//     племя раненого — игрока: (x << 16) | y его клетки → FUN_080c1860: место (+0xf8, +0xfc) := клетка, счётчик +0x100 := 100;
//   Process (0x40, кадр провинции): счётчик ≠ 0 — −1; cVOProvince::vslot2 (0x40): счётчик 0 — кнопку убрать из дерева, иначе
//     подключить (не видна — ни щелчка, ни клавиши);
//   Paint: VM_GetFrameCounter() % 5 < 3 — рисуется (мигает: 3 кадра из 5);
//   cVOProvince::Notify 0xc4: камера к месту — FUN_081e74d0 (то же, что Tab / Ctrl + Tab: keygroups.ts cycleScroll).
// Порт: урон — событие боя manHit (victim), место — клетка раненого после такта ❓; счётчик кадров для мигания — кадры
// провинции ядра (screen.frames) ❓ (у оригинала — общий счётчик кадров игры).

import { menOf, type GameEvent, type Province } from '../core/index.ts';

export const BATTLE_FRAMES = 100; // число: FUN_080c1860 — +0x100 := 100
const BLINK_PERIOD = 5, BLINK_ON = 3; // число: cVOBattleButton::Paint — VM_GetFrameCounter() % 5 < 3

/** Кнопка боя: сколько кадров провинции ещё видна и клетка последнего раненого человека игрока. */
export interface BattleButton { left: number; x: number; y: number }

/** Кадры провинции `frames` (Process 0x40: −1 за кадр, не ниже 0) и события такта: ранен человек игрока в открытой
 *  провинции `province` — счётчик 100, место — клетка из события (последнее в такте). Племя жертвы: жив — среди людей игрока
 *  `p`, убит — событие manDied того же такта. */
export function battleButtonStep(b: BattleButton | undefined, frames: number, events: readonly GameEvent[], p: Province | undefined, province: number, playerTribe: number): BattleButton | undefined {
  let r = b && frames > 0 ? { ...b, left: Math.max(0, b.left - frames) } : b;
  const own = new Set(menOf(p?.men[playerTribe] ?? { groups: [], singles: [] }).map(m => m.index));
  for (const e of events) if (e.type === 'manDied' && e.province === province && e.tribe === playerTribe) own.add(e.man);
  for (const e of events) if (e.type === 'manHit' && e.province === province && own.has(e.victim)) r = { left: BATTLE_FRAMES, x: e.x, y: e.y };
  return r && r.left > 0 ? r : undefined;
}

/** Кнопка в дереве (счётчик ≠ 0) — её щелчок и клавиша w работают. */
export const battleShown = (b: BattleButton | undefined): boolean => !!b && b.left > 0;
/** Рисуется ли в этом кадре (мигание). */
export const battleBlinkOn = (b: BattleButton | undefined, frame: number): boolean => battleShown(b) && frame % BLINK_PERIOD < BLINK_ON;
