// Счётчик ссылок на людей cManREF / manRefs (0x8601108, int[]) — этап 26, `stages/26-battle-exact/out/notes-manrefs.md`.
// Призрак (doing 10) удаляется, только когда manRefs[номер] == 0: в кадре (cMan::Process → vslot 8) и в сутках
// (Province_EatHealBirth 0x81db7e0). Порт не ведёт счётчик инкрементами — он равен «держатели сейчас + сдвиг»:
//   - держатели — поля, которые пишут ++/-- парой (список — notes-manrefs.md §1): у человека +0x10d target, +0x10f
//     attackTarget, +0x187 shooter, +0x9c userCmdMan, осмотр +0x19c → +0x39 найденный, у иезуита — второй осмотр +0x249,
//     у строевого командира +0x213 rangeAttacker; снаряды cMissile (+0xc стрелок, +0xe цель); узлы боевого ИИ (шов aiRefs);
//   - сдвиг `GameState.manRefBias[номер]` — то, что оригинал меняет в счётчике без держателя: обмен счётчиков при повышении
//     Man_CloneAsCaste 0x81bed40 (manRefs[новый] ⇄ manRefs[старый], а держатели номера остаются при номере) ✅ c2.
// Выход игрока из провинции (FUN_081c9da0 → ChangeToEmuMode 0x80965a0 у всех людей списков, и призраков) отпускает осмотр,
// userCmdMan, attackTarget, target, shooter; снаряды удаляются со списком ufoList. Остаются rangeAttacker (vslot15(0) у
// cFormationLeader ничего не делает — так в коде) и встроенный осмотр иезуита (+0x249, только деструктор) 📖 ✅ c2: в закрытой
// провинции 32 держит только призрак №285 (rangeAttacker = 760).
// Всё это — живое состояние: в .tsg не пишется, после Load счётчики пусты (как у оригинала: cManREF в потоке нет).

import { IS_LEADER_CASTE, type GameState, type Man, type Province } from '../core/index.ts';
import { menOfFrame } from './grid.ts';
import { isMissile, liveOf, provLive } from './live.ts';
import type { MoveCtx } from './move.ts';

declare module '../core/state.ts' {
  interface GameState {
    /** manRefs[номер] − держатели номера (сдвиг от обмена счётчиков при повышении). Вне .tsg. Этап 26. */
    manRefBias?: Record<number, number>;
  }
}

declare module './live.ts' {
  interface ManCombat {
    /** cFormationLeader +0x213 rangeAttacker — кто стрелял в отряд (cManREF; vslot15 0x80aee50). Этап 26. */
    rangeAttacker?: number;
  }
}

/** Открыта ли провинция (люди в реальном режиме): иначе живые поля боя уже отпущены ChangeToEmuMode. */
const isOpen = (s: GameState, province: number): boolean => s.screen.kind === 'province' && s.screen.province === province;

/** Держатели номера `idx` среди людей провинции и снарядов: `open` — провинция открыта (все поля), иначе — только поля,
 *  которые ChangeToEmuMode не отпускает 📖. */
export function holders(p: Province, idx: number, open: boolean): number {
  if (!idx) return 0;
  let n = 0;
  for (const { man } of menOfFrame(p)) {
    const lv = man.combat;
    if (!lv) continue;
    if (lv.rangeAttacker === idx) n++;
    const ft = lv.ft;
    if (ft?.look2?.found === idx) n++;
    if (lv.master === idx) n++; // хозяин ягуара +0x20c — выход не отпускает (этап 41)
    if (!open) continue;
    if (lv.rt.shooter === idx) n++;
    if (lv.mv.userCmd?.man === idx) n++;
    if (ft && ft.target === idx) n++;
    if (ft && ft.attackTarget === idx) n++;
    if (ft && ft.look.found === idx) n++;
  }
  if (open) for (const u of provLive(p).ufos ?? []) if (isMissile(u)) n += (u.shooter === idx ? 1 : 0) + (u.target === idx ? 1 : 0);
  return n;
}

const biasOf = (s: GameState, idx: number): number => s.manRefBias?.[idx] ?? 0;

/** manRefs[idx] в кадре провинции: держатели + узлы ИИ (шов aiRefs) + сдвиг. */
export function refCount(c: MoveCtx, idx: number): number {
  return holders(c.p, idx, true) + (c.aiRefs?.(idx) ?? 0) + biasOf(c.s, idx);
}

/** Есть ли ссылки на человека (manRefs ≠ 0; отрицательный счётчик — тоже «есть», так в коде: удаление при == 0) 📖. */
export function referenced(c: MoveCtx, idx: number): boolean {
  return refCount(c, idx) !== 0;
}

/** Шов ядра manReferenced (этап 20, Р-4; этап 26): manRefs ≠ 0 у человека провинции. В закрытой провинции (сутки Realm) —
 *  держатели, которых выход не отпустил, + сдвиг; боевого ИИ там нет (удалён при выходе) 📖 ✅ c2 won → won2. */
export function referencedIn(s: GameState, province: number, idx: number): boolean {
  const p = s.save.game.realm.provinces.items[province];
  return holders(p, idx, isOpen(s, province)) + biasOf(s, idx) !== 0;
}

/** Обмен счётчиков в Man_CloneAsCaste 0x81bed40 (после Man_Die/Man_Vaporize старого): manRefs[новый] := manRefs[старый],
 *  manRefs[старый] := manRefs[новый] (номера тоже меняются: новый объект получает номер `kept`, призрак — `ghost`), а
 *  держатели остаются при номерах. `before` — счётчики номеров до повышения: [kept, ghost]. Вызывать после обмена номеров,
 *  когда держатели уже такие, как после него 📖 ✅ c2: №286/287 (Init), 298, 308, 321 (бой) — призраки со счётчиком 1, 1, 1,
 *  2, 3 без держателей; №276, 285, 280, 281 — отрицательные после ухода держателей. */
export function swapRefs(c: MoveCtx, kept: number, ghost: number, before: readonly [number, number]): void {
  const bias = (c.s.manRefBias ??= {});
  const hk = refCount(c, kept) - biasOf(c.s, kept), hg = refCount(c, ghost) - biasOf(c.s, ghost);
  bias[kept] = before[1] - hk;
  bias[ghost] = before[0] - hg;
  if (!bias[kept]) delete bias[kept];
  if (!bias[ghost]) delete bias[ghost];
}

/** Man_TakeMissileHit 0x8097c90 (до урона): живой стрелок — живая жертва в строю (vslot36: cFormationLeader.formationLeading)
 *  → её rangeAttacker; жертва не командир, её командир в строю → его rangeAttacker (vslot15 0x80aee50: прежний отпускается) 📖. */
export function noteRangeAttacker(c: MoveCtx, victim: Man, shooter: Man | null): void {
  if (!shooter || !alive(shooter) || !alive(victim)) return;
  let leader: Man | null = null;
  if (victim.formationLeading) leader = victim;
  else if (!IS_LEADER_CASTE[victim.caste]) { const l = c.leaderOf(victim); if (l?.formationLeading) leader = l; }
  if (leader) liveOf(leader).rangeAttacker = shooter.index;
}

/** ClearManArrays FUN_080b2000 (конец vslot17 строя, каждый кадр у командира с подчинёнными): rangeAttacker := 0 📖. */
export function clearRangeAttacker(leader: Man): void {
  if (leader.combat?.rangeAttacker) leader.combat.rangeAttacker = 0;
}

const alive = (m: Man): boolean => m.cur[0] > 0 && m.doing !== 2 && m.doing !== 10; // число: doing 2 умирает, 10 призрак
