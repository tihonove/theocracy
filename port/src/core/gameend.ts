// Конец партии Prophecy — Realm_CheckGameEnd 0x81fa4f0 (mechanics.md этапа 8 §6.6) 📖. Чистая функция над состоянием:
// ядро зовёт её в том же месте, что и шов миссий (FUN_081fa4f0: каждый кадр Realm и при выходе из провинции), а модуль
// миссий (этап 12) — реагирует на исход (у оригинала — vslot +0x18 обработчика миссий с кодом). Пометки: ✅ / 📖 / ❓.
import type { Outcome } from './command.ts';
import type { Params } from './params/index.ts';
import type { GameState } from './state.ts';

const SPAIN = 6; // число: племя испанцев
const UNIT_TRIBE = 4; // число: cRealmUnit +0x20 — поле 4 RealmUnit.fields (FUN_0812c1e0)
const PROPHECY = 0; // число: gameInfo->scenarioId 0 — кампания Prophecy

/** Код исхода обработчику миссий: 0 GAME OVER (SPAIN), 1 GAME OVER (AZTEC), 2 YOU WIN 📖. */
export const GAME_END = { spain: 0, aztec: 1, win: 2 } as const; // число: коды vslot +0x18 обработчика миссий

export interface GameEnd { result: Outcome; code: number }

/** Realm_CheckGameEnd 0x81fa4f0 📖: только Prophecy (scenarioId 0; flag50 — сеть — в порте всегда 0) и пока партия идёт
 *  (флаг cBigMap +0x4f4 ≈ flow 'playing'). Считает провинции игрока, испанские (6, не игрока), провинции с флагом
 *  underAttack (+0x40a31, любые) и отряды Realm игрока. Нет провинций, отрядов и ни одной underAttack — поражение:
 *  «GAME OVER (AZTEC)» (испанских провинций нет) или «(SPAIN)». Иначе, если realm+0x838 == 2·SPAIN_UNITS_BY_PROV и
 *  испанских провинций 0 — «YOU WIN». */
export function realmGameEnd(s: GameState, params: Params): GameEnd | null {
  const g = s.save.game;
  if (s.flow !== 'playing' || g.scenarioId !== PROPHECY) return null;
  const player = g.playerTribe;
  let own = 0, spain = 0, attacked = 0, units = 0;
  for (const p of g.realm.provinces.items) {
    if (p.owner === player) own++;
    else if (p.owner === SPAIN) spain++;
    if (p.underAttack) attacked++;
  }
  for (const u of g.realm.realmUnits.items) if (u.fields[UNIT_TRIBE] === player) units++;
  if (own === 0 && units === 0 && attacked === 0) return { result: 'lost', code: spain < 1 ? GAME_END.aztec : GAME_END.spain };
  if (g.realm.unk838 === 2 * params.SPAIN_UNITS_BY_PROV && spain === 0) return { result: 'won', code: GAME_END.win }; // число: 2·SPAIN_UNITS_BY_PROV
  return null;
}
