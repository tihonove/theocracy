// Список провинций ИИ (cProvinceList, cEmpireAI+0x30) и провинция ИИ (cAIProvince) 📖 — readable/cAIProvince.c и
// _other/08050000-0805ffff.c. В порте список — EmpireAI.provinces: по одной записи на провинцию мира, в порядке коллекции
// провинций (FUN_08053210 / FUN_08053300: цикл по realm+0x1468), т. е. запись i ↔ провинция i.
// Соседи (cAIProvince+0x14) в сохранении не хранятся: FUN_08053480 строит их из дорог при создании/загрузке списка.

import type { AIProvince, EmpireAI, GameState, Realm } from '../core/index.ts';

/** «Нет отряда» в cAIProvince.realmUnit (−1 в потоке, 0 в объекте) 📖 0x80537b0. */
export const NO_UNIT = 0xffffffff; // число: −1 как u32 (cAIProvince::cAIProvince(stream))
const U16 = 0xffff; // число: потолок — ushort (uVar1 & 0xffff)
const MIN_CAP = 50; // число: AIProvince_ArmyCap — «if ((int)uVar1 < 0x32) uVar1 = 0x32» (в selap нет)

/** AIProvince_ArmyCap 0x8053d40: столица (days = 0) — capitalArmy; иначе max(50, capitalArmy·(fade − days)/fade),
 *  деление знаковое ✅ (этап 1, aiprov). */
export function armyCap(ap: AIProvince): number {
  if (ap.days === 0) return ap.capitalArmy & U16;
  if (ap.fadeDays === 0) return MIN_CAP; // деление на 0 — в оригинале исключение; у Prophecy fade = 0 только при days = 0
  let v = Math.trunc(Math.imul(ap.capitalArmy, (ap.fadeDays - ap.days) | 0) / ap.fadeDays);
  if (v < MIN_CAP) v = MIN_CAP;
  return v & U16;
}

/** AIProvince_Grow 0x8053cd0: rem += army·Δt; army += rem / growth; rem %= growth; army += перенос; сверх потолка —
 *  излишек возвращается (новый перенос). Всё u32, сравнение с потолком беззнаковое 📖. */
export function grow(ap: AIProvince, dt: number, growth: number, carry: number): number {
  const sum = (Math.imul(ap.army, dt) + ap.armyRemainder) >>> 0;
  ap.army = (Math.floor(sum / growth) + ap.army) >>> 0;
  ap.armyRemainder = sum % growth;
  ap.army = (ap.army + carry) >>> 0;
  const cap = armyCap(ap);
  if (cap < ap.army) {
    const over = (ap.army - cap) >>> 0;
    ap.army = cap;
    return over;
  }
  return 0;
}

/** FUN_08053f10 / InitProvinces: дни от столицы, параметры потолка, армия = потолок·80/100 📖. */
export function initProvince(ap: AIProvince, days: number, capitalArmy: number, fadeDays: number): void {
  ap.days = days & U16;
  ap.capitalArmy = capitalArmy & U16;
  ap.fadeDays = fadeDays & U16;
  ap.army = Math.floor((armyCap(ap) * START_PCT) / PCT);
}
const START_PCT = 80, PCT = 100; // число: «(cap & 0xffff)·0x50/100» в cEmpireAI::InitProvinces 0x8050de0

/** AIProvince_TransferTimerTick 0x8053da0: нет отряда — таймер −n (до 0: «готово», ответ false); есть — проверить, жив
 *  ли отряд (FUN_082cc250 < 0 → забыть), ответ true («занято»). В оригинале +0x34 — указатель: отряд погиб — указатель
 *  остаётся, и только этот шаг его «забывает» (таймер в этот шаг не идёт). В порте отряд — индекс в realmUnits, Realm при
 *  удалении сам ставит NO_UNIT (removeUnitAt), поэтому «указатель» — живая метка `sent` (sentUnits: вне сохранения, как
 *  указатель оригинала — запись пишет индекс или −1, cAIProvince 0x8053880): NO_UNIT при метке = «погиб, ещё не замечен»
 *  ✅ attack-neutral (Yaxuna 29: таймер 1527 стоит на шаге после гибели переброски), long (Teotitlan 8). */
export function transferTick(ap: AIProvince, n: number, units: number, sent = false): boolean {
  if (ap.realmUnit === NO_UNIT) {
    if (sent) return true;
    if ((ap.transferTimer >>> 0) <= n) { ap.transferTimer = 0; return false; }
    ap.transferTimer = (ap.transferTimer - n) >>> 0;
    return true;
  }
  if (ap.realmUnit >= units) ap.realmUnit = NO_UNIT;
  return true;
}

