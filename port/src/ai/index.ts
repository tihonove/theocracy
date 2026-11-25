// Модуль ИИ (этап 11): заменяет заглушку шва `ai` ядра (AiModule, src/core/seams.ts). Реализация «original» — ИИ державы
// оригинала (cEmpireAI: армия провинции — число, рост, походы, переброски, дипломатия, армия ↔ люди). Тактический ИИ боя
// (cBattleAI) — не здесь (после этапа 8). Документы: stages/4-balance/out/balance/ai.md, diplomacy.md §3; формулы —
// stages/11-ai/out/formulas.md.

import type { AiModule, AiObservation, Command, GameState, SimContext } from '../core/index.ts';
import { aiCommand, aiOf } from './commands.ts';
import { menToArmy, placeWorkers, spawnArmy } from './men.ts';
import { noMissions, type MissionAllows } from './provinces.ts';
import './events.ts';

const AI_TRIBES = 8; // число: «bVar1 < 8» — ИИ у племён 0…7 (cProvince::vslot1/vslot2)

/** Шаг ИИ в сутки (Realm_DailyTick → cTribe::ProcessEmpireAI 0x815af50): в Prophecy (scenarioId = 0) и при наличии
 *  памяти — шаг автомата командой aiEmpireStep (исполняет этот же модуль: шаг меняет мир, поэтому идёт путём команд). */
function think(obs: AiObservation): readonly Command[] {
  if (!obs.memory || obs.state.save.game.scenarioId !== 0) return [];
  return [{ type: 'aiEmpireStep', tribe: obs.tribe }];
}

function owned(s: GameState, owner: number): boolean {
  return owner < AI_TRIBES && owner !== s.save.game.playerTribe;
}

/** ИИ оригинала. `allows` — ответ обработчика миссий (шва в ядре нет; по умолчанию миссий нет ❓). */
export function originalAi(allows: MissionAllows = noMissions): AiModule {
  return {
    impl: 'original',
    think: obs => think(obs),
    command: (s, c, ctx) => aiCommand(s, c, ctx, allows),
    provinceEnter(s: GameState, province: number, ctx: SimContext) {
      const owner = s.save.game.realm.provinces.items[province]?.owner;
      if (owner === undefined || !owned(s, owner)) return;
      const x = aiOf(s, owner, ctx);
      if (!x) return;
      spawnArmy(s, x.ai, x.d, province, ctx, allows);
      ctx.mapPrep?.(); // cProvince::vslot1: подготовка карты (ГСЧ) — между AISpawnArmy и AIPlaceWorkers (этап 26)
      placeWorkers(s, x.ai, x.d, province, ctx, allows);
    },
    provinceLeave(s: GameState, province: number, ownerAtEnter: number, ctx: SimContext) {
      const now = s.save.game.realm.provinces.items[province]?.owner;
      const owner = now !== undefined && owned(s, now) ? now : ownerAtEnter;
      if (!owned(s, owner)) return;
      const ai = s.save.game.empireAI[owner];
      if (!ai) return;
      const n = menToArmy(s, ai, province, ctx.params, allows);
      ctx.emit({ type: 'aiMenToArmy', tribe: owner, province, armies: n });
    },
  };
}

export * from './descr.ts';
export * from './provinces.ts';
export * from './realm-ops.ts';
export * from './men.ts';
export * from './empire.ts';
export * from './commands.ts';
export * from './events.ts';
