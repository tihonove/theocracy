// Состояние тактического ИИ боя (cBattleAI, этап 17): живое, на время визита в провинцию, в .tsg не пишется (оригинал —
// глобальный объект DAT_084c75b4, notes-battleai.md §16). Сериализуемое: только числа и массивы номеров людей (Man.index).
// Порядок всех списков — порядок оригинала (от него зависит ГСЧ). Структуры — notes-battleai.md §2.

import type { GameState, Man, Province } from '../../core/index.ts';

/** cAIMan: ссылка на человека (+0xc) и флаг (+0x10: в кластере 0 новый / 1 фронт / 2 старый; ctor 2). */
export interface AiNode { man: number; flag: number }
/** cEnemyGroup: рамка (+0x24 x, +0x28 y, +0x2c w, +0x30 h), номер (+0x34), члены. */
export interface EnemyCluster { id: number; x: number; y: number; w: number; h: number; men: AiNode[] }
/** cAITeam: тип строя (+0x28, 9 — не определён), таймер (+0x2c), члены (+0xc). */
export interface AiTeam { type: number; timer: number; men: AiNode[] }
/** cAIGroup: тип (+0x24: 1 атака), цель (+0x28: номер кластера), путь (+0x2c, текущая — индекс), таймер/попытки (+0x48/+0x4c). */
export interface AiGroup { type: number; target: number; route: [number, number][]; cur: number; moveTimer: number; moveTries: number; teams: AiTeam[] }

export interface BattleAi {
  province: number;
  /** +0x05 / +0x06. */
  aiTribe: number; player: number;
  /** +0x04: !realMode при создании (из входа игрока — всегда). */
  fresh: boolean;
  /** +0x1c: 1 — ИИ защищается; 0 — ИИ стоит в точке входа (нападает), +0x0c/+0x10 — её клетка. */
  defender: boolean; entry: [number, number];
  /** +0x14 / +0x15. */
  state: number; nextGroupId: number;
  /** +0x21: 13 формаций по 121 символу ([f][k·11 + r]). */
  forms: string[];
  groups: AiGroup[];
  /** +0x67c: люди игрока этого цикла; +0x694 / +0x6ac: старые / текущие кластеры. */
  enemies: AiNode[]; old: EnemyCluster[]; clusters: EnemyCluster[];
}

declare module '../../core/state.ts' {
  interface GameState {
    /** Тактический ИИ открытой провинции (cBattleAI, DAT_084c75b4); нет — null/undefined. Вне .tsg. Этап 17. */
    battleAi?: BattleAi | null;
  }
}

/** Живой: hp > 0, doing ∉ {2, 10} (шаблон оригинала). */
export const alive = (m: Man | null | undefined): m is Man => !!m && m.cur[0] > 0 && m.doing !== 2 && m.doing !== 10; // число: doing 2 умирает, 10 призрак
/** manByIndex провинции (все племена, отряды и одиночки, включая призраков в списках). */
export function byIndex(p: Province): Map<number, Man> {
  const out = new Map<number, Man>();
  for (const l of p.men) {
    if (!l) continue;
    for (const g of l.groups) { out.set(g.leader.index, g.leader); for (const m of g.members) out.set(m.index, m); }
    for (const m of l.singles) out.set(m.index, m);
  }
  return out;
}
export const provinceOf = (s: GameState, ai: BattleAi): Province => s.save.game.realm.provinces.items[ai.province];
