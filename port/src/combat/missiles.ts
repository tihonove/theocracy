// Снаряды (cMissile и наследники: cArrow, cSpear, cBullet, cRocket) — ufoList провинции, шаг 11 кадра (mechanics.md §1.1).
// Создаёт Man_StartAttack (vslot11 касты), летит по пикселям вида (cMissile ctor 0x814c190, FUN_0814c540, FUN_0814c6d0,
// FUN_0814c860), по прилёте — попадание (Man_TakeMissileHit): в цель, если она не призрак; ядро пушки — по площади
// (cBullet::vslot2 0x8257fc0). Пометки: ✅ эталон / 📖 код / ❓ предположение.

import type { Man, Params } from '../core/index.ts';
import { missileHit, bulletHits, bulletRingPercent, BULLET_RINGS } from './damage.ts';
import { ATT, isAlive } from './fighter.ts';
import { combatOf } from './formulas.ts';
import { heroDealt } from './heroes.ts';
import { HIT_MISSILE, itemsDealt } from './items.ts';
import { manAt, step } from './grid.ts';
import { isMissile, isSpellUfo, provLive, type Missile, type Ufo } from './live.ts';
import { dragonUfoStep } from './dragon.ts';
import { noteRangeAttacker } from './refs.ts';
import { spellUfoStep } from './cast.ts';
import { isLightningUfo, lightningStep } from './lightning.ts';
import { fighterFor, type MoveCtx } from './move.ts';
import { addAnim, animFrame, BOOM_STEP, FLASH_STEP, holdNew, nextSeq } from './animufo.ts';
import type { AnimFx } from './live.ts';

const CELL_W = 32, CELL_H = 20; // число: пикселей клетки людей вида (cManMatrix +0x40 = 0x20, +0x44 = 0x14 — FUN_0814b2a0)
const HALF = 2; // число: половина клетки
const PX_X = 16, PX_Y = 10; // число: точка клетки (u − v)·16, (u + v)·10 (FUN_0814c6d0)
const LEN_X = 5, LEN_Y = 8; // число: длина пути √((5·dx)² + (8·dy)²) (FUN_0814c6d0)
const ARROW = 0, SPEAR = 1, BULLET = 2, BIG = 3; // число: вид снаряда vslot10
const C_AGYUS = 16, C_MUSKETEER = 18, C_MAINMUSKETEER = 37, C_DRAGONKILLER = 40; // число: касты стрелков
const GHOST = 10; // число: doing 10 — призрак
const FULL = 100; // число: процент попадания в цель

type Offs = readonly (readonly [number, number])[];
/** Смещение старта от точки стрелка по его направлению (таблицы .bss, заполняют статические инициализаторы классов) 📖. */
const OFFS_ARROW: Offs = [[-8, -30], [9, -29], [22, -23], [21, -13], [7, -9], [-11, -9], [-23, -15], [-21, -25]]; // число: DAT_0866f220 (FUN_08257950)
/** Стрела и копьё героя (cHeroArrow 0x8257a60 ← cMan_Archer_Hero, cHeroSpear ← cMan_Spearman_Hero): свои таблицы старта
 *  (статические инициализаторы cHeroArrow.c, cHeroSpear.c), скорость — ARROW_SPEED / SPEAR_SPEED 📖, ✅ c2/B2 этапа 26 (копьё
 *  героя №768 попадает на кадр позже, чем со стартом обычного копья). */
