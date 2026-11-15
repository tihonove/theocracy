// Состояния каталога этапа 12, кусок Г (окна миссий): поверх «миссии: первые сутки партии» (states/built/missions.ts, В2) —
// правкой полей обработчика миссий (раскладка formulas.md §3.2) и владельцев провинций. Каждое — «канун» окна: следующие сутки
// (модуль missions=original) или вход в провинцию открывают окно; остальные модули могут быть заглушками (сутки идут и так).
// Смотреть: страница игры (/play.html — загрузкой нет; лаборатория: вид mission-info с журналом сессии, mission-list).
// Модуль `states` — слой sim: знает только ядро; числа — из кода/записей с пометкой «число: …».

import type { GameState, Mission } from '../../src/core/index.ts';
import type { BuiltState } from './index.ts';
import { MISSION_STATES } from './missions.ts';

const PLAYER = 0, NEUTRAL = 7, SPAIN = 6; // число: племена — игрок Prophecy, нейтралы, испанцы
const HOME = 25, SCROLL = 28; // число: провинция 25 (Halls of Freedom), провинция миссии 3
const F = { complete: 0, active: 1, initialized: 2, timeIsActive: 3, firstTime: 4 } as const; // число: байты Mission.flags (§3.2)
const TF = { missionNo: 0, fired: 1, armed: 2 } as const; // число: байты MissionTimer.flags (§3.2)
const DRAGON0 = 0, DRAGON_MISSION = 6; // число: таймер Dragon0, его missionNo (§2.T)

const day1 = (s: GameState): GameState => MISSION_STATES.find(x => x.id === 'missions-day1')!.build(s);
const mission = (s: GameState, n: number): Mission => s.save.game.missions.missions[n - 1];
const sync = (s: GameState): GameState => { s.save.game.realm.missions2 = structuredClone(s.save.game.missions); return s; };
/** Миссия n: срок — следующие сутки (как dueTomorrow в missions.ts: дата = день Realm, timeIsActive 1). */
const dueTomorrow = (s: GameState, n: number) => { const m = mission(s, n); m.day = s.save.game.realm.day; m.flags[F.timeIsActive] = 1; };

export const MISSION_WINDOW_STATES: readonly BuiltState[] = [
  {
    id: 'mw-m1-eve',
    title: 'окна миссий: накануне брифинга М1',
    description: 'К первым суткам: срок М1 (Mystery of Nine Hills) — завтра (дата = день Realm). Сутки → Initialize М1: окно ' +
      'mission01_info (n1 + lib ✅ кадр m1-walk/brief-519883), время стоит до Ok.',
    build(s0) { const s = day1(s0); dueTomorrow(s, 1); return sync(s); }, // число: М1
  },
  {
    id: 'mw-m3-activate-eve',
    title: 'окна миссий: накануне окна активации М3',
    description: 'К первым суткам: 28 у игрока (как `owner 0` С2), М3 без срока. Сутки → срок М3 = +MISSION_003_MONTHLEFT и сразу ' +
      'окно mission03_info (h1 + scb ✅ кадр m3-scroll/brief-518059).',
    build(s0) { const s = day1(s0); s.save.game.realm.provinces.items[SCROLL].owner = PLAYER; return sync(s); },
  },
  {
    id: 'mw-m9-eve',
    title: 'окна миссий: накануне брифинга М9',
    description: 'К первым суткам: срок М9 (Defend the province) — завтра. Сутки → окно mission09_text_i0 (n1 + ji ✅ кадр ' +
      'm11-m9/brief-518075), в провинцию не переводит ✅ С3; дата М10 = +10 лет.',
    build(s0) { const s = day1(s0); dueTomorrow(s, 9); return sync(s); }, // число: М9
  },
  {
    id: 'mw-dragon0-eve',
    title: 'окна миссий: накануне Dragon0 (текст о Змее)',
    description: 'К первым суткам: таймер Dragon0 взведён на завтра (missionNo 6). Сутки → Fire: окно mission06_info (n1 + di 📖, ' +
      'кадра эталона нет).',
    build(s0) {
      const s = day1(s0), t = s.save.game.missions.timers[DRAGON0];
      t.day = s.save.game.realm.day; t.flags[TF.missionNo] = DRAGON_MISSION; t.flags[TF.fired] = 0; t.flags[TF.armed] = 1;
      return sync(s);
    },
  },
  {
    id: 'mw-m3-fail-enter',
    title: 'окна миссий: М3 идёт, в 28 нет людей игрока (итог «провал»)',
    description: 'К первым суткам: 28 у игрока без его людей, М3 active/initialized (как после брифинга). Вход в 28 → Check: нет ' +
      'живых игрока → complete 2, через MISSION_END_SHOW_DELAY + 1 кадров (26 ✅ Б2) — окно итога mission03_text_f0 (t1 + sl2b ✅ ' +
      'кадр m3-scroll/outcome-0).',
    build(s0) {
      const s = day1(s0);
      s.save.game.realm.provinces.items[SCROLL].owner = PLAYER;
      const m = mission(s, 3); m.flags[F.active] = 1; m.flags[F.initialized] = 1; m.flags[F.timeIsActive] = 1; m.day = s.save.game.realm.day; // число: М3
      return sync(s);
    },
  },
  {
    id: 'mw-defeat-aztec',
    title: 'окна миссий: GAME OVER (AZTEC) в первом кадре',
    description: 'К первым суткам: единственная провинция игрока 25 отдана нейтралам (7), отрядов у игрока нет, испанских провинций ' +
      'нет → первый кадр Realm: Realm_CheckGameEnd → код 1, окно gameover_2 (gameover_3 + 3b ✅ кадр defeat-aztec/end2-518069).',
    build(s0) { const s = day1(s0); s.save.game.realm.provinces.items[HOME].owner = NEUTRAL; return sync(s); },
  },
  {
    id: 'mw-defeat-spain',
    title: 'окна миссий: GAME OVER (SPAIN) в первом кадре',
    description: 'Как С16 defeat-spain ✅: провинция 25 — испанцам (6), у игрока 0 провинций и 0 отрядов → первый кадр Realm: код 0, ' +
      'окно gameover_1 (gameover_2 + 2b ✅ кадр defeat-spain/end2-518059); Ok → главное меню ✅.',
    build(s0) { const s = day1(s0); s.save.game.realm.provinces.items[HOME].owner = SPAIN; return sync(s); },
  },
];
