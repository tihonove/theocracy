// Выбор людей по касте клавишами (этап 31, кусок Г1). Чистый код. Источник — theocracy.real 📖:
//
// Клавиша на карте провинции — cVOProvinceMap::Notify, событие 8 (cVOProvinceMap.c ~0x81…): Ctrl (cIntuition +0x75/+0x76) при
//   cProvince +0x400f8 ≠ 0 — FUN_081e2120 (группы: сохранить, центр); иначе Alt (+0x77/+0x78) — FUN_081e1aa0 (этот модуль);
//   иначе — FUN_081e2330 (обычные клавиши: F1…F3, пробел, i …).
// FUN_081e1aa0 (Alt + клавиша), eKeyCode → «труба» 0xe (байт 3 — набор, байт 4 — Shift: cIntuition +0x73/+0x74):
//   a — набор 0 без Shift (всегда заново); d, f, h, j, l, m, n, p, s, t, u, w, y — наборы ниже, Shift — «переключить».
//   Затем FUN_081e0460(0x2b) — сообщение панели «выделение сменилось» (панель людей).
//   Цифры 1…0 — «труба» 7 (группа, FUN_081bf5d0), i — работники выбранной постройки, пробел — центр на одном выделенном,
//   b / v — консоль: в порте не сделаны (out/assumptions.md, кусок Г1).
// «Труба» 0xe (FUN_081de5d0 case 0xe): без Shift — Clear набора SelectedMen (FUN_081c0840); затем обход списков провинции
//   племени: одиночки (+0x102ec·4 — «GetNextInferior») и командиры (+0x102e6·4 — «GetNextLeader»), у командиров (n) — их
//   подчинённые (+0x10). Подходящий живой (HP > 0, действие ≠ 2, ≠ 10) — флаг 0x80 (+0xf8) есть ? Remove (FUN_081c0570) :
//   Add (FUN_081c03f0); счётчик подходящих +1 (и когда Add не взял). Счётчик 0 у игрока — cWarningMsg warning_nomantype
//   (DAT_0865a5c0) в полосу DAT_084c9134.
// Условия наборов (vslot — смещение vtable (N·4 + 8): vslot2 +0x10 «боец», vslot42 +0xb0 (6/7 — жрец cMan_JudasPriest*),
//   vslot58 +0xf0 место работы cWorker (+0x20c), vslot59 +0xf4 «работник» cWorker; каста +0xb3; сфера +0x1b8):
const DOING_DYING = 2, DOING_GHOST = 10; // число: cMan +0x11c — не берётся (FUN_081de5d0: ≠ 2, ≠ 10)
const NO_SPHERE = 5; // число: cMan +0x1b8 = 5 — не жрец (набор 10: «(char)piVar3[0x6e] != 5»)

import { CASTES, IS_LEADER_CASTE, type Man, type Province } from '../core/index.ts';
import { FIGHTER } from '../economy/index.ts';
import { selAdd, selRemove, type SelSlots } from './selection.ts';
import { KEY_TABLE } from '../input/keys.ts';

/** Каста по имени класса cMan_* (CASTES). */
const caste = (n: string): number => CASTES.indexOf(n);
const SLAVE = caste('Slave'), MOJAGUAR = caste('MoJaguar'), DRAGONKILLER = caste('Dragonkiller'), SPY = caste('Spy');
const LAMADRIVER = caste('LamaDriver'), TRADER = caste('Trader');
const SOLDIERS = new Set([caste('Swordsman'), caste('Spearman'), caste('Archer')]); // набор 7: 0x1a, 1, 6
const HEROES = new Set([caste('Swordsman_Hero'), caste('Spearman_Hero'), caste('Archer_Hero')]); // набор 8: '!', '"', '#'
/** vslot42 = 6/7 — классы cMan_JudasPriest…5 (0x823df20, 0x824ce70 …). */
const PRIESTS = new Set(['JudasPriest', 'JudasPriest2', 'JudasPriest3', 'JudasPriest4', 'JudasPriest5'].map(caste));

