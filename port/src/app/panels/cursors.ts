// Особые курсоры провинции (этап 14, кусок В): какой указатель по ситуации и как он рисуется. Чистый код.
// Источник — FUN_081e76e0 (cProvince.c:37150…37355, каждое сообщение 0x40 — кадр провинции), инициализатор курсоров
// FUN_0817e9d0; разбор — stages/14-panels/src/notes/windows-cursors.md. Realm — курсоры режимов (realm.ts, MODE_POINTER).
//
// Порядок проверок (📖):
//   1. курсор вне окна карты → move (cSprClick 0x86456a0);  2. рамка не меньше порога (10×10 ближний, 4×4 дальний) → move;
//   3. mouseState 1 → patrol (в виде карты — move2), 2…4 → lens, > 4 — не трогать;
//   4. mouseState 0: вид карты → move2; своих выбранных нет → move2; под курсором человек:
//      враг (племя ≠ игрока, отношение ≠ 5 «союз», племя ≠ 9): один выбранный и тип цели его заклинания ∈ {2, 4, 5} → spellcast;
//        иначе кто-то из выбранных бьёт (vslot18/vslot19 cMan) → attack; иначе — не трогать;
//      свой/союзник: тип цели ∈ {4, 5, 3} → spellcast, иначе move;
//      никого: тип цели ∈ {4, 5} → spellcast; клетка: DAT_084c9320[байт клетки] = 0 и бит 0x40 = 0 → no; иначе move2.
// move и move2 — два экземпляра cSprClick над move.spn: картинка одна, смена сбрасывает анимацию нажатия (SetPointer → Init).

import type { GameState, Man } from '../../core/index.ts';
import { CASTES } from '../../core/index.ts';
import type { Frame, Resources } from '../../view/index.ts';
import { blit } from '../../view/index.ts';
import { cellAt, cellIndex, CELL_H, CELL_W, FAR, inGrid, inWindow, manAtFar, manAtNear, mapWindow, PASSABLE, sceneMap, screenToWorld, VIEW_FAR, VIEW_MAP, type ProvinceScreen, type Pt, type Rect } from '../../view/province/index.ts';

export type ProvPointer = 'move' | 'move2' | 'lens' | 'no' | 'attack' | 'spellcast' | 'patrol';
const DIR = 'data/pointer/';
/** Файлы указателей (FUN_0817e9d0): cSprClick — move, lens; cSprABitmap — no, attack, patrol; cSprABitmapAdd — spellcast (+ _add). */
export const POINTER_FILE: Readonly<Record<ProvPointer, string>> = {
  move: `${DIR}move.spn`, move2: `${DIR}move.spn`, lens: `${DIR}lens.spn`, no: `${DIR}no.spn`, attack: `${DIR}attack.spn`,
  patrol: `${DIR}patrol.spn`, spellcast: `${DIR}spellcast.spn`,
};
const SPELL_ADD = `${DIR}spellcast_add.spn`;
export const pointerFiles = (): string[] => [...new Set([...Object.values(POINTER_FILE), SPELL_ADD])];
/** Указатели с анимацией нажатия cSprClick (кадр — CursorAnim оболочки). */
const CLICK: ReadonlySet<ProvPointer> = new Set(['move', 'move2', 'lens']);

const DRAG_MIN_NEAR = 10, DRAG_MIN_FAR = 4; // число: FUN_081e76e0 — local_dc = 10 / 4 (как порог выбора рамкой)
const ALLIED = 5; // число: отношение «союз» (tribes[игрок] +8 + 4·племя)
const SKIP_TRIBE = 9; // число: племя 9 пропускается
const BIT_40 = 0x40; // число: флаг клетки 0x40
const PICK_MIN = 2, PICK_MAX = 4, PATROL = 1; // число: mouseState: 1 — приказ (patrol), 2…4 — выбор точки (lens)
/** Касты, у которых cMan::vslot18 (+0x50) или vslot19 (+0x54) переопределены (return 1) — «может бить» (FUN_081c20c0) 📖. */
const ATTACKERS: ReadonlySet<string> = new Set(['Agyus', 'Archer', 'Archer_Hero', 'Comm1', 'Cortes', 'Dragonkiller', 'Jaguar', 'Lovas', 'MainKnight',
  'MainMusketeer', 'MoJaguar', 'Musketas', 'Shadow', 'Spearman', 'Spearman_Hero', 'Stonewarrior', 'Swordsman', 'Swordsman_Hero']);
