// Состояние каталога этапа 34, замечания 4, 5, 8 (клавиши выбора по касте, группы по цифрам, Province Info): новая партия,
// у людей провинции 25 подняты биты наборов +0xfa (как после Ctrl + цифра — FUN_081bf900): группа 1 — бойцы-одиночки (42),
// группа 2 — рабы без работы. Наборы при входе собираются из битов заново (Man_PlaceOnMap, combat/team.ts) — так их хранит и
// сохранение. Правка полей (бит +0xfa), а не команда: каталог собирается без карт провинций, а manSetStore требует открытую
// провинцию с картой.
// Модуль `states` — слой sim: знает только ядро. Изъян замечаний — в переводе событий браузера (DOM → eKeyCode): лаборатория шлёт
// коды клавиш в обход DOM, его не показывает; клавиши жать на /play.html после Load этого состояния (или в лаборатории view=play).
import { CASTES, readSave, saveGame, startNewGame, type GameState, type Man } from '../../src/core/index.ts';
import type { BuiltState } from './index.ts';

const HOME = 25; // число: Halls of Freedom — своя на старте Prophecy (init.dat ✅)
const PLAYER = 0; // число: племя игрока Prophecy
const caste = (n: string): number => CASTES.indexOf(n);
const SOLDIERS = new Set(['Swordsman', 'Spearman', 'Archer'].map(caste)); // набор 7 (Alt + f)

/** Группа 1 (набор 0) — бойцы-одиночки 25; группа 2 (набор 1) — рабы без работы (набор 2 выбора по касте, Alt + u). */
export function keysGroups(s: GameState): { g1: number[]; g2: number[] } {
  const singles = s.save.game.realm.provinces.items[HOME].men[PLAYER].singles.filter((m: Man) => m.cur[0] > 0);
  return {
    g1: singles.filter(m => SOLDIERS.has(m.casteField)).map(m => m.index),
    g2: singles.filter(m => m.casteField === caste('Slave') && !(m.workBuilding ?? 0)).map(m => m.index),
  };
}

export const KEYS34_STATES: readonly BuiltState[] = [{
  id: 'fb34-keys',
  title: 'Клавиши: группы 1 (бойцы) и 2 (рабы без работы) запомнены (замечания 4, 5, 8)',
  description: 'Новая партия; у людей 25 биты наборов +0xfa: набор 0 — 42 бойца-одиночки, набор 1 — рабы без работы (как ' +
    'Ctrl+1 / Ctrl+2, FUN_081bf900). В 25: 1 — бойцы, 2 — рабы, 1 и Alt+Shift+2 — все вместе, 9 — никого; Alt+f / Alt+u — по касте; i — Province Info ' +
    '(✅ эталон 34a-keys). Раскладка любая (клавиши — по месту). Смотреть: view=play с модулями игры и cmd=enterProvince:province=25.',
  build(start: GameState) {
    const s = startNewGame(start);
    const { g1, g2 } = keysGroups(s);
    const by = new Map(s.save.game.realm.provinces.items[HOME].men[PLAYER].singles.map(m => [m.index, m]));
    for (const [k, men] of [g1, g2].entries()) for (const i of men) { const m = by.get(i)!; m.unkFa |= 1 << k; } // число: бит набора k (+0xfa)
    s.save = readSave(saveGame(s));
    return s;
  },
}];
