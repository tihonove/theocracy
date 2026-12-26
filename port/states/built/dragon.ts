// Состояния каталога этапа 23 — дракон миссии 6 (cDragon, stages/23-mechanics/out/dragon.md): поверх «новой партии»
// (startNewGame ядра) — М6 «брифинг прошёл» (active, initialized, timeIsActive — как после Initialize, formulas.md §2.6 этапа 12),
// провинция 43 у игрока и его люди. Дракона в сохранении нет (ufoList — живое состояние, в .tsg его нет 📖): он появляется
// при входе в 43 (MissionList_Start → cMission_Dragon::Start → команда dragonSpawn) — адрес лаборатории
// `view=dragon&state=built/<id>&modules=combat=original,missions=original&cmd=enterProvince:province=43&t=<тактов>`.
// Модуль `states` — слой sim: знает только ядро; числа — с пометкой «число: …».

import { CASTE_PROPS, manExtraOf, startNewGame, type GameState, type Man, type MagicItem } from '../../src/core/index.ts';
import type { BuiltState } from './index.ts';

const PLAYER = 0; // число: племя игрока Prophecy (✅ .tsg эталона)
const SWORD = 26; // число: каста Swordsman (CASTES)
const SLAVE = 25; // число: каста Slave (CASTES)
const FARM = 258; // число: хэндл Farm1 в 43 (init.dat)
const DRAGON_PROV = 43; // число: провинция М6 (formulas.md §1.1)
const M6 = 6; // число: номер миссии Rise of the Beast
const F = { active: 1, initialized: 2, timeIsActive: 3 } as const; // число: байты Mission.flags (formulas.md §3.2)
const RING = 0x15; // число: cMI_Dragon_Ring — тип предмета 0x15 (cBld_Monsta::vslot51 0x8294120)
const CAVE_FLAG = 2; // число: bld+0xc & 2 — пещера Monsta, здание миссии (init.dat ✅ этап 12)
const OVER = { x: 2624, y: 1610 }; // число: камера ближнего вида — цель первой атаки (3024, 1910) в середине кадра 800×600 (своё, показ)
const SQUAD = 10, CROWD = 30; // число: людей игрока в 43 (своё, показ)
const BEARER_AT = { x: 166, y: 198 }; // число: клетка людей у пещеры — центр клетки карты (55,66) (своё; дошёл за 12 кадров в порте)
const PLACED = 3; // число: cMan +0xfc = 3 «стоит на карте» (structs.md)