const alive = (m: Man): boolean => (m.cur[0] ?? 0) > 0 && m.doing !== DOING_DYING && m.doing !== DOING_GHOST;
const fighter = (m: Man): boolean => FIGHTER.has(m.casteField);
/** vslot59: работник (cWorker и наследники) — у таких в сохранении есть +0x20c. */
const worker = (m: Man): boolean => m.workBuilding !== undefined;
/** HP ≤ max/2 (деление к нулю: «x − (x >> 31) >> 1»). */
const wounded = (m: Man): boolean => (m.cur[0] ?? 0) <= Math.trunc((m.max[0] ?? 0) / 2); // число: половина максимума HP

type Pick = (m: Man) => boolean;
/** Набор «трубы» 0xe: какие списки (одиночки — s, командиры — l, подчинённые командиров — i) и условие. Порядок обхода — как в
 *  FUN_081de5d0: у наборов 0, 9, 0xc — сначала один список, затем другой (см. order). */
interface KeySet { singles?: Pick; leaders?: Pick; inferiors?: Pick; leadersFirst?: boolean }
export const KEY_SETS: Readonly<Record<number, KeySet>> = {
  0: { singles: () => true, leaders: () => true }, // FUN_081de5d0 case 0: одиночки, затем командиры — все живые
  1: { leaders: () => true }, // число: case 1: командиры
  2: { singles: m => m.casteField === SLAVE && !(m.workBuilding ?? 0) }, // число: case 2: рабы без места работы (vslot58 = 0)
  3: { singles: m => worker(m) && m.casteField !== SLAVE && !PRIESTS.has(m.casteField) }, // число: case 3 — работники, не рабы, не жрецы
  4: { leaders: m => m.casteField === MOJAGUAR }, // число: case 4: каста 0x1d
  5: { singles: m => m.casteField === DRAGONKILLER }, // число: case 5: каста 0x28
  6: { singles: m => m.casteField === SPY }, // число: case 6: каста 0x1f
  7: { singles: m => SOLDIERS.has(m.casteField) }, // число: case 7: касты 0x1a, 1, 6
  8: { leaders: m => HEROES.has(m.casteField) }, // число: case 8: касты 0x21…0x23
  9: { leaders: m => m.casteField === LAMADRIVER, singles: m => m.casteField === TRADER, leadersFirst: true }, // число: case 9: 0x1e, затем 0x20
  10: { singles: m => m.sphere !== NO_SPHERE }, // число: case 10: сфера ≠ 5 — жрецы
  0xb: { singles: m => m.casteField === SLAVE }, // число: case 0xb: рабы
  0xc: { leaders: fighter, singles: fighter, leadersFirst: true }, // число: case 0xc: бойцы (vslot2), командиры, затем одиночки
  0xd: { inferiors: m => fighter(m) && wounded(m), singles: m => fighter(m) && wounded(m), leadersFirst: true }, // число: case 0xd: раненые бойцы
};

/** FUN_081e1aa0: eKeyCode (Alt + клавиша) → набор «трубы» 0xe; shift — учитывать ли Shift (у a — нет). */
export const KEY_SELECT: Readonly<Record<number, { set: number; shift: boolean }>> = {
  0xc: { set: 0, shift: false }, // число: eKeyCode a → набор 0, байт 4 = 0
  0xf: { set: 5, shift: true }, // число: d → 5
  0x11: { set: 7, shift: true }, // число: f → 7
  0x13: { set: 8, shift: true }, // число: h → 8
  0x15: { set: 4, shift: true }, // число: j → 4
  0x17: { set: 1, shift: true }, // число: l → 1
  0x18: { set: 0xc, shift: true }, // число: m → 0xc
  0x19: { set: 0xd, shift: true }, // число: n → 0xd
  0x1b: { set: 10, shift: true }, // число: p → 10
  0x1e: { set: 0xb, shift: true }, // число: s → 0xb
  0x1f: { set: 9, shift: true }, // число: t → 9
  0x20: { set: 2, shift: true }, // число: u → 2
  0x22: { set: 3, shift: true }, // число: w → 3
  0x24: { set: 6, shift: true }, // число: y → 6
};

