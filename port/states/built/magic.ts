// Состояния каталога этапа 9 (мана и заклинания), собранные кодом поверх «новой партии» (startNewGame ядра).
// Люди — «консольные», как консоль эталона `man <каста> <племя> 1` в съёмке заклинаний (stages/9-magic/out/scenarios.md):
// жрецы игрока (племя 0) и враги племени 1 на клетках провинции 25, где стояли бойцы съёмок этапа 8 (проходимая земля).
// Мана племени — правка поля Tribe.mana (+0x34 📖), как консоль эталона `mannaking`. Пирамиды ставит команда build модуля
// экономики (env.modules) и сразу доводит до готовой (как консоль эталона `building <имя>` + Shift): needLeft = 0,
// стадия 2, underConstruction = 0 — правкой полей. Заклинания в состоянии не хранятся (в .tsg их нет — mechanics.md §3.6):
// что колдовать, сказано в описании (вид лаборатории `magic`, out/how-to-run.md этапа 9).
// Модуль `states` — слой sim: знает только ядро; числа баланса (цены, опыт верховного, драгоценности церемонии) берутся
// из параметров selap (env.params), не пишутся здесь.

import {
  BUILDING_TYPES, CASTE_PROPS, CASTES, createRunner, homeProvince, manExtraOf, menOf, recalcStats, startNewGame,
  type Building, type GameState, type Man, type Params, type Province,
} from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';

const caste = (n: string): number => CASTES.indexOf(n);
const btype = (n: string): number => BUILDING_TYPES.indexOf(n);
const PRIEST = ['JudasPriest', 'JudasPriest2', 'JudasPriest3', 'JudasPriest4', 'JudasPriest5']; // касты жрецов сфер 0…4 (CASTES)
const SUN = 0, MOON = 1, STARS = 2, NATURE = 3, SOUL = 4; // число: сферы Tribe.mana / Man.sphere
const FOE = 1; // число: племя врагов (как съёмка боёв этапа 8: враги — племя 1)
const REASON_PLACED = 3; // число: cMan +0xfc = 3 «стоит на карте» (structs.md)
const ALIVE = 0x10000; // число: tribeMask бит 16 «жив» (Man_RecalcStats)
const DIR_RIGHT = 2, DIR_LEFT = 6; // число: направления cMan+0xf7 (2 — вправо, 6 — влево)
const QUALITY_100 = [100, 100, 100, 100]; // число: качество 100 %, если у племени нет записи ❓ (как states/built/combat.ts)
/** Мана племени игрока в состояниях с жрецами: хватает на любое заклинание (самое дорогое — 600, Nature6/Soul6 selap). */
const MANA_PLENTY = 2000; // число: своё (состояние для показа), не баланс; ≤ MAX_MANA 70000
const STAGE_DONE = 2; // число: стадия картинки «готово» (Building.stage +0xa8)
const TROOP_CASTE_COMM1 = 0x1a; // число: cMan_Comm1 troopCaste по умолчанию — мечник (как states/built/combat.ts)
const GRID = 11, MID = 5; // число: сетка строя 11×11, командир в (5, 5) (cFormationLeader 0x80ae850)
const NEW_TEMPLATES = [-1, 0, 1, 4]; // число: шаблоны сеток нового командира 0…3 (как states/built/combat.ts)
const TELEPORT_MEN = 3; // число: своих мечников у жреца Soul (своё, для показа)
const U16 = 0xffff; // число: magicRes в .tsg — 5 × u16 (+0x88)
const SLAVES_SACRIFICE = 10; // число: рабов в пирамиде — как сценарий эталона «жертва 10 рабов» (scenarios.md этапа 9: 350 маны)

/** Клетки (клетки людей провинции 25; y — полустроки). Из трасс эталона этапа 8 (B2/B4: свои 118…121, враги 123…127). */
export const MAGIC_AT = {
  priest: { x: 118, y: 240 },            // число: клетка своего бойца B2 (work/8-combat/battles/B2)
  priest2: { x: 118, y: 242 },           // число: B2
  priest3: { x: 119, y: 238 },           // число: B4 (лучник)
  foes: [[126, 241], [126, 243], [127, 243]] as const, // число: враги B2
  grid: [[124, 238], [125, 238], [126, 238], [124, 240], [125, 240], [126, 240], [124, 242], [125, 242], [126, 242]] as const, // число: 3×3 вокруг B4
  squad: [[119, 242], [120, 242], [120, 240], [121, 240]] as const, // число: клетки отряда эталона (states/built/combat.ts SQUAD_MEN)
  pyrSmall: { x: 36, y: 52 },            // число: клетка карты провинции 25 — Pyramc1 6×6 проходит проверку места (economy/place.ts)
  pyrHigh: { x: 46, y: 96 },             // число: клетка карты провинции 25 — Pyramc2 проходит проверку места
};

