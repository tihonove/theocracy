// Состояния каталога этапа 13 (сквозная партия): характерные точки партии Prophecy, собранные КОМАНДАМИ игрока из новой
// партии (startNewGame ядра) прогоном ядра со ВСЕМИ настоящими модулями игры (env.play = PLAY_MODULES: экономика, бой,
// магия, Realm, ИИ, миссии) и сутками Realm: стройка, обучение, поход, отряд у входа в чужую провинцию, автобой, бегство, дипломатия, год, голод.
// Правкой полей — ничего. Сборка идёт без карт провинций (мир каталога — только tribe%d.dsc): правила, которым нужна карта
// (проверка места постройки, расстановка людей без места, бой в провинции), при сборке пропускаются ❓ — клетки построек
// заранее проверены по карте 25 (tests/playthrough-lab.test.ts, economy/place.ts), бой идёт в лаборатории (адрес с t=…,
// у сессии лаборатории карты есть). Модуль `states` — слой sim: знает только ядро; модули приходят через env.
import {
  BUILDING_TYPES, CASTES, createRunner, loadGame, menOf, readSave, saveGame, startNewGame,
  type Command, type GameState, type Man, type Province, type Runner,
} from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';

const caste = (n: string): number => CASTES.indexOf(n);
const btype = (n: string): number => BUILDING_TYPES.indexOf(n);
const US_PER_MS = 1000; // число: мкс в мс (сутки Realm = msPerDay мс)
const HOME = 25; // число: провинция 25 — своя на старте Prophecy (Halls of Freedom; init.dat ✅)
const AXO = 31; // число: провинция 31 — Axocopan (племя 1), соседка 25 (записи этапа 17 battle/B1–B3)
const FAR = 39; // число: провинция 39 — Axocopan, дальше 31 (дорога через 31) ❓ путь
const FIGHTERS = ['Swordsman', 'Spearman', 'Archer'].map(caste);
/** Клетки новых построек на карте 25 — свободны (economy/place.ts placeError = 0, проверено tests/playthrough-lab.test.ts). */
const AT = {
  hut: { x: 49, y: 36 },     // число: клетка карты провинции 25
  school: { x: 34, y: 54 },  // число: клетка карты провинции 25
  store: { x: 52, y: 50 },   // число: клетка карты провинции 25
};
/** Своё, для показа (не баланс). */
const N = {
  build: 8,     // число: рабов на стройку (своё)
  students: 5,  // число: учеников школы (своё)
  army: 24,     // число: бойцов похода — как отряд игрока записей battle/B1–B3 (24)
  scouts: 6,    // число: бойцов дальнего похода (своё)
};
const D = {
  month: 20,    // число: суток в месяце календаря (calendar.ts: 19 месяцев × 20 суток)
  work: 30,     // число: суток работы (своё)
  max: 400,     // число: предел ожидания условия, суток (своё)
  road: 1,      // число: суток в пути (отряд на дороге)
  talk: 10,     // число: суток после переговоров (своё)
  year: 380,    // число: суток в году (19 × 20, calendar.ts)
  famine: 600,  // число: суток до голода без действий игрока (1420/18 — наблюдение прогона порта ❓, с эталоном не сверено)
};
const PEACE_GIFT = 100; // число: драгоценностей в предложении мира (своё; цену решает ИИ по tribe%d.dsc)

