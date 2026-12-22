// Состояния каталога этапа 12 (миссии Prophecy, испанцы, конец партии): поверх «новой партии» (startNewGame ядра) — правкой
// полей обработчика миссий (save.game.missions — раскладка formulas.md §3.2: флаги миссии [complete, active, initialized,
// timeIsActive, firstTime], таймера [missionNo, fired, armed], extra испанского таймера — осталось высадок u32), владельцев
// провинций и людей. Значения обработчика — из записей эталона (stages/12-missions/out/records, ✅) или по коду (📖).
// Почти все — «канун»: событие миссии случится на следующих сутках (модуль missions=original) или при входе в провинцию.
// Модуль `states` — слой sim: знает только ядро; числа — из кода/записей с пометкой «число: …» или свои (показ).
// Смотреть: таблицы обработчика (вид `missions`, кусок Г), `realm`, `province` после входа.

import { CASTE_PROPS, manExtraOf, startNewGame, type GameState, type Man, type MagicItem, type Mission } from '../../src/core/index.ts';
import type { BuiltState } from './index.ts';

const PLAYER = 0; // число: племя игрока Prophecy (✅ .tsg эталона)
const NEUTRAL = 7, SPAIN = 6; // число: племена — нейтралы, испанцы
const SWORD = 26; // число: каста Swordsman (CASTES)
const SQUAD = 10; // число: людей игрока в провинции миссии (как «10 мечников» С2 m3-scroll — подмостки эталона)
const DAY1 = 518059; // число: день Realm после первых суток новой партии (1419/07/05 ✅ start.json)
const HANDLER_DAY1 = 518058; // число: сутки обработчика после первых суток (1419/07/04 ✅ start.json)
const M1_DAY = 519883; // число: срок М1 = 1419/07/04 + 5 лет (1424/07/04 ✅ start.json)
const SPAIN0_DAY = 554502, SPAIN1_DAY = 554547; // число: Spain0/Spain1 — 1519/04/08, 1519/06/13 ✅ start.json
const LANDINGS = 3; // число: SPAIN_UNITS_BY_PROV — высадок у таймера (init.dat ✅)
const F = { complete: 0, active: 1, initialized: 2, timeIsActive: 3, firstTime: 4 } as const; // число: байты Mission.flags (§3.2)
const TF = { missionNo: 0, fired: 1, armed: 2 } as const; // число: байты MissionTimer.flags (§3.2)
const T = { dragon0: 0, dragon1: 1, spain0: 2, spain1: 3 } as const; // число: номера таймеров
const NO_MISSION = 0xff; // число: missionNo «нет миссии»
const BYTE = 8, U8 = 0xff; // число: байты u32 LE
const PROV = { m1: 19, m3: 28, m5: 23, m8: 11, m10: 38, m11: 2, dragon: 43, home: 25 } as const; // число: провинции миссий (§1.1)
const EXTRA_PROVS = [24, 30, 41, 9] as const; // число: провинции «owner 0» сценария С3 m11-m9 (у игрока 5 ✅)
const PIECES = [24, 25]; // число: cMI_RingPiece1 / cMI_RingPiece2 (тип предмета, cMI_* ctor +8)
const TARGET_FLAG = 2; // число: bld+0xc & 2 — здание миссии
const PRE6 = { day: 554727, handler: 554726, s0: 554772, s1: 554727, landed: 5 }; // число: накануне 6-й высадки ✅ spain-win.json (строка spainEntered 5)

const mission = (s: GameState, n: number): Mission => s.save.game.missions.missions[n - 1];
const sync = (s: GameState): GameState => { s.save.game.realm.missions2 = structuredClone(s.save.game.missions); return s; };
const u32 = (v: number): number[] => [v & U8, (v >>> BYTE) & U8, (v >>> (2 * BYTE)) & U8, (v >>> (3 * BYTE)) & U8]; // число: байты u32 LE

