// Состояния каталога этапа 85, замечание 56 (stages/85-char-info/out/research.md): окно Character Info cVOCharPanel. Открыто ли окно —
// не состояние партии (окно — объект экрана), поэтому состояние задаёт человека и выделение (бит 0x80 поля +0xf8 — selmen=f8), а
// окно открывает вид лаборатории `charpanel` (src/app/charpanel-lab.ts) или щелчок по портрету / клавиша c в игре.
// Основа — новая партия, своя 25 (как сеансы A и B эталона: начало партии). Люди, которых в 25 нет (лама, жрецы, герои), — «консольные»
// (tribeMan этапа 8: как консоль эталона `man <каста> 0 1` / `hero <id> 0 [mi1 [mi2]]`) рядом с командиром.
// Модуль `states` — слой sim: знает только ядро.
import { CASTES, menOf, startNewGame, type GameState, type Man } from '../../src/core/index.ts';
import { tribeMan } from './combat.ts';
import type { BuildEnv, BuiltState } from './index.ts';

const HOME = 25; // число: Halls of Freedom — своя на старте Prophecy
const SELECTED = 0x80; // число: бит «выделен» поля +0xf8 (SelectedMen.Add 0x81c053b)
export const FB85_COMMANDER = 1612; // число: Comm1 — окно кадров A06…A18c эталона
export const FB85_SWORDSMAN = 775, FB85_SLAVE = 794, FB85_SPEAR_HERO = 768; // число: мечник, раб, Spearman_Hero новой партии (25)
const AT = { x: 121, y: 225 }; // число: клетка рядом с командиром (120, 225) — «консольные» люди
const DIR = 2; // число: направление 2 — вправо (DAT_085c1060)
const HERO7 = 7, MI_MDL = 5, MI_SI = 9, MI_SPEAR = 27; // число: герой 7 Koloth; предметы 5 (Desert Lion Mask), 9 (Immortal Shield), 27 (копьё) — консоль сеансов B и C
/** Числа героя 7 с предметами 5 и 9 — maninfo эталона сеанса C (research.md §7): HP, ST, ATT, DEF (текущее = максимум). */
const K02 = [300, 24000, 117, 71]; // число: maninfo сеанса C ✅
const WOUND = { hp: 37, st: 4200, xp: 350 }; // число: раненый мечник с опытом — свои значения для вида (не баланс)

type Build = (s: GameState, env?: BuildEnv) => GameState;
const prov = (s: GameState) => s.save.game.realm.provinces.items[HOME]!;
const find = (s: GameState, index: number): Man => menOf(prov(s).men[0]!).find(m => m.index === index)! as Man;
const select = (s: GameState, sel: readonly number[]): GameState => {
  const set = new Set(sel);
  for (const l of prov(s).men) for (const m of menOf(l) as Man[]) if (set.has(m.index)) m.unkF8 |= SELECTED;
  return s;
};
/** Новая партия, выделены `sel` (номера) после правки `edit`. */
const start = (sel: (s: GameState) => readonly number[], edit: (s: GameState, env?: BuildEnv) => void = () => {}): Build => (s0, env) => {
  const s = startNewGame(s0);
  edit(s, env);
  return select(s, sel(s));
};
/** «Консольный» человек касты `name` рядом с командиром — он и выделен. */
const made = new WeakMap<GameState, number>();
const consoleOne = (name: string, f: (m: Man) => void = () => {}): Build => start(s => [made.get(s)!], (s, env) => {
  if (!env) throw new Error('состояние этапа 85: нужен BuildEnv (параметры selap; каталог лаборатории даёт его сам)');
  const m = tribeMan(s, env.params, prov(s), name, 0, AT.x, AT.y, DIR);
  f(m);
  made.set(s, m.index);
});
const hero = (id: number, items: readonly (readonly [number, number])[], stats?: readonly number[]) => (m: Man) => {
  m.heroId = id;
  m.items = items.map(([type, flag]) => ({ type, flag, handle: 0 }));
  if (stats) { m.cur = [...stats]; m.max = [...stats]; }
};
const look = (a = '') => `Смотреть: view=charpanel&state=built/<id>&panel=1&selmen=f8${a} (лаборатория, src/app/charpanel-lab.ts); игра: выделить его → щелчок по портрету / c.`;