function maxManIndex(s: GameState): number {
  const g = s.save.game;
  const all = [...g.realm.provinces.items.flatMap(p => p.men.flatMap(menOf)), ...g.realm.realmUnits.items.flatMap(u => menOf(u.men))];
  return all.reduce((a, m) => Math.max(a, m.index), 0);
}

/** «Консольный» человек касты `name` племени `tribe` на клетке (x, y): копия раба провинции, поля класса по cMan::cMan
 *  (сфера, обзор, сопротивление — CASTE_PROPS), характеристики — Man_RecalcStats новичка ❓ (как states/built/combat.ts). */
export function addMan(s: GameState, P: Params, p: Province, name: string, tribe: number, x: number, y: number, dir = DIR_RIGHT): Man {
  const c = caste(name), props = CASTE_PROPS[c]!;
  const proto = menOf(p.men[0]).find(m => m.caste === caste('Slave'))!;
  const m: Man = { ...structuredClone(proto), caste: c, casteField: c, index: maxManIndex(s) + 1, x, y, dir, doing: 0, building: 0, tribe,
    voidPosReason: REASON_PLACED, unk100: 0, sphere: props.sphere, visionBase: props.vision, magicRes: proto.magicRes.map(() => props.resist),
    cur: [1, 1, 1, 1], max: [1, 1, 1, 1], xp: 0, unkB1: 0, unk1a0: ((1 << tribe) | ALIVE) >>> 0 };
  delete m.workBuilding; delete m.isHighPriest; delete m.formationLeading; delete m.heroId;
  switch (manExtraOf(c)) {
    case 'worker': m.workBuilding = 0; break;
    case 'priest': m.isHighPriest = 0; break;
    case 'leader': m.formationLeading = 1; break;
    case 'hero': m.formationLeading = 1; m.heroId = c === caste('Comm1') ? TROOP_CASTE_COMM1 : 0; break;
  }
  recalcStats(m, s.save.game.tribes[tribe]?.unkRect ?? QUALITY_100, P);
  (p.men[tribe] ??= { groups: [], singles: [] }).singles.push(m);
  return m;
}

function begin(start: GameState, env: BuildEnv | undefined): { s: GameState; P: Params; p: Province } {
  if (!env) throw new Error('состояние этапа 9: нужен BuildEnv (параметры selap; каталог лаборатории даёт его сам)');
  const s = startNewGame(start);
  return { s, P: env.params, p: homeProvince(s.save) };
}

/** Отряд строевого командира Comm1, как после GROUP (Man_AddInferior 0x80a7470) — та же раскладка, что squad() в
 *  states/built/combat.ts: сетки 4 × 11×11, командир в (5, 5), место подчинённого — (5 + dx, 5 + dy/2). */
function squad(s: GameState, P: Params, p: Province, at: { x: number; y: number }, cells: readonly (readonly [number, number])[]): Man {
  const L = addMan(s, P, p, 'Comm1', 0, at.x, at.y);
  const l = p.men[0];
  l.singles.splice(l.singles.indexOf(L), 1);
  const g = { leader: L, members: [] as Man[] };
  l.groups.push(g);
  L.grids = { w: GRID, h: GRID, cells: NEW_TEMPLATES.map(() => new Array<number>(GRID * GRID).fill(0)), tail: NEW_TEMPLATES.map(t => t >>> 0) };
  L.unk1bc = 0; L.unk1bd = 0; L.unk1be = [];
  for (let i = 0; i < NEW_TEMPLATES.length; i++) { L.unk1be.push(MID, MID); L.grids.cells[i][MID + MID * GRID] = L.index; }
  for (const [x, y] of cells) {
    const m = addMan(s, P, p, 'Swordsman', 0, x, y);
    l.singles.splice(l.singles.indexOf(m), 1);
    g.members.unshift(m);
    const px = MID + (x - L.x), py = MID + Math.trunc((y - L.y) / 2); // число: y людей — шаг 2
    m.unk1be = [];
    for (let i = 0; i < NEW_TEMPLATES.length; i++) { m.unk1be.push(px >>> 0, py >>> 0); L.grids.cells[i][px + py * GRID] = m.index; }
    recalcStats(m, s.save.game.tribes[0]?.unkRect ?? QUALITY_100, P, L.leadPct);
  }
  return L;
}

