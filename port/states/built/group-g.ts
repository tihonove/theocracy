// Состояния каталога этапа 69, замечание 36 (клавиша g — GROUP, u — UNGROUP; stages/69-hotkeys/out/research-g.md): новая партия,
// провинция 25, у людей подняты биты наборов +0xfa (как после Ctrl + цифра — FUN_081bf900): клавиша 1 выделяет набор 0,
// 2 — набор 1 (FUN_081e2330: Clear + набор). Дальше g / u — горячие клавиши кнопок GROUP / UNGROUP панели группы
// (cVOAButton +0xbc, FUN_080cdb10) и UNGROUP панели одного (FUN_080c7f40). Правка полей (биты, состав отрядов), а не команды:
// каталог собирается без карт провинций.
// Модуль `states` — слой sim: знает только ядро. Смотреть: view=play с модулями игры, Load / вход в 25, клавиши 1 / 2, затем g / u.
import { CASTES, menOf, readSave, saveGame, startNewGame, type GameState, type Man, type Province } from '../../src/core/index.ts';
import type { BuiltState } from './index.ts';

const HOME = 25; // число: Halls of Freedom — своя на старте Prophecy (init.dat ✅)
const PLAYER = 0; // число: племя игрока Prophecy
/** Командиры 25 на старте (init.dat): Spearman_Hero и два Comm1, отряды пусты. */
export const G69_HERO = 768, G69_COMM_A = 1612, G69_COMM_B = 756; // число: индексы людей init.dat (stages/69-hotkeys/out/research-g.md)
const caste = (n: string): number => CASTES.indexOf(n);
const p25 = (s: GameState): Province => s.save.game.realm.provinces.items[HOME];
const own = (s: GameState) => p25(s).men[PLAYER]!;
const byIndex = (s: GameState, i: number): Man => menOf(own(s)).find(m => m.index === i)!;
const singlesOf = (s: GameState, name: string): Man[] => own(s).singles.filter(m => m.casteField === caste(name) && m.cur[0] > 0);
const mark = (men: readonly Man[], k: number) => { for (const m of men) m.unkFa |= 1 << k; }; // число: бит набора k (+0xfa)
/** Одиночку — в отряд командира (в конец списка, как загрузка: Man_PlaceOnMap ставит по порядку сохранения). */
function join(s: GameState, leader: number, men: readonly Man[]): void {
  const l = own(s), g = l.groups.find(x => x.leader.index === leader)!;
  l.singles = l.singles.filter(m => !men.includes(m));
  g.members.push(...men);
}
/** Сменить касту раба (как states/built/men-extra.ts: добавка подкласса — по касте, у ламы её нет, у погонщика — cWorker). */
function recaste(m: Man, c: number, extra: Partial<Man> = {}): void {
  delete m.workBuilding;
  m.caste = c; m.casteField = c;
  Object.assign(m, extra);
}
const finish = (s: GameState): GameState => { s.save = readSave(saveGame(s)); return s; };

/** Состав наборов состояния (для тестов и сценария эталона): set1 — клавиша 1, set2 — клавиша 2. */
export interface G69Sets { set1: number[]; set2: number[] }

/** Одиночки → отряд: набор 1 — герой + 2 копейщика + 2 мечника (все одиночки), набор 2 — один герой. */
export function g69Singles(s: GameState): G69Sets {
  const set1 = [byIndex(s, G69_HERO), ...singlesOf(s, 'Spearman').slice(0, 2), ...singlesOf(s, 'Swordsman').slice(0, 2)]; // число: по 2 бойца каждой касты (свой выбор)
  return { set1: set1.map(m => m.index), set2: [G69_HERO] };
}
/** Уже в отрядах: герой ведёт 3 лучников, Comm1 1612 — 2 копейщиков; набор 1 — герой, его лучники, копейщик 1612 и мечник-
 *  одиночка; набор 2 — герой и 1612 (два командира: GROUP нет, UNGROUP есть). */
export function g69Members(s: GameState): G69Sets & { archers: number[]; spears: number[]; sword: number } {
  const archers = singlesOf(s, 'Archer').slice(0, 3), spears = singlesOf(s, 'Spearman').slice(0, 2), sword = singlesOf(s, 'Swordsman')[0]!; // число: 3 лучника, 2 копейщика (свой выбор состава)
  return { set1: [G69_HERO, ...archers.map(m => m.index), spears[0]!.index, sword.index], set2: [G69_HERO, G69_COMM_A],
    archers: archers.map(m => m.index), spears: spears.map(m => m.index), sword: sword.index };
}
/** Предел: раб — погонщик лам (0x1e) с LAMADRIVER_INFERIORS ламами (selap.txt, по умолчанию 10) и ещё одна лама-одиночка;
 *  набор 1 — погонщик, его ламы и лама-одиночка. */
