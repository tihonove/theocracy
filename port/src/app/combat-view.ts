// Бой на кадре провинции (этап 8): живое состояние боя (Man.combat, Province.combat — модуль боя, в .tsg не пишется) →
// то, что рисует вид провинции этапа 6 (вид правил не знает: он получает позу людей и список спрайтов снарядов).
//   поза человека — шаг анимации +0x120 (Man.combat.mv.frame) и направление +0xf7 (Man.dir): кадр .spn действия doing
//     (стоит, идёт, умирает, удар, выстрел — CASTE_ANIMS вида) листается так же, как у оригинала (cMan::Process) 📖;
//     у идущего — ещё длина анимации +0x121 и накопитель шага +0x168: вид рисует его со сдвигом между клетками
//     (FUN_080997e0, core walkShift; ✅ запись эталона stages/18-feedback/out/original.md); работника, которого ведёт
//     экономика (шов stepToward, driven = false), шагает модуль экономики — поля шага из его живого состояния (workWalkAnim);
//   невидимость hideTime/revealTime (+0xe0/+0xe4) — в позе, для Man_IsVisibleToPlayer вида (этап 33, fog.ts manSight);
//   снаряды ufoList — место по cMissile FUN_0814c860 📖: точка = старт + пройдено·вектор/длина − высота дуги; дуга: v0 =
//     ⌊⌊длина/скорость⌋/2⌋·3 (+0x45), за вызов высота += v, v −= 3 (+0x47 = 3); направление кадра — FUN_08146500 от прошлой
//     точки к новой на 32 направления (угол от «вверх» по часовой; округление ⌊n·θ/2π + 0.5⌋ ❓ — режим FPU не задан явно).
//     Живое состояние порта хранит только «пройдено» (после шага) — место и дугу на последнем вызове считаем отсюда.

import type { Man, Province } from '../core/index.ts';
import { driven, isMissile, type Missile } from '../combat/index.ts';
import { dragonFiles, hasDragon } from './dragon-view.ts';
import { hasPunt, puntFiles } from './punt-view.ts';
import { lightningFiles } from './lightning-view.ts';
import { wallFiles } from './wall-view.ts';
import { workWalkAnim } from '../economy/index.ts';
import { animUfoFiles, ARROW_SPN, BULLET_RAW, CASTE_ANIMS, menOnMap, missileFiles, ROCKET_SPN, SPEAR_SPN, type ManPose, type MissileSprite } from '../view/province/index.ts';

const DOING_WALK = 1; // число: cMan.doing 1 — идёт

/** Поза человека для вида (people.ts PeopleOptions.pose): шаг анимации и поля шага из живого состояния (бой; идущий
 *  работник экономики — экономика); нет его — как в сохранении (без сдвига). */
export function combatPose(m: Man): ManPose | undefined {
  const mv = m.combat?.mv, rt = m.combat?.rt;
  const hide = rt ? { hideTime: rt.hideTime, revealTime: rt.revealTime } : undefined; // этап 33: невидимость +0xe0/+0xe4 (засада в лесу, Moon5)
  if (m.doing === DOING_WALK && m.work && (!mv || !driven(m))) {
    const a = workWalkAnim(m)!;
    return { step: a.frame, dir: m.dir, endFrame: a.endFrame, stepAcc: a.stepAcc, hide };
  }
  return mv ? { step: mv.frame, dir: m.dir, endFrame: mv.endFrame, stepAcc: mv.stepAcc, hide } : undefined;
}

const DIRS = 32; // число: FUN_08146500(…, 0x20) — направлений у снаряда
const ARC_STEP = 3; // число: cMissile +0x47 = 3 (FUN_0814c6d0)
const ARC_MUL = 3, ARC_DIV = 2; // число: +0x45 = (длина / скорость / 2)·3 (FUN_0814c6d0)
const ARROW = 0, SPEAR = 1, BIG = 3; // число: вид снаряда vslot10 (missiles.ts модуля боя)
const C_DRAGONKILLER = 40; // число: каста '(' — cRocket

