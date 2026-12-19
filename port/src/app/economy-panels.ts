// Связка экономики с панелями игры (этап 15): числа мест PanelValueMap и команды кнопок панелей → команды экономики.
// Своих формул нет: каждое число — адаптер app/economy-values.ts (функции port/src/economy/), каждая команда — команда,
// которую исполняет economyCommand (port/src/economy/commands.ts). Работает, только когда экономика партии настоящая
// (`economy=original`); на заглушке места пусты (STUB_VALUES), команды панелей идут ядру как есть (событие unhandled).
//
// Команды-заготовки панелей (stages/14-panels/out/panels.md §3) → экономика:
//   build, demolish, buyGovernor, upgradePalace, train — те же имена и поля (исполняет экономика как есть);
//   assignMen {caste, add: true}      → assignWorkers {caste, count = назначено (workersPanel) + 1} — «+» cVOBldMIB;
//   assignMen {caste, add: false}     → manDismiss {man} (модуль боя, труба 0x1c) — «−» cVOBldMIB: кого — mibDismissMan
//                                        (этап 37, замечание 18; до него — assignWorkers −1: снятый оставался внутри);
//   setEducation {caste}              → educate {caste, count = прежний счётчик школы} — радио школы / дворца;
//   educationCount (стрелки числа рабов пирамиды, этап 16) — исполняет экономика как есть;
//   setGovernor {on}                  → governor {on} — кнопка наместника Province Info;
//   openProvinceInfo                  → provinceInfo — «догон» провинции при открытии Info (Emulate + EatHealBirth,
//                                        Governor_Run ×2 — этап 78, замечание 48);
//   closeProvinceInfo                 → она же как есть + provinceInfoClose (Governor_Run закрытия, этап 78);
//   trashResource (Trash Province Info при закрытии, этап 16) — исполняет экономика как есть;
//   остальные (leaveBuilding и menOrder — исполняет модуль боя: этапы 37, 17, 76; closeProvinceInfo, setStoreLimit) —
//   исполнителя в экономике нет (out/assumptions.md этапа 15): идут как есть.

import type { Building, Command, ModuleSet, Params, Province } from '../core/index.ts';
import { isCommand, menOf, type GameState } from '../core/index.ts';
import { alive, buildingByIndex, workersPanel } from '../economy/index.ts';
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

/** Кого убирает «−» касты cVOBldMIB (cVOBldMIB::Notify 0x80e1f70, нечётное сообщение) 📖: первый внутри постройки (список
 *  +0x94 — Building.workers, по порядку) этой касты; нет — cProvince::vslot63 0x81d4310: первый одиночка племени постройки,
 *  живой, этой касты, с местом работы — она, и не внутри неё; нет никого — ничего (null). */
export function mibDismissMan(p: Province, b: Building, caste: number): number | null {
  const all = new Map(p.men.flatMap(l => (l ? menOf(l) : [])).map(m => [m.index, m]));
  const inside = b.workers.find(i => all.get(i)?.caste === caste);
  if (inside !== undefined) return inside;
  const m = (p.men[b.tribe]?.singles ?? []).find(x => alive(x) && x.caste === caste && x.workBuilding === b.index && x.building !== b.index);
  return m ? m.index : null;
}

/** Команда кнопки панели → команды ядра для экономики (состояние — только чтение: «назначено сейчас», счётчик школы). */
export function panelCommand(c: Command, state: GameState, m: Pick<ModuleSet, 'economy'> | null | undefined): Command[] {
  if (!economyReal(m)) return [c];
  const p = 'province' in c && typeof c.province === 'number' ? state.save.game.realm.provinces.items[c.province] : undefined;
  if (isCommand(c, 'assignMen')) {
    const b = p && buildingByIndex(p, c.building);
    if (!p || !b) return [c];
    if (!c.add) { // «−»: труба 0x1c — человек выходит (и снимается с работы) или, если он вне постройки, снимается и стоит
      const man = mibDismissMan(p, b, c.caste);
      return man === null ? [] : [{ type: 'manDismiss', tribe: c.tribe, province: c.province, man }];
    }
    // «+» cVOBldMIB — одного человека касты добавить (cProvince vslot60)
    const now = workersPanel(p, b, c.caste).assigned;
    return [{ type: 'assignWorkers', tribe: c.tribe, province: c.province, building: c.building, caste: c.caste, count: now + 1, stop: true }];
  }
  if (isCommand(c, 'setEducation')) {
    const b = p && buildingByIndex(p, c.building);
    // счётчик выпуска (+0x228) радио не меняет: у пирамид — прежний, у школ не нужен (учат «без конца»)
    return [{ type: 'educate', tribe: c.tribe, province: c.province, building: c.building, caste: c.caste, count: b?.school?.educateCount ?? 0 }];
  }
  if (isCommand(c, 'setGovernor')) return [{ type: 'governor', tribe: c.tribe, province: c.province, on: c.on }];
  if (isCommand(c, 'openProvinceInfo')) return [{ type: 'provinceInfo', tribe: c.tribe, province: c.province }];
  // закрытие: команда-заготовка идёт как есть (исполнителя нет), за ней — Governor_Run закрытия (этап 78, замечание 48)
  if (isCommand(c, 'closeProvinceInfo')) return [c, { type: 'provinceInfoClose', tribe: c.tribe, province: c.province }];
  return [c];
}
