// Объект заклинания cSpell (база) и общие помощники классов — stages/9-magic/out/mechanics.md §1 (поля, фазы, Process,
// конец, Spell_FindFreeCell), §7 «Общие помощники». Классы (spells/*.ts) пишут только свой vslot8/конструктор/деструктор
// поверх этого. Живое состояние — Province.magic (в .tsg не пишется). Пометки: ✅ эталон, 📖 код, ❓ предположение.

import { IS_LEADER_CASTE, type GameEvent, type GameState, type Man, type Params, type Province, type RngState, type SpellBody } from '../core/index.ts';
import { NB, cellOf, cellPix, frameCells, manPix, nb, type Frame, type Pt } from './geometry.ts';
import { DOING_DYING, DOING_GHOST, inferiorsOf, leaderOf } from './men.ts';

/** Фазы cSpell +0x3c4 📖 §1.4: 0 ждёт (жрец колдует), 1 Spell_Finish (мана списана), 2/3 действие, 4 конец. */
export const PHASE = { wait: 0, finished: 1, act: 2, act2: 3, end: 4 } as const; // число: коды фазы cSpell +0x3c4

/** Заклинание в работе — объект cSpell (поля §1.1). Сериализуемо (живое состояние провинции). */
export interface ActiveSpell {
  /** Номер объекта в провинции (шов SpellCaster), ≠ 0. */
  id: number;
  /** spellNo +0x3cc (1…33), сфера +0x350, племя жреца при создании +0x24 (статистика). */
  no: number; sphere: number; tribe: number;
  /** casterIdx +0x354, targetIdx +0x357 (Man.index; 0 — нет). */
  caster: number; target: number;
  /** startX/Y +0x359 (пиксель жреца, каждый кадр), targetX/Y +0x361, dirX/Y +0x369, posX/Y +0x3b1. */
  startX: number; startY: number; targetX: number; targetY: number; dirX: number; dirY: number; posX: number; posY: number;
  /** Полёт по прямой +0x0c…+0x20 и начало отрезка +0x3b9 (Process, фаза 2) 📖 §1.3. */
  flightMode: number; flightSteps: number; flightAccel: number; flightSpeed: number; flightProgress: number;
  flightFromX: number; flightFromY: number;
  /** Курсор спирали Spell_FindFreeCell +0x371…+0x385: поворот, клетка, длина плеча, шаг, направление. */
  spTurn: number; spX: number; spY: number; spLeg: number; spStep: number; spDir: number;
  /** cost +0x3a0 (TotalCost — сумма cost[5], пишется только этот). */
  cost: number;
  /** phase +0x3c4, frame +0x3d0, animFrames +0x3d4 (кадров .sp0), cancelled +0x3b0, totalDamage +0x34c. */
  phase: number; frame: number; animFrames: number; cancelled: boolean; totalDamage: number;
  /** Вставлен в ufoList (prov.vslot37). */
  inserted: boolean;
  /** Список людей +0x388 (ApplyToTarget/RemoveFromTarget). */
  men: number[];
  /** Поля класса (+0x3d8…). */
  data: Record<string, number | number[]>;
}

/** Что видит класс за вызов. */
export interface SpellWorld {
  s: GameState; p: Province; province: number; P: Params; rng: RngState; emit(e: GameEvent): void; body: SpellBody;
}

/** Класс заклинания cSpell_<Имя>: виртуальные методы, которые порт повторяет. */
export interface SpellClass {
  /** Анимация заклинания (файл data/spell без расширения): animFrames и рамки кадров; null — нет (Moon5, ChPriest). */
  sprite: string | null;
  /** Вариант конструктора базы: 'man' — цель-человек (0x8156080), 'point' — точка (0x8156db0), 'none' — без цели. */
  aim: 'man' | 'point' | 'none';
  /** Конструктор класса после базы: свои поля, ГСЧ, отмена (vslot10). */
  init?(sp: ActiveSpell, w: SpellWorld): void;
  /** vslot8 «Do»: кадр по фазам (frame уже +1); true — удалить. */
  tick(sp: ActiveSpell, w: SpellWorld): boolean;
  /** Деструктор класса (до базы): снять эффекты, убить призванных. */
  destroy?(sp: ActiveSpell, w: SpellWorld): void;
}

// ------------------------------------------------------------------ поля класса

export const num = (sp: ActiveSpell, k: string): number => (sp.data[k] as number | undefined) ?? 0;
export const arr = (sp: ActiveSpell, k: string): number[] => (sp.data[k] as number[] | undefined) ?? [];

// ------------------------------------------------------------------ база

/** Слушатель смены фазы на время шага объекта (cast.ts processSpell — событие spellPhase для звука, этап 21). */
let phaseHook: ((sp: ActiveSpell, n: number) => void) | null = null;
/** Выполнить f, сообщая о каждом SetPhase в hook (звук фаз FUN_08159430 — этап 21). */
export function withPhaseHook<T>(hook: (sp: ActiveSpell, n: number) => void, f: () => T): T {
  const prev = phaseHook;
  phaseHook = hook;
  try { return f(); } finally { phaseHook = prev; }
}