const OFFS_HERO_ARROW: Offs = [[-7, -35], [11, -35], [27, -27], [25, -17], [9, -10], [-12, -11], [-27, -18], [-25, -29]]; // число: DAT_0866f2e0
const OFFS_HERO_SPEAR: Offs = [[5, -46], [30, -29], [40, -25], [25, -11], [-6, -8], [-33, -15], [-39, -30], [-25, -44]]; // число: DAT_0866f760
const C_SPEARMAN_HERO = 34, C_ARCHER_HERO = 35; // число: касты героев-стрелков (vslot11 → cHeroSpear / cHeroArrow)
const OFFS_SPEAR: Offs = [[3, -37], [25, -32], [32, -20], [21, -8], [-4, -4], [-27, -12], [-33, -24], [-19, -32]]; // число: DAT_0866f6a0 (cSpear.c)
const OFFS_ROCKET: Offs = [[0, -13], [9, -14], [12, -10], [5, -2], [0, 5], [-10, 0], [-13, -6], [-9, -10]]; // число: DAT_0866f820 (cRocket.c)
const OFFS_BULLET: Offs = [[0, -40], [30, -30], [40, 0], [30, 30], [0, 40], [30, -30], [-40, 0], [30, 30]]; // число: DAT_0866f460 (cBullet.c)
/** cBullet: первый кадр полёта — старт заново по таблице выстрела касты (вспышка cAnimUFO — вид) 📖. */
const OFFS_FIRE: Readonly<Record<number, Offs>> = {
  [C_AGYUS]: [[1, -9], [12, -5], [16, -1], [13, 4], [-2, 8], [-11, 5], [-16, 0], [-13, -5]], // число: DAT_0866f420
  [C_MUSKETEER]: [[0, -22], [17, -20], [23, -11], [17, -1], [0, 2], [-17, -2], [-24, -15], [-16, -20]], // число: DAT_0866f3e0
  [C_MAINMUSKETEER]: [[1, -28], [15, -20], [26, -14], [14, -4], [0, 0], [-15, -6], [-28, -15], [-21, -22]], // число: DAT_0866f3a0
};
/** Вспышка выстрела касты (cAnimUFO: DAT_0866f500 gunshoot, DAT_0866f4a0 musketshoot) и взрыв (DAT_0866f5c0 gunboom,
 *  DAT_0866f560 musketboom) — cBullet::vslot2 📖 (этап 25, anim-ufo.md §2). */
const FLASH: Readonly<Record<number, AnimFx>> = { [C_AGYUS]: 'gunshoot', [C_MUSKETEER]: 'musketshoot', [C_MAINMUSKETEER]: 'musketshoot' };
const BOOM: Readonly<Record<number, AnimFx>> = { [C_AGYUS]: 'gunboom', [C_MUSKETEER]: 'musketboom', [C_MAINMUSKETEER]: 'musketboom' };

/** Класс снаряда касты (vslot11): 0 cArrow, 1 cSpear, 2/3 cBullet, каста 40 — cRocket; герои 34/35 — cHeroSpear/cHeroArrow
 *  (свои смещения старта, скорость и попадание — как у cSpear/cArrow). */
function kindOf(caste: number): number { const k = combatOf(caste)?.missile ?? ARROW; return caste === C_DRAGONKILLER ? BIG : k; }
const isBullet = (k: number, caste: number) => k === BULLET || (k === BIG && caste !== C_DRAGONKILLER);
function speedOf(k: number, caste: number, P: Params): number {
  if (isBullet(k, caste)) return P.BULLET_SPEED;
  return k === SPEAR ? P.SPEAR_SPEED : k === BIG ? P.ROCKET_SPEED : P.ARROW_SPEED;
}
function offsOf(k: number, caste: number): Offs {
  if (caste === C_SPEARMAN_HERO) return OFFS_HERO_SPEAR;
  if (caste === C_ARCHER_HERO) return OFFS_HERO_ARROW;
  if (isBullet(k, caste)) return OFFS_BULLET;
  return k === SPEAR ? OFFS_SPEAR : k === BIG ? OFFS_ROCKET : OFFS_ARROW;
}

/** Точка клетки людей на виде: (u − v)·16, (u + v)·10, u = ⌊y/2⌋ + x, v = ⌊(y+1)/2⌋ − x − 1 📖. */
export function cellPx(x: number, y: number): [number, number] {
  const u = Math.floor(y / HALF) + x, v = Math.floor((y + 1) / HALF) - x - 1;
  return [(u - v) * PX_X, (u + v) * PX_Y];
}
/** Точка стрелка (FUN_0814c540): x·32 (−16 в нечётной строке) + 16, y·10 📖. */
export function shooterPx(x: number, y: number): [number, number] {
  return [x * CELL_W - ((y & 1) ? CELL_W / HALF : 0) + CELL_W / HALF, (CELL_H / HALF) * y];
}

