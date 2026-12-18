// Новые объекты провинции в бою — mechanics.md §4.6: выпадение предметов (FUN_080a83b0 → cProvince::vslot52 0x81d0150 →
// CreateManAt vslot55: cMitemObj каста 5 племени 9) и конструктор человека (cMan::cMan 0x8093df0 — как createMan экономики,
// для Man_CloneAsCaste). Пометки: ✅ эталон / 📖 код / ❓ предположение.

import { CASTE_PROPS, IS_LEADER_CASTE, SPHERES, manExtraOf, menOf, rndScaled, type MagicItem, type Man, type ManList } from '../core/index.ts';
import { recalc } from './fighter.ts';
import { menIndex, onMap } from './grid.ts';
import { unequipItem } from './items.ts';
import { liveOf, resetLive } from './live.ts';
import { fighterFor, type MoveCtx } from './move.ts';
import { freePositions } from './route.ts';

const ITEMS_TRIBE = 9; // число: племя предметов на карте (cMitemObj)
const CASTE_MITEM = 5; // число: каста cMitemObj
const DIRS = 8; // число: направлений (cMan::cMan: dir = ⌊8·Rnd⌋)
const FOOD_MAX = 250; // число: FOOD_MAX — глобальная .data 0x84c862d (не selap; food.md этапа 7)
const PCT = 100; // число: проценты
const PATROL_BYTES = 18, UNK1BE = 8, UNK1FE = 8, BYTE_FF = 0xff; // число: размеры полей cMan в сохранении (как у cMan::cMan)

/** Все номера людей сохранения (manByIndex) 📖 — как usedManIndices экономики. */
function usedIndices(c: MoveCtx): Set<number> {
  const used = new Set<number>();
  const add = (l: ManList) => { for (const m of menOf(l)) used.add(m.index); };
  const g = c.s.save.game;
  for (const p of g.realm.provinces.items) { p.men.forEach(add); for (const e of p.enterPositions) add(e.men); }
  for (const u of g.realm.realmUnits.items) add(u.men);
  for (const a of g.empireAI) if (a) add(a.men);
  for (const i of c.g.byIndex.keys()) used.add(i); // призраки, ещё держащие номер (manRefs)
  return used;
}

/** cMan::cMan 0x8093df0 + конструктор класса (как createMan экономики) 📖: новый человек касты в клетке (x, y): свойства касты,
 *  2 Rnd (направление, сытость), первый свободный номер, в конец списка племени. Без пересчёта характеристик. */
export function construct(c: MoveCtx, caste: number, tribe: number, x: number, y: number): Man {
  const props = CASTE_PROPS[caste]!;
  const dir = rndScaled(c.rng, DIRS);
  const low = FOOD_MAX - Math.max(c.params.CORNSTRENGTH, c.params.MEATSTRENGTH);
  const food = rndScaled(c.rng, FOOD_MAX - low + 1, low);
  const used = usedIndices(c);
  let index = 1;
  while (used.has(index)) index++;
  const extra = manExtraOf(caste);
  const leader = extra === 'leader' || extra === 'hero';
  const P = c.params;
  const m: Man = {
    caste, voidPosReason: 0, unk100: 0, patrol: new Array<number>(PATROL_BYTES).fill(0), index, sphere: props.sphere, bonus: [0, 0, 0, 0],
    leadPct: leader ? [PCT, P.STAMINA_MUL_IN_FORMATION, P.ATTACK_MUL_IN_FORMATION, P.DEFENSE_MUL_IN_FORMATION] : [PCT, PCT, PCT, PCT],
    cur: [1, 1, 1, 1], max: [1, 1, 1, 1], xp: 0, food, visionBase: props.vision, unk87: 0, magicRes: new Array<number>(SPHERES).fill(props.resist),
    meleeRes: 0, missileRes: 0, tribe, unk1a0: 1 << tribe, casteField: caste, unkB1: 0, dir, doing: 0, cargo: [0, 0, 0, 0, 0, 0, 0], // число: 7 ресурсов
    items: [], unkDa: 1, unkDc: 1, poisoned: 0, poisonImmune: 0, building: 0, x, y, unkF8: 0, unkFa: 0, unk1bc: 0, unk1bd: 0,
    unk1be: new Array<number>(UNK1BE).fill(0), unk28: 0, unk1fe: new Array<number>(UNK1FE).fill(BYTE_FF), grids: null,
  };
  if (extra === 'worker' || extra === 'priest') m.workBuilding = 0; // жрецы — тоже cWorker (isWorkerCaste, этап 76) 📖
  if (extra === 'priest') m.isHighPriest = 0;
  if (leader) m.formationLeading = 1;
  if (extra === 'mitem') m.mitem = { unk: 0, item: null };
  return m;
}

