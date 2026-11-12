// Состояния каталога, собранные кодом: (стартовое состояние init.dat) → GameState.
// Правил игры здесь нет: это правки именованных полей модели сохранения (смысл поля — stages/4-balance/out/structs.md
// и комментарии src/core/save/types.ts; пометки ✅ эталон / 📖 код / ❓ предположение). Каждое состояние проходит
// saveGame → loadGame без потерь (tests/lab-catalog.test.ts).
// Модуль `states` — слой sim (src/modules.ts): знает только ядро; числа помечены «число: …» (сторож баланса).

import { dateToDay, menOf, RESOURCES, type GameState, type Province } from '../../src/core/index.ts';

export interface BuiltState {
  /** Имя в каталоге: `built/<id>`. */
  id: string;
  title: string;
  /** Что изменено и по какому полю (с пометками). */
  description: string;
  /** Собрать из стартового состояния (можно менять на месте и вернуть его же). */
  build(start: GameState): GameState;
}

/** Племя игрока в Prophecy: 0 (✅ .tsg эталона: playerTribe = 0; в init.dat поле = 7 ❓ — значение редактора). */
export const PLAYER_TRIBE = 0;

/** Провинции игрока: owner = племя (Province.owner +0x40aae 📖). */
export function playerProvinces(s: GameState, tribe = PLAYER_TRIBE): Province[] {
  return s.save.game.realm.provinces.items.filter(p => p.owner === tribe);
}

/** Индекс ресурса «кукуруза» (Building.stock[0], structs.md 📖). */
const CORN = 0;
/** Конец года: 1419/19/05 — следующие сутки 1420/01/01 (✅ verified.md п. 4, calendar.ts). */
export const YEAR_EDGE = { year: 1419, month: 19, day: 5 }; // число: дата из календаря эталона (verified.md п. 4)
/** Мана, как после консоли эталона `mannaking 300` (✅ состояние oracle/s4-console, Д-38). */
export const MANA_CONSOLE = 300; // число: значение команды консоли в сценарии эталона s4-console
/** Племён с цветом на карте Prophecy (0..7: владельцы в init.dat ✅) — для перестановки владельцев. */
const TRIBES_SHOWN = 8; // число: племена 0..7 (provtribe.txt, init.dat)
/** Потолок маны (selap.txt MAX_MANA = 70000 ✅ по умолчанию у ИИ-племён в .tsg). */
const MANA_MAX_SHOWN = 70000; // число: MAX_MANA selap.txt (значение показа, не правило)