/** cMan::vslot32 — тип цели текущего заклинания 📖: вампиры и ChPriest — 2; жрецы JudasPriest1…5 — по номеру заклинания
 *  (spellNo в сохранении ядра не разобран ❓ — 0, пока модуль магии не даст своё через spellTarget); прочие — 0. */
const SPELL_TARGET_BY_CASTE: Readonly<Record<string, number>> = { Vampire: 2, BigVampire: 2, ChPriest: 2 }; // число: vslot32 этих классов
const ENEMY_SPELL = [2, 4, 5], OWN_SPELL = [4, 5, 3], GROUND_SPELL = [4, 5]; // число: значения vslot32 (FUN_081e76e0)

export const canAttack = (m: Man): boolean => ATTACKERS.has(CASTES[m.caste] ?? '');
export const spellTargetOf = (m: Man): number => SPELL_TARGET_BY_CASTE[CASTES[m.caste] ?? ''] ?? 0;

/** Что нужно для выбора указателя: экран провинции (камера, вид, панель), курсор, выбранные, режим мыши, рамка. */
export interface PointerCtx {
  screen: ProvinceScreen;
  pointer: Pt;
  /** Выбранные люди (Man.index). */
  selected: readonly number[];
  /** cProvince.mouseState. */
  mouse: number;
  /** Рамка выделения (мир текущего вида) — пока тянут. */
  drag: Rect | null;
  state: GameState;
  /** Тип цели заклинания (модуль магии); нет — spellTargetOf. */
  spellTarget?: (m: Man) => number;
}

/** Указатель провинции; null — не трогать (оставить прежний). */
export function provincePointerOf(res: Resources, c: PointerCtx): ProvPointer | null {
  const sc = c.screen, win = mapWindow(sc.panel, sc.slide, sc.wide?.fw); // этап 53: ширина кадра
  if (!inWindow(c.pointer, win)) return 'move';
  const thr = sc.viewId === VIEW_FAR ? DRAG_MIN_FAR : DRAG_MIN_NEAR;
  if (c.drag && c.drag.w >= thr && c.drag.h >= thr) return 'move';
  if (c.mouse === PATROL) return sc.viewId === VIEW_MAP ? 'move2' : 'patrol';
  if (c.mouse >= PICK_MIN && c.mouse <= PICK_MAX) return 'lens';
  if (c.mouse > PICK_MAX) return null;
  if (sc.viewId === VIEW_MAP) return 'move2';
  const player = sc.people?.playerTribe ?? 0;
  const all = sc.province.men.flatMap(l => [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles]);
  const sel = all.filter(m => c.selected.includes(m.index) && m.tribe === player);
  if (!sel.length) return 'move2';
  const target = c.spellTarget ?? spellTargetOf;
  const single = sel.length === 1 ? target(sel[0]) : 0;
  const wp = screenToWorld(c.pointer, sc.view, win); // человек под курсором +0x40e44 (этап 33): FUN_081dd510 ближний / FUN_081dd990 дальний
  const under = sc.viewId === VIEW_FAR ? manAtFar(wp, sc.province, sc.people) : manAtNear(wp, sc.province, sc.people);
  if (under) {
    const rel = c.state.save.game.tribes[player]?.relation[under.tribe] ?? 0;
    if (under.tribe !== player && rel !== ALLIED && under.tribe !== SKIP_TRIBE) {
      if (ENEMY_SPELL.includes(single)) return 'spellcast';
      return sel.some(canAttack) ? 'attack' : null;
    }
    return OWN_SPELL.includes(single) ? 'spellcast' : 'move';
  }
  if (GROUND_SPELL.includes(single)) return 'spellcast';
  const pm = sceneMap(res, sc.province, sc.mapEdits), w = screenToWorld(c.pointer, sc.view, win);
  const near = sc.viewId === VIEW_FAR ? { x: Math.trunc((w.x * CELL_W) / FAR.cw), y: Math.trunc((w.y * CELL_H) / FAR.ch) } : w; // мир дальнего → ближнего (FUN_081e0510)
  const cell = cellAt(near.x, near.y);
  if (!inGrid(pm.grid, cell.x, cell.y)) return 'move2';
  const b = pm.flags[cellIndex(pm.grid, cell.x, cell.y)];
  return !PASSABLE[b] && !(b & BIT_40) ? 'no' : 'move2';
}