/** Своих людей провинции — прочь (консоль `killtribe 0`), кроме `keep` и предметов. */
function onlyOwn(p: Province, keep: readonly Man[]): void {
  const k = new Set(keep), l = p.men[0];
  l.groups = l.groups.filter(g => k.has(g.leader));
  l.singles = l.singles.filter(m => k.has(m) || m.caste === caste('MitemObj'));
}

/** Жрец сферы (верховный — все 6 кнопок, isHighPriest +0x210 = 1, poisonImmune +0xdf = 1 — как vslot34 церемонии 📖). */
function priest(s: GameState, P: Params, p: Province, sphere: number, at: { x: number; y: number }, high = false, tribe = 0): Man {
  const m = addMan(s, P, p, PRIEST[sphere]!, tribe, at.x, at.y, tribe === 0 ? DIR_RIGHT : DIR_LEFT);
  if (high) { m.isHighPriest = 1; m.poisonImmune = 1; s.save.game.tribes[tribe]!.hasHighPriest[sphere] = 1; }
  return m;
}
const foes = (s: GameState, P: Params, p: Province, cells: readonly (readonly [number, number])[], name = 'Swordsman'): Man[] =>
  cells.map(([x, y]) => addMan(s, P, p, name, FOE, x, y, DIR_LEFT));
const mana = (s: GameState, n: number): void => { const t = s.save.game.tribes[s.save.game.playerTribe]!; t.mana = t.mana.map(() => n); };

/** Жрец(ы) с маной у врагов: свои — только жрецы, враги — мечники (без лучников). */
export function priestsVsFoes(start: GameState, env: BuildEnv | undefined, ps: readonly { sphere: number; at: { x: number; y: number }; high?: boolean }[],
  cells: readonly (readonly [number, number])[] = MAGIC_AT.foes, manaN = MANA_PLENTY, foeCaste = 'Swordsman'): GameState {
  const { s, P, p } = begin(start, env);
  const own = ps.map(q => priest(s, P, p, q.sphere, q.at, q.high));
  foes(s, P, p, cells, foeCaste);
  onlyOwn(p, own);
  mana(s, manaN);
  return s;
}

/** Пирамида типа `name` в провинции 25: команда build экономики (env.modules) в клетке `at`, затем готова (консоль + Shift). */
function pyramid(s: GameState, env: BuildEnv, p: Province, name: string, at: { x: number; y: number }): Building {
  const r = createRunner(s, env.modules, env.params);
  const i = s.save.game.realm.provinces.items.indexOf(p);
  r.send({ type: 'build', tribe: s.save.game.playerTribe, province: i, building: btype(name), x: at.x, y: at.y });
  const bad = r.stepBy(0).filter(e => e.type === 'unhandled');
  if (bad.length) throw new Error(`состояние этапа 9: build не исполнен: ${JSON.stringify(bad)}`);
  const b = p.buildings.at(-1)!;
  if (b.type !== btype(name) || !b.pyramid) throw new Error(`состояние этапа 9: нет пирамиды ${name}`);
  b.needLeft.fill(0); b.stage = STAGE_DONE; b.underConstruction = 0;
  return b;
}

/** Человек внутри здания (назначен и вошёл — как после assignWorkers и прихода): building, workers, menInside, assignedMen. */
function inside(p: Province, b: Building, m: Man): void {
  m.building = b.index; m.doing = 0;
  if (m.workBuilding !== undefined) { m.workBuilding = b.index; b.assignedMen[m.caste]++; }
  b.workers.push(m.index); b.menInside++;
}

const sphereName = ['Sun', 'Moon', 'Stars', 'Nature', 'Soul'];
const near = 'В провинции 25 (Halls of Freedom) свои люди убраны (консоль `killtribe 0`); враги — мечники племени 1 на клетках ' +
  'боя B2 этапа 8 (126,241), (126,243), (127,243) — без лучников. ';
