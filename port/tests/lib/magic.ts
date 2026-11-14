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

// ------------------------------------------------------------------ заклинания на поле (бой + магия настоящие)

import { resolveModules, type GameEvent, type SpellBody } from '../../src/core/index.ts';
import { bodyOf, gridFor, moveCtx, originalCombat, type MoveCtx } from '../../src/combat/index.ts';
import {
  SPELL_CLASSES, buttonOf, magicOf, originalMagic, spellCaster, type ActiveSpell, type SpellClasses,
} from '../../src/magic/index.ts';
import { field, frame, put, type Field } from './move.ts';

export { field, frame, put, type Field };

/** Поле tests/lib/move.ts с настоящими боем и магией (реестр `classes`). */
export function arena(classes: SpellClasses = SPELL_CLASSES, W = 60, H = 60): Field {
  const f = field(W, H);
  f.mods = resolveModules({ combat: 'original', magic: 'original' }, { combat: { original: originalCombat }, magic: { original: () => originalMagic(classes) } });
  return f;
}

const CASTE_OF_SPHERE = ['JudasPriest', 'JudasPriest2', 'JudasPriest3', 'JudasPriest4', 'JudasPriest5'];
/** Жрец сферы на поле (верховный — все 6 кнопок). */
export function priestAt(f: Field, sphere: number, x: number, y: number, opts: { tribe?: number; high?: boolean; dir?: number } = {}): Man {
  const m = put(f, CASTE_OF_SPHERE[sphere], x, y, opts.tribe ?? 0, opts.dir ?? 2);
  m.sphere = sphere; m.isHighPriest = opts.high ? 1 : 0;
  return m;
}

/** Стенд: объект заклинания вручную (без автомата жреца) — create → insert → Spell_Finish → Process до конца. `at` тела
 *  записывает запрошенные клетки по кадрам (геометрия областей). */
export interface Rig { ctx: TestCtx; c: MoveCtx; body: SpellBody; cells: [number, number][][]; sp: ActiveSpell | null; calls: number; events: GameEvent[] }
export function rig(f: Field, classes: SpellClasses = SPELL_CLASSES): Rig {
  const ctx: TestCtx = { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} };
  const c = moveCtx(f.s, f.province, gridFor(f.s, f.province, f.world.terrain)!, ctx);
  const base = bodyOf(c);
  const r: Rig = { ctx, c, body: base, cells: [[]], sp: null, calls: 0, events: ctx.events };
  r.body = { ...base, at: (x, y) => { r.cells[r.cells.length - 1].push([x, y]); return base.at(x, y); } };
  (c as { spells?: unknown }).spells = spellCaster(ctx, classes);
  return r;
}
/** Создать заклинание `no` от жреца с целью; вернуть объект (null — не создан). */
export function make(f: Field, r: Rig, caster: Man, no: number, aim: { man?: number; x?: number; y?: number } = {}): ActiveSpell | null {
  const res = r.c.spells!.create(f.s, f.province, caster, buttonOf(caster.caste, no), { man: aim.man ?? 0, x: aim.x ?? -1, y: aim.y ?? -1 }, 'spell', r.body);
  r.sp = res ? magicOf(f.s.save.game.realm.provinces.items[f.province]).spells.find(x => x.id === res.id) ?? null : null;
  return r.sp;
}
/** insert + Spell_Finish + Process до удаления (или `max` вызовов); `each` — после каждого вызова. Возврат: вызовов Process. */
export function runSpell(f: Field, r: Rig, max = 5000, each?: (k: number, sp: ActiveSpell) => void): number {
  const sp = r.sp!;
  r.c.spells!.insert(f.s, f.province, sp.id);
  r.c.spells!.finish(f.s, f.province, sp.id, r.body);
  for (let k = 1; k <= max; k++) {
    r.cells.push([]);
    const done = r.c.spells!.process(f.s, f.province, sp.id, r.body);
    r.calls = k;
    each?.(k, sp);
    if (done) return k;
  }
  return -1;
}
/** Удары заклинаниями по человеку (события manHit kind 'spell'). */
export const spellHits = (ev: readonly GameEvent[], victim?: number) =>
  ev.filter((e): e is Extract<GameEvent, { type: 'manHit' }> => e.type === 'manHit' && e.kind === 'spell' && (victim === undefined || e.victim === victim));