/** SetPhase FUN_08158d30: phase := n (+ звук — вид, событие spellPhase). */
export function setPhase(sp: ActiveSpell, n: number): void { sp.phase = n; phaseHook?.(sp, n); }

/** Заклинатель (manByIndex[casterIdx]); призрак — null. */
export function casterOf(sp: ActiveSpell, w: SpellWorld): Man | null {
  const m = w.body.man(sp.caster);
  return m && m.doing !== DOING_GHOST ? m : null;
}

/** Цель-человек: призрак — targetIdx := 0 и null (так в классах) 📖. */
export function liveTarget(sp: ActiveSpell, w: SpellWorld): Man | null {
  const m = w.body.man(sp.target);
  if (m && m.doing === DOING_GHOST) { sp.target = 0; return null; }
  return m;
}

/** EndConc FUN_08157db0 📖: start = pos = пиксель жреца, Man_ClearStun(жрец) (искр нет — §1.5). */
export function endConc(sp: ActiveSpell, w: SpellWorld): void {
  const c = w.body.man(sp.caster);
  if (!c) return;
  const px = manPix(c, w.body);
  sp.startX = sp.posX = px.x; sp.startY = sp.posY = px.y;
  w.body.clearStun(c);
}

/** Man_TakeSpellHit(m, this, d) + totalDamage += d (статистика — всегда, даже если урон не прошёл) 📖 §7.2. */
export function hit(sp: ActiveSpell, w: SpellWorld, m: Man, d: number): void {
  w.body.spellHit(m, sp.caster, sp.sphere, d);
  sp.totalDamage += d;
}

/** Удар по человеку в клетке (вне сетки — никого); `skipCaster` — кроме самого жреца (Sun2/3/6, Moon3) 📖. */
export function hitCell(sp: ActiveSpell, w: SpellWorld, x: number, y: number, d: number, skipCaster = false): void {
  const m = w.body.at(x, y);
  if (!m || (skipCaster && m === casterOf(sp, w))) return;
  hit(sp, w, m, d);
}

/** Удар по 8 соседям клетки (cx, cy), направления 0…7 по таблице NB чётности cy (центр не бьётся) 📖. */
export function hitNeighbours(sp: ActiveSpell, w: SpellWorld, cx: number, cy: number, d: number): void {
  for (let k = 0; k < NB[0].length; k++) { const [dx, dy] = nb(cy, k); hitCell(sp, w, cx + dx, cy + dy, d); }
}

/** Удар по прямоугольнику рамки кадра `f` вокруг точки (px, py) (+dy), кроме жреца — «прямоугольник рамки» areas.md 📖. */
export function hitFrame(sp: ActiveSpell, w: SpellWorld, px: number, py: number, f: Frame, d: number, dy = 0): void {
  for (const c of frameCells(px, py, f, dy)) hitCell(sp, w, c.x, c.y, d, true);
}

/** Клетка пикселя цели (targetX/Y) 📖. */
export const targetCell = (sp: ActiveSpell): Pt => cellOf(sp.targetX, sp.targetY);

// ------------------------------------------------------------------ групповые (vslot11/12, Sun4, Moon4, Moon5, Stars4, Soul4)

/** Конструктор групповых (Sun4, Moon4, Moon5): цель нет/призрак — отмена; не лидерская каста с командиром — цель := командир 📖. */
export function groupTargetInit(sp: ActiveSpell, w: SpellWorld): void {
  const t = w.body.man(sp.target);
  if (!t || t.doing === DOING_GHOST) { sp.cancelled = true; return; }
  const l = IS_LEADER_CASTE[t.caste] ? null : leaderOf(w.p, t);
  if (l) sp.target = l.index;
}

/** Фаза 1 групповых: Apply(цель), удалось и цель лидерской касты — Apply каждому подчинённому по порядку (+0x10) 📖. */
export function applyGroup(sp: ActiveSpell, w: SpellWorld, t: Man, apply: (m: Man) => void): void {
  if (!applyOne(sp, t, apply)) return;
  if (!IS_LEADER_CASTE[t.caste]) return;
  for (const m of inferiorsOf(w.p, t)) applyOne(sp, m, apply);
}
/** cSpell::ApplyToTarget у классов: призрак — нет; иначе в список +0x388 и эффект 📖. */
function applyOne(sp: ActiveSpell, m: Man, apply: (m: Man) => void): boolean {
  if (m.doing === DOING_GHOST) return false;
  sp.men.push(m.index);
  apply(m);
  return true;
}
/** Деструктор групповых: count раз RemoveFromTarget — снять первого из списка; есть и не призрак — `remove` 📖. */
export function removeGroup(sp: ActiveSpell, w: SpellWorld, remove: (m: Man) => void): void {
  while (sp.men.length) {
    const m = w.body.man(sp.men.shift()!);
    if (m && m.doing !== DOING_GHOST) remove(m);
  }
}
/** FUN_08155070 📖 (этап 27, ✅ sun4 эталона): средняя клетка списка +0x388 — по живым (hp > 0, doing ≠ 2, ≠ 10), деление
 *  к нулю; призраки в списке обнуляются (номер 0); живых нет — (0, 0). */
