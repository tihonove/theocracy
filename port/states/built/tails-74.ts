// Состояния каталога этапа 74, п. 4 (stages/74-tails/out/research.md, «4. Знак жреца»): знак сферы верховного жреца
// (data/8/gl<сфера>.sp1) у оригинала рисуется только вне леса — cMan::Paint 0x8099c00, ветка +0xe8 == 0 (0x809a687) 📖.
// Новая партия, провинция 25 (своя на старте Prophecy); жрецы — «консольные» (createManObject, как `man starpriest 0 1`
// эталона), верховный — как vslot34 (isHighPriest = 1, poisonImmune = 1; ai/men.ts). Модуль `states` — слой sim: знает только ядро.
import {
  addManToList, createManObject, manIndexAllocator, readSave, saveGame, startNewGame, type GameState, type Man,
} from '../../src/core/index.ts';
import type { BuiltState } from './index.ts';
import { FB71_MITEM_AT, FB71_MITEM_FOREST_AT } from './feedback-71.ts';

const HOME = 25; // число: Halls of Freedom — своя на старте Prophecy
const TRIBE = 0; // число: племя игрока
const STAR_PRIEST = 22; // число: каста cMan_JudasPriest3 (жрец звёзд, сфера 2 — CASTES)
const SUN_PRIEST = 0; // число: каста cMan_JudasPriest (жрец солнца, сфера 0)
const PLACED = 3, ALIVE_BIT = 0x10000; // число: +0xfc «стоит на карте», бит «жив» tribeMask — как addMan (magic.ts)
/** Клетка леса — та же, что у предмета в лесу этапа 71 (карта 25: клетка земли под человеком == 3 ✅ кадр items-save02). */
export const T74_FOREST_AT = FB71_MITEM_FOREST_AT;
/** Клетки вне леса — свободная земля у столбика предметов этапа 71 (FB71_MITEM_AT, первые две). */
export const T74_OPEN_AT: readonly { x: number; y: number }[] = FB71_MITEM_AT.slice(0, 2).map(([x, y]) => ({ x, y })); // число: две клетки вне леса

function priest(s: GameState, idx: () => number, caste: number, at: { x: number; y: number }, env: Parameters<BuiltState['build']>[1]): Man {
  const m = createManObject(caste, TRIBE, idx(), s.save.game.tribes[TRIBE].unkRect, env!.params, s.rng.main);
  Object.assign(m, { x: at.x, y: at.y, voidPosReason: PLACED, unk1a0: ((1 << TRIBE) | ALIVE_BIT) >>> 0, isHighPriest: 1, poisonImmune: 1 });
  addManToList(s.save.game.realm.provinces.items[HOME].men[TRIBE], m);
  return m;
}

export const T74_STATES: readonly BuiltState[] = [
  {
    id: 't74-priest-forest',
    title: 'Верховный жрец в лесной клетке 25: знака сферы нет, только флажок (этап 74, п. 4)',
    description: `Новая партия, в 25 верховный жрец звёзд на клетке леса (${T74_FOREST_AT.x}, ${T74_FOREST_AT.y}) — у оригинала ` +
      'там только флажок (cMan::Paint 0x8099c00: знак — в ветке +0xe8 == 0) 📖; для сравнения вне леса верховный жрец звёзд ' +
      `(${T74_OPEN_AT[0]!.x}, ${T74_OPEN_AT[0]!.y}) и солнца (${T74_OPEN_AT[1]!.x}, ${T74_OPEN_AT[1]!.y}) — со знаком над головой. ` +
      'Клетки и жрецы — свои (подмостки) ❓. Смотреть: view=play, cmd=enterProvince:province=25.',
    build: (s0, env) => {
      if (!env?.params) throw new Error('состояние этапа 74: нужен env.params');
      const s = startNewGame(s0), idx = manIndexAllocator(s.save);
      priest(s, idx, STAR_PRIEST, T74_FOREST_AT, env);
      priest(s, idx, STAR_PRIEST, T74_OPEN_AT[0]!, env);
      priest(s, idx, SUN_PRIEST, T74_OPEN_AT[1]!, env);
      s.save = readSave(saveGame(s));
      return s;
    },
  },
];
