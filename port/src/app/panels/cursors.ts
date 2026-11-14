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
import { cellAt, cellIndex, CELL_H, CELL_W, FAR, inGrid, inWindow, manAt, mapWindow, PASSABLE, sceneMap, screenToWorld, VIEW_FAR, VIEW_MAP, type ProvinceScreen, type Pt, type Rect } from '../../view/province/index.ts';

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
  const sc = c.screen, win = mapWindow(sc.panel);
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
  const under = sc.viewId === VIEW_FAR ? null : manAt(c.pointer, sc.province, sc.view, win); // дальний вид: попадание по людям не разобрано ❓
  if (under) {
    const rel = c.state.save.game.tribes[player]?.relation[under.tribe] ?? 0;
    if (under.tribe !== player && rel !== ALLIED && under.tribe !== SKIP_TRIBE) {
      if (ENEMY_SPELL.includes(single)) return 'spellcast';
      return sel.some(canAttack) ? 'attack' : null;
    }
    return OWN_SPELL.includes(single) ? 'spellcast' : 'move';
  }
  if (GROUND_SPELL.includes(single)) return 'spellcast';
  const pm = sceneMap(res, sc.province), w = screenToWorld(c.pointer, sc.view, win);
  const near = sc.viewId === VIEW_FAR ? { x: Math.trunc((w.x * CELL_W) / FAR.cw), y: Math.trunc((w.y * CELL_H) / FAR.ch) } : w; // мир дальнего → ближнего (FUN_081e0510)
  const cell = cellAt(near.x, near.y);
  if (!inGrid(pm.grid, cell.x, cell.y)) return 'move2';
  const b = pm.flags[cellIndex(pm.grid, cell.x, cell.y)];
  return !PASSABLE[b] && !(b & BIT_40) ? 'no' : 'move2';
}

/** Нарисовать указатель в (x, y): кадр — по анимации нажатия (cSprClick) или 0 (cSprABitmap ❓ анимация не разобрана). */
export function paintProvincePointer(f: Frame, res: Resources, kind: ProvPointer, x: number, y: number, clickFrame: number): void {
  const s = res.sprite(POINTER_FILE[kind]);
  const fr = (CLICK.has(kind) ? s.sprite.frames[clickFrame] : undefined) ?? s.sprite.frames[0];
  blit(f, fr, x + fr.x, y + fr.y, s.pal[0], 'key');
  if (kind === 'spellcast') { // cSprABitmapAdd: вторая картинка — сложением ❓
    const a = res.sprite(SPELL_ADD), fa = a.sprite.frames[0];
    blit(f, fa, x + fa.x, y + fa.y, a.pal[0], 'add');
  }
}

/** Разные экземпляры cSprClick (смена — SetPointer → Init: анимация нажатия заново). */
export const sameSprite = (a: ProvPointer, b: ProvPointer): boolean => a === b;