/** Живые метки «у записи есть отряд» (указатель +0x34 оригинала) по племенам: номера записей. Вне сохранения: Load их не
 *  восстанавливает (как и оригинал — после Load указатель есть только у живых отрядов, их метит noteUnits). */
export function sentUnits(s: GameState, tribe: number): number[] {
  const m = (s.aiSentUnits ??= {});
  return (m[tribe] ??= []);
}

/** Пометить записи с живым отрядом (см. transferTick): зовётся каждые сутки в начале шага автомата. */
export function noteUnits(s: GameState, ai: EmpireAI): void {
  const live = sentUnits(s, ai.tribe);
  ai.provinces.forEach((ap, i) => { if (ap.realmUnit !== NO_UNIT && !live.includes(i)) live.push(i); });
}

declare module '../core/state.ts' {
  interface GameState {
    /** Живое (не в .tsg) состояние ИИ державы: записи с посланным отрядом переброски по племенам (см. sentUnits). */
    aiSentUnits?: Record<number, number[]>;
  }
}

// ------------------------------------------------------------------ обход списка

/** ProvList_NextOwn 0x8053650: записи, чья провинция принадлежит племени списка (+0x1c = EmpireAI.provListTribe). */
export function ownIndices(ai: EmpireAI, realm: Realm): number[] {
  const out: number[] = [];
  for (let i = 0; i < ai.provinces.length; i++) if (realm.provinces.items[i]?.owner === ai.provListTribe) out.push(i);
  return out;
}

/** Соседи провинций (FUN_08053480 → FUN_08053aa0): по дорогам по порядку; дорога с точками (+0x34 ≠ 0) между городами
 *  разных провинций A, B — B в конец соседей A (если ещё нет), затем A в конец соседей B 📖. */
export function neighbours(realm: Realm): number[][] {
  const out = realm.provinces.items.map((): number[] => []);
  for (const r of realm.roads.items) {
    if (!r.points.values.length) continue;
    const a = realm.crosses.items[r.fields[ROAD_A]]?.province, b = realm.crosses.items[r.fields[ROAD_B]]?.province;
    if (a === undefined || b === undefined || a === b) continue;
    if (!out[a].includes(b)) out[a].push(b);
    if (!out[b].includes(a)) out[b].push(a);
  }
  return out;
}
const ROAD_A = 0, ROAD_B = 2; // число: номера полей Road.fields — города концов (+8, +0x10, cRoad 0x8129240)

/** AIProvince_CountOwnNeighbours 0x8053b10: соседей того же владельца, что сама провинция (байт). */
export function ownNeighbours(realm: Realm, nb: readonly number[], prov: number): number[] {
  const owner = realm.provinces.items[prov].owner;
  return nb.filter(n => realm.provinces.items[n].owner === owner);
}

// ------------------------------------------------------------------ миссии

/** Провинции миссий Prophecy, которые ИИ не трогает, пока они не у игрока (AIProvince_IsMissionLocked 0x8053b70:
 *  номера 0x19, 0x13, 0x1a, 0x1c, 0x17, 0x2b, 5, 0xb, 0x26, 2 — те же, что у cMissionHandler::vslot1) 📖. */
export const MISSION_PROVINCES: ReadonlySet<number> = new Set([2, 5, 11, 19, 23, 25, 26, 28, 38, 43]); // число: номера провинций (код 0x8053b70)
/** «Племя 11» — проверка без племени (FUN_0820f240), иначе — для племени (FUN_0820f270). */
export const ANY_TRIBE = 11; // число: «param_2 == '\v'» в AIProvince_IsMissionLocked

/** Разрешает ли обработчик миссий ИИ трогать провинцию (missionObj +0x40aa4 или список миссий сценария; И по миссиям
 *  vslot 0x4c(племя) — FUN_0820f270; пустой список — да). Обработчик миссий — этап 12, в ядре шва для этого вопроса
 *  нет; заглушка: миссий нет → разрешено ❓. */
export type MissionAllows = (s: GameState, province: number, tribe: number) => boolean;
export const noMissions: MissionAllows = () => true;

/** AIProvince_IsMissionLocked 0x8053b70: миссия не разрешает — заперта; иначе заперта, если провинция не игрока и её
 *  номер — из списка миссионных 📖. */
export function isMissionLocked(s: GameState, prov: number, tribe: number, allows: MissionAllows = noMissions): boolean {
  if (!allows(s, prov, tribe)) return true;
  const g = s.save.game;
  return g.realm.provinces.items[prov].owner !== g.playerTribe && MISSION_PROVINCES.has(prov);
}
