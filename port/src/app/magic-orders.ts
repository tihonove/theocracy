// Приказ заклинания игрока (этап 9): кнопка панели заклинаний → выбор, правая кнопка по цели/клетке → команда `cast`
// модуля магии. Чистый код (страница игры и лаборатория); mechanics.md §2.2–2.3 этапа 9 📖:
//   кнопка панели (cVOSpellPanel::Notify 0x80d1c80, труба 0x20) — SelectSpell(n) FUN_080a9060 выделенным: spellNo := n;
//     тип цели 1 (без цели) — сразу CastSelf (приказ `cast` без цели);
//   правая кнопка (ближний и дальний вид, FUN_081e0510 событие 2) — обычный приказ этапа 8 (combat-orders.ts) и за ним команда
//     заклинания 0x21/0x22 всем выделенным колдунам с подходящим типом цели (spellOrderAt; этап 40, кусок Г — до него: только
//     ближний вид, только один выделенный, вместо обычного приказа, цель — человек в клетке под точкой);
//   после каждого приказа vslot31: spellNo := 0 — выбор возвращается на первую кнопку; у жреца Природы (cMan_JudasPriest4::vslot31
//     0x824f7c0) spellNo := 0xff — выбора нет, правая кнопка дальше — только «идти» ✅ v41-jag-follow (spellNo −1 после Nature6, правый
//     щелчок — userCmd 1); этап 41, кусок В.
// spellNo (Man +0x1b4) в .tsg нет и в живом состоянии ядра не хранится: его держит приложение (SpellSelection) ❓ — у
// оригинала поле человека; после загрузки — 0 (как у нового жреца ✅ кадр priest этапа 14).
// Несколько выделенных: кнопка выбирает всем знающим это заклинание, без цели — колдуют все; правая кнопка — тоже все (FUN_081c23c0 /
// FUN_081c28e0 обходят набор) 📖. Союзник (отношение 5) — не враг (по племени заклинателя).

import { IS_LEADER_CASTE, isCommand, type Command, type Man } from '../core/index.ts';
import { AIM, aimOf, knowsSpell, spellInfo, spellOfButton } from '../magic/index.ts';
import { inGrid, manCellToMapCell, menOnMap, sameSide, type Pt, type Rect } from '../view/province/index.ts';
import { rightClickTarget, selectedOwn, type OrderCtx } from './combat-orders.ts';

/** Выбранная кнопка заклинания по человеку (Man.index → 0…5; −1 — нет выбора, spellNo 0xff); нет записи — 0. */
export type SpellSelection = Map<number, number>;

const C_NATURE_PRIEST = 23; // число: каста cMan_JudasPriest4 (жрец Природы)
const NO_SPELL = -1; // число: spellNo 0xff (signed char) — нет выбора
/** vslot31 после приказа: cMan::vslot31 0x80ad1c0 — 0xff, но жрецы Солнца, Луны, Звёзд, Души, вампиры, иезуит переопределяют —
 *  0; жрец Природы (cMan_JudasPriest4::vslot31 0x824f7c0) — 0xff 📖 ✅ v41-jag-follow. Прочие касты не колдуют. */
export const afterOrder = (m: Man): number => (m.caste === C_NATURE_PRIEST ? NO_SPELL : 0);

const TRIBE_ITEMS = 9, CASTE_MITEM = 5; // число: племя 9 — предметы на карте; каста 5 — cMitemObj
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
      sel.set(m.index, afterOrder(m)); // vslot31 после приказа
    }
  }
  return out;
}

