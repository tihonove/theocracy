// Состояния каталога этапа 31, кусок Г1 — выбор людей по касте клавишами (Alt + буква: FUN_081e1aa0 → «труба» 0xe FUN_081de5d0).
// В init.dat провинции 25 нет жрецов, раненых, ягуаров-командиров, погонщиков, торговцев, Wonderbow — состояния их делают
// правкой полей людей (каста, сфера, HP, список отряда), как консоль эталона. Смотреть: вид msgbar с keysel=<буквы> — выделенные
// на панели людей, «никого» — warning_nomantype в полосе. Правил игры здесь нет.
import { menOf, type GameState, type Man, type Province } from '../../src/core/index.ts';
import type { BuiltState } from './index.ts';

const PROV_25 = 0x19; // число: провинция 25 (Halls of Freedom)
const p25 = (s: GameState): Province => s.save.game.realm.provinces.items[PROV_25]!;
function man(s: GameState, index: number, caste: number): Man {
  const m = menOf(p25(s).men[0]!).find(x => x.index === index);
  if (!m || m.caste !== caste) throw new Error(`нет человека №${index} касты ${caste} в провинции 25`);
  return m;
}
const SLAVE = 25, SWORDSMAN = 26, SPY = 31, ARCHER = 6, COMM1 = 10; // число: касты (CASTES)
const recaste = (m: Man, c: number) => { m.caste = c; m.casteField = c; };
/** Одиночку — командиром отдельного отряда (список командиров +0x102e6). */
function toLeader(s: GameState, m: Man): void {
  const l = p25(s).men[0]!;
  l.singles = l.singles.filter(x => x !== m);
  l.groups.push({ leader: m, members: [] });
}

/** Шпионы init.dat (Alt+y). */
export const KEYSEL_SPIES = [1638, 1639]; // число: Man.index
/** Рабы → жрецы: [индекс, каста, сфера] (Alt+p). */
export const KEYSEL_PRIESTS: readonly (readonly [number, number, number])[] = [[834, 21, 1], [835, 22, 2], [837, 0, 0]]; // число: индексы init.dat, касты JudasPriest2/3/1, сферы
/** Мечники → подчинённые Comm1 №1612; раненые (HP ≤ max/2): подчинённый 775 и одиночный лучник 791 (Alt+n). */
export const KEYSEL_COMM = 1612, KEYSEL_MEMBERS = [775, 778, 779], KEYSEL_WOUNDED = [775, 791]; // число: Man.index init.dat
/** Редкие: раб 838 → MoJaguar (командир), раб 839 → LamaDriver (командир), мечник 780 → Trader, мечник 781 → Dragonkiller. */
export const KEYSEL_RARE = { mojaguar: 838, driver: 839, trader: 780, dragon: 781 } as const; // число: Man.index init.dat
const MOJAGUAR = 29, LAMADRIVER = 30, TRADER = 32, DRAGONKILLER = 40; // число: касты

export const KEYSEL_STATES: readonly BuiltState[] = [
  {
    id: 'keysel-nospy',
    title: 'Выбор по касте: шпионов нет — warning_nomantype',
    description: `Шпионы №${KEYSEL_SPIES.join(', ')} провинции 25 — мечники (каста 26). Alt+y (набор 6 — одиночки касты 0x1f): никого — ` +
      'cWarningMsg warning_nomantype «You do not have this type of man» ✅ (то же у эталона на Alt+p, кадр полосы keysel). ' +
      'Адрес: view=msgbar&state=built/keysel-nospy&keysel=y.',
    build: s => { for (const i of KEYSEL_SPIES) recaste(man(s, i, SPY), SWORDSMAN); return s; },
  },
  {
    id: 'keysel-priests',
    title: 'Выбор по касте: три жреца (Alt+p — набор 10, сфера ≠ 5)',
    description: `Рабы №${KEYSEL_PRIESTS.map(x => x[0]).join(', ')} — жрецы трёх сфер (касты 21, 22, 0; сферы 1, 2, 0 — CASTE_PROPS.sphere). Alt+p — три ` +
      'жреца; Alt+w (работники, не рабы, не жрецы — vslot42 6/7) — по-прежнему никого. 📖 Адрес: view=msgbar&state=built/keysel-priests&keysel=p.',
    build: s => {
      for (const [i, c, sp] of KEYSEL_PRIESTS) { const m = man(s, i, SLAVE); delete m.workBuilding; recaste(m, c); m.sphere = sp; m.isHighPriest = 0; }
      return s;
    },
  },
  {
    id: 'keysel-wounded',
    title: 'Выбор по касте: раненые бойцы (Alt+n — набор 0xd)',
    description: `Мечники №${KEYSEL_MEMBERS.join(', ')} — подчинённые Comm1 №${KEYSEL_COMM}; HP №775 = max/2, №778 = max/2 + 1; лучник-одиночка №791 — ` +
      'HP 1. Alt+n — подчинённые живых командиров и одиночки-бойцы с HP ≤ max/2: №775, №791. 📖 Адрес: view=msgbar&state=built/keysel-wounded&keysel=n.',
    build: s => {
      const l = p25(s).men[0]!, g = l.groups.find(x => x.leader.index === KEYSEL_COMM && x.leader.caste === COMM1);
      if (!g) throw new Error(`нет отряда Comm1 №${KEYSEL_COMM}`);
      for (const i of KEYSEL_MEMBERS) { const m = man(s, i, SWORDSMAN); l.singles = l.singles.filter(x => x !== m); g.members.push(m); }
      const half = (m: Man) => Math.trunc((m.max[0] ?? 0) / 2); // число: HP ≤ max/2 (FUN_081de5d0 case 0xd)
      const a = man(s, 775, SWORDSMAN), b = man(s, 778, SWORDSMAN); // число: Man.index
      a.cur[0] = half(a); b.cur[0] = half(b) + 1;
      man(s, 791, ARCHER).cur[0] = 1; // число: Man.index, HP
      return s;
    },
  },
  {
    id: 'keysel-rare',
    title: 'Выбор по касте: ягуар и погонщик (командиры), торговец, Wonderbow',
    description: `Раб №${KEYSEL_RARE.mojaguar} — MoJaguar, раб №${KEYSEL_RARE.driver} — LamaDriver (оба — командиры отрядов без подчинённых); мечник ` +
      `№${KEYSEL_RARE.trader} — Trader, мечник №${KEYSEL_RARE.dragon} — Dragonkiller. Alt+j (набор 4) — ягуар; Alt+t (набор 9) — погонщик, затем торговец; ` +
      'Alt+d (набор 5) — Wonderbow. 📖 Адреса: view=msgbar&state=built/keysel-rare&keysel=j | keysel=t | keysel=d.',
    build: s => {
      const j = man(s, KEYSEL_RARE.mojaguar, SLAVE), d = man(s, KEYSEL_RARE.driver, SLAVE);
      recaste(j, MOJAGUAR); recaste(d, LAMADRIVER); toLeader(s, j); toLeader(s, d);
      recaste(man(s, KEYSEL_RARE.trader, SWORDSMAN), TRADER);
      recaste(man(s, KEYSEL_RARE.dragon, SWORDSMAN), DRAGONKILLER);
      return s;
    },
  },
];
