// Бой на кадре провинции (этап 8): живое состояние боя (Man.combat, Province.combat — модуль боя, в .tsg не пишется) →
// то, что рисует вид провинции этапа 6 (вид правил не знает: он получает позу людей и список спрайтов снарядов).
//   поза человека — шаг анимации +0x120 (Man.combat.mv.frame) и направление +0xf7 (Man.dir): кадр .spn действия doing
//     (стоит, идёт, умирает, удар, выстрел — CASTE_ANIMS вида) листается так же, как у оригинала (cMan::Process) 📖;
//     сдвиг идущего между клетками (FUN_080997e0 — от +0x120/+0x121/+0x168) не разобран — человек рисуется в своей клетке ❓;
//   снаряды ufoList — место по cMissile FUN_0814c860 📖: точка = старт + пройдено·вектор/длина − высота дуги; дуга: v0 =
//     ⌊⌊длина/скорость⌋/2⌋·3 (+0x45), за вызов высота += v, v −= 3 (+0x47 = 3); направление кадра — FUN_08146500 от прошлой
//     точки к новой на 32 направления (угол от «вверх» по часовой; округление ⌊n·θ/2π + 0.5⌋ ❓ — режим FPU не задан явно).
//     Живое состояние порта хранит только «пройдено» (после шага) — место и дугу на последнем вызове считаем отсюда.

import type { Man, Province } from '../core/index.ts';
import { isSpellUfo, type Missile } from '../combat/index.ts';
import { ARROW_SPN, BULLET_RAW, CASTE_ANIMS, menOnMap, missileFiles, ROCKET_SPN, SPEAR_SPN, type MissileSprite } from '../view/province/index.ts';

/** Поза человека для вида (people.ts PeopleOptions.pose): шаг анимации из живого состояния; нет его — как в сохранении. */
export function combatPose(m: Man): { step: number; dir: number } | undefined {
  const mv = m.combat?.mv;
  return mv ? { step: mv.frame, dir: m.dir } : undefined;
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
export const missileSprites = (p: Province): MissileSprite[] => (p.combat?.ufos ?? []).filter((u): u is Missile => !isSpellUfo(u)).map(missileSprite);

/** Файлы боя на кадре: все действия анимаций каст, что есть на карте (смена действия не ждёт загрузки), и снаряды. */
export function combatFiles(p: Province): string[] {
  const s = new Set<string>(missileFiles());
  for (const m of menOnMap(p)) for (const v of CASTE_ANIMS[m.caste] ?? []) for (const spn of Object.values(v)) { s.add(spn); s.add(spn.replace(/\.spn$/, '.idx')); }
  return [...s];
}