/** FUN_08146500: направление от a к b (0 — вверх, по часовой), 32 доли ❓ округление. */
export function missileDir(ax: number, ay: number, bx: number, by: number): number {
  let th: number;
  if (ay < by) th = bx < ax ? Math.PI + Math.atan((ax - bx) / (by - ay)) : bx === ax ? Math.PI : Math.PI / 2 + Math.atan((by - ay) / (bx - ax)); // число: углы FUN_08146500 (π/2, π, 3π/2), округление +0.5; дуга — ½ и треугольная сумма
  else if (ay === by) th = (ax < bx ? Math.PI : Math.PI * 3) / 2; // число: углы FUN_08146500 (π/2, π, 3π/2), округление +0.5; дуга — ½ и треугольная сумма
  else if (ax < bx) th = Math.atan((bx - ax) / (ay - by));
  else if (ax === bx) th = 0;
  else th = (Math.PI * 3) / 2 + Math.atan((ay - by) / (ax - bx)); // число: углы FUN_08146500 (π/2, π, 3π/2), округление +0.5; дуга — ½ и треугольная сумма
  return Math.floor((DIRS * th) / (2 * Math.PI) + 0.5) % DIRS; // число: углы FUN_08146500 (π/2, π, 3π/2), округление +0.5; дуга — ½ и треугольная сумма
}

/** Точка снаряда после k-го вызова FUN_0814c860 (k ≥ 1). */
function missileAt(u: Missile, k: number): { x: number; y: number } {
  const done = Math.min((k - 1) * u.speed, u.len);
  const v0 = Math.trunc(Math.trunc(u.len / u.speed) / ARC_DIV) * ARC_MUL;
  const n = k - 1, h = n * v0 - (ARC_STEP * n * (n - 1)) / 2; // высота перед k-м вызовом: Σ_{i<k−1} (v0 − 3i) // число: углы FUN_08146500 (π/2, π, 3π/2), округление +0.5; дуга — ½ и треугольная сумма
  return { x: Math.trunc((done * u.dx) / u.len) + u.sx, y: Math.trunc((done * u.dy) / u.len) + u.sy - h };
}

/** Спрайт снаряда (cArrow/cSpear/cRocket — кадр по направлению; cBullet — точка bullet.raw). */
export function missileSprite(u: Missile): MissileSprite {
  const k = Math.max(1, Math.ceil(u.done / Math.max(1, u.speed)));
  const p = missileAt(u, k), q = k > 1 ? missileAt(u, k - 1) : { x: u.sx, y: u.sy };
  const file = u.kind === ARROW ? ARROW_SPN : u.kind === SPEAR ? SPEAR_SPN : u.kind === BIG && u.caste === C_DRAGONKILLER ? ROCKET_SPN : BULLET_RAW;
  return { file, frame: missileDir(q.x, q.y, p.x, p.y), x: p.x, y: p.y };
}

/** Снаряды провинции в порядке ufoList. */
export const missileSprites = (p: Province): MissileSprite[] => (p.combat?.ufos ?? []).filter(isMissile).map(missileSprite);

/** Файлы боя на кадре: все действия анимаций каст, что есть на карте (смена действия не ждёт загрузки), и снаряды. */
export function combatFiles(p: Province): string[] {
  const s = new Set<string>(missileFiles());
  for (const f of animUfoFiles()) s.add(f); // этап 25: gunshoot/musketshoot/gunboom/musketboom.spn
  if (hasDragon(p)) for (const f of dragonFiles()) s.add(f); // этап 23: дракон М6
  if (hasPunt(p)) for (const f of puntFiles()) s.add(f); // этап 23: лодка испанцев
  for (const f of lightningFiles()) s.add(f); // этап 23: молния (Spears of Lightning, телепорт) — посреди боя
  for (const f of wallFiles()) s.add(f); // этап 51: обрушение стены М11 — посреди визита
  for (const m of menOnMap(p)) for (const v of CASTE_ANIMS[m.caste] ?? []) for (const spn of Object.values(v)) { s.add(spn); s.add(spn.replace(/\.spn$/, '.idx')); }
  return [...s];
}