/** FUN_0814c6d0: старт = точка стрелка + смещение; вектор до цели; длина = trunc(√((5dx)² + (8dy)²)) (RC = отсечение), 0 → 1;
 *  пройдено 0 и сразу шаг FUN_0814c860 📖. */
function aim(u: Missile, base: [number, number], off: readonly [number, number]): void {
  u.sx = base[0] + off[0]; u.sy = base[1] + off[1];
  const [tx, ty] = cellPx(u.tx, u.ty);
  u.dx = tx - u.sx; u.dy = ty - u.sy;
  u.len = Math.trunc(Math.sqrt((u.dx * LEN_X) ** 2 + (u.dy * LEN_Y) ** 2)) || 1; // число: квадрат; длина 0 → 1
  u.done = 0;
  advance(u);
}
/** FUN_0814c860: пройдено < длины — + скорость (не больше длины), 0; иначе 1 (прилетел) 📖. */
function advance(u: Missile): boolean {
  if (u.done < u.len) { u.done = Math.min(u.done + u.speed, u.len); return false; }
  return true;
}

/** Выстрел (vslot11 → cMissile ctor 0x814c190): цель — человек (клетка — его клетка сейчас), ATT запоминается с
 *  поправками предметов и героя стрелка против цели; без цели — к targetX/Y (ctor 0x814c3f0: ATT −1) 📖. В ufoList — в хвост. */
export function launch(c: MoveCtx, m: Man, t: Man | null): void {
  const k = kindOf(m.caste);
  const ft = m.combat?.ft;
  const u: Missile = {
    kind: k, shooter: m.index, target: t?.index ?? 0, caste: m.caste, tx: t ? t.x : ft?.targetX ?? 0, ty: t ? t.y : ft?.targetY ?? 0,
    bx: 0, by: 0, sx: 0, sy: 0, dx: 0, dy: 0, len: 1, done: 0, speed: speedOf(k, m.caste, c.params), att: -1, first: isBullet(k, m.caste),
  };
  if (t) {
    const s = fighterFor(c, m), v = fighterFor(c, t);
    u.att = heroDealt(s, v, itemsDealt(s, v, HIT_MISSILE, m.cur[ATT], c.env, c.world), c.params);
  }
  [u.bx, u.by] = shooterPx(m.x, m.y);
  aim(u, [u.bx, u.by], offsOf(k, m.caste)[m.dir & 7]); // число: & 7 — направление
  const pc = provLive(c.p);
  u.seq = nextSeq(pc); // этап 25: номер вставки (вспышки cAnimUFO — animufo.ts)
  (pc.ufos ??= []).push(u);
}

const byIdx = (c: MoveCtx, i: number): Man | null => (i ? c.g.byIndex.get(i) ?? null : null);

function hit(c: MoveCtx, u: Missile, v: Man, pct: number): void {
  const s = byIdx(c, u.shooter);
  noteRangeAttacker(c, v, s); // Man_TakeMissileHit: отряд жертвы запоминает стрелка (vslot15, cManREF; refs.ts) 📖
  const r = missileHit(fighterFor(c, v), s ? fighterFor(c, s) : null, pct, c.env, u.att, c.world);
  if (r) c.emit?.({ type: 'manHit', province: c.province, attacker: u.shooter, victim: v.index, damage: r.damage, kind: 'missile', killed: r.killed, x: v.x, y: v.y });
}

/** vslot2 снаряда за кадр; true — удалить 📖. cArrow/cSpear/cRocket 0x8257620/0x8259b20/0x825a4a0: долетел — попадание в
 *  цель (не призрак). cBullet 0x8257fc0: первый кадр — стрелка нет/не жив — удалить; касты 16/18/37 — старт по таблице
 *  выстрела; долетел: пушка (16) — клетка цели 100 % и кольца 1, 2 (100/2^k %) от (x − k, y) по 2k шагов в стороны 1, 3,
 *  5, 7, только врагам стрелка; мушкетёры (18, 37) — цель (не призрак) 100 %; прочие касты — ничего. */
