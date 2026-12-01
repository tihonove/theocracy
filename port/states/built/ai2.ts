// Состояния каталога этапа 44 (свой ИИ, хозяйство): новая партия Prophecy, свои племена 1…5 уже материализованы
// (команда ai2Materialize набором env.own — тем же путём, что в первые сутки при ai=own, design.md §2.3 этапа 43), и у
// ОДНОГО племени хозяйство испорчено правкой полей — «трудный старт», с которым правила хозяйства (src/ai2) должны
// справиться. Каждое состояние трогает только своё племя, поэтому сценарии этапа (tests/ai2/scenarios.test.ts) могут
// собирать несколько состояний в одну партию (хозяйства провинций не связаны: еда и люди между провинциями не ходят,
// свой ИИ этапа 44 не воюет).
// Правка полей (смысл — src/core/save/types.ts, stages/4-balance/out/structs.md 📖): запасы Building.stock (+0x1a) и груз
// людей Man.cargo; «снести» — те же поля, что меняет снос (Building_Demolish 0x81b8800 📖: стадия 3, unkB9 = 1, запас 0,
// люди выходят); «убрать людей» — из списков провинции (как после гибели).
// Модуль `states` — слой sim: знает только ядро; набор модулей своего ИИ приходит через env (BuildEnv.own).

import {
  BUILDING_TYPES, menOf, RESOURCE_NAMES, startNewGame, stepInPlace,
  type Building, type Command, type GameState, type Province,
} from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';

const res = (n: (typeof RESOURCE_NAMES)[number]): number => RESOURCE_NAMES.indexOf(n);
const CORN = res('corn'), MEAT = res('meat'), WOOD = res('wood'), STONE = res('stone');
const OWN = [1, 2, 3, 4, 5]; // число: племена своего ИИ в Prophecy (игрок — 0)
const RUINS = 3; // число: стадия «развалины» (Building_Demolish: stage = 3)
const KEEP_EVERY = 5; // число: «мало людей» — остаётся каждый пятый боец (своё, не баланс)
const SCHOOLS = ['School1', 'School2', 'School3', 'Schoolb1', 'Schoolb2', 'Schoolb3'];
const FARMS = ['Farm1', 'Farm2', 'Farm3', 'Ranch', 'Boathouse'];
const STORES = ['Store1', 'Store2', 'Store3', 'Mstore'];

/** Новая партия, свои племена материализованы набором env.own (ai=own). */
function materialized(start: GameState, env?: BuildEnv): GameState {
  if (!env?.own || !env.world) throw new Error('состояние своего ИИ: нужен BuildEnv.own и BuildEnv.world (src/lab/build-env.ts)');
  const s = startNewGame(start);
  env.own.economy.loaded?.(s, env.params);
  stepInPlace(s, { dtUs: 0, commands: OWN.map(tribe => ({ type: 'ai2Materialize', tribe }) as Command) }, env.own, env.params, env.world);
  return s;
}

const provincesOf = (s: GameState, tribe: number): Province[] => s.save.game.realm.provinces.items.filter(p => p.owner === tribe);
const own = (p: Province) => p.buildings.filter(b => b.tribe === p.owner && !b.unkB9);
const named = (b: Building, names: readonly string[]) => names.includes(BUILDING_TYPES[b.type]);

/** Поля сноса (Building_Demolish): развалины, снесено, запас 0, назначенные и вошедшие выходят. */
function knockDown(p: Province, b: Building): void {
  if (!b.underConstruction) b.stage = RUINS;
  b.underConstruction = 0; b.unkB9 = 1; b.stock.fill(0);
  for (const m of menOf(p.men[b.tribe] ?? { groups: [], singles: [] })) {
    if (m.building === b.index) m.building = 0;
    if (m.workBuilding === b.index) m.workBuilding = 0;
  }
  b.assignedMen.fill(0); b.workers = []; b.menInside = 0;
}

/** Обнулить ресурсы `rs` в постройках и у людей провинции. */
function zero(p: Province, rs: readonly number[]): void {
  for (const b of p.buildings) for (const r of rs) b.stock[r] = 0;
  for (const l of p.men) for (const m of menOf(l)) for (const r of rs) m.cargo[r] = 0;
}

/** Племя, которое портит каждое состояние (сценарии этапа 44 проверяют пороги по нему). */
export const AI2_STATE_TRIBE: Readonly<Record<string, number>> = {
  'ai2-famine': 1, 'ai2-stores-full': 2, 'ai2-no-schools': 3, 'ai2-no-wood': 4, 'ai2-no-farms': 5, // число: племена 1…5
  'ai2-few-people': 1, 'ai2-poor': 2, 'ai2-stores-food': 3, // число: племена 1…3
  'ai2-no-stores': 4, // число: племя 4
};
const T = AI2_STATE_TRIBE;

