// Свой ИИ (этапы 43–46) — вторая настоящая реализация шва `ai` ядра (AiModule, src/core/seams.ts), `ai=own`. Это НОВЫЙ
// модуль: формул оригинала у него нет; правила игры он не меняет — ходит теми же командами, что игрок (honesty.ts), людей
// берёт только настоящих. Проект — stages/43-ai2-design/out/design.md.
//
// Реализация составная (решено без человека, STAGE.md этапа 43, журнал):
//   - племена 0…5, кроме игрока (params.ts OWN_TRIBES), решает свой ИИ: think — слои province.ts (хозяйство, этап 44) и
//     realm.ts (держава, этап 45); шов «армии числом» (honesty.ts NUMBER_COMMANDS) и «числовые» вход/выход игрока
//     (AISpawnArmy/AIPlaceWorkers, AIMenToArmy) для них не исполняются — людей из числа свой ИИ не создаёт;
//   - племена 6 (испанцы) и 7 (нейтралы) — делегат: оригинальный ИИ державы, переданный сборкой (src/registry.ts) как
//     реализация того же шва `AiModule` (модуль `ai` отсюда не импортируется); его команды (aiEmpireStep и др.) исполняет он же;
//   - боевой ИИ провинции (provinceFrame, battleSetup, battleInit, refCount, сброс при выходе) — оригинальный (этап 17):
//     сборка надевает его поверх составной (withTactics), как и на оригинальный ИИ.
// Этап 43: свой ИИ пустой — think своих племён отдаёт [].

import { AI_TRIBES, type AiModule, type AiObservation, type Command, type GameState, type SimContext } from '../core/index.ts';
import { AI2_PARAMS, OWN_TRIBES } from './params.ts';
import { dishonest, NUMBER_COMMANDS } from './honesty.ts';
import { provinceLayer } from './province.ts';
import { realmLayer } from './realm.ts';

/** Решения своего ИИ за сутки для одного племени. */
export type OwnThink = (obs: AiObservation, ctx: SimContext) => readonly Command[];

/** Племя ведёт свой ИИ: 0…5 и не игрок. */
export function isOwnTribe(s: Readonly<GameState>, tribe: number): boolean {
  return tribe >= 0 && tribe < OWN_TRIBES && tribe !== s.save.game.playerTribe;
}

/** Сутки своего ИИ: хозяйство провинций, затем держава. */
export function ownThink(obs: AiObservation, ctx: SimContext): Command[] {
  return [...provinceLayer(obs, AI2_PARAMS, ctx), ...realmLayer(obs, AI2_PARAMS, ctx)];
}

const ownerOf = (s: GameState, province: number): number | undefined => s.save.game.realm.provinces.items[province]?.owner;

/** Составная реализация `ai=own`. `delegate` — ИИ державы для племён 6, 7 (оригинальный); `think` — свой (для тестов —
 *  подменяемый). */
export function ownAi(delegate: AiModule, think: OwnThink = ownThink): AiModule {
  return {
    impl: 'own',
    think(obs, ctx) {
      if (!isOwnTribe(obs.state, obs.tribe)) return delegate.think(obs, ctx);
      const out: Command[] = [];
      for (const c of think(obs, ctx)) {
        const why = dishonest(c, obs.tribe);
        if (why) ctx.emit({ type: 'unhandled', command: c, reason: why });
        else out.push(c);
      }
      return out;
    },
    command(s, c, ctx) {
      if (NUMBER_COMMANDS.has(c.type) && isOwnTribe(s, (c as { tribe: number }).tribe)) {
        // шаг автомата своему племени никто не шлёт — если прислали, ядро покажет «не исполнено»; остальное (Realm: аннексия
        // — AISpawnArmy/AIPlaceWorkers, AddForce, ArmyToUnit) — исполнено «ничем»: у своего ИИ людей из числа нет
        return c.type !== 'aiEmpireStep';
      }
      return delegate.command?.(s, c, ctx) ?? false;
    },
    provinceEnter(s, province, ctx) {
      const owner = ownerOf(s, province);
      if (owner !== undefined && isOwnTribe(s, owner)) return; // люди своего ИИ уже в провинции — AISpawnArmy не нужен
      delegate.provinceEnter?.(s, province, ctx);
    },
    provinceLeave(s, province, ownerAtEnter, ctx) {
      // владелец, чей ИИ забирает людей, — как у оригинала (cProvince::vslot2): нынешний, если он ИИ, иначе — при входе
      const now = ownerOf(s, province);
      const owner = now !== undefined && now < AI_TRIBES && now !== s.save.game.playerTribe ? now : ownerAtEnter;
      if (isOwnTribe(s, owner)) return; // AIMenToArmy не нужен: люди своего ИИ остаются людьми
      delegate.provinceLeave?.(s, province, ownerAtEnter, ctx);
    },
  };
}

export { AI2_PARAMS, OWN_TRIBES, type Ai2Params } from './params.ts';
export { dishonest, NUMBER_COMMANDS, PLAYER_COMMANDS } from './honesty.ts';
