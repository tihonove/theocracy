// Состояния каталога этапа 77, замечание 47 (stages/77-commanders-stuck/out/research.md): «при атаке командиры стоят, воины
// ходят». Новая партия (startNewGame), своя 25: командир Comm1 №1612 (строевой) с отрядом мечников — в точке входа 25 (как
// войско, пришедшее из Realm), все «сохранены шедшими» (doing 1) — как люди точки входа в сохранении человека save07 (100 из
// 176 — doing 1). Вход в 25 ставит их волной от клетки точки (FUN_081c6500 📖: у отряда — подчинённые, затем командир) —
// командир с краю, зажат своими (5 из 8 соседних клеток). Правка порта (этап 77): при входе они стоят (doing 0 ✅ эталон
// oracle/one), командир с подчинёнными просит путь без проверки соседей (FUN_0809c660 → FUN_08153360(…, 0) 📖), упёршийся —
// приказ заново (FUN_080a85d0, 0x80a19ef 📖 ✅), не охрана. Смотреть: вид play со входом в 25, выделить 1612, «идти».
// Модуль `states` — слой sim: знает только ядро.
import { startNewGame, type GameState, type Man } from '../../src/core/index.ts';
import type { BuiltState } from './index.ts';

const HOME = 25; // число: Halls of Freedom — своя на старте Prophecy
const TRIBE = 0; // число: племя игрока
export const C77_LEADER = 1612; // число: Comm1 провинции 25 (init.dat; командир отряда A эталона x69-circles)
const SWORDSMAN = 26; // число: каста мечника (CASTES)
const WALK = 1; // число: doing 1 — идёт (сохранён в шаге)
const VOID = 0xffff; // число: x = y = 0xffff — места нет (cMan +0xeb/+0xed)
export const C77_MEMBERS = 12; // число: все 12 мечников-одиночек 25 (у человека в отряде 760 — 32)

/** Отряд 1612 из C77_MEMBERS мечников — в точку входа `entry` 25: без места, doing 1. */
export function c77Entry(start: GameState, entry = 0): GameState {
  const s = startNewGame(start);
  const p = s.save.game.realm.provinces.items[HOME], l = p.men[TRIBE];
  const g = l.groups.find(x => x.leader.index === C77_LEADER);
  if (!g) throw new Error(`c77: нет командира ${C77_LEADER}`);
  const e = p.enterPositions[entry];
  if (!e) throw new Error(`c77: нет точки входа ${entry} у 25`);
  const members = l.singles.filter(m => m.caste === SWORDSMAN && !m.building && !m.workBuilding).slice(0, C77_MEMBERS);
  if (members.length < C77_MEMBERS) throw new Error('c77: мало мечников-одиночек');
  l.singles.push(...g.members); // прежний отряд — в одиночки
  l.singles = l.singles.filter(m => !members.includes(m));
  l.groups = l.groups.filter(x => x !== g);
  e.men.groups.push({ leader: g.leader, members });
  for (const m of [g.leader, ...members] as Man[]) { m.x = VOID; m.y = VOID; m.doing = WALK; m.unkF8 &= 0xf0; } // число: младшие 4 бита — подклетка
  return s;
}

export const C77_STATES: readonly BuiltState[] = [
  {
    id: 'c77-entry',
    title: 'Командир Comm1 с отрядом в точке входа 25 — после входа зажат своими (сохранены шедшими)',
    description: `Новая партия, своя 25: Comm1 №${C77_LEADER} (строевой) с ${C77_MEMBERS} мечниками — в точке входа 0 провинции 25, без ` +
      'места, doing 1 (как люди точки входа в сохранении человека save07). Вход в 25 ставит их волной от точки, командира — после ' +
      'подчинённых (с краю, 5 из 8 соседних клеток заняты своими); все стоят (doing 0). Приказ командиру «идти» — путь без проверки ' +
      'соседей, ждёт, пока свои разойдутся, и идёт; в охрану не уходит (замечание 47, этап 77). ' +
      `Смотреть: view=play&state=built/c77-entry&cmd=enterProvince:province=${HOME}.`,
    build: s => c77Entry(s),
  },
];
