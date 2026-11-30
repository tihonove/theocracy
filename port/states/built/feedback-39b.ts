// Состояния каталога этапа 39, реализатор Б (stages/39-province-enter/out/feedback-b.md): пункты 15 (здания при смене владельца),
// 13 (снятие с работы, «+» касты, кнопка выхода всех). Собраны КОМАНДАМИ прогоном ядра со всеми модулями игры (env.play);
// правкой полей — только палатка / дорожный камень (Tent ставит отряд Realm, RoadStone в Prophecy не строится — 📖 их создают
// Realm_EnterOwnProvince и редактор) и «вошли» (cProvince::EnterBuilding vslot35: +0xe9 := постройка, в список людей постройки) —
// каталог собирается без карт провинций, и дойти люди не могут. Модуль `states` — слой sim: знает только ядро.
import { BUILDING_TYPES, createRunner, readSave, saveGame, startNewGame, type Building, type Command, type GameState, type Runner } from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';
import { FB37_SCHOOL } from './feedback-37.ts';

const HOME = 25; // число: Halls of Freedom — своя на старте Prophecy
const NEIGHBOUR = 19; // число: соседняя провинция — консоль эталона `owner 0` над 19 (b39-owner-tent)
const TRIBE = 0; // число: племя игрока
const NEW_OWNER = 1; // число: консоль эталона `owner 1` над 25 (b39-owner-tent)
const SLAVE = 25; // число: каста раба (CASTES)
export const FB39B_PLUS = 8; // число: «+» раба ×8 на стройку — как b39-carrier
export const FB39B_INSIDE = 3; // число: рабов внутри фермы — для кнопки выхода всех
const FREE_HANDLE = 0x1f00; // число: хэндл добавленной постройки — свободный (buildingByIndex — 0x2000 мест)
const TENT_AT = { x: 46, y: 79 }; // число: клетка палатки — центр Tent-Placer эталона b35-tent-own («Tent-Placer: center: (46;79)»)
const TENT_SIZE = 2; // число: след Tent 2×2 (✅ М4 этапа 10)

class Run {
  readonly r: Runner;
  readonly s: GameState;
  constructor(start: GameState, env: BuildEnv | undefined) {
    if (!env?.play) throw new Error('состояние этапа 39 (Б): нужен env.play (модули игры; каталог лаборатории даёт его сам)');
    this.s = startNewGame(start);
    this.r = createRunner(this.s, env.play, env.params, undefined, env.world);
  }
  get p() { return this.s.save.game.realm.provinces.items[HOME]; }
  do(...cs: Command[]): this {
    for (const c of cs) this.r.send(c);
    const bad = this.r.stepBy(0).filter(e => e.type === 'unhandled' || e.type === 'buildRefused');
    if (bad.length) throw new Error(`сборка состояния: команда не исполнена: ${JSON.stringify(bad)}`);
    return this;
  }
  /** Постройка типа `name` в 25 — правкой полей (копия первой постройки: тип, хэндл, место, след, пустая, готовая). */
  add(name: string, at: { x: number; y: number }): Building {
    const b: Building = { ...this.p.buildings[0], type: BUILDING_TYPES.indexOf(name), index: FREE_HANDLE + this.p.buildings.length,
      tribe: TRIBE, x: at.x, y: at.y, w: TENT_SIZE, h: TENT_SIZE, workers: [], menInside: 0, underConstruction: 0, unkB9: 0,
      assignedMen: this.p.buildings[0].assignedMen.map(() => 0), stock: this.p.buildings[0].stock.map(() => 0) };
    this.p.buildings.push(b);
    return b;
  }
  get done(): GameState { this.s.save = readSave(saveGame(this.s)); return this.s; }
}

/** Новая партия (Realm): в 25 палатка (и дорожный камень) племени 0; консолью эталона — 19 игроку, 25 племени 1. */
function owner(start: GameState, env: BuildEnv | undefined, road: boolean): GameState {
  const run = new Run(start, env);
  run.add('Tent', TENT_AT);
  if (road) run.add('RoadStone_E', { x: TENT_AT.x + TENT_SIZE * 2, y: TENT_AT.y }); // число: рядом с палаткой
  return run.do({ type: 'provinceChangeOwner', province: NEIGHBOUR, tribe: TRIBE }, { type: 'provinceChangeOwner', province: HOME, tribe: NEW_OWNER }).done;
}