export const AI2_STATES: readonly BuiltState[] = [
  {
    id: 'ai2-start', title: 'свой ИИ: старт (материализовано)',
    description: 'Новая партия Prophecy, племена 1…5 своего ИИ материализованы (ai2Materialize, design.md §2.3 этапа 43): люди ' +
      'стоят в постройках, но не назначены — с этого начинают правила хозяйства (этап 44).',
    build: materialized,
  },
  {
    id: 'ai2-famine', title: 'свой ИИ: голод (еды нет)',
    description: `Племя ${T['ai2-famine']}: кукуруза и мясо в постройках и у людей всех его провинций — 0 (Building.stock, Man.cargo 📖).`,
    build(start, env) { const s = materialized(start, env); for (const p of provincesOf(s, T['ai2-famine'])) zero(p, [CORN, MEAT]); return s; },
  },
  {
    id: 'ai2-stores-full', title: 'свой ИИ: склады полны',
    description: `Племя ${T['ai2-stores-full']}: готовые склады всех его провинций доведены до вместимости деревом (Building.stock[2] += ` +
      'capacity − Σ запасов 📖) — места нет, работники на добыче работают впустую, пока ИИ не сбросит лишнее.',
    build(start, env) {
      const s = materialized(start, env);
      for (const p of provincesOf(s, T['ai2-stores-full'])) for (const b of own(p)) {
        if (!named(b, STORES) || b.underConstruction) continue;
        const used = b.stock.reduce((a, x) => a + x, 0);
        if (b.capacity > used) b.stock[WOOD] += b.capacity - used;
      }
      return s;
    },
  },
  {
    id: 'ai2-no-schools', title: 'свой ИИ: нет школ',
    description: `Племя ${T['ai2-no-schools']}: все школы (School1–3, Schoolb1–3) его провинций снесены (поля сноса 📖) — школу надо построить.`,
    build(start, env) {
      const s = materialized(start, env);
      for (const p of provincesOf(s, T['ai2-no-schools'])) for (const b of own(p)) if (named(b, SCHOOLS)) knockDown(p, b);
      return s;
    },
  },
  {
    id: 'ai2-no-wood', title: 'свой ИИ: нет лесопилок',
    description: `Племя ${T['ai2-no-wood']}: все лесопилки (Hut) его провинций снесены (поля сноса 📖) — цепочки дерева нет, её надо построить.`,
    build(start, env) {
      const s = materialized(start, env);
      for (const p of provincesOf(s, T['ai2-no-wood'])) for (const b of own(p)) if (named(b, ['Hut'])) knockDown(p, b);
      return s;
    },
  },
  {
    id: 'ai2-no-farms', title: 'свой ИИ: нет ферм',
    description: `Племя ${T['ai2-no-farms']}: все постройки еды (Farm1–3, Ranch, Boathouse) его провинций снесены (поля сноса 📖; ` +
      'их запас пропал) — цепочку еды надо построить, пока запаса складов хватает.',
    build(start, env) {
      const s = materialized(start, env);
      for (const p of provincesOf(s, T['ai2-no-farms'])) for (const b of own(p)) if (named(b, FARMS)) knockDown(p, b);
      return s;
    },
  },
  {
    id: 'ai2-few-people', title: 'свой ИИ: мало людей',
    description: `Племя ${T['ai2-few-people']}: в его провинциях остался каждый ${KEEP_EVERY}-й боец (одиночки-не работники и члены отрядов; ` +
      'лидеры отрядов и работники — все; убраны из списков провинции Province.men 📖) — людей мало, рождений мало.',
    build(start, env) {
      const s = materialized(start, env);
      for (const p of provincesOf(s, T['ai2-few-people'])) {
        const l = p.men[p.owner];
        if (!l) continue;
        let k = 0;
        const keep = () => k++ % KEEP_EVERY === 0;
        l.singles = l.singles.filter(m => m.workBuilding !== undefined || keep());
        for (const g of l.groups) g.members = g.members.filter(keep);
      }
      return s;
    },
  },
  {
    id: 'ai2-poor', title: 'свой ИИ: нет дерева и камня',
    description: `Племя ${T['ai2-poor']}: дерево и камень в постройках и у людей всех его провинций — 0 (Building.stock, Man.cargo 📖): ` +
      'строить не из чего, пока не добудут.',
    build(start, env) { const s = materialized(start, env); for (const p of provincesOf(s, T['ai2-poor'])) zero(p, [WOOD, STONE]); return s; },
  },
  {
    id: 'ai2-stores-food', title: 'свой ИИ: склады полны едой',
    description: `Племя ${T['ai2-stores-food']}: готовые склады всех его провинций доведены до вместимости кукурузой (Building.stock[0] += ` +
      'capacity − Σ запасов 📖) — места нет, а еды впрок больше, чем нужно.',
    build(start, env) {
      const s = materialized(start, env);
      for (const p of provincesOf(s, T['ai2-stores-food'])) for (const b of own(p)) {
        if (!named(b, STORES) || b.underConstruction) continue;
        const used = b.stock.reduce((a, x) => a + x, 0);
        if (b.capacity > used) b.stock[CORN] += b.capacity - used;
      }
      return s;
    },
  },
  {
    id: 'ai2-no-stores', title: 'свой ИИ: нет складов',
    description: `Племя ${T['ai2-no-stores']}: все склады (Store1–3, Mstore) его провинций снесены (поля сноса 📖; их запас пропал) — ` +
      'выработке некуда идти, склад надо построить из того, что лежит в постройках.',
    build(start, env) {
      const s = materialized(start, env);
      for (const p of provincesOf(s, T['ai2-no-stores'])) for (const b of own(p)) if (named(b, STORES)) knockDown(p, b);
      return s;
    },
  },
];
