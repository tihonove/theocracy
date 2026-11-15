// Состояния каталога этапа 11 (ИИ державы): поверх «новой партии», ход ИИ — прогоном ядра с настоящими модулями
// (env.ai: economy, realm, ai = original; env.world — tribe%d.dsc), так что армии, походы, бой числом, армия ↔ люди сделали
// правила порта. Правкой полей (с пометкой ❓ показ) — то, что иначе ждать долго или случайно: армии на потолке, излишек,
// таймеры, отношения, провинция испанцев. Многие состояния — «канун»: решение ИИ случится на следующих сутках, его видно в
// журнале вида `ai` лаборатории после шага «сутки».
// Модуль `states` — слой sim: знает только ядро; команды ИИ (aiSendUnit) — типы ядра (слияние CommandMap модулем ИИ).
// Смотреть: вид `ai` (карта Realm с армиями и таблицы: армии ИИ, журнал решений), `realm-units`, `table`, `province`.

import { createRunner, startNewGame, STUBS, type Command, type GameEvent, type GameState } from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';

const US_PER_MS = 1000; // число: мкс в мс
const INIT_DAYS = 4; // число: шаги автомата 0…3 — по суткам (save00.tsg эталона: state = 4 у всех ✅ notes-A.md)
const AXO = 1, YAXUNA = 2, HUA = 3, SPAIN = 6; // число: державы 1 Axocopan, 2 Yaxuna («война всем»), 3 Huatepec, 6 испанцы (TribeName_N, ai.md §2)
const HOME = 25; // число: провинция игрока (Halls of Freedom)
const AXO_NB = 31; // число: провинция 31 — Axocopan, соседка 25 (дорога 43)
const AXO_NB2 = 32; // число: провинция 32 — Axocopan, соседка 25
const AXO_W = 39, NEUTRAL_41 = 41; // число: 39 — Axocopan, 41 — нейтралы (соседи по дороге; не миссионные)
const REL = { war: 1, neutral: 3 } as const; // число: значения relation (cTribe::RelationName 0x815a600)
const STEP = { grow: 1, diplomacy: 3, scouts: 4 } as const; // число: шаги автомата (EmpireAI_Process)
const N = { army: 60, raid: 100, extra: 100 }; // число: свои размеры показа (армия похода, излишек)
const LIMIT = 400; // число: предел суток ожидания решения (показ)
const OLD = 5 * 365; // число: 5 лет назад — «смена отношений > 4 лет» (CalculateDiplomacy)

function needAi(env?: BuildEnv): Required<Pick<BuildEnv, 'params' | 'ai' | 'world'>> {
  if (!env?.ai || !env.world) throw new Error('состояние ИИ собирается ходом ИИ: нужен BuildEnv.ai и BuildEnv.world (src/lab/build-env.ts)');
  return env as Required<BuildEnv>;
}

/** Прогон по суткам с настоящим ИИ (как игрок в Realm: пуск, команды, сутки, пауза). `until` — после суток: стоп, если
 *  событие нашлось (eve — вернуть состояние ДО этих суток: решение будет на следующих). Не нашлось за LIMIT — ошибка. */
function play(s: GameState, env: BuildEnv | undefined, cmds: Command[], days: number,
  until?: { hit: (e: GameEvent[]) => boolean; eve?: boolean }): GameState {
  const e = needAi(env);
  let cur = s;
  const r = () => createRunner(cur, e.ai, e.params, undefined, e.world);
  let run = r();
  run.send({ type: 'resume' });
  for (const c of cmds) run.send(c);
  run.stepBy(0);
  const n = until ? LIMIT : days;
  let found = !until;
  for (let i = 0; i < n; i++) {
    const before = until?.eve ? structuredClone(cur) : null;
    const ev = run.stepBy(cur.save.game.realm.msPerDay * US_PER_MS);
    if (until?.hit(ev)) {
      found = true;
      if (before) { cur = before; run = r(); }
      break;
    }
  }
  if (!found) throw new Error(`состояние ИИ: решения нет за ${LIMIT} суток`);
  run.send({ type: 'pause' });
  run.stepBy(0);
  return cur;
}
const has = (type: string, f: (e: GameEvent & Record<string, unknown>) => boolean = () => true) =>
  (ev: GameEvent[]) => ev.some(e => e.type === type && f(e as GameEvent & Record<string, unknown>));
const relate = (s: GameState, a: number, b: number, r: number) => { s.save.game.tribes[a].relation[b] = r; s.save.game.tribes[b].relation[a] = r; };