/** Новая партия после первых суток обработчика (✅ start.json: М1 срок +5 лет, М5/М8 active+initialized, испанские даты). */
function afterDay1(s0: GameState): GameState {
  const s = startNewGame(s0), h = s.save.game.missions;
  s.save.game.realm.day = DAY1;
  h.day = HANDLER_DAY1;
  const m1 = mission(s, 1); m1.day = M1_DAY; m1.flags[F.timeIsActive] = 1; // число: М1
  for (const n of [5, 8]) { mission(s, n).flags[F.active] = 1; mission(s, n).flags[F.initialized] = 1; } // число: М5, М8
  for (const [k, d] of [[T.spain0, SPAIN0_DAY], [T.spain1, SPAIN1_DAY]] as const) {
    const t = h.timers[k];
    t.day = d; t.flags[TF.missionNo] = NO_MISSION; t.flags[TF.fired] = 0; t.flags[TF.armed] = 1; t.extra = u32(LANDINGS);
  }
  return s;
}

/** «Консольный» человек касты (как `man <каста> 0 <n>` эталона): статы новичка, без места (встанет при входе). */
function mkMan(c: number, tribe: number, index: number, items: MagicItem[] = []): Man {
  const p = CASTE_PROPS[c]!;
  const x = manExtraOf(c);
  const m: Man = {
    caste: c, voidPosReason: 0, unk100: 0, patrol: new Array<number>(18).fill(0), index, sphere: p.sphere, // число: 18 байт патруля (types.ts)
    bonus: [0, 0, 0, 0], leadPct: [100, 100, 100, 100], cur: [...p.novice], max: [...p.novice], xp: 0, food: 200, // число: проценты 100; сытость (своё)
    visionBase: p.vision, unk87: 0, magicRes: [0, 0, 0, 0, 0], meleeRes: 0, missileRes: 0, tribe, unk1a0: 0, casteField: c,
    unkB1: 0, dir: 0, doing: 0, cargo: [0, 0, 0, 0, 0, 0, 0], items, unkDa: 0, unkDc: 0, poisoned: 0, poisonImmune: 0, building: 0,
    x: 0xffff, y: 0xffff, unkF8: 0, unkFa: 0, unk1bc: 0, unk1bd: 0, unk1be: [0, 0, 0, 0, 0, 0, 0, 0], unk28: 0, unk1fe: [255, 255, 255, 255, 255, 255, 255, 255], // число: «без места» 0xffff
    grids: null,
  };
  if (x === 'worker') m.workBuilding = 0;
  if (x === 'priest') m.isHighPriest = 0;
  if (x === 'leader' || x === 'hero') m.formationLeading = 0;
  return m;
}
function nextIndex(s: GameState): () => number {
  let k = 0;
  for (const p of s.save.game.realm.provinces.items) for (const l of p.men) {
    for (const g of l.groups) { k = Math.max(k, g.leader.index); for (const m of g.members) k = Math.max(k, m.index); }
    for (const m of l.singles) k = Math.max(k, m.index);
  }
  return () => ++k;
}
/** Отряд игрока в провинции (SQUAD мечников без места). */
function squad(s: GameState, prov: number, n = SQUAD): Man[] {
  const idx = nextIndex(s), men = Array.from({ length: n }, () => mkMan(SWORD, PLAYER, idx()));
  s.save.game.realm.provinces.items[prov].men[PLAYER].singles.push(...men);
  return men;
}
const own = (s: GameState, prov: number) => { s.save.game.realm.provinces.items[prov].owner = PLAYER; };
/** Миссия n: срок завтра (timeIsActive 1, дата = день Realm), как после условия запуска §1.6. */
const dueTomorrow = (s: GameState, n: number) => { const m = mission(s, n); m.day = s.save.game.realm.day; m.flags[F.timeIsActive] = 1; };

