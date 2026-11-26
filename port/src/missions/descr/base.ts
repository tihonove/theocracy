// Описание миссии — подкласс cMission (formulas.md §1.2, §2): слоты, которые переопределяет каждая миссия. Автомат
// (machine.ts) зовёт их в местах оригинала; база (база cMission 0x820e440) — значения по умолчанию ниже.
//
// Кусок В1: условия запуска, сроки, цепочки и исходы на уровне Realm. Кусок В2: люди, здания-цели, предметы, герои
// (../body.ts, targets.ts), вход и выход по требованию миссии.

import type { GameState, Mission, Params, Province, SimContext } from '../../core/index.ts';
import { ACTIVE, COMPLETE, INITIALIZED, RESULT, liveOf, setFlag, type LiveMission } from '../handler.ts';
import { aliveIn } from '../people.ts';
import { showInfo, textKey, infoKey } from '../windows.ts';

/** Вызов слота: миссия `n` (её байты .tsg и живые поля), провинция миссии, контекст такта. */
export interface MCtx {
  readonly s: GameState;
  readonly ctx: SimContext;
  readonly P: Params;
  readonly n: number;
  readonly m: Mission;
  readonly live: LiveMission;
  /** Провинция миссии (+0x24 — пишет Start; до Start — провинция из таблицы §1.1). */
  readonly prov: number;
  /** Finish() по автомату (finished-защита, событие итога). */
  finish(): void;
}

export interface MissionDescr {
  readonly no: number;
  /** Провинция (§1.1). */
  readonly province: number;
  /** Ключ имени `mission_name_NN`. */
  readonly name: string;
  /** objectives +0x30 (Reset). */
  readonly objectives: number;
  /** Слот 5 Initialize — наступил срок (обработчик суток). */
  initialize(c: MCtx): void;
  /** Слот 3 Start — после базы (firstTime := 0, finished := 0). */
  start(c: MCtx): void;
  /** Слот 4 Check → 0/1/2 (новое значение complete). */
  check(c: MCtx): number;
  /** Слот 9 Finish (зовётся, только если finished = 0): исход — complete; затем автомат ставит active := 0 и база
   *  finished := 1 — у всех миссий так 📖; 'continue' — без этого (провал М6 0x821b840: «Dragon Mission not stopped.»). */
  finish(c: MCtx): void | 'continue';
  /** Слот 10 OnLeaveProvince. */
  onLeave(c: MCtx): void;
  /** Слот 6 Reset — поля подкласса (после базы). */
  reset?(c: MCtx): void;
  /** Слот 12 «провалить» (обработчик зовёт только у М9 — §1.6 п. 15). */
  forceFail?(c: MCtx): void;
  /** Слот 13: можно ли авторасчёт боя / сдача (И). */
  autoBattle(c: MCtx): boolean;
  /** Слот 14: можно ли «игрок сдаётся» (И). */
  surrender(c: MCtx): boolean;
  /** Слот 15: «держит бой» (ИЛИ → hostilesPresent). */
  keepsBattle(c: MCtx): boolean;
  /** Слот 16: кнопка целей (ИЛИ). */
  objectivesButton(c: MCtx): boolean;
  /** Слот 17: ИИ племени `tribe` можно трогать провинцию (И). */
  allows(c: MCtx, tribe: number): boolean;
  /** Слоты 7 / 8: текст цели i (ключ english.sdb) и «выполнена». */
  objective(c: MCtx, i: number): { text: string; done: boolean } | null;
}

/** Значения базы cMission 📖 §1.2 (слоты 13–17). */
export const BASE = {
  objectives: 1,
  reset: undefined,
  autoBattle: () => true,
  surrender: () => true,
  keepsBattle: () => false,
  objectivesButton: () => true,
  allows: (c: MCtx) => c.m.flags[COMPLETE] !== RESULT.none,
  objective: () => null,
  onLeave: () => {},
} as const;

// ------------------------------------------------------------------ общие куски подклассов