/**
 * Приказ заклинания правой кнопкой — ближний и дальний вид одинаково (этап 40, кусок Г) 📖: FUN_081e0510 (событие 2, mouseState 0,
 * вид < 2) после обычного приказа (combat-orders.ts) кладёт в «трубу» ещё одну команду —
 *   человек под курсором (не предмет, каста 5): 0x21 → FUN_081c23c0 (CastAt: враг заклинателя — тип цели 2/5, свой — 3) и
 *     FUN_081c28e0 в его клетку (CastAtPoint: тип 4/5);
 *   нет человека (земля или постройка): 0x22 → FUN_081c28e0 в клетку щелчка (CastAtPoint: тип 4/5).
 * Обе функции обходят **всех** выделенных (ячейки набора по порядку): колдун (vslot30) с подходящим типом цели (vslot32 —
 * выбранная кнопка); у командира с подчинёнными (FUN_080acb10) — и подчинённых с выбранной кнопкой ≠ 0 (+0x1b4 spellNo).
 * Враг — по племени заклинателя: не своё, не союз (отношение 5), не племя 9. Приказ CastAt/AtPoint пишет userCmd поверх
 * «идти»/«атаковать» той же «трубы» (последний выигрывает); оглушённому — ничего (остаётся обычный приказ). Возврат — команды
 * `cast` (пусто — никто не колдует); идут **после** обычного приказа.
 */
export function spellOrderAt(c: OrderCtx, men: readonly number[], pt: Pt, view: Pt, win: Rect, sel: SpellSelection, far = false): Command[] {
  const own = selectedOwn(c, men);
  if (!own.length) return [];
  const { man: t0, cell } = rightClickTarget(c, pt, view, win, far);
  if (t0 && t0.caste === CASTE_MITEM) return []; // предмет — 0x19 «подобрать», команды заклинания нет
  const under = t0; // под курсором — только живой видимый (FUN_081dd510 / FUN_081dd990)
  if (!under && !onMap(c, cell)) return []; // ❓ вне карты: 0x22 у оригинала уходит, порт не колдует за край (как было)
  const casters: Man[] = [];
  const byIndex = new Map(menOnMap(c.province).map(m => [m.index, m]));
  for (const m of own) {
    casters.push(m);
    const g = IS_LEADER_CASTE[m.caste] ? c.province.men[m.tribe]?.groups.find(x => x.leader === m) : undefined;
    for (const x of g?.members ?? []) { const y = byIndex.get(x.index); if (y && alive(y) && (sel.get(y.index) ?? 0) !== 0) casters.push(y); }
  }
  const out: Command[] = [];
  for (const m of casters) {
    const no = selectedSpell(m, sel);
    if (!no) continue;
    const aim = aimOf(no), base = { type: 'cast' as const, tribe: m.tribe, province: c.index, caster: m.index, spell: no };
    let cmd: Command | null = null;
    if (under) {
      const enemy = under.tribe !== TRIBE_ITEMS && !(c.tribes ? sameSide(c.tribes, m.tribe, under.tribe) : under.tribe === m.tribe); // племя 9 — «свой» (FUN_081c23c0)
      if ((enemy && aim === AIM.enemy) || (!enemy && aim === AIM.friend)) cmd = { ...base, target: under.index };
      else if (aim === AIM.point) cmd = { ...base, x: under.x, y: under.y };
    } else if (aim === AIM.point) cmd = { ...base, x: cell.x, y: cell.y };
    if (!cmd) continue;
    sel.set(m.index, afterOrder(m)); // vslot31
    out.push(cmd);
  }
  return out;
}

const onMap = (c: OrderCtx, cell: Pt): boolean => { if (!c.grid) return true; const mc = manCellToMapCell(cell.x, cell.y); return inGrid(c.grid, mc.x, mc.y); };

/** Команда кнопки панели `cast` без заклинателя (заготовка этапа 14: spell = номер кнопки) → выбор и приказы; другие — как есть. */
export function panelSpellCommand(c: Command, ctx: OrderCtx | null, men: readonly number[], sel: SpellSelection): Command[] | null {
  if (!isCommand(c, 'cast') || c.caster !== undefined) return null;
  return ctx ? spellButton(ctx, men, c.spell, sel) : [];
}
