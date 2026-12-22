// Сервер осмотра (cLookAroundServer @0x859ae40, cLookAroundInterface) — mechanics.md §4.4. Кто кого видит: спираль
// смещений по round(√(i² + j²)) в повёрнутых осях сетки людей (FUN_08149690), обход до первого подходящего (FUN_08149990),
// проверка одного человека (тип 6, FUN_0814a930). Запросы человека — отложенные (задержка в кадрах, очередь сервера),
// проверки внутри шага человека — немедленные (их цена копится в сервере и уходит в квоту следующего обслуживания).
// Обслуживание — FUN_08066090 из конца cProvince::Do (шаг 18, вместе с очередью путей; порядок и повторы — frame.ts).
// Пометки: ✅ эталон / 📖 код / ❓ предположение.

import type { Man } from '../core/index.ts';
import { CAP_VISION } from './castes.gen.ts';
import { isEnemyTribe, type CombatEnv } from './fighter.ts';
import { isFighter } from './formulas.ts';
import type { MenGrid } from './grid.ts';
import { fightOf, liveOf, newLook, provLive, type LookReq, type ProvinceCombat } from './live.ts';

/** DAT_085a5870 = 3·CAP_VISION (FUN_080b7b40: `lea (%eax,%eax,2)` от 0x84c8631) — наибольший радиус осмотра 📖. */
export const MAXRAD = 3 * CAP_VISION; // число: 3·обзор (клеток карты → клеток людей)
const SIDE = 2 * MAXRAD + 1; // число: таблица расстояний (2·60 + 1)² (FUN_08149690: +0xc = 2·MAXRAD | 1)
const BORDER = 1; // число: край сетки в FUN_08149990 — годна клетка 1 < x < w − 1, 1 < y < h − 1
const PAIR = 2; // число: строки парами (линейный индекс y·w + x + (y >> 1))

export const LOOK = { enemy: 0, player: 1, form: 5, one: 6, prio: 8, all: 9, none: 10 } as const; // число: типы запроса +0x18 (FUN_08065f20)
/** Требуемые биты tribeMask: 0xd0000 — жив, виден, не отравлен (не игрок), 0xf0000 — и боец (игрок), 0x50000 — жив и
 *  виден (проверка одного), 0x10000 — жив (FUN_08065310, 08065490, 08065bc0) 📖. */
export const FLAGS = { enemy: 0xd0000, player: 0xf0000, seen: 0x50000, alive: 0x10000 } as const; // число: биты +0x1a0
const BIT_ALIVE = 0x10000, BIT_FIGHTER = 0x20000, BIT_VISIBLE = 0x40000, BIT_CLEAN = 0x80000; // число: биты tribeMask 16–19
const TRIBE_BITS = 0xffff; // число: младшие 16 бит — 1 << племя
const TRIBES = 11; // число: племена 0…10 (маска врагов, цикл bVar6 < 0xb)
const C_CHPRIEST = 27; // число: каста cMan_ChPriest (колбэк FUN_08244fa0: caste ≠ 0x1b)
const ALL_TRIBES = (1 << TRIBES) - 1; // 0x7ff — маска «все племена» осмотра тип 9 (Nature4 0x826f5c0, Soul6 0x82797b0)

/** Спираль (FUN_08149690): для d = 1…60 — строки r, затем столбцы c таблицы 121×121 с round(√((r−60)² + (c−60)²)) = d;
 *  смещение (c−60)·(w+1) + (r−60)·w, т. е. оси — направления 3 и 5 сетки людей. Таблица расстояний — для типа 6. */