export const FB39B_STATES: readonly BuiltState[] = [
  {
    id: 'fb39b-owner-tent',
    title: 'Провинция 25 ушла племени 1: палатка — племени 10, прочие постройки — 1 (п. 15)',
    description: 'Новая партия: в 25 палатка племени 0 (правка полей; у эталона её ставит отряд — b35-tent-own2), затем команды ' +
      'provinceChangeOwner 19 → 0 и 25 → 1 — как консоль эталона `owner 0` / `owner 1` (b39-owner-tent). Province_ChangeOwner ' +
      '0x81d6570 → FUN_081b0680 по каждой постройке: у Tent и RoadStone (vslot 0x90 = 1) племя всегда 10 ✅ эталон: палатка 714 ' +
      '— 10, 20 построек — 1. До правки этапа 39 палатка уходила племени 1. Смотреть: view=realm (25 — цвет племени 1).',
    build: (s, env) => owner(s, env, false),
  },
  {
    id: 'fb39b-owner-road',
    title: 'То же с дорожным камнем RoadStone_E: и он — племени 10 (п. 15)',
    description: 'Как fb39b-owner-tent, плюс RoadStone_E рядом с палаткой (правка полей: в Prophecy дорожные камни не строятся — ' +
      'их ставит редактор карт 📖). cBld_RoadStone::vslot34 0x827cbc0 = 1 — как у палатки: племя 10 📖.',
    build: (s, env) => owner(s, env, true),
  },
  {
    id: 'fb39b-site-8',
    title: 'Стройка школы, 8 рабов назначено — носильщики (п. 13а, 13в, 13г)',
    description: 'Новая партия → 25: School1 в клетке (39, 78) (как e37-school), assignWorkers ×8 — как «+» ×8 у эталона ' +
      'b39-carrier: назначены 794, 834, 835, 837, 838, 839, 840, 841 — первые свободные по списку одиночек ✅. В провинции рабы ' +
      'идут на стройку и носят камень и дерево со склада 468. Выход в Realm (состояния каталога — в Realm). В провинции: рамка ' +
      'вокруг носильщика с грузом, клавиша s (Stop) или правый щелчок (идти): снят с работы, груз и команда носильщика ' +
      'сброшены (cMan_Slave::vslot61), стоит ✅ эталон. Смотреть: view=play&cmd=enterProvince:province=25.',
    build(s, env) {
      const run = new Run(s, env).do({ type: 'enterProvince', province: HOME });
      run.do({ type: 'build', tribe: TRIBE, province: HOME, building: BUILDING_TYPES.indexOf('School1'), ...FB37_SCHOOL });
      const b = run.p.buildings.find(x => x.type === BUILDING_TYPES.indexOf('School1'))!;
      return run.do({ type: 'assignWorkers', tribe: TRIBE, province: HOME, building: b.index, caste: SLAVE, count: FB39B_PLUS }, { type: 'leaveProvince' }).done;
    },
  },
  {
    id: 'fb39b-farm-inside',
    title: 'Ферма с тремя рабами внутри — кнопка выхода всех (п. 13б)',
    description: 'Новая партия → 25: первая ферма Farm1, assignWorkers ×3 рабов, «вошли» (правка полей), выход в Realm. При ' +
      'входе работников возвращает FUN_081ca040 (Building_CanTakeWorker: часть — внутрь, часть — носильщики). Щелчок по ферме → ' +
      'кнопка выхода всех (tkhg, 0xdb): по каждому внутри трубы 8 и 0x1b, затем 0xf — все выходят и сняты с работы, выделение ' +
      'людей пусто, звук «выбор» (button1) — дважды на каждого ✅ эталон b39-plus3 (двое внутри — 4 раза в кадре). ' +
      'Смотреть: view=play&cmd=enterProvince:province=25.',
    build(s, env) {
      const run = new Run(s, env).do({ type: 'enterProvince', province: HOME });
      const b = run.p.buildings.find(x => x.type === BUILDING_TYPES.indexOf('Farm1') && !x.underConstruction)!;
      run.do({ type: 'assignWorkers', tribe: TRIBE, province: HOME, building: b.index, caste: SLAVE, count: b.assignedMen[SLAVE] + FB39B_INSIDE });
      for (const m of run.p.men[TRIBE].singles) {
        if (m.workBuilding !== b.index || m.building) continue;
        m.building = b.index; b.workers.push(m.index); b.menInside++;
      }
      return run.do({ type: 'leaveProvince' }).done;
    },
  },
];
