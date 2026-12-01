// Состояния каталога этапа 39, реализатор А (stages/39-province-enter/out/feedback-a.md): расстановка людей при входе в
// провинцию (FUN_081ca040 целиком) и выход (ReplaceToSmallMap FUN_081c98d0). Собраны КОМАНДАМИ из новой партии прогоном ядра
// со всеми модулями игры (env.play), кое-где — правкой полей (отмечено): каталог собирается без карт провинций, дойти люди
// не могут. Смотреть — адреса лаборатории в description (cmd=enterProvince / leaveProvince).
// Модуль `states` — слой sim: знает только ядро.
import { BUILDING_TYPES, createRunner, menOf, readSave, saveGame, startNewGame, type Building, type Command, type GameState, type Man, type Runner } from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';

const HOME = 25; // число: Halls of Freedom — своя на старте Prophecy
const TRIBE = 0; // число: племя игрока
const SLAVE = 25; // число: каста раба (CASTES)
export const FB39A_HUT = 462; // число: хэндл лесопилки (Hut) провинции 25 новой партии (init.dat)
export const FB39A_HUT_SLAVES = 8; // число: рабов на лесопилку — все свободные рабы 25 новой партии (assignWorkers берёт сколько есть)
export const FB39A_EDGE = { x: 60, y: 106 }; // число: клетка людей у верхнего края — вне рамки малой карты (клетка карты y < 0x28)
export const FB39A_EDGE_MEN = 8; // число: людей в клетке у края
export const FB39A_LEADER = 768; // число: командир отряда 768 (Spearman_Hero) новой партии
export const FB39A_MEMBERS = 3; // число: подчинённых, добавленных отряду 768
export const FB39A_SCHOOL = { x: 39, y: 78 }; // число: клетка школы — как у эталона e37-school
export const FB39A_BUILDERS = 20; // число: рабов на стройку школы — как «+» ×20 у эталона e37-school

class Run {
  readonly r: Runner;
  readonly s: GameState;
  constructor(start: GameState, env: BuildEnv | undefined) {
    if (!env?.play) throw new Error('состояние этапа 39: нужен env.play (модули игры; каталог лаборатории даёт его сам)');
    this.s = startNewGame(start);
    this.r = createRunner(this.s, env.play, env.params, undefined, env.world);
    this.do({ type: 'enterProvince', province: HOME });
  }
  get p() { return this.s.save.game.realm.provinces.items[HOME]; }
  get men(): Man[] { return menOf(this.p.men[TRIBE]); }
  do(...cs: Command[]): this {
    for (const c of cs) this.r.send(c);
    const bad = this.r.stepBy(0).filter(e => e.type === 'unhandled' || e.type === 'buildRefused');
    if (bad.length) throw new Error(`сборка состояния: команда не исполнена: ${JSON.stringify(bad)}`);
    return this;
  }
  bld(index: number): Building {
    const b = this.p.buildings.find(x => x.index === index);
    if (!b) throw new Error(`fb39a: нет постройки ${index}`);
    return b;
  }
  /** Назначенные на постройку — внутри (cProvince::EnterBuilding vslot35: +0xe9 := постройка) — правка полей. */
  enter(b: Building): this {
    for (const m of this.p.men[TRIBE].singles) {
      if (m.workBuilding !== b.index || m.building) continue;
      m.building = b.index; b.workers.push(m.index); b.menInside++;
    }
    return this;
  }
  get done(): GameState { this.s.save = readSave(saveGame(this.s)); return this.s; }
}

/** Новая партия → 25 → 8 рабов на лесопилку 462, вошли, выход в Realm. */
function hutWorkers(start: GameState, env: BuildEnv | undefined): Run {
  const run = new Run(start, env);
  run.do({ type: 'assignWorkers', tribe: TRIBE, province: HOME, building: FB39A_HUT, caste: SLAVE, count: FB39A_HUT_SLAVES });
  return run.enter(run.bld(FB39A_HUT));
}