interface Spiral { d: Uint8Array; j: Int16Array; i: Int16Array; dist: Uint8Array }
let spiral: Spiral | null = null;
function spiralTable(): Spiral {
  if (spiral) return spiral;
  const dist = new Uint8Array(SIDE * SIDE);
  for (let r = 0; r < SIDE; r++) for (let c = 0; c < SIDE; c++) dist[r * SIDE + c] = Math.round(Math.sqrt((r - MAXRAD) ** 2 + (c - MAXRAD) ** 2)); // число: квадрат (** 2)
  const d: number[] = [], j: number[] = [], i: number[] = [];
  for (let k = 1; k <= MAXRAD; k++)
    for (let r = 0; r < SIDE; r++) for (let c = 0; c < SIDE; c++)
      if (dist[r * SIDE + c] === k) { d.push(k); j.push(c - MAXRAD); i.push(r - MAXRAD); }
  return (spiral = { d: Uint8Array.from(d), j: Int16Array.from(j), i: Int16Array.from(i), dist });
}

/** tribeMask человека (+0x1a0): 1 << племя, 16 жив (Man_RecalcStats: hp ≥ 1), 17 боец (Man_PlaceOnMap), 18 виден,
 *  19 не отравлен (cMan::Process) 📖. */
export function tribeMask(m: Man): number {
  const ft = fightOf(m);
  let v = m.unk1a0 & (TRIBE_BITS | BIT_ALIVE); // бит 16 ведёт recalc (Man_RecalcStats)
  if (isFighter({ man: m, rt: liveOf(m).rt, leader: null, members: [] })) v |= BIT_FIGHTER;
  if (ft.visible) v |= BIT_VISIBLE;
  if (ft.clean) v |= BIT_CLEAN;
  return v >>> 0;
}

/** Маска врагов племени (FUN_08065310 и др.): племена 0…10, кроме своего, союзников (отношение 5) и 9 📖. */
export function enemyMask(tribe: number, env: CombatEnv): number {
  let v = 0;
  for (let t = 0; t < TRIBES; t++) if (t !== tribe && isEnemyTribe(tribe, t, env)) v |= 1 << t;
  return v;
}

/** FUN_08149990: первый человек на спирали с d < радиуса, у которого (mask & tribeMask) ≠ 0 и все флаги есть. Цена: +1 за
 *  смещение, +1 за занятую клетку. У края (проверка по строкам ±120 и x центра) — с проверкой 1 < x < w−1, 1 < y < h−1;
 *  иначе без проверки (при x ближе 60 к краю ряда смещение «заворачивает» на соседний ряд — так у оригинала 📖). */
export function lookSpiral(g: MenGrid, cx: number, cy: number, radius: number, mask: number, flags: number): { found: Man | null; cost: number } {
  const t = spiralTable();
  const w = g.w, h = g.h, L = cy * w + cx + (cy >> 1);
  const rowOf = (idx: number) => idx < 0 ? -1 : Math.floor((idx * PAIR + 1) / (w * PAIR + 1));
  const xOf = (idx: number, y: number) => idx - (y * w + (y >> 1));
  const span = (PAIR * w + 1) * MAXRAD;
  const top = L - span, bot = L + span, yt = rowOf(top), yb = rowOf(bot);
  const edge = yt < PAIR || xOf(top, yt) < PAIR || xOf(bot, yb) >= w - 1 || yb >= h - 1;
  let cost = 0;
  for (let k = 0; k < t.d.length && t.d[k] < radius; k++) {
    cost++;
    const idx = L + t.j[k] * (w + 1) + t.i[k] * w;
    if (edge) {
      const y = rowOf(idx), x = y < 0 ? -1 : xOf(idx, y);
      if (!(x > BORDER && y > BORDER && x < w - 1 && y < h - 1)) continue;
    }
    const n = g.occ[idx];
    if (!n) continue;
    const m = g.byIndex.get(n);
    if (!m) continue;
    cost++;
    const tm = tribeMask(m);
    if ((mask & tm) !== 0 && (tm & flags) === flags) return { found: m, cost };
  }
  return { found: null, cost };
}

