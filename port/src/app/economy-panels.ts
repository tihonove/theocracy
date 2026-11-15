// Связка экономики с панелями игры (этап 15): числа мест PanelValueMap и команды кнопок панелей → команды экономики.
// Своих формул нет: каждое число — адаптер app/economy-values.ts (функции port/src/economy/), каждая команда — команда,
// которую исполняет economyCommand (port/src/economy/commands.ts). Работает, только когда экономика партии настоящая
// (`economy=original`); на заглушке места пусты (STUB_VALUES), команды панелей идут ядру как есть (событие unhandled).
//
// Команды-заготовки панелей (stages/14-panels/out/panels.md §3) → экономика:
//   build, demolish, buyGovernor, upgradePalace, train — те же имена и поля (исполняет экономика как есть);
//   assignMen {caste, add}            → assignWorkers {caste, count = назначено (workersPanel) ± 1} — стрелки cVOBldMIB;
//   setEducation {caste}              → educate {caste, count = прежний счётчик школы} — радио школы / дворца;
//   educationCount (стрелки числа рабов пирамиды, этап 16) — исполняет экономика как есть;
//   setGovernor {on}                  → governor {on} — кнопка наместника Province Info;
//   openProvinceInfo                  → provinceInfo — «догон» провинции при открытии Info (Emulate + EatHealBirth);
//   trashResource (Trash Province Info при закрытии, этап 16) — исполняет экономика как есть;
//   остальные (leaveBuilding, menOrder promote/demote, closeProvinceInfo, setStoreLimit) — исполнителя
//   в экономике нет (out/assumptions.md этапа 15): идут как есть.

import type { Command, ModuleSet, Params } from '../core/index.ts';
import { isCommand, type GameState } from '../core/index.ts';
import { buildingByIndex, workersPanel } from '../economy/index.ts';
import { STUB_VALUES, type PanelCtx, type PanelValueName, type PanelValues } from '../view/panels/index.ts';
import { ECONOMY_VALUES, type EconQuery } from './economy-values.ts';

/** Экономика набора модулей настоящая (не заглушка ядра). */
export const economyReal = (m: Pick<ModuleSet, 'economy'> | null | undefined): boolean => !!m && m.economy.impl !== 'stub';

/** Запрос адаптера по контексту панели: провинция панели, выделенная постройка, параметры приложения. */
export const queryOf = (c: PanelCtx, params: Params): EconQuery =>
  ({ state: c.state, province: c.province, building: c.ui.selectedBuilding, params: c.params ?? params });

/** Места, которые наполняет экономика: имя места = имя источника адаптера. */
export const ECONOMY_PLACES = Object.keys(ECONOMY_VALUES) as (keyof typeof ECONOMY_VALUES & PanelValueName)[];

/** Источники чисел панелей от экономики: каждое место — адаптер ECONOMY_VALUES. */
export function economyPanelValues(params: Params): PanelValues {
  const out: PanelValues = {};
  for (const name of ECONOMY_PLACES) out[name] = c => ECONOMY_VALUES[name](queryOf(c, params));
  return out;
}

/** Источники чисел для набора модулей: экономика настоящая — её числа, иначе пусто (заглушка). */
export function panelValuesFor(m: Pick<ModuleSet, 'economy'> | null | undefined, params: Params): PanelValues {
  if (!m || !economyReal(m)) return STUB_VALUES;
  const had = cache.get(m.economy);
  if (had?.params === params) return had.values;
  const values = economyPanelValues(params);
  cache.set(m.economy, { params, values });
  return values;
}
const cache = new WeakMap<object, { params: Params; values: PanelValues }>();

/** Команда кнопки панели → команды ядра для экономики (состояние — только чтение: «назначено сейчас», счётчик школы). */
export function panelCommand(c: Command, state: GameState, m: Pick<ModuleSet, 'economy'> | null | undefined): Command[] {
  if (!economyReal(m)) return [c];
  const p = 'province' in c && typeof c.province === 'number' ? state.save.game.realm.provinces.items[c.province] : undefined;
  if (isCommand(c, 'assignMen')) {
    const b = p && buildingByIndex(p, c.building);
    if (!p || !b) return [c];
    // стрелка cVOBldMIB — одного человека касты добавить/снять (cProvince vslot60/61); ниже нуля assignWorkers не опускает
    const now = workersPanel(p, b, c.caste).assigned;
    return [{ type: 'assignWorkers', tribe: c.tribe, province: c.province, building: c.building, caste: c.caste, count: c.add ? now + 1 : now - 1 }];
  }
  if (isCommand(c, 'setEducation')) {
    const b = p && buildingByIndex(p, c.building);
    // счётчик выпуска (+0x228) радио не меняет: у пирамид — прежний, у школ не нужен (учат «без конца»)
    return [{ type: 'educate', tribe: c.tribe, province: c.province, building: c.building, caste: c.caste, count: b?.school?.educateCount ?? 0 }];
  }
  if (isCommand(c, 'setGovernor')) return [{ type: 'governor', tribe: c.tribe, province: c.province, on: c.on }];
  if (isCommand(c, 'openProvinceInfo')) return [{ type: 'provinceInfo', tribe: c.tribe, province: c.province }];
  return [c];
}
