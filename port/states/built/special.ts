// Состояния каталога этапа 16, кусок А (особые постройки и пирамиды): в провинцию 25 стартового состояния добавлены готовые
// постройки — копия своей лесопилки (Hut) с другим типом и новым Building.index (как bld-classes.ts этапа 14; так ставит
// консоль эталона `building <имя>` + Shift), люди провинции — внутри (Man.building = workBuilding = индекс, список +0x94
// Building.workers, assignedMen[каста]). Касты людей для «многих каст» заданы правкой Man.caste (показ панели, не правило).
// Смотреть: вид panel-bld лаборатории с bld=<индекс> (индексы — в описании; первая добавленная — 481), menpage=0 — панель
// людей cVOBldMen (кнопка emp). Правил игры здесь нет.
import { manExtraOf, type Building, type GameState, type Man, type Province } from '../../src/core/index.ts';
import type { BuiltState } from './index.ts';

const PROV_25 = 0x19; // число: провинция 25 (Halls of Freedom)
const TRIBE = 0; // число: племя игрока Prophecy
const HUT = 17; // число: тип Hut (BUILDING_TYPES)
const T = { PyramC1: 40, PyramD2: 41, Monsta: 45, Scroll: 46, Tent: 52 } as const; // число: типы (BUILDING_TYPES)
const C = { slave: 25, moonPriest: 21, sunPriest: 0, swordsman: 26, spearman: 1, archer: 6 } as const; // число: касты (CASTES)
const CASTES_FOR = 42; // число: размер assignedMen / victimsLeft (касты 0…41)
const SCHOOL_PYR = new Set<number>([T.PyramC1, T.PyramD2]);
const p25 = (s: GameState): Province => s.save.game.realm.provinces.items[PROV_25]!;

/** Добавить постройку типа type (копия своей лесопилки); индекс — после наибольшего. Пирамидам — добавки cPyramidBuilding. */
function add(s: GameState, type: number, educated = 0): Building {
  const p = p25(s), src = p.buildings.find(x => x.type === HUT && x.tribe === TRIBE) ?? p.buildings.find(x => x.tribe === TRIBE)!;
  const { progress, deposit, armoury, school, upgraded, birthTimer, pyramid, ...base } = structuredClone(src);
  void progress; void deposit; void armoury; void school; void upgraded; void birthTimer; void pyramid;
  const b: Building = { ...base, type, index: Math.max(...p.buildings.map(x => x.index)) + 1, workers: [], assignedMen: new Array<number>(src.assignedMen.length).fill(0) };
  if (SCHOOL_PYR.has(type)) {
    b.school = { learnTimer: 0, educatedCaste: educated, educateCount: 0 };
    b.pyramid = { unk230: 0, victimsLeft: new Array<number>(CASTES_FOR).fill(0), manaPerVictim: new Array<number>(CASTES_FOR).fill(0), tail: [0, 0, 0] };
  }
  p.buildings.push(b);
  return b;
}

/** Свои живые одиночки провинции 25 (не ведущие и не члены отрядов — правка касты не трогает их поля), кроме тех, кто уже внутри. */
const freeMen = (s: GameState): Man[] => (p25(s).men[TRIBE]?.singles ?? []).filter(m => (m.cur[0] ?? 0) > 0 && !m.building);

/** Сменить касту одиночки: добавка подкласса по касте (manExtraOf ядра: worker — workBuilding, priest — isHighPriest). */
function setCaste(m: Man, caste: number): void {
  delete m.workBuilding; delete m.isHighPriest;
  m.caste = caste;
  const k = manExtraOf(caste);
  if (k === 'worker') m.workBuilding = 0;
  if (k === 'priest') m.isHighPriest = 0;
}

/** n людей внутрь (касты — castes по кругу, если заданы); assign — ещё и назначить (workBuilding, assignedMen). */
function putIn(s: GameState, b: Building, n: number, castes: readonly number[] = [], assign = true): Man[] {
  const men = freeMen(s).slice(0, n);
  men.forEach((m, i) => {
    if (castes.length) setCaste(m, castes[i % castes.length]!);
    m.building = b.index;
    b.workers.push(m.index);
    if (assign) { m.workBuilding = b.index; b.assignedMen[m.caste] = (b.assignedMen[m.caste] ?? 0) + 1; }
  });
  b.menInside = b.workers.length;
  return men;
}

/** Касты для страниц cVOBldMen (больше 9 — кнопка next). */
const MANY = [C.slave, C.moonPriest, C.swordsman, C.spearman, C.archer, 7, 0xe, 0xf, 0x13, 0x14, 8, 0x12] as const; // число: 12 каст из CASTES