/** FUN_0814aea0 (тип 9 «все вокруг», FUN_08065e10): все люди на спирали d < радиуса, у кого (mask & tribeMask) ≠ 0 и все
 *  флаги есть, по порядку обхода (обратный вызов магии всегда 0 — обход до конца). Край — как lookSpiral: у края сетки
 *  (проверка по строкам ±MAXRAD) клетка годна только при 1 < x < w−1, 1 < y < h−1 📖 (cLookAroundInterface.c FUN_0814aea0).
 *  `mask` по умолчанию — все племена 0…10 (0x7ff — Nature4/Soul6). */
export function lookAll(g: MenGrid, cx: number, cy: number, radius: number, flags: number, mask: number = ALL_TRIBES, pc?: ProvinceCombat): Man[] {
  const out: Man[] = [];
  const r = lookType9(g, cx, cy, radius, flags, mask, m => { out.push(m); return false; });
  if (pc) pc.lookAcc = (pc.lookAcc ?? 0) + r.cost; // немедленный запрос (задержка −1): цена — в сервер (FUN_08065f20 +0x18)
  return out;
}

/** Обход FUN_0814aea0 с колбэком: колбэк вернул true — найден, обход кончен. Цена: +1 за смещение, +1 за человека в клетке,
 *  +1 если прошёл маску и флаги 📖. Возврат: найденный (null — никого) и цена. */
function lookType9(g: MenGrid, cx: number, cy: number, radius: number, flags: number, mask: number, cb: (m: Man) => boolean): { found: Man | null; cost: number } {
  const t = spiralTable();
  const w = g.w, h = g.h, L = cy * w + cx + (cy >> 1);
  const rowOf = (idx: number) => idx < 0 ? -1 : Math.floor((idx * PAIR + 1) / (w * PAIR + 1));
  const xOf = (idx: number, y: number) => idx - (y * w + (y >> 1));
  const span = (PAIR * w + 1) * MAXRAD;
  const top = L - span, bot = L + span, yt = rowOf(top), yb = rowOf(bot);
  const edge = yt < PAIR || xOf(top, yt) < PAIR || xOf(bot, yb) >= w - 1 || yb >= h - 1;
  let cost = 0;
  for (let k = 0; k < t.d.length && t.d[k] < radius; k++) {
    cost++;
    const idx = L + t.j[k] * (w + 1) + t.i[k] * w;
    if (edge) {
      const y = rowOf(idx), x = y < 0 ? -1 : xOf(idx, y);
      if (!(x > BORDER && y > BORDER && x < w - 1 && y < h - 1)) continue;
    }
    const n = idx >= 0 && idx < g.occ.length ? g.occ[idx] : 0;
    const m = n ? g.byIndex.get(n) : undefined;
    if (!m) continue;
    cost++;
    const tm = tribeMask(m);
    if ((mask & tm) !== 0 && (tm & flags) === flags) {
      cost++;
      if (cb(m)) return { found: m, cost };
    }
  }
  return { found: null, cost };
}

/** FUN_0814a930 (тип 6): человек `who` в радиусе (d ≤ r по той же таблице) от центра и с флагами. Цена: 0 (нет флагов),
 *  2 (вне таблицы), 3 📖. */
export function lookOne(cx: number, cy: number, radius: number, who: Man, flags: number): { ok: boolean; cost: number } {
  if ((tribeMask(who) & flags) !== flags) return { ok: false, cost: 0 };
  const t = spiralTable();
  const col = MAXRAD + (cx + Math.floor(cy / PAIR)) - (Math.floor(who.y / PAIR) + who.x);
  const row = MAXRAD + (Math.floor((cy + 1) / PAIR) - cx) - (Math.floor((who.y + 1) / PAIR) - who.x);
  if (col < 0 || col >= SIDE || row < 0 || row >= SIDE) return { ok: false, cost: 2 }; // число: цена вне таблицы
  return { ok: t.dist[col + row * SIDE] <= radius, cost: 3 }; // число: цена проверки
}