/** Старт партии + 4 суток ИИ (шаги 0…3). */
const aiStart = (s0: GameState, env?: BuildEnv) => play(startNewGame(s0), env, [], INIT_DAYS);
/** Армии всех провинций ИИ = capitalArmy (≥ потолка: потолок ≤ capitalArmy) — рост срежет до потолка ❓ показ. */
function atCap(s: GameState): GameState {
  const g = s.save.game, P = g.realm.provinces.items;
  g.empireAI.forEach((ai, t) => { if (ai && t !== g.playerTribe) ai.provinces.forEach((ap, i) => { if (P[i].owner === t) ap.army = ap.capitalArmy; }); });
  return s;
}
const send = (tribe: number, from: number, to: number, armies: number): Command => ({ type: 'aiSendUnit', tribe, from, to, armies });

export const AI_STATES: readonly BuiltState[] = [
  {
    id: 'ai-start',
    title: 'ИИ: старт партии (армии расставлены)',
    description: 'Новая партия и 4 суток с настоящим ИИ: шаг 0 (люди провинций → армия, герои в запас, InitProvinces: дни от ' +
      'столицы, потолок, армия = 80 % потолка), 1 рост, 2 поход, 3 дипломатия — память ИИ всех племён побитово как save00.tsg ' +
      'эталона ✅ (notes-A.md). Дальше — переброски, рост раз в 5 суток.',
    build: (s0, env) => aiStart(s0, env),
  },
  {
    id: 'ai-at-cap',
    title: 'ИИ: армии на потолке (готовы к походу)',
    description: 'ai-start, затем армия каждой провинции ИИ = capitalArmy (правка ❓ показ: иначе рост до потолка — годы). Ближайший ' +
      'рост (шаг 1) срежет армии до потолка, дальше на каждом шаге 2 — поход с шансом 1/16 (Σармий ≥ Σпотолков, cEmpireAI::Attack 📖).',
    build: (s0, env) => atCap(aiStart(s0, env)),
  },
  {
    id: 'ai-march',
    title: 'ИИ: поход в пути',
    description: 'ai-at-cap и сутки до первого похода ИИ (событие aiAttack: цель — соседняя чужая, источник — своя соседка цели, ' +
      'размер min(500, потолок·150/100)), ещё 2 суток: отряд-армия на дороге, в памяти ИИ армии провинций уменьшены на взятое (cEmpireAI::Attack 📖).',
    build(s0, env) {
      const s = play(atCap(aiStart(s0, env)), env, [], 0, { hit: has('aiAttack') });
      return play(s, env, [], 2); // число: 2 суток в пути (показ)
    },
  },
  {
    id: 'ai-unit-at-player',
    title: 'ИИ: армия Axocopan у провинции игрока (числом)',
    description: `ai-start, война 0 ↔ 1 (правка ❓ показ), отряд ИИ: ${N.army} армии из 31 в 25 (aiSendUnit — как поход ИИ) и сутки ` +
      'до кануна входа: на следующих сутках армия войдёт — Realm_AttackPlayerProvince → шов ИИ aiArmyToUnit (армия → люди, ' +
      'cEmpireAI::ArmyToUnit) → люди в точке входа, провинция «под атакой».',
    build(s0, env) {
      const s = aiStart(s0, env);
      relate(s, 0, AXO, REL.war);
      return play(s, env, [send(AXO, AXO_NB, HOME, N.army)], 0, { hit: has('aiSpawn', e => e.unit !== undefined), eve: true });
    },
  },
  {
    id: 'ai-unit-men',
    title: 'ИИ: отряд Axocopan вошёл — армия стала людьми',
    description: 'ai-unit-at-player и следующие сутки: армия-число отряда → люди (ArmyToUnit: каста — жадно по весам tribe1.dsc, ' +
      'герои запаса — с шансом p, опыт ⌊Rnd·(MAX_XP/3+1)⌋ 📖) — в точке входа провинции 25; провинция под атакой (бой — этап 8).',
    build(s0, env) {
      const s = aiStart(s0, env);
      relate(s, 0, AXO, REL.war);
      return play(s, env, [send(AXO, AXO_NB, HOME, N.army)], 0, { hit: has('aiSpawn', e => e.unit !== undefined) });
    },
  },
  {
    id: 'ai-battle-neutral',
    title: 'ИИ: бой числом Axocopan против нейтралов (канун)',
    description: `ai-start, отряд ИИ: ${N.raid} армии Axocopan из 39 в нейтральную 41 (aiSendUnit) и сутки до кануна входа: на ` +
      'следующих сутках бой числом (EmpireAI_AttackedProvince: q_защ·армия < n·q_нап — провинция нападающему, остаток — ' +
      'AddForce) 📖; в журнале — «бой числом», «владелец».',
    build: (s0, env) => play(aiStart(s0, env), env, [send(AXO, AXO_W, NEUTRAL_41, N.raid)], 0, { hit: has('aiBattle'), eve: true }),
  },
  {
    id: 'ai-carry',
    title: 'ИИ: излишек роста переносится (канун роста)',
    description: `ai-start; у Huatepec шаг автомата = 1 (рост) и армия столицы 6 = потолок + ${N.extra} (правка ❓ показ): на ` +
      'следующих сутках рост срежет столицу до потолка, излишек уйдёт переносом в следующие свои провинции (AIProvince_Grow 📖).',
    build(s0, env) {
      const s = aiStart(s0, env), ai = s.save.game.empireAI[HUA]!;
      const cap = ai.provinces.findIndex((ap, i) => ap.days === 0 && s.save.game.realm.provinces.items[i].owner === HUA);
      ai.provinces[cap].army = ai.provinces[cap].capitalArmy + N.extra;
      ai.state = STEP.grow;
      return s;
    },
  },
  {
    id: 'ai-transfer-timer',
    title: 'ИИ: таймеры переброски истекли (канун переброски)',
    description: 'ai-start; у Axocopan таймеры переброски всех записей = 0 (правка ❓ показ; шаг автомата уже 4): на следующих ' +
      'сутках из каждой своей провинции со своими соседями — отряд «1» к первому своему соседу, таймер = ⌊2001·Rnd⌋ (SendScouts 📖).',
    build(s0, env) {
      const s = aiStart(s0, env), ai = s.save.game.empireAI[AXO]!;
      for (const ap of ai.provinces) ap.transferTimer = 0;
      ai.state = STEP.scouts;
      return s;
    },
  },
  {
    id: 'ai-player-left',
    title: 'ИИ: игрок побывал в провинции Axocopan (армия → люди → армия)',
    description: 'ai-start, вход игрока в провинцию 31 (enterProvince: cProvince::vslot1 → AISpawnArmy — армия-число → люди, ' +
      'AIPlaceWorkers — рабочие и рабы по добывающим зданиям) и выход (leaveProvince: vslot2 → AIMenToArmy — живые бойцы снова ' +
      'армия-число, герои в запас, рабочие и рабы умирают) 📖. Вход и выход — без экономики (её кэш маршрутов работ в .tsg не ' +
      'пишется ❓ notes-V1.md). Сам «игрок внутри» — адресом: cmd=enterProvince:province=31 (how-to-run.md).',
    build(s0, env) {
      const e = needAi(env), s = aiStart(s0, env);
      const inOut: BuildEnv = { ...env!, ai: { ...e.ai, economy: STUBS.economy() } };
      const t = play(s, inOut, [{ type: 'enterProvince', province: AXO_NB }], 0);
      return play(t, inOut, [{ type: 'leaveProvince' }], 0);
    },
  },
  {
    id: 'ai-war',
    title: 'ИИ: Yaxuna объявит войну игроку (канун)',
    description: `ai-start; провинция 32 (соседка 25) — Yaxuna, отношения 0 ↔ 2 = 3 (знакомы, мир), шаг автомата Yaxuna = 3 ` +
      '(правки ❓ показ): на следующих сутках Yaxuna (тип «война всем») объявляет войну соседям, с кем мир дольше 4 лет — ' +
      'игроку (EmpireAI_CalculateDiplomacy → команда diplomacy/declareWar, исполняет Realm: письмо игроку) 📖.',
    build(s0, env) {
      const s = aiStart(s0, env), g = s.save.game;
      g.realm.provinces.items[AXO_NB2].owner = YAXUNA;
      relate(s, 0, YAXUNA, REL.neutral);
      g.tribes[0].modification[YAXUNA] = g.tribes[YAXUNA].modification[0] = g.realm.day - OLD;
      g.empireAI[YAXUNA]!.state = STEP.diplomacy;
      return s;
    },
  },
  {
    id: 'ai-spain',
    title: 'ИИ: испанцы идут на провинцию игрока (70, качество 200)',
    description: 'ai-start; провинция 32 — испанцев (правка ❓ показ: в Prophecy их приводит миссия, этап 12), отряд испанцев ' +
      'SPANISH_ATTACKER_ARMY (selap) из 32 в 25 (aiSendUnit — размер похода испанцев, cEmpireAI::Attack 📖) и сутки до кануна ' +
      'входа: на следующих сутках армия станет людьми с качеством 200 (tribe6.dsc) в точке входа 25.',
    build(s0, env) {
      const e = needAi(env), s = aiStart(s0, env);
      s.save.game.realm.provinces.items[AXO_NB2].owner = SPAIN;
      return play(s, env, [send(SPAIN, AXO_NB2, HOME, e.params.SPANISH_ATTACKER_ARMY)], 0,
        { hit: has('aiSpawn', x => x.unit !== undefined), eve: true });
    },
  },
];