export const FB85_STATES: readonly BuiltState[] = [
  { id: 'fb85-commander', title: 'Character Info: командир 1612 новой партии (как A06 эталона)',
    description: `Новая партия, своя 25, выделен Comm1 ${FB85_COMMANDER}. Окно: портрет szazad1, «Commander», Experience/Hit Points/Stamina/Attack/Defense ` +
      '0 / 150 / 130 / 10 / 25 и «/максимум», описание mandesc_commander, пустые слоты mi_default (Alfa) ✅ кадры A06, A12. ' + look(),
    build: start(() => [FB85_COMMANDER]) },
  { id: 'fb85-swordsman', title: 'Character Info: мечник новой партии (боец)', description: `Выделен мечник ${FB85_SWORDSMAN}: портрет kardos, mandesc_swordsman ✅ C4 (тот же вид). ` + look(),
    build: start(() => [FB85_SWORDSMAN]) },
  { id: 'fb85-slave', title: 'Character Info: раб (не боец — только Hit Points)',
    description: `Выделен раб ${FB85_SLAVE}: строки опыта, Stamina, Attack, Defense пустые, Hit Points — второй строкой ✅ C1. ` + look(),
    build: start(() => [FB85_SLAVE]) },
  { id: 'fb85-lama', title: 'Character Info: лама (не боец, HP есть)', description: '«Консольная» лама рядом с командиром: только Hit Points ✅ C5. ' + look(),
    build: consoleOne('Lama') },
  { id: 'fb85-farmer', title: 'Character Info: крестьянин (рабочий)', description: '«Консольный» Farmer: не боец, портрет farmer ✅ C2. ' + look(),
    build: consoleOne('Farmer') },
  { id: 'fb85-priest', title: 'Character Info: жрец солнца (обычный — pap4)', description: '«Консольный» JudasPriest (Sun Priest), не верховный (vtable +0x8c = 0): ' +
      'портрет pap4, mandesc_sunpriest ✅ C3. ' + look(), build: consoleOne('JudasPriest') },
  { id: 'fb85-highpriest', title: 'Character Info: верховный жрец звёзд (fopap3)', description: '«Консольный» JudasPriest3 с isHighPriest = 1: портрет fopap3 ' +
      '(cMan_JudasPriest::vslot49 0x823e000 — vtable +0x8c ≠ 0) 📖 (кадра верховного у эталона нет). ' + look(), build: consoleOne('JudasPriest3', m => { m.isHighPriest = 1; }) },
  { id: 'fb85-wounded', title: 'Character Info: раненый мечник с опытом (числа текущее/максимум различны)',
    description: `Мечник ${FB85_SWORDSMAN}: HP ${WOUND.hp}, ST ${WOUND.st} (в окне — /100), опыт ${WOUND.xp} — свои значения вида (FUN_080cad50: каждый кадр из +0x60…+0x80) 📖. ` + look(),
    build: start(() => [FB85_SWORDSMAN], s => { const m = find(s, FB85_SWORDSMAN); m.cur[0] = WOUND.hp; m.cur[1] = WOUND.st; m.xp = WOUND.xp; }) },
  { id: 'fb85-hero-noid', title: 'Character Info: герой без heroId (Spearman_Hero новой партии)',
    description: `Выделен Spearman_Hero ${FB85_SPEAR_HERO} с heroId 0: портрет hero/hero5, описание mandesc_hero_spearman (cHero vslot1/vslot49 — по касте 0x22) 📖. ` + look(),
    build: start(() => [FB85_SPEAR_HERO], s => { find(s, FB85_SPEAR_HERO).heroId = 0; }) },
  { id: 'fb85-hero7-items', title: 'Character Info: герой 7 Koloth с предметами 5 и 9 (надеты) — как K02 эталона',
    description: `«Консольный» Swordsman_Hero, heroId ${HERO7}, предметы ${MI_MDL} (маска) и ${MI_SI} (щит) надеты; HP/ST/ATT/DEF ${K02.join('/')} — maninfo сеанса C ✅ ` +
      '(`hero 7 0 5 9`). Окно: портрет hero/hero7, «Koloth», mandesc_hero7, слоты — large/maso и large/shii копией ✅ K02. ' + look(),
    build: consoleOne(CASTES[0x21]!, hero(HERO7, [[MI_MDL, 1], [MI_SI, 1]], K02)) }, // число: каста 0x21 Swordsman_Hero (cHero vslot1)
  { id: 'fb85-hero7-spear', title: 'Character Info: герой 7 с копьём (не надето — мечнику-герою нельзя), как H2 эталона',
    description: `heroId ${HERO7}, предмет ${MI_SPEAR} не надет (flag 0): слот 0 — large/spel полупрозрачно (Alfa), слот 1 — mi_default ✅ H2-win ` +
      '(числа — свои, у эталона — из b-save00). ' + look(), build: consoleOne(CASTES[0x21]!, hero(HERO7, [[MI_SPEAR, 0]])) }, // число: каста 0x21 Swordsman_Hero
  { id: 'fb85-hero7-half', title: 'Character Info: герой 7, маска надета, щит снят (слоты copy и Alfa)',
    description: `heroId ${HERO7}: предмет ${MI_MDL} надет, ${MI_SI} не надет — как K12 эталона (щит снят щелчком) 📖 (снять/надеть — часть 3 этапа). ` + look(),
    build: consoleOne(CASTES[0x21]!, hero(HERO7, [[MI_MDL, 1], [MI_SI, 0]])) }, // число: каста 0x21 Swordsman_Hero
  { id: 'fb85-group', title: 'Character Info: выделены двое — панель группы, окна нет',
    description: `Выделены ${FB85_COMMANDER} и ${FB85_SWORDSMAN}: панель группы FUN_080cdb10 без cVOManInfo — ни щелчка по портрету, ни c ✅ A24/A25. ` + look(),
    build: start(() => [FB85_COMMANDER, FB85_SWORDSMAN]) },
];