/** Немедленная проверка (FUN_08065bc0 с задержкой −1 → FUN_08065eb0 → FUN_08065f20): цена — в сервер (pc.lookAcc). */
export function seeNow(pc: ProvinceCombat, cx: number, cy: number, radius: number, who: Man | null, flags: number = FLAGS.seen): boolean {
  if (!who) return false;
  const r = lookOne(cx, cy, radius & 0xff, who, flags); // число: радиус — байт
  pc.lookAcc = (pc.lookAcc ?? 0) + r.cost;
  return r.ok;
}

const queueOf = (pc: ProvinceCombat): number[] => (pc.looks ??= []);
/** Запрос по ключу очереди: номер человека — +0x19c, −номер — второй запрос иезуита (+0x210) 📖. */
const FORM_KEY = 0x10000; // число: ключ очереди осмотра строя — −(0x10000 + номер) (номера людей < 0x10000)
const reqOf = (m: Man, key: number): LookReq => (key <= -FORM_KEY ? (fightOf(m).lookF ??= newLook()) : key < 0 ? (fightOf(m).look2 ??= newLook()) : fightOf(m).look);
const manOfKey = (key: number): number => (key >= 0 ? key : (-key) & 0xffff); // число: номер человека — младшие 16 бит
export const lookQueued = (pc: ProvinceCombat, m: Man): boolean => queueOf(pc).includes(m.index);

/** Поставить отложенный запрос осмотра человека (FUN_08065310 / 08065490 / 08065610 / 08065790 / 08065bc0 + FUN_08065eb0):
 *  поля запроса; задержка: не в очереди или новая меньше — новая; не в очереди — в хвост 📖. */
export function postLook(pc: ProvinceCombat, m: Man, req: Omit<LookReq, 'delay' | 'found' | 'ready'>, delay: number): void {
  const l = fightOf(m).look;
  Object.assign(l, req);
  const inq = lookQueued(pc, m);
  if (!inq || delay < l.delay) l.delay = delay;
  if (!inq) queueOf(pc).push(m.index);
}

/** Осмотр «найти врага» человека (FUN_08065590 / 08065710, центр — его клетка; FUN_08065610 / 08065790 — радиус свой):
 *  игрок (не сеть) — тип 1 и флаги 0xf0000, иначе тип 0 и 0xd0000; задержка 10 📖. */
export function postEnemyLook(pc: ProvinceCombat, m: Man, radius: number, env: CombatEnv, delay: number): void {
  const player = m.tribe === env.playerTribe;
  postLook(pc, m, { type: player ? LOOK.player : LOOK.enemy, cx: m.x, cy: m.y, radius: radius & 0xff, mask: enemyMask(m.tribe, env), // число: байт
    flags: player ? FLAGS.player : FLAGS.enemy, man: 0 }, delay);
}

/** Осмотр охраны касты 40 (FUN_08065d00, тип 8): радиус и маска — как у прочих, флаги 0x70000 у игрока, иначе 0x50000 📖. */
export function postPrioLook(pc: ProvinceCombat, m: Man, radius: number, env: CombatEnv, delay: number): void {
  postLook(pc, m, { type: LOOK.prio, cx: m.x, cy: m.y, radius: radius & 0xff, mask: enemyMask(m.tribe, env), // число: байт
    flags: m.tribe === env.playerTribe ? FLAGS.seen | BIT_FIGHTER : FLAGS.seen, man: 0 }, delay);
}
/** DAT_084c7700 (.data): важность цели по касте 0…41 для осмотра типа 8 (FUN_0814a450). */
const PRIO: readonly number[] = [3, 1, 2, 2, 2, 0, 1, 0, 0, 0, 2, 0, 0, 2, 0, 0, 2, 1, 1, 0, 0, 3, 3, 3, 3, 0, 1, 3, 0, 2, 0, 1, 0, 2, 2, 2, 2, 2, 2, 3, 2, 0]; // число: таблица .data

