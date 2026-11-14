// Состояния каталога этапа 14, кусок В (окна): правки именованных полей стартового состояния. Смотреть в видах win-*
// лаборатории (src/app/panels/windows-lab.ts) и на странице игры (Escape в провинции). Правил игры здесь нет.
import { menOf, type GameState, type Man } from '../../src/core/index.ts';
import type { BuiltState } from './index.ts';

const PROV_25 = 0x19; // число: провинция 25 (Halls of Freedom)
const FOREIGN = 1, TRIBE_6 = 6; // число: племя 1 (Axocopan; консоль эталона `man spearman 1 10`), племя 6 (Emulate выключена 📖)

/** n копий людей игрока (племя 0) в список племени t провинции 25: те же места и касты, свои номера (Man.index +0x96). */
function foreigners(s: GameState, t: number, n: number): GameState {
  const p = s.save.game.realm.provinces.items[PROV_25];
  const all = p.men.flatMap(menOf);
  let next = all.reduce((m, x) => Math.max(m, x.index), 0) + 1;
  p.men[t].singles.push(...menOf(p.men[0]).slice(0, n).map((m): Man => ({ ...structuredClone(m), tribe: t, index: next++ })));
  return s;
}

export const WINDOW_STATES: readonly BuiltState[] = [
  {
    id: 'prov-hostiles',
    title: 'провинция 25: чужие люди (окно выхода cVOProvExit)',
    description: 'В список людей племени 1 провинции 25 (cProvince +0x40b98 + 0x30 📖) добавлены 10 копий людей игрока ' +
      '(как консоль эталона `man spearman 1 10` ✅ кадры provexit-*): hostilesPresent ≠ 0 — Escape и кнопка map.raw открывают окно ' +
      '«Gods do not favour you. Do you surrender?» вместо выхода в Realm.',
    build(s) { return foreigners(s, FOREIGN, 10); }, // число: 10 человек — как консоль эталона
  },
  {
    id: 'prov-hostiles-tribe6',
    title: 'провинция 25: люди племени 6 (Emulate выключена)',
    description: 'В список людей племени 6 провинции 25 добавлены 3 копии людей игрока: в окне выхода кнопка Emulate серая ' +
      '(cVOProvExit Disable: Prophecy и FUN_08147e70(+0x40cb8) ≠ 0 📖; рецепт эталона `man cortes 6 3` не снят).',
    build(s) { return foreigners(s, TRIBE_6, 3); }, // число: 3 человека — рецепт notes/windows-exit.md
  },
];
