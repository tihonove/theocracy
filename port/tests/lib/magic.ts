// Общее для тестов магии: партия Prophecy (init.dat), параметры selap.txt, провинция игрока, пирамида и люди в ней —
// подмостки тестов (не логика порта).
import { BUILDING_TYPES, CASTE_COUNT, type Building, type GameState, type Man, type Province } from '../../src/core/index.ts';
import { casteId, consoleMan, ctxOf, hall, hallIndex, selap, start, withParams, type TestCtx } from './economy.ts';

export { casteId, ctxOf, hall, hallIndex, selap, start, withParams, type TestCtx };

/** Пирамида типа `name` (готовая, пустая) в провинции p: свободный хэндл, поля пирамиды нулевые (как конструктор 0x81b9ab0). */
export function addPyramid(p: Province, name: string, tribe = 0): Building {
  const type = BUILDING_TYPES.indexOf(name);
  if (type < 0) throw new Error(`нет типа ${name}`);
  const index = Math.max(0, ...p.buildings.map(b => b.index)) + 1;
  const z = (n: number) => new Array<number>(n).fill(0);
  const b: Building = {
    type, index, tribe, x: 1, y: 1, w: 5, h: 5, stage: 0, unkC: 0, unk19: 0, stock: z(7), needLeft: z(7), assignedMen: z(CASTE_COUNT),
    capacity: 0, constructTicksLeft: 0, constructResource: 0, menInside: 0, workers: [], underConstruction: 0, unkB9: 0,
    school: { learnTimer: 0, educatedCaste: CASTE_COUNT, educateCount: 0 },
    pyramid: { unk230: 0, victimsLeft: z(CASTE_COUNT), manaPerVictim: z(CASTE_COUNT), tail: [0, 0, 0] },
  };
  p.buildings.push(b);
  return b;
}

/** Человек касты `caste` внутри здания b (назначен на работу в нём — как раб или жрец в пирамиде). */
export function manInside(s: GameState, p: Province, b: Building, caste: string, opts: { xp?: number; sphere?: number; assign?: boolean } = {}): Man {
  const m = consoleMan(s, p, caste, b.tribe);
  m.xp = opts.xp ?? 0;
  if (opts.sphere !== undefined) m.sphere = opts.sphere;
  m.cur[0] = Math.max(1, m.cur[0]);
  m.doing = 0;
  m.building = b.index;
  b.workers.push(m.index);
  b.menInside++;
  if (opts.assign !== false) { m.workBuilding = b.index; b.assignedMen[m.caste]++; } else delete m.workBuilding;
  return m;
}

/** Жрец сферы `sphere` в провинции (не в здании). */
export function priest(s: GameState, p: Province, sphere: number, opts: { xp?: number; high?: boolean } = {}): Man {
  const caste = ['JudasPriest', 'JudasPriest2', 'JudasPriest3', 'JudasPriest4', 'JudasPriest5'][sphere];
  const m = consoleMan(s, p, caste, 0);
  m.sphere = sphere; m.xp = opts.xp ?? 0; m.isHighPriest = opts.high ? 1 : 0; m.doing = 0; m.cur[0] = Math.max(1, m.cur[0]);
  delete m.workBuilding;
  return m;
}

export const SUN = 0, MOON = 1, STARS = 2, NATURE = 3, SOUL = 4;
