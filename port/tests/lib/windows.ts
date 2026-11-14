// Общее тестов окон этапа 14 (кусок В).
import { menOf, type GameState, type Man } from '../../src/core/index.ts';

/** Провинция с чужими: копии людей игрока, перекрашенные в племя t (как консоль эталона `man spearman 1 10`). */
export function withForeigners(s: GameState, province: number, tribe: number, n: number): GameState {
  const st = structuredClone(s);
  const p = st.save.game.realm.provinces.items[province];
  const own = menOf(p.men[0]).slice(0, n);
  p.men[tribe].singles.push(...own.map((m): Man => ({ ...structuredClone(m), tribe })));
  return st;
}
