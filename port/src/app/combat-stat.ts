// Данные окна итогов боя (cVOBattleStat, этап 8) из состояния: снимок «до» — BattleState.before (модуль боя, начало боя);
// «после» — FUN_081c78c0(провинция, 0) в конструкторе окна 📖: живые по категориям сейчас (как census модуля боя:
// FUN_08148520 — списки племён 0…10 кроме 9, категория cMan vslot 0xb4 = STAT_CATEGORY). Победа (+0x168, FUN_081d81d0):
// у игрока есть живые (FUN_08147e70), иначе владелец провинции — игрок; переопределение +0x400f0 у Prophecy всегда 0 📖.

import type { GameState, Man, Province } from '../core/index.ts';
import { anyAlive, isAlive, STAT_CATEGORY, type BattleState } from '../combat/index.ts';
import { BSTAT_CATS, type BattleStatData } from '../view/panels/windows/index.ts';

const TRIBE_ITEMS = 9; // число: племя 9 — предметы
/** Итоги боя модуля боя (BattleState.summary — поле куска Д2; читается структурно). */
interface Summary { victory: boolean; before: { player: number[]; enemy: number[] }; after: { player: number[]; enemy: number[] } }

/** Живые по категориям: игрок и прочие (FUN_08148520 через census модуля боя). */
export function statCensus(p: Province, player: number): { player: number[]; enemy: number[] } {
  const out = { player: new Array<number>(BSTAT_CATS).fill(0), enemy: new Array<number>(BSTAT_CATS).fill(0) };
  p.men.forEach((l, t) => {
    if (!l || t === TRIBE_ITEMS) return;
    for (const m of [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles] as Man[]) {
      const k = STAT_CATEGORY[m.caste];
      if (k === undefined || k < 0 || !isAlive(m)) continue;
      (t === player ? out.player : out.enemy)[k]++;
    }
  });
  return out;
}

/** Окно итогов для провинции `index` (null — боя не было: нет снимка «до»). */
export function battleStatOf(s: GameState, index: number): BattleStatData | null {
  const p = s.save.game.realm.provinces.items[index];
  const b: (BattleState & { summary?: Summary | null }) | undefined = p?.combat?.battle;
  // итоги, снятые модулем боя в конце боя (BattleState.summary, кусок Д2) — главнее; нет — снимок «до» и счёт сейчас
  const sum = b?.summary;
  if (sum) return { victory: sum.victory, cols: [sum.before.player, sum.after.player, sum.before.enemy, sum.after.enemy] };
  if (!p || !b?.before) return null;
  const player = s.save.game.playerTribe;
  const after = statCensus(p, player);
  const victory = anyAlive(p.men[player]) || p.owner === player;
  return { victory, cols: [b.before.player, after.player, b.before.enemy, after.enemy] };
}
