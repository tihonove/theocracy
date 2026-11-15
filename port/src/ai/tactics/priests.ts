// Жрецы ИИ в бою — AI_PriestCastSpells 0x80584f0 (состояние 11 cBattleAI::Process, обход 0x8060df0 → 0x805c7a0 → 0x8058380):
// stages/9-magic/out/mechanics.md §2.8, notes-battleai.md §7 (таблица категорий FUN_08058410 — по objdump), разбор кода —
// этот кусок (В2). Пометки: ✅ эталон / 📖 код / ❓ предположение.

import { rndScaled, type BattleOps, type GameState, type Man, type ManCell, type ParamKey, type SimContext } from '../../core/index.ts';
import type { AiNode, AiTeam } from './state.ts';
import { teamLeader } from './teams.ts';

/** FUN_08058410 📖 (jump-таблицы 0x82f4088…0x82f4100): сфера × кнопка → категория; 7 — «нет», сфера > 4 — 7. */
export const CATEGORY: readonly (readonly number[])[] = [ // число: таблица FUN_08058410
  [0, 4, 1, 2, 1, 1], // число: Sun
  [0, 4, 1, 2, 2, 5], // число: Moon
  [0, 4, 1, 0, 1, 5], // число: Stars
  [7, 4, 1, 1, 3, 5], // число: Nature
  [0, 4, 1, 2, 6, 4], // число: Soul
];
export const NO_CAT = 7; // число: категория «нет»
const CATS = 7; // число: категории 0…6 (local_c[7])
const AREA = 1, FRIEND = 2, HEAL = 3, SELF_DEFENSE = 4, CROWD = 5; // число: категории (по ветвям AI_PriestCastSpells)
const LOW_BUTTONS = 4, HIGH_BUTTONS = 6; // число: кнопки 0…3 (верховному vslot33 — 0…5)
const CHPRIEST = 27; // число: каста иезуита — FUN_0805a430 (пусто)
const LOOK_K = 3; // число: радиус осмотра 3·обзор (байт)
const BYTE = 0xff; // число: радиус — байт (undefined1)
const CROWD_R = 5, AREA_R = 4; // число: осмотр вокруг жреца (категория 5) и вокруг центра врагов (категория 1)
const PCT = 100; // число: доли в процентах
const ENEMY_50 = 50, RETALIATE_50 = 50; // число: самозащита — враг рядом 50, может ответить ещё 50
const FRIEND_MIN = 30, FRIEND_K = 5, FRIEND_SUB = 150, FRIEND_MUL = 20, FRIEND_DIV = 70; // число: (5r − 150)·20/70 при r > 30
const HEAL_MIN = 20, HEAL_K = 5, HEAL_SUB = 100, HEAL_MUL = 20, HEAL_DIV = 80; // число: (5l − 100)·20/80 при l > 20
const CROWD_MIN = 50, CROWD_K = 2, CROWD_SUB = 100; // число: 2r − 100 при r > 50
const AREA_MIN = 50; // число: доля врагов у центра > 50 %
const ALLIANCE = 5, TRIBE_ITEMS = 9; // число: отношение «союз»; племя 9 — предметы на карте
const GHOST = 10; // число: doing 10 — призрак (manByIndex → 0)
const MAX_TRIBE = 7; // число: племя > 7 → TRIBE7_CAST_TIME
/** Соседи клетки людей (DAT_085c1060, по чётности строки). */
const DIRS: readonly (readonly (readonly [number, number])[])[] = [ // число: таблица DAT_085c1060
  [[0, -2], [1, -1], [1, 0], [1, 1], [0, 2], [0, 1], [-1, 0], [0, -1]], // число: чётная строка
  [[0, -2], [0, -1], [1, 0], [0, 1], [0, 2], [-1, 1], [-1, 0], [-1, -1]], // число: нечётная строка
];

/** Категория кнопки (FUN_08058410). */
export const category = (sphere: number, button: number): number => CATEGORY[sphere]?.[button] ?? NO_CAT;

/** Таймеры кнопок cAIMan +0x14…+0x28 и кадр прошлого вызова +0x2c (ctor 0x8054670: нули). */
export interface PriestNode extends AiNode { t?: number[]; last?: number }

export interface PriestEnv { s: GameState; ops: BattleOps; man: (i: number) => Man | null; ctx: SimContext }

/** Доля (%) врагов жреца в списке — беззнаково, усечение 📖. */
function share(list: readonly Man[], enemy: (o: Man) => boolean): number {
  if (!list.length) return 0;
  return Math.trunc((list.filter(enemy).length * PCT) / list.length);
}

