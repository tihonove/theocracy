// Доступность кнопок Caravan Command Panel (этап 16, кусок Б): условия — исполнитель Realm (canOrder, src/realm/commands.ts;
// FUN_081ab710: FUN_0812db60 / FUN_0812dbe0 / FUN_0812dc50 / FUN_0812dca0). Только с настоящим модулем Realm; на заглушке —
// undefined (все кнопки доступны, приказ — событие unhandled ❓).
import type { GameState, ModuleSet, Params, SimContext } from '../../core/index.ts';
import { canOrder, realmCtx } from '../../realm/index.ts';
import type { RealmPanelCtx } from './realm.ts';

export function unitOrderCheck(state: GameState, modules: ModuleSet | undefined, params: Params): RealmPanelCtx['canOrder'] {
  if (modules?.realm?.impl !== 'original') return undefined; // набора модулей нет (вид лаборатории без партии) — как заглушка
  return (unit, province, kind) => {
    const u = state.save.game.realm.realmUnits.items[unit];
    if (!u || !state.save.game.realm.provinces.items[province]) return false;
    // запрос без последствий: события и команды некуда (canOrder только читает состояние)
    const ctx: SimContext = { params, rng: state.rng.main, emit: () => {}, dispatch: () => {} };
    return canOrder(realmCtx(state, ctx), u, province, kind);
  };
}
