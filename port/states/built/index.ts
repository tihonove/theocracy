// Состояния каталога, собранные кодом: (стартовое состояние init.dat) → GameState.
// Правил игры здесь нет: это правки именованных полей модели сохранения (смысл поля — stages/4-balance/out/structs.md
// и комментарии src/core/save/types.ts; пометки ✅ эталон / 📖 код / ❓ предположение). Каждое состояние проходит
// saveGame → loadGame без потерь (tests/lab-catalog.test.ts).
// Модуль `states` — слой sim (src/modules.ts): знает только ядро; числа помечены «число: …» (сторож баланса).

import { PANEL_STATES } from './panels.ts';
import { BLD_CLASS_STATES } from './bld-classes.ts';
import { MEN_EXTRA_STATES } from './men-extra.ts';
import { REALM_PANEL_STATES } from './realm-panels.ts';
import { WINDOW_STATES } from './windows.ts';
import { dateToDay, manExtraOf, menOf, RESOURCES, startNewGame, type GameState, type ModuleSet, type Params, type Province, type World } from '../../src/core/index.ts';
import { ECONOMY_STATES } from './economy.ts';
import { COMBAT_STATES } from './combat.ts';
import { REALM_STATES } from './realm.ts';
import { MAGIC_STATES } from './magic.ts';
import { TRADE_STATES } from './trade.ts';
import { TAILS3_REALM_STATES } from './tails3-realm.ts';
import { SPECIAL_STATES } from './special.ts';
import { AI_STATES } from './ai.ts';
import { LETTER_STATES } from './power-letter.ts';
import { VISION_STATES } from './ally-vision.ts';
import { ALLY_ANNEX_STATES } from './ally-annex.ts';
import { AI_TACTICS_STATES } from './ai-tactics.ts';
import { MISSION_STATES } from './missions.ts';
import { DRAGON_STATES } from './dragon.ts';
import { MISSION_WINDOW_STATES } from './mission-windows.ts';
import { PLAYTHROUGH_STATES } from './playthrough.ts';
import { LANDING_STATES } from './landing.ts';
import { FB34B_STATES } from './feedback-34b.ts';
import { SOUND_STATES } from './sound.ts';
import { MUSIC_STATES } from './music.ts';
import { WONDERBOW_STATES } from './wonderbow.ts';
import { FOOD_WINDOW_STATES } from './food-window.ts';
import { PUNT_STATES } from './punt.ts';
import { LIGHTNING_STATES } from './lightning.ts';
import { SLIDE_STATES } from './slide.ts';
import { FAR_SELECT_STATES } from './far-select.ts';
import { MSGBAR_STATES } from './msgbar.ts';
import { REALM_EVENT_STATES } from './realm-events.ts';
import { HELP_STATES } from './help.ts';
import { HELP_SPELL_STATES } from './help-spells.ts';
import { BLDSEL_STATES } from './bldsel.ts';
import { KEYSEL_STATES } from './keysel.ts';
import { TEAM_STATES } from './team.ts';
import { TENT_STATES } from './tent.ts';
import { K51_STATES } from './k51.ts';
import { ANIM_STATES } from './anim.ts';
import { HIT_FOE_STATES } from './hit-foe.ts';
import { REALM_MARK_STATES } from './realm-marks.ts';
import { KEYS34_STATES } from './keys-34.ts';
import { FB35A_STATES } from './feedback-35a.ts';
import { FB35B_STATES } from './feedback-35b.ts';
import { FB36A_STATES } from './feedback-36a.ts';
import { FB36B_STATES } from './feedback-36b.ts';
import { FB37_STATES } from './feedback-37.ts';
import { PP76_STATES } from './pyramid-76.ts';
import { FB39A_STATES } from './feedback-39a.ts';
import { R93_STATES } from './ruins-93.ts';
import { FB39B_STATES } from './feedback-39b.ts';
import { FB39C_STATES } from './feedback-39c.ts';
import { FB50_STATES } from './feedback-50.ts';
import { FB38B_STATES } from './feedback-38b.ts';
import { FB47_STATES } from './feedback-47.ts';
import { FB48_STATES } from './feedback-48.ts';
import { FB66_STATES } from './feedback-66.ts';
import { SA73_STATES } from './slaves-attack.ts';
import { FB69_STATES } from './feedback-69.ts';
import { FB84_STATES } from './feedback-84.ts';
import { FB85_STATES } from './feedback-85.ts';
import { FB101_STATES } from './feedback-101.ts';
import { S109_STATES } from './squad-stop-109.ts';
import { C77_STATES } from './commanders-77.ts';
import { FB78_STATES } from './feedback-78-49.ts';
import { FB80_STATES } from './feedback-80-50.ts';
import { G69_STATES } from './group-g.ts';
import { HK69_STATES } from './hotkeys-69.ts';
import { FOOD70_STATES } from './food-70.ts';
import { FB71_SPELLS_FX_STATES, FB71_SPELLS_MEN_STATES, FB71_SPELLS_S_STATES, FB71_STARS1_STATES, FB71_STATES } from './feedback-71.ts';
import { TAILS3_STATES } from './tails3.ts';
import { SOUND40_STATES } from './sound-40.ts';
import { TAILS3_MAGIC_STATES } from './tails3-magic.ts';
import { VERIFY41G_STATES } from './verify-41g.ts';
import { PERF72_CALM_STATES, PERF72_STATES } from './perf-72.ts';
import { T74_STATES } from './tails-74.ts';