export const province = (c: MCtx): Province => c.s.save.game.realm.provinces.items[c.prov];
export const player = (c: MCtx): number => c.s.save.game.playerTribe;
/** «Нет живых людей игрока» (FUN_08147e70 по племени игрока = 0) — провал в Check всех миссий 📖 §2.0. */
export const noPlayerMen = (c: MCtx): boolean => aliveIn(province(c)?.men[player(c)]) === 0;

/** Initialize 1, 2, 7: active 1, initialized 1, окно `missionNN_info` 📖. */
export function briefing(c: MCtx, text = infoKey(c.n)): void {
  activate(c);
  showInfo(c.ctx, c.n, text);
}
export function activate(c: MCtx): void {
  setFlag(c.m, ACTIVE, 1);
  setFlag(c.m, INITIALIZED, 1);
  c.ctx.emit({ type: 'missionStarted', mission: c.n, province: c.prov, early: false });
}

/** Начата ли входом раньше срока (initialized = 0) — суффикс текстов `1` 📖 §2.0. */
export const early = (c: MCtx): boolean => c.m.flags[INITIALIZED] === 0;

/** Start 1, 2, 7: если active = 0 — active 1, initialized 0 (вход раньше срока); окно `missionNN_text_s1`/`s0` 📖. */
export function startEarlyOrBriefed(c: MCtx): void {
  if (c.m.flags[ACTIVE] === 0) {
    setFlag(c.m, ACTIVE, 1);
    setFlag(c.m, INITIALIZED, 0);
    c.ctx.emit({ type: 'missionStarted', mission: c.n, province: c.prov, early: true });
  }
  showInfo(c.ctx, c.n, textKey(c.n, 'text_s', early(c)));
}

/** Окно итога `missionNN_text_e?`/`f?` по complete. */
export function outcomeText(c: MCtx, withEarly: boolean): void {
  const kind = c.m.flags[COMPLETE] === RESULT.success ? 'text_e' : 'text_f';
  showInfo(c.ctx, c.n, textKey(c.n, kind, withEarly && early(c)));
}

/** OnLeave 1, 2, 3, 5, 7, 11: если развязки не было — complete 0 → 2 и сразу Finish 📖 §2.1. */
export function failOnLeave(c: MCtx): void {
  if (c.live.finished) return;
  if (c.m.flags[COMPLETE] === RESULT.none) setFlag(c.m, COMPLETE, RESULT.fail);
  c.finish();
}

/** Province_ChangeOwner(prov, племя, флаг) 0x81d6570 — командой Realm; флаг — TransferTribe с понижением людей прежних
 *  племён «до упора» (formulas.md §2: у Finish М1, М2, М5–М8, М10, М11 — 1, у М9 — 0) 📖; ✅ m10f этапа 28 (38 → Iztahuacan:
 *  все 67 человек — рабы). */
export function changeOwner(c: MCtx, prov: number, tribe: number, chain = true): void {
  c.ctx.dispatch({ type: 'provinceChangeOwner', province: prov, tribe, chain });
}

/** Байт глобальной таблицы 0x865a760 + i := 1 («постройка открыта»); в .tsg — Province.globalTable[i] каждой провинции 📖 §2.0. */
export function openBuilding(c: MCtx, i: number): void {
  for (const p of c.s.save.game.realm.provinces.items) if (i < p.globalTable.length) p.globalTable[i] = 1;
}

/** FUN_081fa470(realm, prov, 0, 0, 1) из Initialize (М3, М4, М10): игрока вводят в провинцию — команда ядра enterProvince
 *  (вход ⇒ Start миссий провинции). Только с карты Realm; остаток суточного шага ждёт выхода (daily.ts). */
export function forceEnter(c: MCtx, prov: number): void {
  if (c.s.screen.kind !== 'realm') return;
  c.ctx.dispatch({ type: 'enterProvince', province: prov });
}

/** prov+0x40aad := 1 (провал М6): игрока выбрасывает на Realm — leaveProvince после кадра провинции (index.ts). */
export function requestExit(c: MCtx): void {
  if (c.s.screen.kind === 'province' && c.s.screen.province === c.prov) liveOf(c.s, c.P).exit = true;
}

export { textKey, infoKey, showInfo };
