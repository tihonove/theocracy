// Экономика открытой провинции (cProvince в «реальном режиме», realMode +0x400fb = 1) 📖 — заготовка для куска В.
// Чем отличается от суточного Emulate закрытой (pass.ts):
//   • вход (cProvince::vslot1 0x81c81d0): наместник Governor_Run (провинция игрока с наместником), затем Emulate(сегодня),
//     EatHealBirth(сегодня), UpdateBirthRate; после — FUN_081ca040 (люди без места → на карту, ядро placemen.ts).
//     Emulate/EatHealBirth здесь за 0 суток (lastEmulateDay уже = сегодня после прохода Realm) — только сдвигают дату;
//   • пока игрок внутри, время Realm заперто: Building_Emulate (выработка за игровые секунды) НЕ зовётся. Кадр
//     cProvince::Do (FUN_081da420) для зданий зовёт FUN_081b5ba0: vslot1 (звук; у шахты — стадия картинки по тем, кто
//     внутри) и Building_DispatchCarriers 0x81b6d70 (носильщики: доля TRANSPORT_PERCENT назначенных рабов носит продукт
//     в склад / сырьё и стройматериал из ближайшего здания); выработку и стройку двигают сами люди внутри зданий
//     (работа cMan_Slave/мастеров, Man_DropResource 0x80aaee0 — сдача груза в здание) — модуль людей (этап 8) ❓ не разобрано.
// Здесь — то, что не требует движения людей: вход и стадия шахты в кадре.

import type { GameState, SimContext } from '../core/index.ts';
import { C } from './ids.ts';
import { masterCasteOf, specOf } from './buildings.ts';
import { emulateProvince } from './pass.ts';
import { eatHealBirth } from './food.ts';
import { governorRun, hasGovernor } from './governor.ts';

/** Экономика входа в провинцию (часть cProvince::vslot1 0x81c81d0 до FUN_081ca040) 📖. */
export function enterProvinceEconomy(s: GameState, index: number, ctx: SimContext): void {
  const p = s.save.game.realm.provinces.items[index];
  if (p.owner === s.save.game.playerTribe && hasGovernor(p)) governorRun(s, index, ctx);
  emulateProvince(s, index, s.save.game.realm.day, ctx);
  eatHealBirth({ st: s, p, index, params: ctx.params, ctx }, s.save.game.realm.day);
}

/** Кадр экономики открытой провинции (часть cProvince::Do FUN_081da420 → FUN_0813c1b0 → FUN_081b5ba0 по зданиям) 📖:
 *  у шахты (cMineBuilding::vslot1 0x81bdac0) стадия 0 → 1, если внутри раб или шахтёр. Носильщики
 *  (Building_DispatchCarriers) и работа людей внутри зданий — с модулем людей (кусок В) ❓. */
export function provinceFrame(s: GameState, index: number, _ctx: SimContext): void {
  const p = s.save.game.realm.provinces.items[index];
  for (const b of p.buildings) {
    if (specOf(b.type).kind !== 'mine' || b.stage !== 0) continue;
    const master = masterCasteOf(b);
    const inside = (p.men[b.tribe]?.singles ?? []).some(m => m.building === b.index && (m.caste === C.Slave || m.caste === master));
    if (inside) b.stage = 1;
  }
}