/** Чем собирать состояния, которым нужны правила (этап 7: «командами модуля»): параметры selap.txt и набор модулей с
 *  настоящими реализациями (economy=original из реестра). Даёт каталог лаборатории (src/lab/build-env.ts). */
export interface BuildEnv {
  params: Params; modules: ModuleSet;
  /** Набор с настоящим Realm (этап 10: состояния, собранные командами Realm — поход, караван, автобой). */
  realm?: ModuleSet;
  /** Набор с настоящим ИИ (этап 11: economy, realm, ai = original) и мир такта (tribe%d.dsc — описания ИИ). */
  ai?: ModuleSet;
  /** Набор игры (PLAY_MODULES — все модули настоящие; этап 13: состояния сквозной партии). */
  play?: ModuleSet;
  world?: World;
}

export interface BuiltState {
  /** Имя в каталоге: `built/<id>`. */
  id: string;
  title: string;
  /** Что изменено и по какому полю (с пометками). */
  description: string;
  /** Собрать из стартового состояния (можно менять на месте и вернуть его же); env — для состояний, собранных командами. */
  build(start: GameState, env?: BuildEnv): GameState;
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

/** Провинция 25 — Ok заставки (cScenarioCampaign::vslot1 0x82297b0) и Halls of Freedom. */
const PROV_25 = 0x19; // число: индекс провинции (cScenarioCampaign::vslot1)
const BOSS_TYPE = 38; // число: тип Bossbld (BUILDING_TYPES)
const STAGES = 3; // число: стадии картинки постройки 0/1/2 (Building.stage)
const SLAVE = 25; // число: каста Slave (CASTES)
const CROWD = 200; // число: людей в состоянии «толпа» (своё, не баланс)
const CROWD_ROW = 20; // число: людей в ряду толпы (своё)
const KEY = 0x10000; // число: ключ клетки y·65536 + x
const DIRS = 8; // число: направлений человека (cMan+0xf7)
const TRIBE_COLORS = 8; // число: палитр племён у спрайтов людей (cMan::vslot46: племя ≤ 7)
const WALK = 1; // число: действие «идёт» (cMan+0x11c)
const FAR_VIEW = { x: 340, y: 192 }; // число: камера дальнего вида сохранений эталона («Coord1 340;192» ✅)

const BUILT_RAW: readonly BuiltState[] = [
  {
    id: 'new-game',
    title: 'новая партия Prophecy',
    description: 'Старт кампании как у оригинала (src/core/newgame.ts, этап 7): init.dat + playerTribe 7 → 0 (FUN_081457e0 📖), ' +
      'scenarioFlag → 0 (iScenario::vslot2 📖), settings51 → 80 без .gamesettings (FUN_0817b410 📖), открытые провинции ' +
      'unk40a30 (FUN_081f9ff0 📖). ✅ = новой партии эталона (С6) до входа в провинцию; состояние «init» — init.dat как есть.',
    build: startNewGame,
  },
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
      'Realm перекрашена (цвет — таблица племён DAT_085a1fc0); одна провинция игрока — его (иначе GAME OVER). Люди и постройки не тронуты ❓ (только для вида).',
    build(s) {
      const home = s.save.game.realm.provinces.items.find(p => p.owner === s.save.game.playerTribe);
      for (const p of s.save.game.realm.provinces.items) if (p !== home) p.owner = (p.owner + 1) % TRIBES_SHOWN; // число: см. TRIBES_SHOWN
      return s; // одна провинция игрока остаётся его: без провинций — GAME OVER (Realm_CheckGameEnd, core/gameend.ts), сутки не идут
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
  // ---------------------------------------------------------------- кусок В этапа 6: провинция 25 (Ok заставки)
  {
    id: 'prov-empty',
    title: 'провинция: пусто (только храм)',
    description: 'В провинции 25 (Ok заставки, cScenarioCampaign::vslot1 📖) убраны все люди всех племён (списки +0x40b98 📖) ' +
      'и все постройки, кроме храма Bossbld (тип 38). Вид провинции — земля и храм.',
    build(s) {
      const p = s.save.game.realm.provinces.items[PROV_25];
      p.men = p.men.map(() => ({ groups: [], singles: [] }));
      p.buildings = p.buildings.filter(b => b.type === BOSS_TYPE);
      return s;
    },
  },
  {
    id: 'prov-construction',
    title: 'провинция: стройка в разных стадиях',
    description: 'Постройкам провинции 25 по очереди выставлена стадия картинки 0/1/2 (Building.stage +0xa8 📖: набор +0x6c, ' +
      'файлы -a/-b/-c) и признак стройки (underConstruction +0xb8 📖) у стадий 0 и 1. Вид рисует три стадии рядом.',
    build(s) {
      s.save.game.realm.provinces.items[PROV_25].buildings.forEach((b, i) => {
        b.stage = i % STAGES; b.underConstruction = b.stage < STAGES - 1 ? 1 : 0;
      });
      return s;
    },
  },
  {
    id: 'prov-crowd',
    title: 'провинция: толпа (много людей)',
    description: 'К людям провинции 25 добавлены копии рабов (Man, каста 25 📖) на свободные клетки матрицы людей ' +
      '(Man.x/y +0xeb/+0xed 📖) вокруг храма: всего ' + CROWD + ' человек; номера Man.index — новые. Порядок рисования — по клеткам.',
    build(s) {
      const p = s.save.game.realm.provinces.items[PROV_25], own = p.men[PLAYER_TRIBE];
      const all = p.men.flatMap(menOf);
      const busy = new Set(all.map(m => m.y * KEY + m.x));
      const proto = own.singles.find(m => m.caste === SLAVE) ?? all[0];
      let next = Math.max(...all.map(m => m.index)) + 1, k = 0;
      for (let dy = 0; k < CROWD - all.length && dy < CROWD; dy++) for (let dx = 0; dx < CROWD_ROW && k < CROWD - all.length; dx++) {
        const x = proto.x - CROWD_ROW + dx * 2, y = proto.y + 2 + dy * 2; // число: шаг 2 клетки — люди не налезают
        if (busy.has(y * KEY + x)) continue;
        busy.add(y * KEY + x);
        own.singles.push({ ...structuredClone(proto), x, y, index: next++, dir: (dx + dy) % DIRS });
        k++;
      }
      return s;
    },
  },
  {
    id: 'prov-tribes',
    title: 'провинция: люди и постройки разных племён',
    description: 'Люди провинции 25 переложены по спискам племён 0…7 (по кругу; Man.tribe +0xb2 📖 — палитра спрайта) ' +
      'и постройки — тем же племенам (Building.tribe +0x3c 📖 — палитра 2·племя). Виден цвет каждого племени.',
    build(s) {
      const p = s.save.game.realm.provinces.items[PROV_25];
      const men = p.men.flatMap(menOf);
      p.men = p.men.map(() => ({ groups: [], singles: [] }));
      men.forEach((m, i) => { m.tribe = i % TRIBE_COLORS; m.casteField = m.caste; p.men[m.tribe].singles.push(m); });
      p.buildings.forEach((b, i) => { b.tribe = i % TRIBE_COLORS; });
      return s;
    },
  },
  {
    id: 'prov-walk',
    title: 'провинция: люди идут (кадры ходьбы, все направления)',
    description: 'Людям провинции 25 выставлено действие «идёт» (Man.doing +0x11c = 1 📖 — набор _walk.spn) и направления ' +
      '0…7 по кругу (Man.dir +0xf7 📖). Сдвиг между клетками (FUN_080997e0) — от шага анимации, в сохранении его нет: 0.',
    build(s) {
      s.save.game.realm.provinces.items[PROV_25].men.flatMap(menOf).forEach((m, i) => { m.doing = WALK; m.dir = i % DIRS; });
      return s;
    },
  },
  {
    id: 'prov-far',
    title: 'провинция открывается дальним видом с панелью',
    description: 'Провинции 25 выставлен вид при входе «дальний» (enterView +0x40dd0 = 1 📖), открытая боковая панель ' +
      '(panelToggle +0x400f9 = 1 📖) и камера дальнего вида (340, 192) — как в сохранениях эталона после приказов ✅ (oracle/s1-orders).',
    build(s) {
      const p = s.save.game.realm.provinces.items[PROV_25];
      p.enterView = 1; p.panelToggle = 1; p.viewX = FAR_VIEW.x; p.viewY = FAR_VIEW.y;
      return s;
    },
  },
  // этап 14: панели провинции (states/built/panels.ts)
  ...PANEL_STATES,
  ...BLD_CLASS_STATES,
  ...MEN_EXTRA_STATES,
  ...REALM_PANEL_STATES,
  ...WINDOW_STATES,
  // ---------------------------------------------------------------- этап 7: экономика (states/built/economy.ts)
  ...ECONOMY_STATES,
  ...COMBAT_STATES,
  ...REALM_STATES,
  ...MAGIC_STATES,
  ...TRADE_STATES, // этап 16, кусок Б
  ...TAILS3_REALM_STATES, // этап 40, кусок Б: states/built/tails3-realm.ts (подсветка под курсором, полоса Realm и окна торговли)
  ...SPECIAL_STATES, // этап 16, кусок А (states/built/special.ts)
  ...AI_STATES, // этап 11: states/built/ai.ts
  ...AI_TACTICS_STATES, // этап 17: states/built/ai-tactics.ts (вид combat, modules=combat=original,ai=original)
  ...MISSION_STATES, // этап 12: states/built/missions.ts
  ...DRAGON_STATES, // этап 23: states/built/dragon.ts (вид dragon, modules=combat=original,missions=original)
  ...MISSION_WINDOW_STATES, // этап 12, окна: states/built/mission-windows.ts
  ...PLAYTHROUGH_STATES, // этап 13: states/built/playthrough.ts (вид play, модули игры)
  ...LANDING_STATES, // этап 29: states/built/landing.ts (баг №1 — высадка в 32; вид play, модули игры)
  ...FB34B_STATES, // этап 34, строки 3 и 7: states/built/feedback-34b.ts (наместник из дворца, выход при идущих в лагерь; вид play)
  ...SOUND_STATES, // этап 21: states/built/sound.ts (вид sound: сценарий звука — SOUND_SCRIPTS)
  ...MUSIC_STATES, // этап 22: states/built/music.ts (вид music: сценарий музыки — MUSIC_SCRIPTS)
  ...WONDERBOW_STATES, // этап 23: states/built/wonderbow.ts (вид armoury, economy=original)
  ...FOOD_WINDOW_STATES, // этап 24, кусок А: states/built/food-window.ts (вид food, economy=original)
  ...PUNT_STATES, // этап 23: states/built/punt.ts (вид punt, missions=original)
  ...LIGHTNING_STATES, // этап 23: states/built/lightning.ts (вид lightning, combat=original)
  ...SLIDE_STATES, // этап 24, кусок Д: states/built/slide.ts (вид panel-slide)
  ...MSGBAR_STATES, // этап 24, кусок Б: states/built/msgbar.ts (вид msgbar)
  ...REALM_EVENT_STATES, // этап 68: states/built/realm-events.ts (вид realm-events — сообщения Realm)
  ...HELP_STATES, // этап 24, кусок В: states/built/help.ts (вид msgbar, at=x,y — подсказка под курсором)
  ...HELP_SPELL_STATES, // этап 31, кусок А: states/built/help-spells.ts (вид msgbar, men=, at= — заклинания и предметы)
  ...KEYSEL_STATES, // этап 31, кусок Г1: states/built/keysel.ts (вид msgbar, keysel= — выбор по касте клавишами)
  ...TEAM_STATES, // этап 32, кусок Б: states/built/team.ts (вид teamhandler — окно построений)
  ...BLDSEL_STATES, // этап 31, кусок Г2: states/built/bldsel.ts (вид panel-bldsel, place= — выбор касты ставящейся постройки)
  ...FAR_SELECT_STATES, // этап 24, кусок Е: states/built/far-select.ts (вид far-orders; охрана жреца и выделение)
  ...TENT_STATES, // этап 24, кусок Г: states/built/tent.ts (вид tent-hand, at=x,y — палатка в руке под курсором)
  ...ANIM_STATES, // этап 25: states/built/anim.ts (виды anim-*)
  ...HIT_FOE_STATES, // этап 33, кусок Б: states/built/hit-foe.ts (вид play — правый щелчок по врагу, ближний и дальний вид)
  ...REALM_MARK_STATES, // этап 34, замечание 6: states/built/realm-marks.ts (вид realm — значок отряда по составу)
  ...KEYS34_STATES, // этап 34, замечания 4, 5, 8: states/built/keys-34.ts (вид play — группы 1, 2 запомнены; клавиши — на /play.html)
  ...FB35A_STATES, // этап 35, строка 13: states/built/feedback-35a.ts (у ворот 19; 5 Lamal у игрока — после входа жители Pueblo — рабы)
  ...FB35B_STATES, // этап 35, строка 14: states/built/feedback-35b.ts (М1 выиграна: караван в 19; палатка отряда в (0, 0) — при входе у центра)
  ...FB36A_STATES, // этап 36, строка 15: states/built/feedback-36a.ts (стройки в 25: щелчок по клетке следа выбирает стройку)
  ...FB36B_STATES, // этап 36, строка 16: states/built/feedback-36b.ts (шли в одну точку и сразу выход — в одной клетке; при входе расходятся)
  ...FB39A_STATES, // этап 39, А: states/built/feedback-39a.ts (расстановка при входе — FUN_081ca040; ReplaceToSmallMap при выходе)
  ...FB37_STATES, // этап 37, строки 17–18: states/built/feedback-37.ts (школа достроена — строители внутри; при входе выходят; «−» и выход всех)
  ...TAILS3_STATES, // этап 40, кусок В: states/built/tails3.ts (прокрутки списков отрядов и окна TeamHandler, рабы для «−» касты)
  ...SOUND40_STATES, // этап 40, кусок А: states/built/sound-40.ts (звуки оболочки; сценарии звука — SOUND40_SCRIPTS)
  ...TAILS3_MAGIC_STATES, // этап 40, кусок Г: states/built/tails3-magic.ts (заклинание правой кнопкой в дальнем виде)
  ...FB47_STATES, // этап 47, замечание 21: states/built/feedback-47.ts (логово лам: обучение погонщика, ламы, полный — «выйти»)
  ...FB38B_STATES, // этап 38, строка 20: states/built/feedback-38b.ts (стройка школы — зажать «+»/«−» раба: автоповтор по кадрам)
  ...FB39B_STATES, // этап 39, Б: states/built/feedback-39b.ts (палатка при смене владельца — 10; носильщики; выход всех)
  ...VERIFY41G_STATES, // этап 41, кусок Г: states/built/verify-41g.ts (чужие постройки у стройки — кольцо засветки; М11 — ключ у чужого)
  ...FB39C_STATES, // этап 39, В: states/built/feedback-39c.ts (выход: mode 3 — предмет, вместимость хижины; приказ и Escape в одном такте — стройка)
  ...FB50_STATES, // этап 50, К: states/built/feedback-50.ts (солдат в чужой хижине выходит сам; вход экономики по местам)
  ...FB48_STATES, // этап 48, замечание 25: states/built/feedback-48.ts (груз отряда лам при входе: на ламах; стройка с лам; лама в складе; выход лагерем)
  ...FB66_STATES, // этап 66, замечание 33: states/built/feedback-66.ts (караван рабов вошёл палаткой — при входе рабы выходят из палатки)
  ...C77_STATES, // этап 77, замечание 47: states/built/commanders-77.ts (командир зажат своим отрядом)
  ...FB69_STATES, // этап 69, замечание 37: states/built/feedback-69.ts (выделен командир — тусклые кружки у членов отряда)
  ...FB84_STATES, // этап 84, замечание 55: states/built/feedback-84.ts (рамка и блок сведений того, кто под курсором — вид hover)
  ...FB85_STATES, // этап 85, замечание 56: states/built/feedback-85.ts (окно Character Info — вид charpanel)
  ...K51_STATES, // этап 51, кусок К: states/built/k51.ts (Store1 / Farm1 в руке — вид tent-hand, type=тип)
  ...G69_STATES, // этап 69, замечание 36: states/built/group-g.ts (клавиши g / u: одиночки → отряд, члены своего и чужого отряда, предел)
  ...HK69_STATES, // этап 69, остальные клавиши: states/built/hotkeys-69.ts (строй F9…F12 / = / -, Tab / Return, f, h у не-бойцов)
  ...FOOD70_STATES, // этап 70, замечание 38: states/built/food-70.ts (пища: мясо копится при голоде — сцены против эталона)
  ...FB71_STATES, // этап 71, замечание 39: states/built/feedback-71.ts (ювелир и все касты рабочих — выделение щелчком и рамкой)
  ...FB71_STARS1_STATES, // этап 71, замечание 40: там же (жрецы звёзд у врагов — Charge of the Stars веером)
  ...FB71_SPELLS_S_STATES, // этап 71, критерий 3, пачка S: там же (по состоянию на каждое исправленное заклинание)
  ...FB71_SPELLS_MEN_STATES, // этап 71, критерий 3, пачка «эффект на людях»: там же (по состоянию на каждое исправленное заклинание)
  ...PERF72_STATES, ...PERF72_CALM_STATES, // этап 72, замечание 42: states/built/perf-72.ts (500 / 1000 / 2000 людей в 25 и враги — скорость такта)
  ...FB71_SPELLS_FX_STATES, // этап 71, критерий 3, пачка «частицы и большие»: там же (по состоянию на каждое исправленное заклинание)
  ...T74_STATES, // этап 74, п. 4: states/built/tails-74.ts (верховный жрец в лесной клетке — знака сферы нет, только флажок)
  ...SA73_STATES, // этап 73, замечание 44: states/built/slaves-attack.ts (рабы при нападении на провинцию: тревога, захват, испанцы)
  ...PP76_STATES, // этап 76, замечание 45: states/built/pyramid-76.ts (жрец и пирамида: все сферы, внутри, чужая сфера, стройка, выпуск, церемония)
  ...FB78_STATES, // этап 78, замечание 49: states/built/feedback-78-49.ts (Province Info 25: списки длиннее окна — прокрутка)
  ...LETTER_STATES, // этап 90: states/built/power-letter.ts (канун письма державы о войне: виды play, realm-letter)
  ...VISION_STATES, // этап 94: states/built/ally-vision.ts (обзор провинций на Realm: вид realm-vision)
  ...ALLY_ANNEX_STATES, // этап 107: states/built/ally-annex.ts (союзник отдаёт провинции и объявляет войну: виды play, realm-units)
  ...FB80_STATES, // этап 80, замечание 50: states/built/feedback-80-50.ts (караван у 25: каст больше, чем видно в Transportation Panel)
  ...R93_STATES, // этап 93: states/built/ruins-93.ts (руины испанцев: вход в их провинцию, захват в открытой, Realm)
  ...FB101_STATES, // этап 101, замечание 61: states/built/feedback-101.ts (у лучника на земле лук и топор — подобрать и бросить кнопками панели)
  ...S109_STATES, // этап 109, замечание 80: states/built/squad-stop-109.ts (отряд на марше через проход — Stop / Hold; без врага, враг дальше и ближе)
];

/** Этап 76: жрецы (касты 0, 21–24) — работники cWorker: место работы у них есть в памяти всегда (0 — свободен), как после
 *  createManObject и чтения сохранения (`isWorkerCaste`, core/save/codec.ts), но в файл не пишется. Сборщики состояний
 *  делают жрецов правкой касты (`delete m.workBuilding` + каста жреца) — поле пропадает, а без него жрец для порта «не
 *  работник» («+» MIB, клавиши выделения работников). Дописываем 0 тем, у кого поля нет; назначенных не трогаем. */
function priestWorkplaces(s: GameState): GameState {
  for (const p of s.save.game.realm.provinces.items)
    for (const l of p.men) for (const m of l ? menOf(l) : []) if (manExtraOf(m.caste) === 'priest' && m.workBuilding === undefined) m.workBuilding = 0;
  return s;
}

for (const b of BUILT_RAW) { const build = b.build; b.build = (s: GameState, env?: BuildEnv) => priestWorkplaces(build.call(b, s, env)); } // те же объекты (тесты сверяют вхождение)
export const BUILT_STATES: readonly BuiltState[] = BUILT_RAW;

/** Число людей во всех провинциях игрока (для тестов и описаний). */
export function playerPeople(s: GameState): number {
  return playerProvinces(s).reduce((a, p) => a + p.men.reduce((b, l) => b + menOf(l).length, 0), 0);
}
