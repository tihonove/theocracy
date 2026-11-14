// СГЕНЕРИРОВАНО stages/8-combat/src/gen_anims.ts из статических инициализаторов cMan_* (псевдокод этапа 4) и файлов
// install/data/mananim/*.idx. Не править руками. Что откуда — в шапке скрипта.

/** Анимация: n — endFrame (строк .idx), sound — кадры со звуком (столбец 2), events — [кадр, событие] (столбец 3: 1 выстрел,
 *  2 удар, 4/8 заклинание). */
export interface ManAnim { n: number; sound: readonly number[]; events: readonly (readonly [number, number])[] }

/** По касте → по shape (+0xb1) → по doing (ключ анимации). null — у касты нет анимаций (9, 11, 12). */
export const MAN_ANIMS: readonly (readonly Readonly<Record<number, ManAnim>>[] | null)[] = [
  [ // 0 sunpriest
    { 0: { n: 8, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 52, sound: [0], events: [] }, 7: { n: 60, sound: [], events: [[49,8]] } },
  ],
  [ // 1 spearman
    { 0: { n: 8, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 45, sound: [0], events: [] }, 4: { n: 9, sound: [6], events: [[4,2]] }, 5: { n: 19, sound: [15], events: [[11,1]] } },
  ],
  [ // 2 jaguar
    { 0: { n: 12, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 41, sound: [0], events: [] }, 4: { n: 24, sound: [4], events: [[11,2]] } },
  ],
  [ // 3 shadow
    { 0: { n: 8, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 10, sound: [0], events: [] }, 4: { n: 10, sound: [5], events: [[5,2]] }, 9: { n: 10, sound: [], events: [] } },
  ],
  [ // 4 stone
    { 0: { n: 8, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 70, sound: [0], events: [] }, 4: { n: 10, sound: [8], events: [[5,2]] }, 9: { n: 70, sound: [], events: [] } },
  ],
  [ // 5 magicitem
    { 0: { n: 1, sound: [], events: [] } },
  ],
  [ // 6 archer
    { 0: { n: 20, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 47, sound: [0], events: [] }, 5: { n: 23, sound: [18], events: [[18,1]] } },
  ],
  [ // 7 governor
    { 0: { n: 8, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 50, sound: [0], events: [] } },
  ],
  [ // 8 builder
    { 0: { n: 22, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 46, sound: [0], events: [] } },
  ],
  null, // 9
  [ // 10 commander
    { 0: { n: 8, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 45, sound: [0], events: [] }, 4: { n: 8, sound: [7], events: [[4,2]] } },
  ],
  null, // 11
  null, // 12
  [ // 13 cortes
    { 0: { n: 8, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 46, sound: [0], events: [] }, 4: { n: 8, sound: [5], events: [[4,2]] } },
  ],
  [ // 14 craftsman
    { 0: { n: 8, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 47, sound: [0], events: [] } },
  ],
  [ // 15 farmer
    { 0: { n: 8, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 45, sound: [0], events: [] } },
  ],
  [ // 16 gun
    { 0: { n: 7, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 66, sound: [0], events: [] }, 5: { n: 20, sound: [16], events: [[16,1]] } },
  ],
  [ // 17 knight
    { 0: { n: 12, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 59, sound: [0], events: [] }, 4: { n: 16, sound: [12], events: [[11,2]] } },
  ],
  [ // 18 musketeer
    { 0: { n: 8, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 54, sound: [0], events: [] }, 5: { n: 29, sound: [9], events: [[9,1]] } },
  ],
  [ // 19 woodc
    { 0: { n: 22, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 47, sound: [0], events: [] } },
  ],
  [ // 20 miner
    { 0: { n: 22, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 47, sound: [0], events: [] } },
  ],
  [ // 21 moonpriest
    { 0: { n: 8, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 52, sound: [0], events: [] }, 7: { n: 83, sound: [], events: [[78,8]] } },
  ],
  [ // 22 starpriest
    { 0: { n: 8, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 52, sound: [0], events: [] }, 7: { n: 75, sound: [], events: [[71,8]] } },
  ],
  [ // 23 naturepriest
    { 0: { n: 8, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 52, sound: [0], events: [] }, 7: { n: 85, sound: [], events: [[78,8]] } },
  ],
  [ // 24 soulpriest
    { 0: { n: 19, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 52, sound: [0], events: [] }, 7: { n: 64, sound: [], events: [[55,8]] } },
  ],
  [ // 25 slave slavewood slavestone slavecorn slavemeat slavegold slavefish slavejade
    { 0: { n: 21, sound: [], events: [] }, 1: { n: 7, sound: [], events: [] }, 2: { n: 46, sound: [0], events: [] } },
    { 0: { n: 8, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 50, sound: [0], events: [] } },
    { 0: { n: 8, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 42, sound: [0], events: [] } },
    { 0: { n: 8, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 48, sound: [0], events: [] } },
    { 0: { n: 8, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 48, sound: [0], events: [] } },
    { 0: { n: 8, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 42, sound: [0], events: [] } },
    { 0: { n: 8, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 52, sound: [0], events: [] } },
    { 0: { n: 8, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 42, sound: [0], events: [] } },
  ],
  [ // 26 swordsman
    { 0: { n: 20, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 47, sound: [0], events: [] }, 4: { n: 11, sound: [9], events: [[5,2]] } },
  ],
  [ // 27 chpriest
    { 0: { n: 21, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 45, sound: [0], events: [] }, 7: { n: 8, sound: [4], events: [[4,8]] } },
  ],
  [ // 28 lamaempty lamaloaded
    { 0: { n: 8, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 46, sound: [0], events: [] } },
    { 0: { n: 8, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 46, sound: [0], events: [] } },
  ],
  [ // 29 moj
    { 0: { n: 21, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 45, sound: [0], events: [] }, 4: { n: 8, sound: [0], events: [] } },
  ],
  [ // 30 lamadriver
    { 0: { n: 8, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 50, sound: [0], events: [] } },
  ],
  [ // 31 spy
    { 0: { n: 21, sound: [], events: [] }, 1: { n: 15, sound: [], events: [] }, 2: { n: 46, sound: [0], events: [] } },
  ],
  [ // 32 trader
    { 0: { n: 22, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 51, sound: [0], events: [] } },
  ],
  [ // 33 herosw
    { 0: { n: 8, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 46, sound: [0], events: [] }, 4: { n: 8, sound: [7], events: [[7,2]] } },
  ],
  [ // 34 herosp
    { 0: { n: 8, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 50, sound: [0], events: [] }, 4: { n: 8, sound: [5], events: [[3,2]] }, 5: { n: 13, sound: [6], events: [[6,1]] } },
  ],
  [ // 35 heroar
    { 0: { n: 20, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 46, sound: [0], events: [] }, 5: { n: 23, sound: [19], events: [[19,1]] } },
  ],
  [ // 36 bigknight
    { 0: { n: 12, sound: [], events: [] }, 1: { n: 7, sound: [], events: [] }, 2: { n: 59, sound: [0], events: [] }, 4: { n: 15, sound: [12], events: [[10,2]] } },
  ],
  [ // 37 bigmusketeer
    { 0: { n: 8, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 52, sound: [0], events: [] }, 5: { n: 29, sound: [9], events: [[9,1]] } },
  ],
  [ // 38 vampire
    { 0: { n: 20, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 46, sound: [0], events: [] }, 7: { n: 12, sound: [6], events: [[7,8]] } },
  ],
  [ // 39 bigvampire
    { 0: { n: 18, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 46, sound: [0], events: [] }, 7: { n: 13, sound: [6], events: [[9,8]] } },
  ],
  [ // 40 dragonkiller
    { 0: { n: 9, sound: [], events: [] }, 1: { n: 8, sound: [], events: [] }, 2: { n: 46, sound: [0], events: [] }, 5: { n: 26, sound: [21], events: [[25,1]] } },
  ],
  [ // 41 dog
    { 0: { n: 1, sound: [], events: [] }, 1: { n: 1, sound: [], events: [] }, 2: { n: 1, sound: [], events: [] } },
  ],
];
