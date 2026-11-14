// Приказ заклинания игрока (этап 9): кнопка панели заклинаний → выбор, правая кнопка по цели/клетке → команда `cast`
// модуля магии. Чистый код (страница игры и лаборатория); mechanics.md §2.2–2.3 этапа 9 📖:
//   кнопка панели (cVOSpellPanel::Notify 0x80d1c80, труба 0x20) — SelectSpell(n) FUN_080a9060 выделенным: spellNo := n;
//     тип цели 1 (без цели) — сразу CastSelf (приказ `cast` без цели);
//   правая кнопка — приказ заклинания, когда курсор — spellcast (cursors.ts этапа 14, FUN_081e76e0): один выделенный, тип
//     цели выбранного заклинания: по врагу — 2 (CastAt) или 4 (CastAtPoint в его клетку); по своему — 3 (CastAt) или 4;
//     по пустой клетке — 4 (CastAtPoint); иначе — обычный приказ этапа 8 (combat-orders.ts);
//   после каждого приказа spellNo := 0 (vslot31) — выбор возвращается на первую кнопку.
// spellNo (Man +0x1b4) в .tsg нет и в живом состоянии ядра не хранится: его держит приложение (SpellSelection) ❓ — у
// оригинала поле человека; после загрузки — 0 (как у нового жреца ✅ кадр priest этапа 14).
// Несколько выделенных: кнопка выбирает всем знающим это заклинание, без цели — колдуют все; правая кнопка колдует только
// при одном выделенном (как курсор) ❓. Союзников (отношение 5) курсор не считает врагами — здесь «враг» = чужое племя ❓.

import { isCommand, type Command, type Man } from '../core/index.ts';
import { AIM, aimOf, knowsSpell, spellInfo, spellOfButton } from '../magic/index.ts';
import { inGrid, manCellToMapCell, manCellUnder, menOnMap, type Pt, type Rect } from '../view/province/index.ts';
import { selectedOwn, type OrderCtx } from './combat-orders.ts';

/** Выбранная кнопка заклинания по человеку (Man.index → 0…5); нет — 0. */
export type SpellSelection = Map<number, number>;

const TRIBE_ITEMS = 9; // число: племя 9 — предметы на карте
const DOING_DYING = 2, DOING_GHOST = 10; // число: cMan.doing
const alive = (m: Man) => (m.cur[0] ?? 0) > 0 && m.doing !== DOING_DYING && m.doing !== DOING_GHOST;

/** Заклинание выбранной кнопки человека (знает — номер 1…33, иначе 0). */
export function selectedSpell(m: Man, sel: ReadonlyMap<number, number>): number {
  const no = spellOfButton(m.caste, sel.get(m.index) ?? 0), sp = spellInfo(no);
  return sp && knowsSpell(m, sp) ? no : 0;
}

/** Тип цели выбранного заклинания (vslot32) — для курсора (PointerCtx.spellTarget); не колдун — 0. */
export const spellTargetFor = (sel: ReadonlyMap<number, number>) => (m: Man): number => {
  const no = selectedSpell(m, sel);
  return no ? aimOf(no) : 0;
};

/** Кнопка `button` панели заклинаний: выбор выделенным (sel меняется), приказы без цели — сразу. */
export function spellButton(c: OrderCtx, men: readonly number[], button: number, sel: SpellSelection): Command[] {
  const out: Command[] = [];
  for (const m of selectedOwn(c, men)) {
    const no = spellOfButton(m.caste, button), sp = spellInfo(no);
    if (!sp || !knowsSpell(m, sp)) continue;
    sel.set(m.index, button);
    if (aimOf(no) === AIM.none) {
      out.push({ type: 'cast', tribe: c.playerTribe, province: c.index, caster: m.index, spell: no });
      sel.set(m.index, 0); // vslot31: spellNo := 0 после приказа
    }
  }
  return out;
}

/** Правая кнопка с выбранным заклинанием: приказ `cast` (null — не заклинание: обычный приказ этапа 8). */
export function spellOrderAt(c: OrderCtx, men: readonly number[], pt: Pt, view: Pt, win: Rect, sel: SpellSelection): Command[] | null {
  const own = selectedOwn(c, men);
  if (own.length !== 1) return null;
  const caster = own[0]!, no = selectedSpell(caster, sel);
  if (!no) return null;
  const aim = aimOf(no), cell = manCellUnder(pt, view, win);
  const under = menOnMap(c.province).find(m => m.x === cell.x && m.y === cell.y && m.tribe !== TRIBE_ITEMS && alive(m)) ?? null;
  const base = { type: 'cast' as const, tribe: c.playerTribe, province: c.index, caster: caster.index, spell: no };
  let cmd: Command | null = null;
  if (under && under.tribe !== c.playerTribe) {
    if (aim === AIM.enemy) cmd = { ...base, target: under.index };
    else if (aim === AIM.point) cmd = { ...base, x: under.x, y: under.y };
  } else if (under) {
    if (aim === AIM.friend) cmd = { ...base, target: under.index };
    else if (aim === AIM.point) cmd = { ...base, x: under.x, y: under.y };
  } else if (aim === AIM.point && onMap(c, cell)) cmd = { ...base, x: cell.x, y: cell.y };
  if (!cmd) return null;
  sel.set(caster.index, 0); // vslot31
  return [cmd];
}

const onMap = (c: OrderCtx, cell: Pt): boolean => { if (!c.grid) return true; const mc = manCellToMapCell(cell.x, cell.y); return inGrid(c.grid, mc.x, mc.y); };

/** Команда кнопки панели `cast` без заклинателя (заготовка этапа 14: spell = номер кнопки) → выбор и приказы; другие — как есть. */
export function panelSpellCommand(c: Command, ctx: OrderCtx | null, men: readonly number[], sel: SpellSelection): Command[] | null {
  if (!isCommand(c, 'cast') || c.caster !== undefined) return null;
  return ctx ? spellButton(ctx, men, c.spell, sel) : [];
}