/** Осмотр «следить за целью» (FUN_08065b30: тип 6, радиус 3·обзор, флаги 0x50000) 📖. */
export function postFollowLook(pc: ProvinceCombat, m: Man, target: Man | null, delay: number): void {
  postLook(pc, m, { type: LOOK.one, cx: m.x, cy: m.y, radius: (liveOf(m).rt.vision * 3) & 0xff, mask: 0, flags: FLAGS.seen, man: target?.index ?? 0 }, delay); // число: 3·обзор, байт
}

/** cMan_ChPriest::vslot52 0x8244fc0: второй запрос (+0x210) — FUN_08065e10: тип 9, центр — своя клетка, радиус
 *  3·обзор (байт), все племена 0x7ff, «жив и виден» 0x50000, колбэк «колдует», задержка 10 (как postLook) 📖. */
export function postCastingLook(pc: ProvinceCombat, m: Man, delay: number): void {
  const l = reqOf(m, -m.index);
  Object.assign(l, { type: LOOK.all, cx: m.x, cy: m.y, radius: (liveOf(m).rt.vision * 3) & 0xff, mask: ALL_TRIBES, flags: FLAGS.seen, man: 0, pred: 'casting' }); // число: 3·обзор, байт
  const inq = queueOf(pc).includes(-m.index);
  if (!inq || delay < l.delay) l.delay = delay;
  if (!inq) queueOf(pc).push(-m.index);
}
/** Второй запрос иезуита: «готов» (FUN_080650f0, со сбросом) и найденный (LookAround_GetFound: призрак — сброс) 📖. */
export function takeCasting(m: Man, byIndex: (i: number) => Man | null): { ready: boolean; found: Man | null } {
  const l = reqOf(m, -m.index), ready = l.ready;
  l.ready = false;
  let f = l.found ? byIndex(l.found) : null;
  if (f && f.doing === 10) { l.found = 0; f = null; } // число: doing 10 — призрак
  return { ready, found: f };
}

/** FUN_08065090: снять запрос (из очереди; тип +0x18 := 10 «пусто», «готов» 0; задержка не меняется) 📖, ✅ трасса B1 этапа 26. */
export function dropLook(pc: ProvinceCombat, m: Man): void {
  const q = queueOf(pc), i = q.indexOf(m.index);
  if (i >= 0) q.splice(i, 1);
  const l = fightOf(m).look;
  l.type = LOOK.none; l.ready = false; // +0x18 := 10 (тип «пусто»), «готов» 0; задержка прежняя
}

/** FUN_080650f0: прочитать и сбросить «готов» 📖. */
export function takeReady(m: Man): boolean {
  const l = fightOf(m).look, r = l.ready;
  l.ready = false;
  return r;
}
/** LookAround_GetFound 0x8065110: найденный (призрак — сброс) 📖. */
export function foundOf(m: Man, byIndex: (i: number) => Man | null): Man | null {
  const l = fightOf(m).look;
  const f = l.found ? byIndex(l.found) : null;
  if (!f) return null;
  if (f.doing === 10) { l.found = 0; return null; } // число: doing 10 — призрак
  return f;
}

/** FUN_08065930: осмотр строя (тип 5) — центр, радиус (байт), маска врагов племени, флаги 0xd0000, задержка (< 0 → 0);
 *  в очереди и новая задержка не меньше — прежняя; не в очереди — в хвост 📖. */