/** Сценарий сборки: команды и сутки через прогон ядра с модулями игры (env.play). */
class Play {
  readonly r: Runner;
  readonly s: GameState;
  readonly tribe: number;
  constructor(s: GameState, env: BuildEnv) {
    if (!env.play) throw new Error('состояние этапа 13: нужен env.play (модули игры; каталог лаборатории даёт его сам)');
    this.s = s;
    this.r = createRunner(s, env.play, env.params, undefined, env.world);
    this.tribe = s.save.game.playerTribe;
  }
  get home(): Province { return this.s.save.game.realm.provinces.items[HOME]; }
  /** Команды (такт 0 мкс); неисполненная — ошибка сборки. */
  do(...cs: Command[]): this {
    for (const c of cs) this.r.send(c);
    const bad = this.r.stepBy(0).filter(e => e.type === 'unhandled' || e.type === 'buildRefused');
    if (bad.length) throw new Error(`сборка состояния: команда не исполнена: ${JSON.stringify(bad)}`);
    return this;
  }
  /** Сутки Realm, пока не выполнено условие (не больше max): пуск, такты по суткам, пауза. */
  until(done: () => boolean, max = D.max): this {
    this.do({ type: 'resume' });
    for (let k = 0; k < max && !done() && this.s.flow === 'playing'; k++) this.r.stepBy(this.s.save.game.realm.msPerDay * US_PER_MS);
    return this.do({ type: 'pause' });
  }
  days(n: number): this { return this.until(() => false, n); }
  /** Итог: модель сохранения без живого состояния модулей (бой держит своё в Realm/Province/Man.combat, экономика — work;
   *  в .tsg его нет) — как после записи .tsg; порядок людей не трогается (без шага загрузки Д-1). */
  get done(): GameState { this.s.save = readSave(saveGame(this.s)); return this.s; }
  /** Заставка Prophecy, Ok — вход в провинцию 25 (cScenarioCampaign::vslot1), выход в Realm. */
  intro(): this { return this.do({ type: 'enterProvince', province: HOME }).do({ type: 'leaveProvince' }); }
  build(name: string, at: { x: number; y: number }): number {
    this.do({ type: 'build', tribe: this.tribe, province: HOME, building: btype(name), x: at.x, y: at.y });
    return this.home.buildings.at(-1)!.index;
  }
  slaves(building: number, count: number): this {
    return this.do({ type: 'assignWorkers', tribe: this.tribe, province: HOME, building, caste: caste('Slave'), count });
  }
  fighters(n: number): number[] {
    const l = this.home.men[this.tribe];
    return l.singles.filter((m: Man) => FIGHTERS.includes(m.caste) && m.cur[0] > 0).slice(0, n).map(m => m.index);
  }
  march(to: number, n: number): this {
    const men = this.fighters(n);
    return this.do({ type: 'march', tribe: this.tribe, from: HOME, to, count: men.length, men });
  }
  atEntry(p: number): boolean {
    return this.s.save.game.realm.provinces.items[p].enterPositions.some(e => menOf(e.men).some(m => m.tribe === this.tribe));
  }
}

function play(start: GameState, env: BuildEnv | undefined): Play {
  if (!env) throw new Error('состояние этапа 13 собирается командами: нужен BuildEnv');
  return new Play(startNewGame(start), env).intro();
}
/** Стройка: лесопилка, школа, склад — по 8 рабов, до готовности лесопилки (школе и складу не хватает камня и дерева — строятся). */
function built(pl: Play): void {
  const hut = pl.build('Hut', AT.hut), school = pl.build('School1', AT.school), store = pl.build('Store1', AT.store);
  pl.slaves(hut, N.build).slaves(school, N.build).slaves(store, N.build);
  const b = () => pl.home.buildings.find(x => x.index === hut)!;
  pl.until(() => !b().underConstruction);
}
/** Отряд у входа в 31 (война с Axocopan объявлена приходом: cUCMDEnter::vslot2). */
function atGates(pl: Play): Play { return pl.march(AXO, N.army).until(() => pl.atEntry(AXO)); }