/** Поставить на карту и в список племени (cProvince::vslot55 CreateManAt → FUN_081d7c50, vslot 0x88). */
export function place(c: MoveCtx, m: Man): void {
  const l = (c.p.men[m.tribe] ??= { groups: [], singles: [] });
  if (IS_LEADER_CASTE[m.caste]) l.groups.push({ leader: m, members: [] }); else l.singles.push(m);
  c.g.byIndex.set(m.index, m);
  if (onMap(m)) { const i = menIndex(c.g, m.x, m.y); c.g.occ[i] = m.index; c.g.used.push(i); }
}

/** Убрать из списков провинции (узел cManList переносится — FUN_08147b60 снимает его со старого места). */
export function unlink(c: MoveCtx, m: Man): { members: Man[] } {
  const l = c.p.men[m.tribe];
  if (!l) return { members: [] };
  const i = l.singles.indexOf(m);
  if (i >= 0) { l.singles.splice(i, 1); return { members: [] }; }
  const g = l.groups.findIndex(x => x.leader === m);
  if (g >= 0) { const [gr] = l.groups.splice(g, 1); return { members: gr.members }; }
  for (const gr of l.groups) { const k = gr.members.indexOf(m); if (k >= 0) { gr.members.splice(k, 1); break; } }
  return { members: [] };
}

/** FUN_080a83b0 + cProvince::vslot52 0x81d0150 📖: предмет слота `slot` падает — снять (vslot +0x10 предмета: прибавки),
 *  клетка — у человека (в здании — у здания: (bx·3 + (~yc & 1), yc·3), yc = by + bh/2), первое свободное место рядом
 *  (FUN_08151160: need 1, через постройки; сама клетка не берётся), там новый cMitemObj (каста 5, племя 9) с предметом.
 *  Нет места — предмет остаётся. ✅ B6 р1: лучник №280 умер в (119,242) — предмет №285 в (119,241). */
export function dropItem(c: MoveCtx, m: Man, slot: number): boolean {
  const it = m.items[slot];
  if (!it) return false;
  let x = m.x, y = m.y;
  if (m.building) {
    const b = c.building(m.building);
    if (b) { const yc = b.y + (b.h >>> 1); y = yc * 3; x = (~yc & 1) + b.x * 3; } // число: клетка людей = 3 × клетка карты
  }
  const at = freePositions(c.g, { x, y }, 1)[0];
  if (!at) return false;
  if (it.flag) unequipItem(fighterFor(c, m), it, c.env);
  m.items.splice(slot, 1);
  const o = construct(c, CASTE_MITEM, ITEMS_TRIBE, at.x, at.y);
  recalcNew(c, o);
  o.mitem = { unk: 0, item: { ...it, flag: 0 } as MagicItem };
  resetLive(o);
  place(c, o);
  c.emit?.({ type: 'itemDropped', province: c.province, man: m.index, item: it.type, obj: o.index, x: at.x, y: at.y });
  return true;
}
/** Все предметы падают: сначала 2-й, потом 1-й (FUN_080974d0, Man_CloneAsCaste) 📖. */
export function dropItems(c: MoveCtx, m: Man): void {
  for (let k = m.items.length - 1; k >= 0; k--) dropItem(c, m, k);
}

/** Man_RecalcStats нового человека (качество племени; лидер — по своему leadPct). */
export function recalcNew(c: MoveCtx, m: Man): void {
  recalc({ man: m, rt: liveOf(m).rt, leader: null, members: [] }, c.env);
}