export function postFormLook(pc: ProvinceCombat, m: Man, cx: number, cy: number, radius: number, env: CombatEnv, delay: number): void {
  const l = (fightOf(m).lookF ??= newLook());
  Object.assign(l, { type: LOOK.form, cx, cy, radius: radius & 0xff, mask: enemyMask(m.tribe, env), flags: FLAGS.enemy, man: 0 }); // число: байт
  const key = -(FORM_KEY + m.index), q = queueOf(pc), inq = q.includes(key);
  if (delay < 0) l.delay = 0;
  else if (!inq || delay < l.delay) l.delay = delay;
  if (!inq) q.push(key);
}
/** FUN_08065090 для осмотра строя: вынуть из очереди, задержка 10, «готов» 0. */
export function dropFormLook(pc: ProvinceCombat, m: Man): void {
  const q = queueOf(pc), i = q.indexOf(-(FORM_KEY + m.index));
  if (i >= 0) q.splice(i, 1);
  const l = fightOf(m).lookF;
  if (l) { l.type = LOOK.none; l.ready = false; }
}
/** FUN_080650f0(+0x22c): прочитать и сбросить «готов» осмотра строя; найденные (tPtrSet +0x218) — номера по порядку. */
export function takeFormReady(m: Man): boolean {
  const l = fightOf(m).lookF;
  if (!l) return false;
  const r = l.ready;
  l.ready = false;
  return r;
}
export const formFound = (m: Man): number[] => fightOf(m).lookF?.set ?? [];
/** FUN_080b2000 (ClearManArrays) для набора найденных строя. */
export function clearFormFound(m: Man): void { const l = fightOf(m).lookF; if (l) l.set = []; }

/** Немедленный осмотр типа 4 (FUN_08065890 с задержкой −1 → FUN_0814ab30): все подходящие на спирали, по порядку обхода;
 *  цена (+1 смещение, +1 занятая клетка — без +1 за подходящего, в отличие от типа 9) — в сервер 📖 (боевой ИИ: осмотр
 *  жреца AI_PriestCastSpells, ✅ B3 этапа 26 — цена шага 18 кадра 11). */
export function lookCollectNow(g: MenGrid, pc: ProvinceCombat, cx: number, cy: number, radius: number, mask: number = ALL_TRIBES, flags: number = FLAGS.seen): Man[] {
  const ids: number[] = [];
  pc.lookAcc = (pc.lookAcc ?? 0) + lookCollect(g, cx, cy, radius, mask, flags, ids);
  return ids.map(i => g.byIndex.get(i)!).filter(Boolean);
}

/** FUN_0814ab30 (типы 4, 5): все люди на спирали d < радиуса, у кого (mask & tribeMask) ≠ 0 и все флаги есть, — в набор по
 *  порядку обхода. Цена: +1 за смещение, +1 за занятую клетку. Край — как FUN_08149990 📖. */
function lookCollect(g: MenGrid, cx: number, cy: number, radius: number, mask: number, flags: number, out: number[]): number {
  const t = spiralTable();
  const w = g.w, h = g.h, L = cy * w + cx + (cy >> 1);
  const rowOf = (idx: number) => idx < 0 ? -1 : Math.floor((idx * PAIR + 1) / (w * PAIR + 1));
  const xOf = (idx: number, y: number) => idx - (y * w + (y >> 1));
  const span = (PAIR * w + 1) * MAXRAD;
  const top = L - span, bot = L + span, yt = rowOf(top), yb = rowOf(bot);
  const edge = yt < PAIR || xOf(top, yt) < PAIR || xOf(bot, yb) >= w - 1 || yb >= h - 1;
  let cost = 0;
  for (let k = 0; k < t.d.length && t.d[k] < radius; k++) {
    cost++;
    const idx = L + t.j[k] * (w + 1) + t.i[k] * w;
    if (edge) {
      const y = rowOf(idx), x = y < 0 ? -1 : xOf(idx, y);
      if (!(x > BORDER && y > BORDER && x < w - 1 && y < h - 1)) continue;
    }
    const n = idx >= 0 && idx < g.occ.length ? g.occ[idx] : 0;
    const m = n ? g.byIndex.get(n) : undefined;
    if (!m) continue;
    cost++;
    const tm = tribeMask(m);
    if ((mask & tm) !== 0 && (tm & flags) === flags) out.push(m.index);
  }
  return cost;
}