export const BUILT_STATES: readonly BuiltState[] = [
  {
    id: 'stores-full',
    title: 'склады полны',
    description: 'У построек провинций игрока с вместимостью (capacity +0xae 📖) сумма запасов stock (+0x1a 📖) доведена ' +
      'до вместимости — разница добавлена кукурузой (stock[0]). Province Info «Storage capacity» = Σ ресурсов / Σ capacity складов ✅ (out/scenarios.md).',
    build(s) {
      for (const p of playerProvinces(s))
        for (const b of p.buildings) {
          const used = b.stock.reduce((a, x) => a + x, 0);
          if (b.capacity > used) b.stock[CORN] += b.capacity - used;
        }
      return s;
    },
  },
  {
    id: 'stores-empty',
    title: 'склады пусты (голод)',
    description: 'У всех построек провинций игрока запасы stock (+0x1a 📖) обнулены: еды нет. Что будет дальше — дело экономики (этап 7).',
    build(s) {
      for (const p of playerProvinces(s)) for (const b of p.buildings) b.stock = new Array<number>(RESOURCES).fill(0);
      return s;
    },
  },
  {
    id: 'treasury-0',
    title: 'казна 0',
    description: 'Драгоценности племени игрока Tribe.jewel (+0x1 📖, казна; ✅ 450 на старте) = 0.',
    build(s) {
      s.save.game.tribes[PLAYER_TRIBE].jewel = 0;
      return s;
    },
  },
  {
    id: 'mana-300',
    title: 'мана 300 по всем сферам',
    description: 'Tribe.mana[0..4] (+0x34 ✅ Д-38) племени игрока = 300 — как консоль эталона `mannaking 300` (oracle/s4-console).',
    build(s) {
      s.save.game.tribes[PLAYER_TRIBE].mana = s.save.game.tribes[PLAYER_TRIBE].mana.map(() => MANA_CONSOLE);
      return s;
    },
  },
  {
    id: 'year-edge',
    title: 'стык года 1419/19/05',
    description: 'Дата Realm (+0x83c ✅) = 1419/19/05, последние сутки года (следующие — 1420/01/01 ✅); дата обработчика миссий ' +
      '(iMissionHandler, 📖 = день Realm − 1 по образцам ❓) сдвинута на столько же. Прочие даты (события, отношения) не тронуты ❓.',
    build(s) {
      const g = s.save.game;
      const delta = dateToDay(YEAR_EDGE) - g.realm.day;
      g.realm.day += delta;
      g.missions.day += delta;
      return s;
    },
  },
  {
    id: 'no-people',
    title: 'провинция игрока без людей',
    description: 'В провинциях игрока списки людей всех племён (Province.men 📖) пусты; у построек обнулены люди внутри ' +
      '(workers, menInside 📖) и назначенные (assignedMen 📖). Другие ссылки на людей (отряды Realm, manByIndex) не тронуты ❓.',
    build(s) {
      for (const p of playerProvinces(s)) {
        for (const l of p.men) { l.groups = []; l.singles = []; }
        for (const b of p.buildings) { b.workers = []; b.menInside = 0; b.assignedMen = b.assignedMen.map(() => 0); }
      }
      return s;
    },
  },
  // ---------------------------------------------------------------- этап 6, кусок Б: Realm и слоты (вид)
  {
    id: 'realm-owners',
    title: 'Realm: провинции сменили владельцев',
    description: 'Province.owner (+0x40aae 📖) переставлен по кругу 0 → 1 → … → 7 → 0 у всех провинций, ничьих нет: карта ' +
      'Realm перекрашена (цвет — таблица племён DAT_085a1fc0). Люди и постройки не тронуты ❓ (только для вида).',
    build(s) {
      for (const p of s.save.game.realm.provinces.items) p.owner = (p.owner + 1) % TRIBES_SHOWN; // число: см. TRIBES_SHOWN
      return s;
    },
  },
  {
    id: 'realm-siege',
    title: 'Realm: своя провинция в осаде',
    description: 'Province.underAttack (+0x40a31 📖) = 1 у провинций игрока: cBigMap::vslot1 подсвечивает их сложением ' +
      '(FUN_081d6140, состояние FUN_081d6300 = 2) 📖. Боя нет — только флаг ❓.',
    build(s) {
      for (const p of playerProvinces(s)) p.underAttack = 1;
      return s;
    },
  },
  {
    id: 'realm-mana-full',
    title: 'Realm: мана до потолка',
    description: 'Tribe.mana[0..4] (+0x34 ✅ Д-38) племени игрока = MAX_MANA 70000 (selap.txt): кувшины полны (уровень 10 из 11, ' +
      'FUN_0815a0a0 — отсечение) 📖.',
    build(s) {
      s.save.game.tribes[PLAYER_TRIBE].mana = s.save.game.tribes[PLAYER_TRIBE].mana.map(() => MANA_MAX_SHOWN);
      return s;
    },
  },
  {
    id: 'realm-rich',
    title: 'Realm: казна 123456, шкала времени 100',
    description: 'Tribe.jewel (+0x1 📖) = 123456 — шесть цифр на верхней полосе; Realm.msPerDay (+0x1408 📖) = 10 — ползунок ' +
      'шкалы времени у правого края (1000 / 100, команда timeScale ядра).',
    build(s) {
      s.save.game.tribes[PLAYER_TRIBE].jewel = 123456; // число: показ шести цифр (не баланс)
      s.save.game.realm.msPerDay = 10; // число: 1000 мс / шкала 100 (ядро, time.ts msPerDayForScale)
      return s;
    },
  },
  {
    id: 'realm-unit',
    title: 'Realm: отряд игрока у своего города',
    description: 'В коллекцию отрядов Realm (realmUnits, cRealmUnit 0x812ac60 📖) добавлен отряд — копия полей отряда ' +
      'из сохранения эталона s4-console ❓ с племенем 0 (поле 4) и точкой (поля 10, 11) у города провинции игрока. ' +
      'Людей в нём нет ❓ — только значок на карте.',
    build(s) {
      const r = s.save.game.realm, home = playerProvinces(s)[0], town = r.crosses.items[home.town];
      const fields = [1, 0, 0, 0, PLAYER_TRIBE, 1, 4, 0, 78, 0, town.fields[0], town.fields[1], 1, 0]; // число: поля отряда s4-console (UNIT_FIELDS)
      r.realmUnits.items.push({
        cmds: { step: 10, items: [] }, currentCmd: 0, unkA4: new Array<number>(0x1c).fill(0), unkC4: 0, province: 0, // число: шаг коллекции и размер поля как у s4-console
        men: { groups: [], singles: [] }, id: 0, fields, unk28: new Array<number>(6).fill(0), unk2e: new Array<number>(6).fill(0), // число: 6 байт (codec)
        tail: [0, 0, 0, 0, 0],
      });
      return s;
    },
  },
];

/** Число людей во всех провинциях игрока (для тестов и описаний). */
export function playerPeople(s: GameState): number {
  return playerProvinces(s).reduce((a, p) => a + p.men.reduce((b, l) => b + menOf(l).length, 0), 0);
}