export const PLAYTHROUGH_STATES: readonly BuiltState[] = [
  {
    id: 'pt-month',
    title: 'партия: первый месяц',
    description: 'Новая партия Prophecy (startNewGame), заставка → вход в 25 и выход (enterProvince/leaveProvince), 20 суток Realm ' +
      'со всеми настоящими модулями (экономика, бой, магия, Realm, ИИ, миссии): люди работают и едят, ИИ растит армии, первые ' +
      'сутки миссий (М1 срок +5 лет). Смотреть: view=play.',
    build(s, env) { return play(s, env).days(D.month).done; },
  },
  {
    id: 'pt-built',
    title: 'партия: стройка (лесопилка, школа, склад)',
    description: 'Командами build — Hut (49, 36), School1 (34, 54), Store1 (52, 50) в 25 (клетки свободны по карте — проверка ' +
      'места при сборке пропущена ❓, без карты), assignWorkers — по 8 рабов, сутки до готовности лесопилки; школа и склад ' +
      'ещё строятся (ждут камня и дерева).',
    build(s, env) { const pl = play(s, env); built(pl); return pl.done; },
  },
  {
    id: 'pt-training',
    title: 'партия: обучение в казарме',
    description: 'В казарме Barrack1 провинции 25 (есть на старте) — 5 рабов (assignWorkers) и educate — мечник (Swordsman), ' +
      '30 суток учёбы.',
    build(s, env) {
      const pl = play(s, env), bar = pl.home.buildings.find(b => b.type === btype('Barrack1'))!.index;
      pl.slaves(bar, N.students).do({ type: 'educate', tribe: pl.tribe, province: HOME, building: bar, caste: caste('Swordsman'), count: 1 });
      return pl.days(D.work).done;
    },
  },
  {
    id: 'pt-march',
    title: 'партия: отряд в походе',
    description: 'Команда march: 6 бойцов из 25 в 39 (Axocopan) — отряд Realm с приказом Enter (cUCMDEnter), сутки в пути: ' +
      'отряд на дороге. Смотреть: view=play (карта Realm) или view=realm-units.',
    build(s, env) { return play(s, env).march(FAR, N.scouts).days(D.road).done; },
  },
  {
    id: 'pt-gates',
    title: 'партия: перед боем — отряд у входа в 31',
    description: 'march 24 бойцов из 25 в 31 (Axocopan), сутки до прихода: cUCMDEnter::vslot2 — война с Axocopan, люди отряда ' +
      'в точке входа 31 (Realm_AttackPlayerProvince). Бой: view=play&cmd=enterProvince:province=31&t=300 (модули игры).',
    build(s, env) { return atGates(play(s, env)).done; },
  },
  {
    id: 'pt-emulated',
    title: 'партия: после автобоя в 31',
    description: '«Вход в провинцию ИИ» + provinceEmulate (окно выхода, «эмуляция боя» — Province_EmulatedBattle) и выход в Realm: ' +
      'исход и потери решил автобой; владелец 31 — по исходу.',
    build(s, env) {
      return atGates(play(s, env)).do({ type: 'enterProvince', province: AXO }, { type: 'provinceEmulate', tribe: 0, province: AXO }, { type: 'leaveProvince' }).done; // число: племя игрока
    },
  },
  {
    id: 'pt-escape',
    title: 'партия: бегство из 31',
    description: '«Вход в провинцию ИИ» + provinceEscape (окно выхода, «бежать» — Province_EmulatedEscape) и выход в Realm.',
    build(s, env) {
      return atGates(play(s, env)).do({ type: 'enterProvince', province: AXO }, { type: 'provinceEscape', tribe: 0, province: AXO }, { type: 'leaveProvince' }).done; // число: племя игрока
    },
  },
  {
    id: 'pt-diplomacy',
    title: 'партия: переговоры',
    description: 'diplomacy: война Axocopan (declareWar), затем diplomacyOffer: мир (requestPeace, 100 драгоценностей) и торговый ' +
      'договор (offerTradeTreaty) — ответ ИИ по tribe1.dsc; 10 суток. Смотреть: view=realm-diplomacy или play.',
    build(s, env) {
      const pl = play(s, env);
      return pl.do({ type: 'diplomacy', tribe: pl.tribe, other: 1, action: 'declareWar' }, { type: 'diplomacyOffer', tribe: pl.tribe, other: 1, action: 'requestPeace', jewels: PEACE_GIFT }, // число: племя 1 — Axocopan
        { type: 'diplomacyOffer', tribe: pl.tribe, other: 1, action: 'offerTradeTreaty', jewels: 0 }).days(D.talk).done; // число: племя 1
    },
  },
  {
    id: 'pt-year',
    title: 'партия: год спустя (наместник)',
    description: 'Наместник в 25 включён (governor — сам ведёт работы и обучение), год (380 суток) всеми модулями: ИИ растит ' +
      'армии и ходит походами, миссии по датам, рождаемость.',
    build(s, env) {
      const pl = play(s, env);
      return pl.do({ type: 'governor', tribe: pl.tribe, province: HOME, on: true }).days(D.year).done;
    },
  },
  {
    id: 'pt-famine',
    title: 'партия: голод без игрока (600 суток)',
    description: 'Новая партия без действий игрока, 600 суток всеми модулями: к 1420/14…18 запасы кончаются, люди 25 мрут от ' +
      'голода (событие starved; к 1421/13 провинция пуста и уходит нейтралам — поражение). Так считает порт; с эталоном длинная ' +
      'партия без действий не сверялась ❓ (assumptions.md этапа 13).',
    build(s, env) { return play(s, env).days(D.famine).done; },
  },
  {
    id: 'pt-saveload',
    title: 'партия: сохранение → загрузка посередине',
    description: '«Первый месяц» → saveGame → loadGame (как Save в слот и Load из меню: Д-1 — члены отрядов перевёрнуты, ГСЧ с ' +
      'зерна, время заперто) → ещё 20 суток всеми модулями.',
    build(s, env) {
      const a = play(s, env).days(D.month).s;
      return new Play(loadGame(saveGame(a), null), env!).days(D.month).done;
    },
  },
];
