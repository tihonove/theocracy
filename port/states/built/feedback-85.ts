// Состояния каталога этапа 85, замечание 56 (stages/85-char-info/out/research.md): окно Character Info cVOCharPanel. Открыто ли окно —
// не состояние партии (окно — объект экрана), поэтому состояние задаёт человека и выделение (бит 0x80 поля +0xf8 — selmen=f8), а
// окно открывает вид лаборатории `charpanel` (src/app/charpanel-lab.ts) или щелчок по портрету / клавиша c в игре.
// Основа — новая партия, своя 25 (как сеансы A и B эталона: начало партии). Люди, которых в 25 нет (лама, жрецы, герои), — «консольные»
// (tribeMan этапа 8: как консоль эталона `man <каста> 0 1` / `hero <id> 0 [mi1 [mi2]]`) рядом с командиром.
// Модуль `states` — слой sim: знает только ядро.
import { CASTES, menOf, recalcStats, startNewGame, type GameState, type Man, type Params } from '../../src/core/index.ts';
import { tribeMan } from './combat.ts';
import type { BuildEnv, BuiltState } from './index.ts';

const HOME = 25; // число: Halls of Freedom — своя на старте Prophecy
const SELECTED = 0x80; // число: бит «выделен» поля +0xf8 (SelectedMen.Add 0x81c053b)
export const FB85_COMMANDER = 1612; // число: Comm1 — окно кадров A06…A18c эталона
export const FB85_SWORDSMAN = 775, FB85_SLAVE = 794, FB85_SPEAR_HERO = 768; // число: мечник, раб, Spearman_Hero новой партии (25)
const AT = { x: 121, y: 225 }; // число: клетка рядом с командиром (120, 225) — «консольные» люди
const DIR = 2; // число: направление 2 — вправо (DAT_085c1060)
const HERO7 = 7, HERO2 = 2, MI_MDL = 5, MI_MP = 6, MI_SI = 9, MI_SPEAR = 27; // число: герои 7 Koloth, 2 Kathapi; предметы 5 (Desert Lion Mask), 6 (Mask of Protection), 9 (Immortal Shield), 27 (копьё) — консоль сеансов B и C
const SW_HERO = 0x21, SP_HERO = 0x22; // число: касты Swordsman_Hero, Spearman_Hero (герой 2 сеанса C — копейщик: maninfo 255/19500/80/70 ✅)
/** Числа героя 7 с предметами 5 и 9 — maninfo эталона сеанса C (research.md §7): HP, ST, ATT, DEF (текущее = максимум); их даёт
 *  сборка (прибавки героя и предметов + Man_RecalcStats) — сверяет tests/feedback-85-charpanel-items.test.ts. */
export const FB85_K02 = [300, 24000, 117, 71]; // число: maninfo сеанса C ✅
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
const consoleOne = (name: string, f: (m: Man, s: GameState, P: Params) => void = () => {}): Build => start(s => [made.get(s)!], (s, env) => {
  if (!env) throw new Error('состояние этапа 85: нужен BuildEnv (параметры selap; каталог лаборатории даёт его сам)');
  const m = tribeMan(s, env.params, prov(s), name, 0, AT.x, AT.y, DIR);
  f(m, s, env.params);
  made.set(s, m.index);
});
/** Прибавки надетых предметов (cMI_* vslot1 — combat/items.ts: 5 MDL — DEF + MDL_DEF, 9 SI — HP + SI_HP; 6 MP, 27 — без прибавок к
 *  HP/DEF этих героев). Состояния — слой ядра, модуль боя им не виден: таблица повторяет его для этих предметов, совпадение
 *  проверяет tests/feedback-85-charpanel-items.test.ts (снять через модуль боя — прибавки уходят ровно эти). */
const ITEM_BONUS: Readonly<Record<number, readonly (readonly [number, 'MDL_DEF' | 'SI_HP'])[]>> = { [MI_MDL]: [[3, 'MDL_DEF']], [MI_SI]: [[0, 'SI_HP']] }; // число: индексы HP 0, DEF 3
/** Консольный `hero <id> 0 [mi1 [mi2]]`: SetHeroId (прибавки HEROk_MOD_*, как missions/body.ts setHeroId) и FUN_080a8120 — предметы,
 *  надетые (`flag` 1) — с прибавками; затем Man_RecalcStats (качество племени). */
