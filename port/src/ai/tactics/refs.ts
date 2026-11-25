// Ссылки cManREF, которые держит боевой ИИ (этап 26, `stages/26-battle-exact/out/notes-manrefs.md` §2): каждый узел cAIMan
// (ctor 0x8054670: +0xc := номер, manRefs[номер]++; dtor 0x8054770: manRefs[номер]--) — одна ссылка. Узлы живут в списках
// cBattleAI (DAT_084c75b4): команды групп (+0x648 → cAIGroup +0xc → cAITeam +0xc), собранные люди игрока (+0x67c), старые
// и текущие кластеры (+0x694, +0x6ac → cEnemyGroup +0xc). Объект ИИ уничтожается при выходе игрока (FUN_080610a0 в
// cProvince::vslot2) — все его ссылки отпускаются ✅ c2: на кадре конца боя ИИ держит №276, 280, 281, 768, 1612; после
// выхода — ни одной (records/c2-manrefs.json).

import type { GameState } from '../../core/index.ts';
import type { AiNode, BattleAi } from './state.ts';

const count = (nodes: readonly AiNode[], man: number): number => nodes.reduce((a, n) => a + (n.man === man ? 1 : 0), 0);

/** Число узлов cAIMan боевого ИИ с номером `man` (манRefs-вклад ИИ) 📖. */
export function aiRefCount(ai: BattleAi | null | undefined, man: number): number {
  if (!ai || !man) return 0;
  let n = count(ai.enemies, man);
  for (const g of ai.groups) for (const t of g.teams) n += count(t.men, man);
  for (const e of ai.old) n += count(e.men, man);
  for (const e of ai.clusters) n += count(e.men, man);
  return n;
}

/** Шов AiModule.refCount: ссылки ИИ провинции `province` на человека `man` (ИИ другой провинции — 0). */
export function battleAiRefs(s: GameState, province: number, man: number): number {
  const ai = s.battleAi;
  return ai && ai.province === province ? aiRefCount(ai, man) : 0;
}
