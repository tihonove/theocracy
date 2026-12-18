// Модуль боя (этап 8): люди в бою — характеристики, урон, опыт, выносливость, скорость, обзор, герои, предметы (кусок Б);
// движение, поиск пути, приказы Move/MoveToBuilding/Leave/Stop/Guard и кадр людей провинции (кусок Г); бой в кадре, конец боя, захват, капитуляция, отряд и строй, предметы — кусок Д.
import type { CombatModule } from '../core/index.ts';
import { combatFrame, ordered, spellBody, stepToward } from './frame.ts';
import { animLength } from './move.ts';
import { combatCommand } from './orders.ts';
import { teamCommand } from './team.ts';
import { dragonCommand } from './dragon.ts';
import { battleOps, leaveOrderMem } from './tactics-ops.ts';
import { referencedIn } from './refs.ts';
import { fogFrame } from './fog.ts';
import { enterHooks } from './enter.ts';
import type { MissionGate } from './battle.ts';

/** Бой и люди провинции оригинала (кадр cProvince::Do в части людей, шов stepToward для экономики). */
export function originalCombat(gate?: MissionGate): CombatModule {
  const allow = (s: Parameters<MissionGate['autoBattle']>[0], p: number) => (gate ? { allow: { autoBattle: () => gate.autoBattle(s, p), surrender: () => gate.surrender(s, p), keepsBattle: () => gate.keepsBattle?.(s, p) ?? false, allDone: () => gate.allDone?.(s, p) ?? true } } : {});
  return { impl: 'original', economyMenAfterFlag: true, provinceFrame: (s, p, ctx) => combatFrame(s, p, ctx, {}, allow(s, p)), stepToward, ordered, animLength, spellBody, battleOps, leaveOrder: leaveOrderMem, referenced: referencedIn, fogFrame, ...enterHooks, command: (s, c, ctx) => dragonCommand(s, c, ctx) || teamCommand(s, c, ctx) || combatCommand(s, c, ctx) };
}

export * from './castes.gen.ts';
export * from './fighter.ts';
export * from './heroes.ts';
export * from './items.ts';
export * from './damage.ts';
export * from './formulas.ts';
export { MAN_ANIMS, type ManAnim } from './anims.gen.ts';
export * from './grid.ts';
export * from './route.ts';
export * from './live.ts';
export * from './requests.ts';
export * from './move.ts';
export * from './orders.ts';
export * from './frame.ts';
export * from './look.ts';
export * from './fight.ts';
export * from './missiles.ts';
export * from './battle.ts';
export * from './capture.ts';
export * from './drop.ts';
export * from './squad.ts';
export * from './formation.gen.ts';
export * from './itemclass.gen.ts';
export * from './pickup.ts';
export * from './formation-fight.ts';
export * from './cast.ts';
export * from './dragon.ts';
export * from './dragon.gen.ts';
export * from './lightning.ts';
export * from './lightning.gen.ts';
export * from './tactics-ops.ts';
export { holders, refCount, referencedIn, swapRefs, noteRangeAttacker, clearRangeAttacker } from './refs.ts';
export * from './enter.ts';
export * from './team.ts';
export * from './stay.ts';
export * from './animufo.ts';