export function groupCentroid(sp: ActiveSpell, w: SpellWorld): Pt {
  let x = 0, y = 0, n = 0;
  sp.men.forEach((id, k) => {
    const m = w.body.man(id);
    if (m && m.doing === DOING_GHOST) { sp.men[k] = 0; return; }
    if (m && m.cur[0] > 0 && m.doing !== DOING_DYING) { x += m.x; y += m.y; n++; }
  });
  return n ? { x: Math.trunc(x / n), y: Math.trunc(y / n) } : { x, y };
}

/** Позиция объекта := пиксель средней клетки отряда (FUN_08155070 → клетка в пиксель: posX = (A − B)·16, posY = (A + B)·10) 📖 —
 *  Sun4/Moon4/Moon5 фазы 2/3 (groupTick), Nature5 0x8270060 фазы 2/3, Soul4 0x82768f0 фазы 2/3, Soul5 0x8277ec0 фаза 3
 *  (этап 27, ✅ nature5 эталона — только рисование, но поле объекта сверяется). */
export function posToGroup(sp: ActiveSpell, w: SpellWorld): void {
  const g = groupCentroid(sp, w), c = cellPix(g.x, g.y);
  sp.posX = c.x; sp.posY = c.y;
}

/** Кадр групповых (Sun4, Moon4, Moon5 — один код) 📖: цель-призрак — удалить (в любой фазе); 1 → фаза 3 (2 пропускается),
 *  EndConc, frame 0, Apply отряду; 2/3 — позиция := пиксель средней клетки отряда (FUN_08155070 → клетка в пиксель, как
 *  cellPix; 0x825f4f0…, у Moon4/Moon5 так же; `follow` = false — Stars4, у него этого нет), кадр `end` → фаза 4; 4 — удалить. */
export function groupTick(sp: ActiveSpell, w: SpellWorld, end: number, apply: (m: Man) => void, follow = true): boolean {
  const t = liveTarget(sp, w);
  if (!t) return true;
  switch (sp.phase) {
    case PHASE.finished:
      setPhase(sp, PHASE.act2); endConc(sp, w); sp.frame = 0;
      applyGroup(sp, w, t, apply);
      break;
    case PHASE.act: case PHASE.act2: {
      if (follow) posToGroup(sp, w);
      if (sp.frame === end) setPhase(sp, PHASE.end);
      break;
    }
    case PHASE.end: return true;
  }
  return false;
}

// ------------------------------------------------------------------ призыв: Spell_FindFreeCell 0x8157160

const SP_EDGE = 6; // число: клетки с x < 6 или y < 6 спираль пропускает (asm 0x8157160: x <= 5 || y < 6)
const SP_TURN = 2; // число: направление += 2 (mod 8) на углу спирали

/** Начало спирали (Moon6 0x8266810 и др.): поворот 0, клетка (x, y), плечо 1, шаг 1, направление 1 📖. */
export function spiralStart(sp: ActiveSpell, x: number, y: number): void {
  sp.spTurn = 0; sp.spX = x; sp.spY = y; sp.spLeg = 1; sp.spStep = 1; sp.spDir = 1;
}

/** Spell_FindFreeCell 0x8157160 (asm) 📖 §1.7, §7.2 Moon6: два шага по направлению (чётность строки — после первого),
 *  плечо кончилось — поворот (+2), каждые 2 поворота плечо +1; клетки x < 6, y < 6 пропускаются; берётся первая, где в
 *  сетке никого (вне сетки — «свободно» ❓; проходимость не проверяется). Курсор сохраняется. */
export function findFreeCell(sp: ActiveSpell, w: SpellWorld): Pt {
  let x = sp.spX, y = sp.spY;
  do {
    do {
      for (let k = 0; k < SP_TURN; k++) { const [dx, dy] = nb(y, sp.spDir); x = (x + dx) << 16 >> 16; y = (y + dy) << 16 >> 16; } // число: short
      if (sp.spStep === sp.spLeg) {
        if (sp.spTurn) sp.spLeg++;
        sp.spTurn = (sp.spTurn + 1) % SP_TURN;
        sp.spDir = (sp.spDir + SP_TURN) & 7; // число: & 7 — направление
        sp.spStep = 1;
      } else sp.spStep++;
    } while (x < SP_EDGE || y < SP_EDGE);
  } while (w.body.at(x, y));
  sp.spX = x; sp.spY = y;
  return { x, y };
}