export function ufoStep(c: MoveCtx, u: Missile): boolean {
  if (u.first) {
    u.first = false;
    const s = byIdx(c, u.shooter);
    if (!s || s.doing === GHOST || !isAlive(s)) return true;
    const fire = OFFS_FIRE[u.caste];
    if (fire) {
      // этап 25: вспышка cAnimUFO (Add, кадр0 = направление, шаг 8) в точке клетки стрелка сейчас + смещение выстрела 📖
      const d = s.dir & 7, [px, py] = cellPx(s.x, s.y); // число: & 7 — направление
      addAnim(provLive(c.p), FLASH[u.caste], px + fire[d][0], py + fire[d][1], d, FLASH_STEP);
      aim(u, [u.bx, u.by], fire[d]);
    }
  }
  if (!advance(u)) return false;
  const bang = () => c.emit?.({ type: 'missileHit', province: c.province, caste: u.caste, x: u.tx, y: u.ty }); // этап 21: gbullet.wav
  // этап 25: взрыв cAnimUFO в точке клетки цели (Add, кадр0 0, шаг 1) — до попаданий 📖
  const boom = () => { const [px, py] = cellPx(u.tx, u.ty); addAnim(provLive(c.p), BOOM[u.caste], px, py, 0, BOOM_STEP); };
  if (isBullet(u.kind, u.caste) && u.caste === C_AGYUS) { boom(); bang(); area(c, u); return true; }
  if (isBullet(u.kind, u.caste) && u.caste !== C_MUSKETEER && u.caste !== C_MAINMUSKETEER) return true;
  const t = byIdx(c, u.target);
  if (t && t.doing !== GHOST) { if (isBullet(u.kind, u.caste)) { boom(); bang(); } hit(c, u, t, FULL); }
  return true;
}

function area(c: MoveCtx, u: Missile): void {
  const s = byIdx(c, u.shooter);
  if (!s) return; // ❓ у оригинала — обращение к стрелку без проверки
  const one = (x: number, y: number, pct: number) => {
    const v = manAt(c.g, x, y);
    if (v && bulletHits(v.tribe, s.tribe, c.env)) hit(c, u, v, pct);
  };
  one(u.tx, u.ty, FULL);
  for (let k = 1; k < BULLET_RINGS; k++) {
    const pct = bulletRingPercent(k) & 0xff; // число: байт
    let p = { x: u.tx - k, y: u.ty };
    for (const d of [1, 3, 5, 7]) for (let i = 0; i < 2 * k; i++) { one(p.x, p.y, pct); p = step(p.x, p.y, d); } // число: стороны кольца, 2k шагов
  }
}

/** Шаг 11 кадра: снаряды, заклинания (cSpell::Process — шов магии, этап 9), дракон М6 с шаром и взрывом (dragon.ts) и
 *  молнии (lightning.ts) — этап 23 — по порядку вставки; вернувшие true — удаляются 📖. Обход cProvince::Do (0x81da420): «следующий» читается ДО шага
 *  текущего, новые встают в хвост — поэтому вставленный во время шага 11 (шар дракона, взрыв) шагает в этом же кадре,
 *  если вставивший был не последним, и со следующего кадра — если последним 📖 (из шага 11 вставляют семья дракона и молния —
 *  попаданием заклинания владельца Spears of Lightning). */
export function ufoFrame(c: MoveCtx): void {
  const pc = provLive(c.p);
  const list = (pc.ufos ??= []);
  const gone = new Set<Ufo>();
  for (let i = 0; i < list.length; i++) {
    const last = i + 1 >= list.length; // «следующего» нет — вставленные сейчас ждут следующего кадра
    const u = list[i];
    const from = pc.anims?.length ?? 0;
    const del = isSpellUfo(u) ? spellUfoStep(c, u.spell) : isLightningUfo(u) ? lightningStep(u) : isMissile(u) ? ufoStep(c, u) : dragonUfoStep(c, u);
    if (isMissile(u)) holdNew(pc, u, from, last); // этап 25: вспышки, вставленные этим снарядом
    if (del) gone.add(u);
    if (last) break;
  }
  pc.ufos = (pc.ufos ?? list).filter(u => !gone.has(u));
  animFrame(pc); // этап 25: cAnimUFO::vslot2 (animufo.ts)
}