// Анимация указателей cSprABitmap (no, attack, patrol — theocracy, Process 0x82d2670) и cSprABitmapAdd (spellcast — libmvos,
// Process 0x8c2f0) 📖 (этап 16, В1):
//   Process текущего указателя зовёт cIntuition::TimerProc (libmvos 0x8d640) — таймер, а не кадр игры: конструктор cIntuition
//   ставит период +0xc = 0x21, cTimerSystem_Linux::_ActivateTimer → cLinuxTimer::SetTimer 0x92380 — setitimer(ITIMER_REAL,
//   0x21 мс). В Process: общий на класс счётчик (DAT_084c9724 у cSprABitmap, DAT_000befdc у cSprABitmapAdd) +1; если > 5 —
//   кадр экземпляра (+0x5c / +0x60) +1, по кругу (кадров +0x38 картинки), счётчик := 0. Init — cSprite::Init 0x82d1a90
//   (пустой): при смене указателя (SetPointer → Init) кадр не сбрасывается. cSprABitmapAdd::Paint 0x8bf60 рисует обе
//   картинки (+0x58 и +0x5c, вторая — сложением) одним кадром +0x60. У no и attack по одному кадру.
/** Период таймера cIntuition, мкс (0x21 мс). */
export const POINTER_TIMER_US = 0x21 * 1000; // число: cIntuition ctor (+0xc = 0x21) → setitimer, мс → мкс
const ABM_EVERY = 5; // число: cSprABitmap::Process — «if (5 < ++счётчик)»
/** Классы с анимацией по таймеру: у каждого свой общий счётчик. */
const ABM_CLASS: Readonly<Partial<Record<ProvPointer, 'abm' | 'add'>>> = { no: 'abm', attack: 'abm', patrol: 'abm', spellcast: 'add' };
/** Состояние анимации cSprABitmap: остаток времени до тика таймера, счётчики классов, шаги кадра по указателям (кадр —
 *  шаги по модулю числа кадров картинки, это то же, что «кадр +1 по кругу»). */
export interface PointerAnim { us: number; count: { abm: number; add: number }; steps: Partial<Record<ProvPointer, number>> }
export const pointerAnimIdle = (): PointerAnim => ({ us: 0, count: { abm: 0, add: 0 }, steps: {} });

/** dtUs настоящего времени при указателе kind: тики таймера (по 0x21 мс) → Process текущего указателя. */
export function pointerAnimTick(a: PointerAnim, kind: ProvPointer, dtUs: number): PointerAnim {
  let us = a.us + dtUs;
  const cls = ABM_CLASS[kind];
  if (!cls) return { ...a, us: us % POINTER_TIMER_US };
  const count = { ...a.count }, steps = { ...a.steps };
  for (; us >= POINTER_TIMER_US; us -= POINTER_TIMER_US) {
    if (++count[cls] > ABM_EVERY) { steps[kind] = (steps[kind] ?? 0) + 1; count[cls] = 0; }
  }
  return { us, count, steps };
}
/** Кадр анимации указателя kind (cSprABitmap / cSprABitmapAdd); cSprClick — своя анимация нажатия. */
export const pointerAnimFrame = (a: PointerAnim | undefined, kind: ProvPointer, frames: number): number =>
  frames > 0 ? (a?.steps[kind] ?? 0) % frames : 0;

/** Нарисовать указатель в (x, y): кадр — по анимации нажатия (cSprClick) или по анимации таймера (cSprABitmap, anim). */
export function paintProvincePointer(f: Frame, res: Resources, kind: ProvPointer, x: number, y: number, clickFrame: number, anim?: PointerAnim): void {
  const s = res.sprite(POINTER_FILE[kind]);
  const k = CLICK.has(kind) ? clickFrame : pointerAnimFrame(anim, kind, s.sprite.frames.length);
  const fr = s.sprite.frames[k] ?? s.sprite.frames[0];
  blit(f, fr, x + fr.x, y + fr.y, s.pal[0], 'key');
  if (kind === 'spellcast') { // cSprABitmapAdd: вторая картинка — сложением, тем же кадром +0x60 (пиксели сложения с кадром не сверены ❓)
    const a = res.sprite(SPELL_ADD), fa = a.sprite.frames[k] ?? a.sprite.frames[0];
    blit(f, fa, x + fa.x, y + fa.y, a.pal[0], 'add');
  }
}

/** Разные экземпляры cSprClick (смена — SetPointer → Init: анимация нажатия заново). */
export const sameSprite = (a: ProvPointer, b: ProvPointer): boolean => a === b;
