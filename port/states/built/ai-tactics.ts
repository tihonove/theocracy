// Состояния каталога этапа 17 (бой против боевого ИИ cBattleAI в провинции), собранные кодом поверх «новой партии»
// (startNewGame ядра). Люди ИИ в состоянии — «сырые»: армия числом (empireAI[1].provinces[31].army — люди появятся при входе
// игрока: SpawnArmy/PlaceWorkers этапа 11) или люди без места в точке входа провинции игрока; Init боевого ИИ (Comm1, отряды,
// строй, уход рабочих в убежище) отрабатывает при открытии — команда адреса `cmd=enterProvince:province=…` вида `combat`
// с модулями `combat=original,ai=original` (экономика, магия, Realm, миссии — заглушки). Записи эталона — battle/B1–B3,
// surrender/C1, patrol/P1 (stages/17-ai-tactics/out/scenarios.md). Модуль `states` — слой sim: знает только ядро.

import { CASTE_PROPS, CASTES, homeProvince, manExtraOf, menOf, recalcStats, startNewGame, type GameState, type Man, type ManList, type Params, type Province } from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';

const caste = (n: string): number => CASTES.indexOf(n);
const AXO = 1; // число: Axocopan (TribeName_1)
const AXO_PROV = 31; // число: провинция 31 — Axocopan, соседка 25 (записи battle/B1–B3)
const ENTRY_31 = 2; // число: точка входа 31, где ждал отряд игрока (e0-attack-31/after.tsg: enterPositions[2] (244, 90))
const ENTRY_25 = 2; // число: точка входа 25 (250, 408) — сюда приходит отряд ИИ
const WAR = 1; // число: relation «война» (cTribe::RelationName 0x815a600)
const NO_POS = 0xffff; // число: x = y = 0xffff — человека нет на карте (ArmyToMen, точки входа)
const ALIVE = 0x10000; // число: tribeMask бит 16 «жив» (Man_RecalcStats)
const PCT = 100; // число: качество 100 %, если у племени нет записи ❓
const PATROL_FLAG = 0, PATROL_IDX = 1, PATROL_PTS = 2; // число: Man.patrol: [0] флаг, [1] индекс, [2…] точки i32 LE

const maxIndex = (s: GameState): number => {
  const g = s.save.game;
  const ent = g.realm.provinces.items.flatMap(p => p.enterPositions.flatMap(e => menOf(e.men)));
  const all = [...g.realm.provinces.items.flatMap(p => p.men.flatMap(menOf)), ...g.realm.realmUnits.items.flatMap(u => menOf(u.men)), ...ent];
  return all.reduce((a, m) => Math.max(a, m.index), 0);
};

/** Человек касты `name` племени `tribe` без места (как из ArmyToMen / в точке входа): копия раба провинции 25, поля класса по
 *  cMan::cMan (manExtraOf), характеристики — Man_RecalcStats новичка с качеством племени ❓ (сытость, направление — раба). */
function rawMan(s: GameState, P: Params, name: string, tribe: number): Man {
  const c = caste(name), props = CASTE_PROPS[c]!;
  const proto = homeProvince(s.save).men[0].singles.find(m => m.caste === caste('Slave'))!;
  const m: Man = { ...structuredClone(proto), caste: c, casteField: c, index: maxIndex(s) + 1, tribe, x: NO_POS, y: NO_POS, doing: 0, building: 0,
    voidPosReason: 0, unk100: 0, sphere: props.sphere, visionBase: props.vision, magicRes: proto.magicRes.map(() => props.resist),
    cur: [1, 1, 1, 1], max: [1, 1, 1, 1], xp: 0, unkB1: 0, unk1a0: ((1 << tribe) | ALIVE) >>> 0, items: [] };
  delete m.workBuilding; delete m.isHighPriest; delete m.formationLeading; delete m.heroId;
  switch (manExtraOf(c)) {
    case 'worker': m.workBuilding = 0; break;
    case 'priest': m.isHighPriest = 0; break;
    case 'leader': m.formationLeading = 1; break;
    case 'hero': m.formationLeading = 1; break;
  }
  recalcStats(m, s.save.game.tribes[tribe]?.unkRect ?? [PCT, PCT, PCT, PCT], P);
  return m;
}
type Roster = readonly (readonly [string, number])[]; // каста, сколько
function addMen(s: GameState, P: Params, l: ManList, tribe: number, roster: Roster): Man[] {
  const out: Man[] = [];
  for (const [n, k] of roster) for (let i = 0; i < k; i++) { const m = rawMan(s, P, n, tribe); l.singles.push(m); out.push(m); }
  return out;
}

function begin(start: GameState, env: BuildEnv | undefined): { s: GameState; P: Params } {
  if (!env) throw new Error('состояние этапа 17: нужен BuildEnv (параметры selap; каталог лаборатории даёт его сам)');
  const s = startNewGame(start);
  const t = s.save.game.tribes;
  t[0].relation[AXO] = WAR; t[AXO].relation[0] = WAR; // война игрока с Axocopan (как e0-attack-31)
  return { s, P: env.params };
}
// отряд игрока — как в записях battle/B1–B3 по числу (24 бойца); состав свой: мечники и копейщики, без лучников
const PLAYER24: Roster = [['Swordsman', 16], ['Spearman', 8]]; // число: 24 бойца (battle/B1–B3), состав свой