/** Человек касты без места (встанет при входе — FUN_081ca040), статы новичка (как `man <каста> 0 <n>` эталона). */
function mkMan(c: number, index: number, items: MagicItem[] = []): Man {
  const p = CASTE_PROPS[c]!, x = manExtraOf(c);
  const m: Man = {
    caste: c, voidPosReason: 0, unk100: 0, patrol: new Array<number>(18).fill(0), index, sphere: p.sphere, // число: 18 байт патруля (types.ts)
    bonus: [0, 0, 0, 0], leadPct: [100, 100, 100, 100], cur: [...p.novice], max: [...p.novice], xp: 0, food: 200, // число: проценты 100; сытость (своё)
    visionBase: p.vision, unk87: 0, magicRes: [0, 0, 0, 0, 0], meleeRes: 0, missileRes: 0, tribe: PLAYER, unk1a0: 0, casteField: c,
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

/** М6 идёт (брифинг прошёл), 43 у игрока, n мечников игрока без места. */
function m6(s0: GameState, n: number): { s: GameState; men: Man[]; idx: () => number } {
  const s = startNewGame(s0), m = s.save.game.missions.missions[M6 - 1];
  m.flags[F.active] = 1; m.flags[F.initialized] = 1; m.flags[F.timeIsActive] = 1;
  const p = s.save.game.realm.provinces.items[DRAGON_PROV];
  p.owner = PLAYER;
  for (const b of p.buildings) b.tribe = PLAYER; // как после взятия 43 ❓ (постройки — игроку: в чужую пещеру человек не входит, а идёт захватывать)
  const idx = nextIndex(s), men = Array.from({ length: n }, () => mkMan(SWORD, idx()));
  p.men[PLAYER].singles.push(...men);
  s.save.game.realm.missions2 = structuredClone(s.save.game.missions);
  return { s, men, idx };
}
const cave = (s: GameState) => s.save.game.realm.provinces.items[DRAGON_PROV].buildings.filter(b => b.unkC & CAVE_FLAG).at(-1)!;

export const DRAGON_STATES: readonly BuiltState[] = [
  {
    id: 'dragon-m6',
    title: 'дракон М6: вход в 43 — дракон появился и атакует',
    description: 'М6 идёт (active, initialized, timeIsActive — после брифинга 📖 formulas §2.6), 43 у игрока, 10 мечников без места. ' +
      'Вход в 43 → Start: дракон в клетке карты (35,35) (пиксель 3360,1040), первый кадр — заход (1 Rnd), цель — самая «плотная» ' +
      'клетка людей; на кадре 20 атаки — огненный шар, на 10-м кадре взрыва гибнут все в радиусе 11 клеток. t≈60 — летит, ' +
      't≈90…120 — атака и взрыв (зависит от места людей).',
    build: s0 => m6(s0, SQUAD).s,
  },
  {
    id: 'dragon-m6-over',
    title: 'дракон М6: камера у цели атаки — наложение дракона, шара и взрыва (замечание 63)',
    description: 'Как dragon-m6, но камера провинции стоит над целью первой атаки (3024, 1910): дракон прилетает в кадр сам. Дракон, ' +
      'огненный шар и взрыв рисуются сложением цветов (PutAnimBitmapAdd, cGD +0x40 ✅ кадр эталона, этап 103) — полупрозрачное ' +
      'сияние, фон под ними виден; чёрного силуэта быть не должно. t≈60…125 — полёт и атака, ≈126…145 — шар, ≈147…168 — взрыв.',
    build(s0) {
      const { s } = m6(s0, SQUAD), p = s.save.game.realm.provinces.items[DRAGON_PROV];
      p.viewX = OVER.x; p.viewY = OVER.y; p.enterView = 0; // число: 0 — ближний вид
      return s;
    },
  },
  {
    id: 'dragon-m6-crowd',
    title: 'дракон М6: толпа (30 мечников) — взрывы уносят многих',
    description: 'Как dragon-m6, но 30 мечников игрока без места (встанут кучей при входе) — дракон заходит раз за разом ' +
      '(задержка 30…160 кадров, 1 Rnd) 📖, каждый взрыв убивает всех живых в радиусе < 11 клеток людей; погибли все — М6 провалена.',
    build: s0 => m6(s0, CROWD).s,
  },
  {
    id: 'dragon-m6-ring',
    title: 'дракон М6: Dragon Ring в пещере — дракон убит, М6 засчитана',
    description: 'Как dragon-m6, плюс мечник игрока №1653 с Dragon Ring (0x15) у пещеры Monsta (здание 777 с флагом 2, клетка ' +
      'людей 166,198). Приказ войти в пещеру — команда адреса `cmd=1@manToBuilding:tribe=0,province=43,building=777,men=1653.` ' +
      '(после первого кадра): вход в пещеру ставит флаг кольца (cBld_Monsta::vslot51 📖) → проверка М6 → дракону dragonDie ' +
      '(клетка пещеры − 1 по x, направление 3) — анимация die 26 кадров; следующая проверка — успех М6, через ' +
      'MISSION_END_SHOW_DELAY — окно e0, 5 предметов. Без приказа он стоит, и дракон его сожжёт.',
    build(s0) {
      const { s, idx } = m6(s0, SQUAD);
      const bearer = mkMan(SWORD, idx(), [{ type: RING, flag: 0, handle: 0 }]);
      bearer.x = BEARER_AT.x; bearer.y = BEARER_AT.y; bearer.voidPosReason = PLACED;
      s.save.game.realm.provinces.items[DRAGON_PROV].men[PLAYER].singles.push(bearer);
      return s;
    },
  },
  {
    id: 'dragon-m6-alone',
    title: 'дракон М6: на карте никого — летает наугад и зависает',
    description: 'М6 идёт, 43 у игрока, единственный человек игрока — раб, работающий внутри фермы 258: на карте людей нет, ' +
      'счётчики клеток пусты → «Not Found Man On Province RANDOM Move» (2 Rnd: сдвиг ⌊18·Rnd + 3⌋), без атаки улетает к точке ' +
      'ухода и висит там навсегда (prev не меняется — так в коде 📖). До этапа 37 здесь был мечник внутри пещеры; но при входе ' +
      'оригинал выселяет из построек всех (FUN_081ca040; ✅ эталон m6-ring — человек из .tsg в пещере оказывается у неё), ' +
      'возвращая внутрь только работников (Building_CanTakeWorker ❓ — порт держит работника, где был), — с этапа 37 так и порт.',
    build(s0) {
      const { s, idx } = m6(s0, 0);
      const p = s.save.game.realm.provinces.items[DRAGON_PROV], farm = p.buildings.find(b => b.index === FARM)!;
      const m = mkMan(SLAVE, idx());
      m.building = farm.index; m.workBuilding = farm.index; farm.workers.push(m.index); farm.menInside++; farm.assignedMen[SLAVE]++;
      p.men[PLAYER].singles.push(m);
      return s;
    },
  },
];