const SHIFT = 1, ALT = 2, CTRL = 4; // число: биты квалификатора cIntuition +0xb0 (SetQualifierState 0x8d590)
/** Кому клавиша карты провинции (cVOProvinceMap::Notify, событие 8): Ctrl — FUN_081e2120, иначе Alt — FUN_081e1aa0, иначе —
 *  FUN_081e2330. cProvince +0x400f8 считается ненулевым (провинция на экране) ❓. */
export function provKeyRoute(qualifier: number): 'ctrl' | 'alt' | 'plain' {
  if (qualifier & CTRL) return 'ctrl';
  if (qualifier & ALT) return 'alt';
  return 'plain';
}

export interface KeySelResult { slots: SelSlots; count: number }

/** «Труба» 0xe (FUN_081de5d0): набор `set`, toggle — байт 4 (Shift). count — сколько подошло (0 — warning_nomantype). */
export function keySelect(p: Province, tribe: number, set: number, toggle: boolean, slots: readonly (number | null)[]): KeySelResult {
  const k = KEY_SETS[set];
  let s: SelSlots = toggle ? [...slots] : [];
  let count = 0;
  if (!k) return { slots: s, count };
  const l = p.men[tribe];
  if (!l) return { slots: s, count };
  const take = (m: Man) => {
    s = s.includes(m.index) ? selRemove(s, m.index) : selAdd(s, m, p); // +0xf8 & 0x80 → Remove, иначе Add
    count++;
  };
  const singles = () => { if (k.singles) for (const m of l.singles) if (alive(m) && k.singles(m)) take(m); };
  const leaders = () => {
    for (const g of l.groups) {
      if (!alive(g.leader)) continue;
      if (k.leaders?.(g.leader)) take(g.leader);
      // case 0xd: подчинённые живого командира (FUN_080acb10 — командирская каста); у них проверки «живой» нет
      if (k.inferiors && IS_LEADER_CASTE[g.leader.casteField]) for (const m of g.members) if (k.inferiors(m)) take(m);
    }
  };
  if (k.leadersFirst) { leaders(); singles(); } else { singles(); leaders(); }
  return { slots: s, count };
}

/** Есть ли у клавиши выбор по касте (Alt + клавиша, FUN_081e1aa0). */
export const keySelectOf = (code: number, qualifier: number): { set: number; toggle: boolean } | null => {
  const k = KEY_SELECT[code];
  if (!k || provKeyRoute(qualifier) !== 'alt') return null;
  return { set: k.set, toggle: k.shift && (qualifier & SHIFT) !== 0 };
};

export const WARNING_NOMANTYPE = 'warning_nomantype'; // ключ english.sdb (cLocaleEntry DAT_0865a5c0, cProvince.c ~40447)

/** Лаборатория (вид msgbar, keysel=…): клавиши Alt + буква по порядку от пустого выделения — «shift+y» с Shift. Итог — выделенные
 *  (порядок ячеек) и предупреждения warning_nomantype (по одному на клавишу, где никого). Состояние не меняется. */
export function keySelectTokens(p: Province, tribe: number, tokens: readonly string[]): { men: number[]; warnings: string[] } {
  let slots: (number | null)[] = [];
  const warnings: string[] = [];
  for (const t of tokens) {
    const shift = t.startsWith('shift+'), ch = shift ? t.slice('shift+'.length) : t;
    const k = keySelectOf(KEY_TABLE.indexOf(ch.charCodeAt(0)), ALT | (shift ? SHIFT : 0));
    if (!k) continue;
    const r = keySelect(p, tribe, k.set, k.toggle, slots);
    slots = r.slots;
    if (!r.count) warnings.push(WARNING_NOMANTYPE);
  }
  return { men: slots.filter((x): x is number => x !== null), warnings };
}