const how = 'Вид `magic` (modules=combat=original,magic=original, cmd=enterProvince:province=25): кнопка заклинания на панели жреца, ' +
  'затем правая кнопка по цели/клетке (или кнопка без цели — колдует сразу).';

/** Обычный жрец сферы (кнопки 1…4) у врагов. */
const sphereState = (sphere: number, hint: string): BuiltState => ({
  id: `magic-${sphereName[sphere]!.toLowerCase()}`,
  title: `магия: жрец ${sphereName[sphere]} у врагов`,
  description: `${near}Жрец ${sphereName[sphere]} (${PRIEST[sphere]}) на (118, 240); мана племени 0 — ${MANA_PLENTY} в каждой сфере ` +
    `(Tribe.mana +0x34 📖, как консоль mannaking). ${hint} ${how}`,
  build: (st, env) => priestsVsFoes(st, env, [{ sphere, at: MAGIC_AT.priest }]),
});

export const MAGIC_STATES: readonly BuiltState[] = [
  sphereState(SUN, 'Кнопка 1 Sacred Fire — по врагу; 2 Arms of the Father — сразу; 3 Daemon Ball — в клетку; 4 Cloud of the Dragon — по своему.'),
  sphereState(MOON, 'Кнопка 1 Anger of the Moon — по врагу (бьёт 9 клеток); 2 Shield of the Sky — сразу; 3 White Wind — в клетку.'),
  sphereState(STARS, 'Кнопка 1 Charge of the Stars — по врагу; 2 Cloud of Sparks — сразу; 3 Night Vortex — в клетку; 4 Dark Flower — по врагу.'),
  sphereState(NATURE, 'Кнопка 1 Winged Eye — в клетку; 2 Ring of Love — сразу (сопротивление 70, потом −70); 3 Sprouting of Roots — в клетку; 4 Help from Nature — по своему.'),
  sphereState(SOUL, 'Кнопка 1 Daemon of Blood — по врагу; 2 Protecting Veil — сразу; 3 Charge of Souls — в клетку; 4 Spirit of Braveness — по своему.'),
  {
    id: 'magic-high-sun',
    title: 'магия: верховный жрец Sun (6 заклинаний)',
    description: `${near}Верховный жрец Sun на (118, 240): isHighPriest +0x210 = 1, poisonImmune +0xdf = 1, у племени ` +
      `hasHighPriest[0] = 1 (+0x51) — как после церемонии 📖; на панели 6 кнопок. Мана ${MANA_PLENTY}. Кнопка 5 Flash of Sun и ` +
      `6 Ring of Flame (прямоугольник, out/areas.md) — в клетку у врагов. ${how}`,
    build: (st, env) => priestsVsFoes(st, env, [{ sphere: SUN, at: MAGIC_AT.priest, high: true }]),
  },
  {
    id: 'magic-no-mana',
    title: 'магия: жрец Sun без маны',
    description: `${near}Жрец Sun на (118, 240); мана племени 0 во всех сферах. Приказ Sacred Fire: проверка маны исполнителя ` +
      'приказа (FUN_080aa030) удаляет заклинание — жрец не колдует (mechanics.md §2.3 📖), автоатака по врагу тоже не идёт ' +
      `(§2.7: нет маны — не нападает). ${how}`,
    build: (st, env) => priestsVsFoes(st, env, [{ sphere: SUN, at: MAGIC_AT.priest }], MAGIC_AT.foes, 0),
  },
  {
    id: 'magic-area',
    title: 'магия: площадные по сетке врагов',
    description: 'В провинции 25 свои люди убраны; 9 мечников племени 1 сеткой 3×3 (124…126, 238…242). Свои: верховные жрецы ' +
      `Sun (118, 240), Stars (118, 242) и Nature (119, 238); мана ${MANA_PLENTY}. Площадные в центр сетки (125, 240): Sun6 Ring of ` +
      'Flame, Stars3 Night Vortex, Nature3 Sprouting of Roots, Sun3 Daemon Ball (формы — out/areas.md этапа 9). ' + how,
    build: (st, env) => priestsVsFoes(st, env, [{ sphere: SUN, at: MAGIC_AT.priest, high: true }, { sphere: STARS, at: MAGIC_AT.priest2, high: true },
      { sphere: NATURE, at: MAGIC_AT.priest3, high: true }], MAGIC_AT.grid),
  },
  {
    id: 'magic-group',
    title: 'магия: групповое по отряду (Sun4, Moon4)',
    description: 'В провинции 25 свои: жрецы Sun (118, 240) и Moon (118, 242) и отряд — командир Comm1 (119, 238) с 4 мечниками ' +
      `(119…121, 240…242; как отряд эталона этапа 8); враги — 3 мечника племени 1. Мана ${MANA_PLENTY}. Sun4 Cloud of the Dragon и ` +
      'Moon4 Skin of Stone — по своему (командиру): эффект на весь отряд (FUN_08155xx — applyGroup, mechanics.md). ' + how,
    build(st, env) {
      const { s, P, p } = begin(st, env);
      const own = [priest(s, P, p, SUN, MAGIC_AT.priest), priest(s, P, p, MOON, MAGIC_AT.priest2)];
      const lead = squad(s, P, p, MAGIC_AT.priest3, MAGIC_AT.squad);
      foes(s, P, p, MAGIC_AT.foes);
      onlyOwn(p, [...own, lead]);
      mana(s, MANA_PLENTY);
      return s;
    },
  },
  {
    id: 'magic-summon',
    title: 'магия: призыв (Moon6, Nature6, Stars6)',
    description: 'В провинции 25 свои: верховные жрецы Moon (118, 240), Nature (118, 242), Stars (119, 238); враги — 3 мечника ' +
      `племени 1. Мана ${MANA_PLENTY}. Кнопка 6 у каждого — без цели, колдует сразу: Moon6 Grey Death, Nature6 Yellow Death, ` +
      'Stars6 Black Death — призванные появляются рядом (Spell_FindFreeCell) и бьются за жреца. ' + how,
    build: (st, env) => priestsVsFoes(st, env, [{ sphere: MOON, at: MAGIC_AT.priest, high: true }, { sphere: NATURE, at: MAGIC_AT.priest2, high: true },
      { sphere: STARS, at: MAGIC_AT.priest3, high: true }]),
  },
  {
    id: 'magic-convert',
    title: 'магия: смена племени (White Collar, Souls of Betrayal)',
    description: 'В провинции 25 свои: верховные жрецы Nature (118, 240) и Soul (118, 242); враги — 3 мечника племени 1. ' +
      `Мана ${MANA_PLENTY}. Nature кнопка 5 — White Collar (Nature4), Soul кнопка 6 — Souls of Betrayal (Soul6): без цели, ` +
      'враги в радиусе переходят в племя жреца (осмотр тип 9, шанс) 📖. ' + how,
    build: (st, env) => priestsVsFoes(st, env, [{ sphere: NATURE, at: MAGIC_AT.priest, high: true }, { sphere: SOUL, at: MAGIC_AT.priest2, high: true }]),
  },
  {
    id: 'magic-teleport',
    title: 'магия: телепорт (Soul5 Mouth of the Void)',
    description: 'В провинции 25 свои: верховный жрец Soul (118, 240) и 3 мечника рядом (119…120, 240…242); враги — 3 мечника ' +
      `племени 1. Мана ${MANA_PLENTY}. Soul кнопка 5 — в клетку: свои вокруг жреца переносятся в точку 📖. ` + how,
    build(st, env) {
      const { s, P, p } = begin(st, env);
      const own = [priest(s, P, p, SOUL, MAGIC_AT.priest, true), ...MAGIC_AT.squad.slice(0, TELEPORT_MEN).map(([x, y]) => addMan(s, P, p, 'Swordsman', 0, x, y))];
      foes(s, P, p, MAGIC_AT.foes);
      onlyOwn(p, own);
      mana(s, MANA_PLENTY);
      return s;
    },
  },
  {
    id: 'magic-ring-of-love',
    title: 'магия: после Ring of Love (сопротивление −70)',
    description: 'В провинции 25 свои: жрец Nature (118, 240) с magicRes = −70 во всех сферах (+0x88) — так его оставляет конец ' +
      'Ring of Love (ошибка NATURE2_RES_ZERO, ✅ эталон e-res-nature2: 70 → −70, читатели обрезают к 0); враг — жрец Moon ' +
      'племени 1 (126, 241): автоатака Anger of the Moon бьёт как по сопротивлению 0 (✅ 90). Мана своих ' +
      `${MANA_PLENTY}. Вид magic, «▶ пуск» — враг колдует (мана ИИ при входе — 70000, newgame.ts).`,
    build(st, env) {
      const { s, P, p } = begin(st, env);
      const m = priest(s, P, p, NATURE, MAGIC_AT.priest);
      m.magicRes = m.magicRes.map(() => -P.Nature2_MagicResPercent & U16); // как в .tsg: u16 (−70 → 65466) — значение после Ring of Love
      priest(s, P, p, MOON, { x: MAGIC_AT.foes[0][0], y: MAGIC_AT.foes[0][1] }, false, FOE);
      onlyOwn(p, [m]);
      mana(s, MANA_PLENTY);
      return s;
    },
  },
  {
    id: 'magic-pyramid-small',
    title: 'пирамида: малая (Sun) — приток маны',
    description: 'В провинцию 25 командой build экономики поставлена Pyramc1 (малая пирамида Sun, тип 40) в клетку (36, 52) и ' +
      'доведена до готовой (консоль + Shift: needLeft 0, стадия 2). Мана племени 0 — 0. Ход Realm: +1 мана Sun за ' +
      'SMALLPYRAMID_DAYS_TO_ONE_MANA = 2 суток ✅ (scenarios.md этапа 9). Вид magic-pyramid (bld — пирамида).',
    build(st, env) {
      const { s, p } = begin(st, env);
      pyramid(s, env!, p, 'Pyramc1', MAGIC_AT.pyrSmall);
      mana(s, 0);
      return s;
    },
  },
  {
    id: 'magic-pyramid-high',
    title: 'пирамида: High (Sun) — приток маны',
    description: 'В провинцию 25 командой build поставлена Pyramc2 (High-пирамида Sun, тип 39) в клетку (46, 96) и доведена до ' +
      'готовой. Мана 0. Ход Realm: +1 мана Sun в сутки (BIGPYRAMID_DAYS_TO_ONE_MANA = 1 ✅). Вид magic-pyramid.',
    build(st, env) {
      const { s, p } = begin(st, env);
      pyramid(s, env!, p, 'Pyramc2', MAGIC_AT.pyrHigh);
      mana(s, 0);
      return s;
    },
  },
  {
    id: 'magic-sacrifice',
    title: 'пирамида: жертва (10 рабов внутри)',
    description: `Как magic-pyramid-small (Pyramc1), внутри ${SLAVES_SACRIFICE} рабов провинции (назначены и вошли: building, workers, ` +
      'menInside, assignedMen — правка полей, как после assignWorkers и прихода); учить жрецов некого (educateCount 0). Кнопка ' +
      'Sacrifice → команда sacrifice: все 10 умирают, мана Sun приходит по 35 раз в 8 ч Realm (350 за 80 ч ✅ эталон).',
    build(st, env) {
      const { s, p } = begin(st, env);
      const b = pyramid(s, env!, p, 'Pyramc1', MAGIC_AT.pyrSmall);
      for (const m of p.men[0].singles.filter(x => x.caste === caste('Slave')).slice(0, SLAVES_SACRIFICE)) inside(p, b, m);
      mana(s, 0);
      return s;
    },
  },
  {
    id: 'magic-ceremony',
    title: 'пирамида: церемония верховного жреца',
    description: 'Как magic-pyramid-high (Pyramc2), внутри жрец Sun с опытом HIGHPRIEST_MINXP (selap) — кандидат ' +
      '(Pyramid_FindHighPriestCandidate 📖); драгоценностей племени 450 ≥ EGY_DB_FOPAP_ARA = 200. Кнопка Ceremony → команда ' +
      'ceremony: −200 драгоценностей ✅, жрец — верховный, выходит из пирамиды.',
    build(st, env) {
      const { s, P, p } = begin(st, env);
      const b = pyramid(s, env!, p, 'Pyramc2', MAGIC_AT.pyrHigh);
      const m = priest(s, P, p, SUN, MAGIC_AT.priest);
      m.xp = P.HIGHPRIEST_MINXP;
      inside(p, b, m);
      mana(s, 0);
      return s;
    },
  },
];
