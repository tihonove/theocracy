// Конец игры: Realm_CheckGameEnd 0x81fa4f0 (ядро, core/gameend.ts — сверено с кодом, formulas.md §5) → обработчик миссий
// vslot4(code) 0x8217bc0: окно по коду (номера ключей не совпадают с кодами 📖), после победы — ролик end.mpg и титры.
import { GAME_END, realmGameEnd, type GameEnd, type GameState, type SimContext } from '../core/index.ts';
import { windowOf } from './windows.ts';

/** Код → ключ текста (адреса 0x8662bf4 / 0x8662bdc / 0x8662c0c = записи gameover_1/2/0 + 0x10) 📖 §5. */
export const GAME_END_TEXT: Readonly<Record<number, string>> = {
  [GAME_END.spain]: 'gameover_1', [GAME_END.aztec]: 'gameover_2', [GAME_END.win]: 'gameover_0',
};

/** check шва: исход Realm_CheckGameEnd и окно конца игры (событие gameEnd). Партия после него стоит (flow ≠ playing) —
 *  в меню не выходит 📖. */
export function checkGameEnd(s: GameState, ctx: SimContext): GameEnd | null {
  const e = realmGameEnd(s, ctx.params);
  if (!e) return null;
  const text = GAME_END_TEXT[e.code];
  const [bg, overlay] = windowOf(text);
  ctx.emit({ type: 'gameEnd', code: e.code, text, bg, overlay, credits: e.code === GAME_END.win });
  return e;
}
