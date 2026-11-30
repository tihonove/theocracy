// Честность своего ИИ (правило этапов 43–46): он ходит ТЕМИ ЖЕ командами ядра, что игрок, от имени своего племени, и не
// берёт людей из «армии числом». Здесь — два списка и проверка; составная реализация (index.ts) пропускает команды своего
// ИИ только через неё, тест честности этапов 44–46 проверяет прогон по тем же спискам.

import type { Command } from '../core/index.ts';

/** Разрешённые команды своего ИИ — список проекта (stages/43-ai2-design/out/design.md §2.10, разбор по командам — §1.4):
 *  команды игрока, годные для закрытой провинции и Realm. Не входят: время и экран, приказы людям открытой провинции (их
 *  отдаёт оригинальный боевой ИИ), наместник и его ползунки (Governor_Run идёт только у игрока — свой ИИ назначает сам),
 *  `cast` (вне открытой провинции жрецы не действуют), шов «армии числом». Меняется только вместе с проектом. */
export const PLAYER_COMMANDS: ReadonlySet<string> = new Set([
  // экономика
  'build', 'demolish', 'assignWorkers', 'educate', 'educationCount', 'upgradePalace', 'setStoreLimit', 'trashResource',
  // магия: пирамида
  'sacrifice', 'ceremony',
  // Realm: отряды, караваны, дипломатия
  'march', 'unitEnter', 'unitGo', 'unitTent', 'caravanTrade', 'caravanCargo', 'caravanDump', 'diplomacy', 'diplomacyOffer',
]);

/** Шов «армии числом» оригинального ИИ (cEmpireAI: шаг автомата, AddForce, ArmyToUnit, SpawnArmy, PlaceWorkers) — то, чем
 *  оригинал создаёт людей из числа и число из людей. Для племён своего ИИ они не исполняются (index.ts). */
export const NUMBER_COMMANDS: ReadonlySet<string> = new Set([
  'aiEmpireStep', 'aiAddForce', 'aiArmyToUnit', 'aiSpawnArmy', 'aiPlaceWorkers',
]);

/** Почему команду `c` своего ИИ племени `tribe` нельзя исполнить; null — можно. */
export function dishonest(c: Command, tribe: number): string | null {
  if (!PLAYER_COMMANDS.has(c.type)) return `ai2: «${c.type}» — не команда игрока`;
  const who = (c as { tribe?: number }).tribe;
  if (who !== tribe) return `ai2: команда от имени племени ${who}, а думает племя ${tribe}`;
  return null;
}