export const SPECIAL_STATES: readonly BuiltState[] = [
  {
    id: 'special-pyramid-empty', title: 'High Moon Pyramid пустая',
    description: 'Pyramd2 (тип 41) №481, пустая: Ceremony серая (нет жреца — подсказка HTLE_GT_Bld_CeremonyB_NoPriest), Sacrifice нет, Educate 0. ✅ кадр a-pyr-empty/pyr-empty.',
    build: s => { add(s, T.PyramD2, C.moonPriest); return s; },
  },
  {
    id: 'special-pyramid-slaves', title: 'High Moon Pyramid: 6 рабов, Educate 2',
    description: 'Pyramd2 №481, внутри 6 рабов (назначены), educateCount 2 (+0x228): кнопки tkhg, emp, dem, Sacrifice; число 2. ✅ кадр a-pyr/pyr-edu2 (там ещё жрец).',
    build: s => { const b = add(s, T.PyramD2, C.moonPriest); putIn(s, b, 6, [C.slave]); b.school!.educateCount = 2; return s; }, // число: 6 рабов, 2 — кадр pyr-edu2
  },
  {
    id: 'special-pyramid-priest', title: 'High Moon Pyramid: жрец Луны без опыта',
    description: 'Pyramd2 №481, внутри жрец Луны (каста 21) и 3 раба: Ceremony серая, подсказка HTLE_GT_Bld_CeremonyB_NoXP ✅ кадр s16a-explore1 p6.',
    build: s => { const b = add(s, T.PyramD2, C.moonPriest); putIn(s, b, 1, [C.moonPriest], false); putIn(s, b, 3, [C.slave]); return s; }, // число: 3 раба
  },
  {
    id: 'special-pyramid-ceremony', title: 'High Moon Pyramid: жрец с опытом — Ceremony доступна',
    description: 'Как special-pyramid-priest, опыт жреца HIGHPRIEST_MINXP (selap), драгоценностей хватает: Ceremony доступна, подсказка ' +
      'HTLE_GT_Bld_CeremonyB («Costs %d jewels», EGY_DB_FOPAP_ARA) 📖.',
    build: (s, env) => {
      const b = add(s, T.PyramD2, C.moonPriest);
      const [m] = putIn(s, b, 1, [C.moonPriest], false);
      m!.xp = env?.params.HIGHPRIEST_MINXP ?? m!.xp;
      return s;
    },
  },
  {
    id: 'special-pyramid-small', title: 'Малая пирамида Солнца с рабами',
    description: 'Pyramc1 (тип 40) №481, внутри 4 раба (назначены): Ceremony нет (не High), Sacrifice есть. ✅ кадр a-pyr-empty/sun-empty (пустая).',
    build: s => { const b = add(s, T.PyramC1, C.sunPriest); putIn(s, b, 4, [C.slave]); return s; }, // число: 4 раба
  },
  {
    id: 'special-pyramid-castes', title: 'Пирамида: 12 каст внутри (две страницы cVOBldMen)',
    description: 'Pyramd2 №481, внутри 12 людей 12 разных каст: cVOBldMen (menpage=0) — 9 мест и кнопка next (0xda); menpage=9 — 3 места.',
    build: s => { const b = add(s, T.PyramD2, C.moonPriest); putIn(s, b, MANY.length, MANY, false); return s; },
  },
  {
    id: 'special-scroll', title: 'Sanctuary (Scroll)',
    description: 'Scroll (тип 46) №481, пустая: шапка, кнопок нет (cVOBldSuper::vslot6: никого внутри, особая — без сноса). ✅ кадр a-pyr/scroll.',
    build: s => { add(s, T.Scroll); return s; },
  },
  {
    id: 'special-monsta', title: 'Dragon Cave (Monsta)',
    description: 'Monsta (тип 45) №481, пустая: как Scroll. ✅ кадр a-pyr/monsta.',
    build: s => { add(s, T.Monsta); return s; },
  },
  {
    id: 'special-monsta-men', title: 'Dragon Cave с людьми',
    description: 'Monsta №481, внутри 3 мечника: кнопка tkhg (cVOBldSuper::vslot6 — внутри кто-то есть); emp нет (не пирамида). У оригинала человек в готовой Monsta не держится (cMan::Process → FUN_081b4140 → vslot11 = 0 → «выйти», мест 1) — состояние только порта; панель сверена составным кадром (a-pyr/monsta + tkhg с a-tent/tent-in).',
    build: s => { const b = add(s, T.Monsta); putIn(s, b, 3, [C.swordsman], false); return s; }, // число: 3 мечника
  },
  {
    id: 'special-tent', title: 'Палатка Tent с отрядом',
    description: 'Tent (тип 52) №481, внутри 5 мечников (как палатка отряда Realm, этап 10 after-enter.tsg ✅): cVOBldMen сама, без emv.',
    build: s => { const b = add(s, T.Tent); putIn(s, b, 5, [C.swordsman], false); return s; }, // число: 5 мечников
  },
  {
    id: 'special-tent-castes', title: 'Палатка: 12 каст',
    description: 'Tent №481, внутри 12 людей 12 каст: cVOBldMen с кнопкой next, без emv.',
    build: s => { const b = add(s, T.Tent); putIn(s, b, MANY.length, MANY, false); return s; },
  },
];
