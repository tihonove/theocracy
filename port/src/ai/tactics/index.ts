// Тактический ИИ боя в провинции (cBattleAI, этап 17) — дополнение к ИИ державы (src/ai, этап 11): создание при входе
// игрока, инициализация, автомат в кадре. Разбор — stages/17-ai-tactics/out/notes-battleai.md. Собирается с ИИ державы в
// реестре (src/registry.ts: withTactics).

import type { AiModule, GameState, SimContext } from '../../core/index.ts';
import { battleInit, battleSetup } from './init.ts';
import { battleProcess } from './process.ts';
import { battleAiRefs } from './refs.ts';
import './state.ts';

/** ИИ державы + боевой ИИ: SetupBattleAI/Init при входе, сброс при выходе (FUN_080610a0 в cProvince::vslot2). `allowed` —
 *  обработчик миссий разрешает боевой ИИ (cMissionHandler::vslot5 0x8217cd0, cProvince::vslot1 перед FUN_08060ec0; этап 12
 *  battleAiAllowed); по умолчанию — разрешено. */
export function withTactics(base: AiModule, allowed: (s: GameState, province: number) => boolean = () => true): AiModule {
  return {
    ...base,
    battleSetup: (s: GameState, p: number, ctx: SimContext) => allowed(s, p) && battleSetup(s, p, ctx),
    battleInit: (s: GameState, p: number, ctx: SimContext) => battleInit(s, p, ctx),
    provinceFrame(s: GameState, p: number, ctx: SimContext) { base.provinceFrame?.(s, p, ctx); battleProcess(s, p, ctx); },
    refCount: (s: GameState, p: number, man: number) => battleAiRefs(s, p, man), // узлы cAIMan держат cManREF (этап 26)
    provinceLeave(s: GameState, p: number, owner: number, ctx: SimContext) {
      s.battleAi = null; // FUN_080610a0 — первым в vslot2, ГСЧ не тратит 📖
      base.provinceLeave?.(s, p, owner, ctx);
    },
  };
}

export * from './state.ts';
export * from './clusters.ts';
export * from './teams.ts';
export * from './init.ts';
export * from './process.ts';
export * from './refs.ts';