export const FB39A_STATES: readonly BuiltState[] = [
  {
    id: 'fb39-hut-carriers',
    title: 'Лесопилка с 8 рабами, Realm: при входе часть — внутри, часть — носильщики на пути (строка 9)',
    description: 'Новая партия → 25 → 8 рабов на лесопилку 462 (assignWorkers), вошли (правка полей), выход в Realm. При входе ' +
      'FUN_081ca040 выселяет всех и проходом рабов возвращает: Building_CanTakeWorker — внутрь n − q (q = ⌊n·WOOD_TRANSPORT_PERCENT' +
      '/100⌋), остальные — носильщики «на пути» к складу (FUN_081b7c40: место выхода, путь, ⌊Rnd·(длина − 1)⌋ шагов, стадия ⌊2·Rnd⌋) ' +
      '📖 ✅ rndshim s3-built (кадр 0 — 112 из 112). До этапа 39 порт держал их внутри. Смотреть: view=play&cmd=enterProvince:province=25.',
    build: (s, env) => hutWorkers(s, env).do({ type: 'leaveProvince' }).done,
  },
  {
    id: 'fb39-worker-away',
    title: 'Раб с постройкой работы в другой провинции: при входе снят с работы (строка 9)',
    description: 'Как fb39-hut-carriers, но у первого раба постройка работы — первая постройка другой провинции (правка поля ' +
      'workBuilding, назначенных там +1). FUN_081ca040, проход одиночек: работник, чья постройка работы в другой провинции, снимается ' +
      'с работы её prov.vslot61 (UnassignMan) и встаёт как все 📖. Смотреть: view=play&cmd=enterProvince:province=25.',
    build(s, env) {
      const run = hutWorkers(s, env).do({ type: 'leaveProvince' });
      const away = run.s.save.game.realm.provinces.items.find((q, i) => i !== HOME && q.buildings.length)!.buildings[0];
      const m = run.men.find(x => x.workBuilding === FB39A_HUT)!;
      const hut = run.bld(FB39A_HUT);
      hut.assignedMen[SLAVE]--; hut.workers.splice(hut.workers.indexOf(m.index), 1); hut.menInside--;
      m.building = 0; m.workBuilding = away.index; away.assignedMen[SLAVE]++;
      return run.done;
    },
  },
  {
    id: 'fb39-edge-stack',
    title: 'Восемь копейщиков у верхнего края карты, Realm: войти и выйти — все в рамке малой карты (строка 11)',
    description: 'Новая партия → 25, восемь человек племени 0 поставлены в клетку (60, 106) (правка полей) — клетка карты (20, 35) ' +
      'вне рамки [0x14, W − 0x14) × [0x28, H − 0x28). При выходе FUN_081c9da0 после ChangeToEmuMode каждого — ReplaceToSmallMap ' +
      'FUN_081c98d0: все восемь — в центр клетки (24, 40) = (73, 120) ✅ как копейщики 55 и 1458 эталона (init → Y.tsg). ' +
      'Каталог собирается без карт — при сборке выход их не переносит. Смотреть: view=play&cmd=enterProvince:province=25, затем Escape.',
    build(s, env) {
      const run = new Run(s, env);
      const men = run.men.filter(m => m.caste === 1 && m.building === 0).slice(0, FB39A_EDGE_MEN); // число: каста 1 — копейщики
      for (const m of men) { m.x = FB39A_EDGE.x; m.y = FB39A_EDGE.y; }
      return run.do({ type: 'leaveProvince' }).done;
    },
  },
  {
    id: 'fb39-inferiors',
    title: 'Отряд 768 с тремя подчинёнными, Realm: при входе подчинённые — в строй у командира (строка 9, PlaceInferior)',
    description: 'Новая партия → 25: трое одиночек-копейщиков — подчинённые командира 768 (правка списков: одиночки → members), ' +
      'один одиночка стоит в клетке командира + 1. При входе FUN_081ca040: командиры и одиночки по кастам (одиночка — на своём ' +
      'месте), затем FUN_081cdb20 PlaceInferior: клетка строя (GetFormPosOnMap), занята — ближайшая свободная, нет точного пути ' +
      'от командира — у командира 📖. Смотреть: view=play&cmd=enterProvince:province=25.',
    build(s, env) {
      const run = new Run(s, env);
      const l = run.p.men[TRIBE], g = l.groups.find(x => x.leader.index === FB39A_LEADER)!;
      const pick = l.singles.filter(m => m.caste === 1 && m.building === 0).slice(0, FB39A_MEMBERS); // число: каста 1 — копейщики
      for (const m of pick) { l.singles.splice(l.singles.indexOf(m), 1); g.members.push(m); }
      const lone = l.singles.find(m => m.caste === 1 && m.building === 0)!; // число: каста 1 — копейщики
      lone.x = g.leader.x + 1; lone.y = g.leader.y; // число: соседняя клетка командира
      return run.do({ type: 'leaveProvince' }).done;
    },
  },
  {
    id: 'fb39-school-site',
    title: 'Стройка школы с 20 рабами внутри, Realm: при входе — внутрь по квоте BUILD_TRANSPORT_PERCENT, остальные носильщики (строки 9, 10)',
    description: 'Новая партия → 25: School1 в клетке (39, 78), 20 рабов на стройку (как «+» ×20 у эталона e37-school), вошли ' +
      '(правка полей), выход в Realm (школа строится). При входе Building_CanTakeWorker у стройки — квота носильщиков ' +
      'BUILD_TRANSPORT_PERCENT от рабов и строителей; кто не вошёл — носильщик на пути к источнику материала (FUN_081b7c40) 📖. ' +
      'Смотреть: view=play&cmd=enterProvince:province=25.',
    build(s, env) {
      const run = new Run(s, env);
      run.do({ type: 'build', tribe: TRIBE, province: HOME, building: BUILDING_TYPES.indexOf('School1'), ...FB39A_SCHOOL });
      const b = run.p.buildings.find(x => x.type === BUILDING_TYPES.indexOf('School1'))!;
      run.do({ type: 'assignWorkers', tribe: TRIBE, province: HOME, building: b.index, caste: SLAVE, count: FB39A_BUILDERS });
      return run.enter(b).do({ type: 'leaveProvince' }).done;
    },
  },
];