export function g69Limit(s: GameState, limit: number): G69Sets & { driver: number; extra: number } {
  const slaves = own(s).singles.filter(m => m.casteField === caste('Slave') && !(m.workBuilding ?? 0));
  return { set1: slaves.slice(0, limit + 2).map(m => m.index), set2: [slaves[0]!.index], driver: slaves[0]!.index, extra: slaves[limit + 1]!.index }; // число: погонщик + limit лам + лишняя
}
const LAMA = 0x1c, DRIVER = 0x1e; // число: касты cMan_Lama, cMan_LamaDriver (CASTES)
const LAMA_LIMIT = 10; // число: LAMADRIVER_INFERIORS по умолчанию (selap.txt / core/params/table.gen.ts)

export const G69_STATES: readonly BuiltState[] = [
  {
    id: 'g69-singles',
    title: 'G: одиночки → отряд (герой + 4 бойца)',
    description: `Новая партия; набор 0 (клавиша 1) — Spearman_Hero ${G69_HERO} + 2 копейщика + 2 мечника (одиночки), набор 1 (2) — ` +
      'один герой. В 25: 1 → панель группы с GROUP → g — бойцы в отряде героя; 2 → панель героя с UNGROUP → u — отряд распущен.',
    build(start: GameState) {
      const s = startNewGame(start);
      const { set1, set2 } = g69Singles(s);
      mark(set1.map(i => byIndex(s, i)), 0); mark(set2.map(i => byIndex(s, i)), 1);
      return finish(s);
    },
  },
  {
    id: 'g69-members',
    title: 'G: в набор попали члены своего и чужого отряда',
    description: `Новая партия; герой ${G69_HERO} ведёт 3 лучников, Comm1 ${G69_COMM_A} — 2 копейщиков. Набор 0 (1) — герой, его лучники, ` +
      `копейщик ${G69_COMM_A} и мечник-одиночка: g — копейщик уходит из отряда ${G69_COMM_A} к герою, мечник вступает (SelectedMen_CanFormSquad ` +
      `0x81c4930: чужой подчинённый годен, если командир его ведёт по касте). Набор 1 (2) — герой и ${G69_COMM_A}: два командира — ` +
      'GROUP нет, UNGROUP есть; u — оба отряда распущены (FUN_081c5500).',
    build(start: GameState) {
      const s = startNewGame(start);
      const g = g69Members(s);
      join(s, G69_HERO, g.archers.map(i => byIndex(s, i)));
      join(s, G69_COMM_A, g.spears.map(i => byIndex(s, i)));
      mark(g.set1.map(i => byIndex(s, i)), 0); mark(g.set2.map(i => byIndex(s, i)), 1);
      return finish(s);
    },
  },
  {
    id: 'g69-limit',
    title: 'G: предел подчинённых (погонщик и 10 лам + ещё одна)',
    description: `Новая партия; раб 25 — погонщик лам (0x1e) с ${LAMA_LIMIT} ламами (LAMADRIVER_INFERIORS), ещё одна лама — одиночка. ` +
      `Набор 0 (1) — погонщик и все ${LAMA_LIMIT + 1} лам: GROUP есть (в отряде ${LAMA_LIMIT} ≤ предела), g — лишняя лама не вступает ` +
      '(AddInferior: отряд полон), предупреждение. Набор 1 (2) — погонщик: UNGROUP панели одного.',
    build(start: GameState) {
      const s = startNewGame(start);
      const g = g69Limit(s, LAMA_LIMIT);
      const men = g.set1.map(i => byIndex(s, i));
      recaste(men[0]!, DRIVER, { workBuilding: 0 });
      for (const m of men.slice(1)) recaste(m, LAMA);
      own(s).singles = own(s).singles.filter(m => m !== men[0]);
      own(s).groups.push({ leader: men[0]!, members: [] });
      join(s, g.driver, men.slice(1, LAMA_LIMIT + 1));
      mark(men, 0); mark([men[0]!], 1);
      return finish(s);
    },
  },
];