/** FUN_08065f20: исполнить запрос — найденный и «готов»; цена. */
function handle(g: MenGrid, l: LookReq): number {
  if (l.type === LOOK.form) {
    l.set ??= [];
    const cost = lookCollect(g, l.cx, l.cy, l.radius, l.mask, l.flags, l.set);
    l.ready = true;
    return cost;
  }
  if (l.type === LOOK.enemy || l.type === LOOK.player) {
    const r = lookSpiral(g, l.cx, l.cy, l.radius, l.mask, l.flags);
    l.found = r.found?.index ?? 0;
    l.ready = true;
    return r.cost;
  }
  if (l.type === LOOK.prio) { // FUN_0814a450: весь круг, самый важный по PRIO; при равных — первый по спирали ✅ p0 (этап 88: №5436 → 1134)
    let best: Man | null = null;
    const r = lookType9(g, l.cx, l.cy, l.radius, l.flags, l.mask, m => { if (!best || PRIO[best.caste] < PRIO[m.caste]) best = m; return false; });
    l.found = (best as Man | null)?.index ?? 0;
    l.ready = true;
    return r.cost;
  }
  if (l.type === LOOK.one) {
    const who = g.byIndex.get(l.man) ?? null;
    const r = who ? lookOne(l.cx, l.cy, l.radius, who, l.flags) : { ok: false, cost: 0 };
    l.found = r.ok ? l.man : 0;
    l.ready = true;
    return r.cost;
  }
  if (l.type === LOOK.all && l.pred === 'casting') { // FUN_0814aea0 с колбэком иезуита: нашёл — заменить, не нашёл — 0 (хвост
    // 0x814b1a0: найденный +0x5 := 0 и manRefs − 1) ✅ эталон, этап 27 сцена chpriest (look2 +0x210: found 280 → 0 на кадре 144)
    const r = lookType9(g, l.cx, l.cy, l.radius, l.flags, l.mask, m => m.caste !== C_CHPRIEST && (fightOf(m).spell ?? 0) !== 0);
    l.found = r.found?.index ?? 0;
    l.ready = true;
    return r.cost;
  }
  l.ready = true; // ❓ типы 2–5, 7, 9 (кроме колбэка иезуита) (осмотр строя — в порте перебором прямоугольника, formation-fight.ts; ИИ — этап 11)
  return 0;
}

/** FUN_08066090(сервер, квота): по очереди — если потрачено < квоты и задержка < 1 — вынуть и исполнить; задержка −1 у
 *  каждого (и у исполненного). Потрачено начинается с накопленной цены немедленных проверок; возврат — потрачено,
 *  накопление обнуляется 📖. */
export function serviceLooks(g: MenGrid, pc: ProvinceCombat, budget: number): number {
  let spent = pc.lookAcc ?? 0;
  const q = queueOf(pc);
  for (const idx of [...q]) {
    const m = g.byIndex.get(manOfKey(idx));
    if (!m) { q.splice(q.indexOf(idx), 1); continue; }
    const l = reqOf(m, idx);
    if (spent < budget && l.delay < 1) {
      q.splice(q.indexOf(idx), 1);
      spent += handle(g, l);
    }
    l.delay = ((l.delay - 1) << 16) >> 16; // число: short
  }
  pc.lookAcc = 0;
  return spent;
}

/** Исполнить запрос человека сейчас (Man_StartAttack: цель в охране — FUN_08065f20 вне очереди): вынуть, исполнить,
 *  цена — в накопление сервера 📖. */
export function serviceOne(g: MenGrid, pc: ProvinceCombat, m: Man): void {
  const q = queueOf(pc), i = q.indexOf(m.index);
  if (i >= 0) q.splice(i, 1);
  pc.lookAcc = (pc.lookAcc ?? 0) + handle(g, fightOf(m).look);
}

/** Сброс осмотра при входе (Man_ResetRuntime: lookAround = 0) 📖. */
export function resetLooks(pc: ProvinceCombat): void { pc.looks = []; pc.lookAcc = 0; }
export const provLook = provLive;
