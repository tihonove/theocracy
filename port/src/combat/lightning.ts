// Молния cLightningUFO — объект ufoList провинции, шаг 11 кадра (как снаряды, missiles.ts). Разбор —
// stages/23-mechanics/out/lightning.md; пометки: ✅ эталон / 📖 код / ❓ предположение.
//   • создают трое (все — new 0x18 байт и prov.vslot +0x9c «в ufoList, в хвост»):
//     — cMI_Spears_of_Lightning::vslot4 0x81fe700 (ModifyDamageDealt предмета 27, надет): в клетке ЦЕЛИ удара; урон
//       возвращается как был. vslot4 зовут Man_TakeMeleeHit (ближний), ctor cMissile 0x814c190 (бросок: при ВЫЛЕТЕ, до
//       постановки снаряда в список — снимок ATT +0x49) и Man_TakeSpellHit (заклинание владельца);
//     — FUN_080a9bb0 (приказ «телепорт», userCmd 4): в клетке человека до переноса;
//     — cMan::Process, ветка mode 9 (телепорт удался): в найденной клетке после переноса;
//   • ctor 0x820dd80: точка = точка клетки людей на виде (u − v)·16, (u + v)·10 (как cellPx), кадр +0xc = 0;
//   • cLightningUFO::vslot2 0x820e260 (шаг): кадр < кадров light.sp0 − 1 → кадр + 1, остаётся; иначе — удалить.
//     Кадров 18 — объект живёт 18 шагов (кадры 0…17). Ни урона, ни ГСЧ, ни звука — только вид (vslot3 0x820de60).

import { cellPx } from './missiles.ts';
import { LIGHTNING_RECTS } from './lightning.gen.ts';
import { provLive } from './live.ts';
import type { MoveCtx } from './move.ts';

/** cLightningUFO (0x18 байт) 📖: +0xc кадр анимации (u32), +0x10/+0x14 точка в пикселях вида. */
export interface LightningUfo { lightning: number; x: number; y: number }
/** Молния в ufoList: у неё поле lightning (у снаряда — kind-число, у дракона — kind-строка, у заклинания — spell). */
export const isLightningUfo = (u: object): u is LightningUfo => 'lightning' in u;

/** Кадров анимации light.sp0 (cAnimBitmap +0x38 @0x865f2f8) 📖 ✅ файл. */
export const LIGHTNING_FRAMES = LIGHTNING_RECTS.length;

/** ctor 0x820dd80: молния в клетке людей (x, y), кадр 0 📖. */
export function newLightning(x: number, y: number): LightningUfo {
  const [px, py] = cellPx(x, y);
  return { lightning: 0, x: px, y: py };
}

/** cLightningUFO::vslot2 0x820e260: true — удалить (кадр дошёл до последнего), иначе кадр + 1 (сравнение беззнаковое) 📖. */
export function lightningStep(u: LightningUfo): boolean {
  if (u.lightning >>> 0 < LIGHTNING_FRAMES - 1) { u.lightning++; return false; }
  return true;
}

/** new cLightningUFO(клетка) + prov.vslot +0x9c: молния в хвост ufoList провинции 📖. */
export function addLightning(c: Pick<MoveCtx, 'p'>, x: number, y: number): LightningUfo {
  const u = newLightning(x, y);
  (provLive(c.p).ufos ??= []).push(u);
  return u;
}