/** Отряд игрока в точке входа 31, у Axocopan в 31 армия `army` (люди — при входе: SpawnArmy по весам tribe1.dsc). */
function atAxocopan(start: GameState, env: BuildEnv | undefined, army: number, player: Roster = PLAYER24): GameState {
  const { s, P } = begin(start, env);
  const p = s.save.game.realm.provinces.items[AXO_PROV];
  addMen(s, P, p.enterPositions[ENTRY_31].men, 0, player);
  s.save.game.empireAI[AXO]!.provinces[AXO_PROV].army = army;
  return s;
}
/** Своя провинция 25: отряд Axocopan (без места) в точке входа — нападающий (cBattleAIInit: defender 0, вход — клетка точки). */
function raid(s: GameState, P: Params, roster: Roster): Province {
  const p = homeProvince(s.save);
  addMen(s, P, p.enterPositions[ENTRY_25].men, AXO, roster);
  return p;
}
function writeI32(b: number[], o: number, v: number): void { for (let k = 0; k < 4; k++) b[o + k] = (v >>> (8 * k)) & 0xff; } // число: 4 байта LE

export const AI_TACTICS_STATES: readonly BuiltState[] = [
  {
    id: 'ai-small',
    title: 'бой с ИИ: армия 20 против отряда 24',
    description: 'Новая партия, война с Axocopan; 24 бойца игрока (16 мечников, 8 копейщиков) ждут в точке входа провинции 31, армия ' +
      'Axocopan в 31 — 20 (как запись battle/B1). Вход (cmd enterProvince:province=31): SpawnArmy — 20 человек по весам, Init боевого ' +
      'ИИ — 2 команды, в каждой повышение в Comm1, строй; люди игрока — у точки входа; ИИ (seek&destroy) идёт к ним.',
    build: (s, env) => atAxocopan(s, env, 20), // число: армия (B1)
  },
  {
    id: 'ai-medium',
    title: 'бой с ИИ: армия 60',
    description: 'То же, армия Axocopan 60 (запись battle/B2): 60 бойцов и 4 рабочих (PlaceWorkers), 2 команды Comm1; рабочие уходят в ' +
      'убежище (Asylums — первое здание племени, которое их пускает).',
    build: (s, env) => atAxocopan(s, env, 60), // число: армия (B2)
  },
  {
    id: 'ai-full',
    title: 'бой с ИИ: полная армия 158 (жрецы, шпион, рабочие в пирамиду)',
    description: 'Армия Axocopan 158 (как в сохранении e0-attack-31, запись battle/B3, enter-31 этапа 11): ~156 бойцов по весам, 2 жреца, ' +
      'шпион, 20 рабочих и рабов. Init: 3 команды Comm1, «прочие» (жрецы, шпион) — в случайные команды, все не-бойцы — в Star Pyramid ' +
      '(✅ 20 из 20 у эталона); жрецы колдуют (состояние 11 автомата).',
    build: (s, env) => atAxocopan(s, env, 158), // число: армия (B3)
  },
  {
    id: 'ai-raid',
    title: 'бой с ИИ: отряд Axocopan пришёл в провинцию игрока',
    description: 'Своя провинция 25 (люди новой партии на местах), в точке входа (250, 408) — 12 мечников и 8 копейщиков Axocopan ' +
      'без места. Вход (cmd enterProvince:province=25): SetupBattleAI по точке входа — нападающий (defender 0), люди точки — ' +
      'в провинцию у точки, Init — команды и Comm1, группы идут на кластеры людей игрока.',
    build(start, env) {
      const { s, P } = begin(start, env);
      raid(s, P, [['Swordsman', 12], ['Spearman', 8]]); // число: отряд ИИ (свой состав)
      return s;
    },
  },
  {
    id: 'ai-surrender',
    title: 'бой с ИИ: враг сдаётся (один мечник Axocopan против провинции игрока)',
    description: 'Своя провинция 25 (бойцы новой партии на местах), в точке входа — один мечник Axocopan. В первом кадре с врагами — ' +
      'проверка капитуляции (счётчик 1 после загрузки): R ≥ 10 — «Enemy surrenders.», сдавшийся — раб игрока (как запись ' +
      'surrender/C1, scenarios.md). (Армия числом 1 в 31 не годится: SpawnArmy может дать героя запаса — «особый», порог 20.)',
    build(start, env) {
      const { s, P } = begin(start, env);
      raid(s, P, [['Swordsman', 1]]); // число: один мечник
      return s;
    },
  },
  {
    id: 'ai-patrol',
    title: 'бой с ИИ: патрульный игрока и отряд Axocopan',
    description: 'Провинция 25: свой мечник патрулирует между (118, 240) и (125, 234) (patrol, как запись patrol/P1), в точке входа — ' +
      '10 мечников Axocopan. При входе — ветка патруля Man_PlaceOnMap (K34: ST 80 %); ИИ идёт на людей игрока, патрульный на ходу ' +
      'замечает врага — BloodThirst в mode 8 (как P3).',
    build(start, env) {
      const { s, P } = begin(start, env);
      const p = raid(s, P, [['Swordsman', 10]]); // число: отряд ИИ
      const m = rawMan(s, P, 'Swordsman', 0);
      m.x = 118; m.y = 240; m.voidPosReason = 3; // число: клетка мечника P1; 3 — стоит на карте
      m.patrol[PATROL_FLAG] = 1; m.patrol[PATROL_IDX] = 0;
      for (const [k, v] of [118, 240, 125, 234].entries()) writeI32(m.patrol, PATROL_PTS + 4 * k, v); // число: точки P1 (mm)
      p.men[0].singles.push(m);
      return s;
    },
  },
];