export const MISSION_STATES: readonly BuiltState[] = [
  {
    id: 'missions-day1',
    title: 'миссии: первые сутки партии',
    description: 'Обработчик миссий после первого суточного шага новой партии ✅ (start.json): М1 срок 1424/07/04 (+5 лет), ' +
      'М5 и М8 active/initialized, Spain0 1519/04/08 и Spain1 1519/06/13 взведены (3 высадки). Дата Realm 1419/07/05.',
    build: s => sync(afterDay1(s)),
  },
  {
    id: 'm1-enter',
    title: 'М1: отряд игрока в 19 (вход раньше срока)',
    description: 'К первым суткам: в провинции 19 (владелец 7) — 10 мечников игрока без места. Вход в 19 — Start М1 раньше срока ' +
      '(окно s1, initialized 0 ✅ С12), 5 зданий-целей Lamal (флаг 2 ✅ init.dat); захват всех — успех, 19 игроку, Llama Lair.',
    build(s0) { const s = afterDay1(s0); squad(s, PROV.m1); return sync(s); },
  },
  {
    id: 'm3-eve',
    title: 'М3: накануне брифинга (28 у игрока)',
    description: 'К первым суткам: 28 у игрока (как `owner 0` С2) с 10 мечниками; М3 срок — завтра (timeIsActive 1). Сутки → ' +
      'брифинг, misi003 (38 человек племени 5 ✅ С2), автовход в 28, вор в путь[0].',
    build(s0) { const s = afterDay1(s0); own(s, PROV.m3); squad(s, PROV.m3); dueTomorrow(s, 3); return sync(s); }, // число: М3
  },
  {
    id: 'm4-eve',
    title: 'М4: накануне нападения на 28',
    description: 'М3 провалена (complete 2, finished — после загрузки 1); М4 срок — завтра. 28 у игрока с 10 мечниками. Сутки → ' +
      'отряд 186 человек племени 5 (misi004) у точки входа (1 Rnd), автовход.',
    build(s0) {
      const s = afterDay1(s0); own(s, PROV.m3); squad(s, PROV.m3);
      const m3 = mission(s, 3); m3.flags[F.complete] = 2; m3.flags[F.initialized] = 1; m3.flags[F.timeIsActive] = 1; m3.flags[F.firstTime] = 0; // число: М3 провал
      dueTomorrow(s, 4); // число: М4
      return sync(s);
    },
  },
  {
    id: 'm5-enter',
    title: 'М5: отряд игрока в 23 (Sons of Blood)',
    description: 'К первым суткам: в 23 (владелец 7: вампиры, король — BigVampire с man+0x28 = 3 ✅) — 10 мечников игрока. Вход → ' +
      'окно s0, misi005 (20 своих), цели: король и пирамида Vampire (флаг 2).',
    build(s0) { const s = afterDay1(s0); squad(s, PROV.m5); return sync(s); },
  },
  {
    id: 'm8-rings',
    title: 'М8: половинки кольца у входа в дом колец',
    description: 'К первым суткам: в 11 — 10 мечников игрока, у одного обе половины кольца (cMI_RingPiece1/2) и он внутри дома ' +
      'колец Ring (флаг 2; Man.building = номер здания ❓ подмостки). Вход → первый Check: кольца соединяются (cMI_RingTogether), успех.',
    build(s0) {
      const s = afterDay1(s0), p = s.save.game.realm.provinces.items[PROV.m8];
      const men = squad(s, PROV.m8);
      const house = p.buildings.filter(b => b.unkC & TARGET_FLAG).pop();
      men[0].items = PIECES.map(type => ({ type, flag: 0, handle: 0 }));
      if (house) men[0].building = house.index;
      return sync(s);
    },
  },
  {
    id: 'm10-eve',
    title: 'М10: накануне нападения на 38',
    description: '38 у игрока с 10 мечниками; М9 выполнена (complete 1); М10 срок — завтра. Сутки → misi010 (племя 4: 2 группы, ' +
      '~200 человек) и автовход в 38; без людей игрока — сразу провал и 38 Iztahuacan.',
    build(s0) {
      const s = afterDay1(s0); own(s, PROV.m10); squad(s, PROV.m10);
      const m9 = mission(s, 9); m9.flags[F.complete] = 1; m9.flags[F.initialized] = 1; m9.flags[F.timeIsActive] = 1; m9.flags[F.firstTime] = 0; // число: М9 успех
      dueTomorrow(s, 10); // число: М10
      return sync(s);
    },
  },
  {
    id: 'm11-eve',
    title: 'М11: накануне брифинга (5 провинций)',
    description: 'У игрока 5 провинций (25 и 24, 30, 41, 9 — как С3 m11-m9 ✅); М11 срок — завтра; в 2 — 10 мечников игрока. Вход в 2 ' +
      'после брифинга → подкрепление misi011 (14 своих) и герой Skalaki (Snake Bow), отмеченные жрецы, стена.',
    build(s0) {
      const s = afterDay1(s0);
      for (const p of EXTRA_PROVS) own(s, p);
      squad(s, PROV.m11);
      dueTomorrow(s, 11); // число: М11
      return sync(s);
    },
  },
  {
    id: 'dragon1-eve',
    title: 'Dragon1: накануне гибели провинции 43',
    description: '43 у игрока (10 мечников), М6 срок назначен, Dragon1 взведён на завтра, Dragon0 погашен (fired 1, armed 1 ✅ С4). ' +
      'Сутки → здания 43 без флага 2 — в руины, все люди гибнут, 43 — нейтралам (7).',
    build(s0) {
      const s = afterDay1(s0), h = s.save.game.missions; own(s, PROV.dragon); squad(s, PROV.dragon);
      const d1 = h.timers[T.dragon1]; d1.day = s.save.game.realm.day; d1.flags[TF.missionNo] = 6; d1.flags[TF.fired] = 0; d1.flags[TF.armed] = 1; // число: missionNo 6
      const d0 = h.timers[T.dragon0]; d0.flags[TF.fired] = 1; d0.flags[TF.armed] = 1;
      const m6 = mission(s, 6); m6.flags[F.timeIsActive] = 1; m6.day = s.save.game.realm.day + 30; // число: М6 на 1 мес. 10 сут. позже (месяц — 20 суток ✅ calendar)
      return sync(s);
    },
  },
  {
    id: 'spain-first-eve',
    title: 'испанцы: накануне первой высадки',
    description: 'К первым суткам: дата Realm 1519/04/08 (день Spain0 ✅ spain-win), обработчик — сутки раньше. Сутки → первая ' +
      'высадка (окно брифинга испанцев, отряд 80 в 15/25/32/5 — 1 Rnd).',
    build(s0) {
      const s = afterDay1(s0);
      s.save.game.realm.day = SPAIN0_DAY; s.save.game.missions.day = SPAIN0_DAY - 1;
      return sync(s);
    },
  },
  {
    id: 'spain-6th-eve',
    title: 'испанцы: накануне 6-й высадки (победа)',
    description: 'Как строка записи spain-win перед 6-й высадкой ✅: 5 высадок (realm+0x838 = 5), Spain0 1519/17/18 (0 осталось), ' +
      'Spain1 1519/15/13 (1 осталась), испанских провинций нет. Сутки → 6-я высадка, YOU WIN (realm+0x838 = 2·SPAIN_UNITS_BY_PROV).',
    build(s0) {
      const s = afterDay1(s0), h = s.save.game.missions;
      s.save.game.realm.day = PRE6.day; h.day = PRE6.handler; s.save.game.realm.unk838 = PRE6.landed;
      for (const p of s.save.game.realm.provinces.items) if (p.owner === SPAIN) p.owner = NEUTRAL;
      h.timers[T.spain0].day = PRE6.s0; h.timers[T.spain0].extra = u32(0);
      h.timers[T.spain1].day = PRE6.s1; h.timers[T.spain1].extra = u32(1);
      return sync(s);
    },
  },
  {
    id: 'defeat-eve',
    title: 'поражение: последняя провинция без людей',
    description: 'Как С10 defeat-aztec ✅: в провинции 25 (единственной у игрока) нет людей (killtribe 0). Через 10 суток Realm отдаёт ' +
      'пустую провинцию нейтралам → у игрока 0 провинций и 0 отрядов → GAME OVER (AZTEC), окно gameover_2 (1419/07/15 у эталона).',
    build(s0) {
      const s = afterDay1(s0), p = s.save.game.realm.provinces.items[PROV.home], l = p.men[PLAYER];
      l.groups = []; l.singles = [];
      for (const b of p.buildings) { b.workers = []; b.menInside = 0; b.assignedMen = b.assignedMen.map(() => 0); } // как no-people
      return sync(s);
    },
  },
];