/** AI_PriestCastSpells 0x80584f0 📖: оценки категорий, случайная готовая кнопка лучшей (1 Rnd), приказ, перерыв (1 Rnd). */
export function priestCastSpells(e: PriestEnv, team: AiTeam, node: PriestNode): void {
  const m = e.man(node.man);
  if (!m) return;
  const { ops } = e;
  const frame = e.s.screen.kind === 'province' ? e.s.screen.frames : 0; // VM_GetFrameCounter ❓ — кадры с входа (важна разность)
  const t = (node.t ??= [0, 0, 0, 0, 0, 0]); // число: 6 кнопок
  const n = m.isHighPriest ? HIGH_BUTTONS : LOW_BUTTONS;
  const avail = new Array<boolean>(CATS).fill(false);
  for (let b = 0; b < n; b++) {
    t[b] = Math.max(0, (t[b] - (frame - (node.last ?? 0))) | 0);
    const k = category(m.sphere, b);
    if (t[b] === 0 && k !== NO_CAT) avail[k] = true;
  }
  node.last = frame;
  const rel = e.s.save.game.tribes[m.tribe]?.relation ?? [];
  const enemy = (o: Man) => o.tribe !== m.tribe && (rel[o.tribe] ?? 0) !== ALLIANCE && o.tribe !== TRIBE_ITEMS;
  const list1 = ops.lookAll({ x: m.x, y: m.y }, (ops.vision(m) * LOOK_K) & BYTE);
  const list2: Man[] = []; // tPtrSet local_78: категория 5 и категория 1 добавляют в один список (Add, без очистки) 📖
  const leader = teamLeader(team, e.man);
  let best = NO_CAT, score = 0;
  let point: ManCell = { x: 0, y: 0 };
  const better = (v: number) => best === NO_CAT || (score >>> 0) < (v >>> 0); // сравнение с долей, не с оценкой 📖
  if (avail[SELF_DEFENSE] && !ops.ownSpellOn(m)) {
    let near = false, hits = false;
    for (let d = 0; d < DIRS[0].length; d++) {
      const s = DIRS[m.y & 1][d];
      const o = ops.manAt(m.x + s[0], m.y + s[1]);
      if (o && enemy(o)) { near = true; if (ops.canRetaliate(m, o)) hits = true; }
    }
    const v = (near ? ENEMY_50 : 0) + (hits ? RETALIATE_50 : 0);
    if (v) { best = SELF_DEFENSE; score = v; }
  }
  if (avail[FRIEND] && leader && !ops.ownSpellOn(leader)) {
    const r = share(list1, enemy);
    if (r > FRIEND_MIN && better(r)) { best = FRIEND; score = Math.trunc(((r * FRIEND_K - FRIEND_SUB) * FRIEND_MUL) / FRIEND_DIV); }
  }
  if (avail[HEAL] && leader && !ops.ownSpellOn(leader)) {
    let hp = 0, mx = 0;
    for (const x of team.men) { const o = e.man(x.man); if (o) { hp = (hp + o.cur[0]) >>> 0; mx = (mx + o.max[0]) >>> 0; } }
    if (mx > hp) mx = hp; // так в коде (cmp %esi,%ebx; jbe — 0x8058d50): потеря = 0, кроме HP выше максимума 📖 ошибка оригинала
    const l = mx === 0 ? 0 : (PCT - Math.floor((Math.imul(hp, PCT) >>> 0) / mx)) >>> 0; // беззнаково
    if (l > HEAL_MIN && better(l)) { best = HEAL; score = Math.trunc((Math.imul((Math.imul(l, HEAL_K) - HEAL_SUB) >>> 0, HEAL_MUL) >>> 0) / HEAL_DIV); }
  }
  if (avail[CROWD]) {
    list2.push(...ops.lookAll({ x: m.x, y: m.y }, CROWD_R));
    const r = share(list2, enemy);
    if (r > CROWD_MIN && better(r)) { best = CROWD; score = r * CROWD_K - CROWD_SUB; }
  }
  if (avail[AREA]) {
    let sx = 0, sy = 0, k = 0;
    for (const o of list1) if (enemy(o)) { sx += o.x; sy += o.y; k++; }
    if (k) {
      const c = { x: Math.trunc(sx / k), y: Math.trunc(sy / k) };
      list2.push(...ops.lookAll(c, AREA_R));
      const r = share(list2, enemy);
      if (r > AREA_MIN && better(r)) { best = AREA; point = c; }
    }
  }
  if (best === NO_CAT) return;
  const ready: number[] = [];
  for (let b = 0; b < n; b++) if (category(m.sphere, b) === best && t[b] === 0) ready.push(b);
  const button = ready[rndScaled(e.ctx.rng, ready.length)];
  switch (best) {
    case AREA: ops.selectSpell(m, button); ops.castAtPoint(m, point); break;
    case FRIEND: ops.selectSpell(m, button); if (leader && leader.doing !== GHOST) ops.castAt(m, leader); break; // призрак — CastAt(0) ❓ не делается
    case SELF_DEFENSE: case CROWD: ops.selectSpell(m, button); break;
    default: break; // 3 (лечение): ветки нет — только кнопка и перерыв 📖
  }
  const T = e.ctx.params[`TRIBE${Math.min(m.tribe, MAX_TRIBE)}_CAST_TIME` as ParamKey] >>> 0;
  t[button] = (t[button] + rndScaled(e.ctx.rng, T - (T >>> 1) + 1, T >>> 1)) | 0;
}

/** Состояние 11 (0x8060df0 📖): все группы → команды → люди: иезуит (27) — FUN_0805a430 (пусто); колдун (vtable +0x80) —
 *  AI_PriestCastSpells(команда, человек). Живость не проверяется (мёртвых убрал Refresh). */
export function priestsState(e: PriestEnv, groups: readonly { teams: AiTeam[] }[]): void {
  for (const g of groups) for (const team of g.teams) for (const node of team.men) {
    const m = e.man(node.man);
    if (!m || m.caste === CHPRIEST) continue;
    if (e.ops.isCaster(m)) priestCastSpells(e, team, node);
  }
}