const hero = (id: number, items: readonly (readonly [number, number])[]) => (m: Man, s: GameState, p: Params) => {
  m.heroId = id;
  m.bonus = (['HP', 'ST', 'ATT', 'DEF'] as const).map(k => p[`HERO${id}_MOD_${k}` as keyof Params] as number);
  m.items = items.map(([type, flag]) => ({ type, flag, handle: 0 }));
  for (const [type, flag] of items) if (flag) for (const [i, k] of ITEM_BONUS[type] ?? []) m.bonus[i] += p[k];
  recalcStats(m, s.save.game.tribes[m.tribe]?.unkRect ?? [100, 100, 100, 100], p); // число: качество 100 %, если записи нет ❓
  m.bonus = m.bonus.map(b => b >>> 0); // прибавка в сохранении — u32 (HERO7_MOD_DEF < 0): как после загрузки, сохранение без потерь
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
    description: `«Консольный» Swordsman_Hero, heroId ${HERO7}, предметы ${MI_MDL} (маска) и ${MI_SI} (щит) надеты (прибавки героя и предметов): HP/ST/ATT/DEF ` +
      `${FB85_K02.join('/')} = maninfo сеанса C ✅ (\`hero 7 0 5 9\`). Окно: портрет hero/hero7, «Koloth», mandesc_hero7, слоты — large/maso и large/shii ` +
      'копией ✅ K02; наведение (hover=0/1) — DESC_MI_MDL / DESC_MI_SI ✅ K03, K05; щелчок по слоту снимает предмет ✅ K07, K12. ' + look(),
    build: consoleOne(CASTES[SW_HERO]!, hero(HERO7, [[MI_MDL, 1], [MI_SI, 1]])) },
  { id: 'fb85-hero7-spear', title: 'Character Info: герой 7 с копьём (не надето — мечнику-герою нельзя), как H2 эталона',
    description: `heroId ${HERO7}, предмет ${MI_SPEAR} не надет (flag 0): слот 0 — large/spel полупрозрачно (Alfa), слот 1 — mi_default ✅ H2-win ` +
      '(числа — свои, у эталона — из b-save00); щелчок по слоту — «Your man cannot use this magic item» в полосе, предмет не надет ✅ H2. ' + look(),
    build: consoleOne(CASTES[SW_HERO]!, hero(HERO7, [[MI_SPEAR, 0]])) },
  { id: 'fb85-hero7-half', title: 'Character Info: герой 7, маска надета, щит снят (слоты copy и Alfa) — как K12 эталона',
    description: `heroId ${HERO7}: предмет ${MI_MDL} надет, ${MI_SI} снят — как после щелчка по слоту 1 ✅ K12 (HP 300: у героя 7 и без щита — предел 300). ` + look(),
    build: consoleOne(CASTES[SW_HERO]!, hero(HERO7, [[MI_MDL, 1], [MI_SI, 0]])) },
  { id: 'fb85-hero7-maskoff', title: 'Character Info: герой 7, маска снята, щит надет — как K07–K09 эталона (Defense 56)',
    description: `heroId ${HERO7}: предмет ${MI_MDL} снят (−MDL_DEF), ${MI_SI} надет: слот 0 Alfa, Defense 56 ✅ K07, K09. ` + look(),
    build: consoleOne(CASTES[SW_HERO]!, hero(HERO7, [[MI_MDL, 0], [MI_SI, 1]])) },
  { id: 'fb85-hero2-masks', title: 'Character Info: герой 2 Kathapi с двумя масками (вторая не надета — тот же вид) — как K15 эталона',
    description: `«Консольный» Spearman_Hero, heroId ${HERO2}, предметы ${MI_MDL} (надет) и ${MI_MP} (не надет: класс тот же — FUN_080a81f0) — \`hero 2 0 5 6\` ` +
      'сеанса C, maninfo 255/19500/80/70 ✅; слот 1 Alfa ✅ K15, наведение — DESC_MI_MP ✅ K16, щелчок — «Your man is using another magic item of this type» ✅ K17. ' + look(),
    build: consoleOne(CASTES[SP_HERO]!, hero(HERO2, [[MI_MDL, 1], [MI_MP, 0]])) },
  { id: 'fb85-group', title: 'Character Info: выделены двое — панель группы, окна нет',
    description: `Выделены ${FB85_COMMANDER} и ${FB85_SWORDSMAN}: панель группы FUN_080cdb10 без cVOManInfo — ни щелчка по портрету, ни c ✅ A24/A25. ` + look(),
    build: start(() => [FB85_COMMANDER, FB85_SWORDSMAN]) },
];
