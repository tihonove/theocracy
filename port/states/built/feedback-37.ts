// Состояния каталога этапа 37 (замечания человека 17 и 18, stages/37-feedback-7/out/feedback.md): «построил школу — в ней
// остались строившие; кнопка выхода из здания / уменьшения рабов не работает». Собраны КОМАНДАМИ из новой партии прогоном
// ядра со всеми модулями игры (env.play): школа School1 в клетке (39, 78) — как у эталона e37-school (Building Panel →
// Small School → (240, 470) с камеры старта ✅), 20 рабов на стройку (assignWorkers — как «+» cVOBldMIB ×20 у эталона),
// выход в Realm, сутки до готовности (Building_ConstructStep: строители сняты с работы — у школы рабы тоже, она ничего не
// делает и не берёт ✅ эталон: assignedMen пуст), сохранение в Realm. Правкой полей — только «вошли» (cProvince::EnterBuilding
// vslot35 0x81d2b70: +0xe9 := постройка, в список людей постройки): каталог собирается без карт провинций, и дойти рабы не
// могут; у эталона за 30 с провинции входят (кадр site-30s: 6 из 12) — в Realm это на стройку не влияет (считаются назначенные).
// Модуль `states` — слой sim: знает только ядро.
import { BUILDING_TYPES, createRunner, readSave, saveGame, startNewGame, type Building, type Command, type GameState, type Runner } from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';

const HOME = 25; // число: Halls of Freedom — своя на старте Prophecy
const TRIBE = 0; // число: племя игрока
const SLAVE = 25; // число: каста раба (CASTES)
export const FB37_SCHOOL = { x: 39, y: 78 }; // число: клетка школы у эталона e37-school (щелчок (240, 470) с камеры старта)
export const FB37_BUILDERS = 20; // число: рабов на стройку — мест School1 (SCHOOLA1_ROOM_FOR_PEOPLE), как «+» ×20 у эталона
export const FB37_STUDENTS = 3; // число: учеников — как «+» ×3 у эталона e37-school
const MAX_DAYS = 1000; // число: предел суток до готовности (сборка; у эталона — 241 сутки при 20 рабах)
const US_PER_MS = 1000; // число: мкс в мс (сутки Realm = msPerDay мс)

class Run {
  readonly r: Runner;
  readonly s: GameState;
  constructor(start: GameState, env: BuildEnv | undefined) {
    if (!env?.play) throw new Error('состояние этапа 37: нужен env.play (модули игры; каталог лаборатории даёт его сам)');
    this.s = startNewGame(start);
    this.r = createRunner(this.s, env.play, env.params, undefined, env.world);
    this.do({ type: 'enterProvince', province: HOME });
  }
  get p() { return this.s.save.game.realm.provinces.items[HOME]; }
  do(...cs: Command[]): this {
    for (const c of cs) this.r.send(c);
    const bad = this.r.stepBy(0).filter(e => e.type === 'unhandled' || e.type === 'buildRefused');
    if (bad.length) throw new Error(`сборка состояния: команда не исполнена: ${JSON.stringify(bad)}`);
    return this;
  }
  /** Назначенные на постройку — внутри (cProvince::EnterBuilding vslot35: +0xe9 := постройка, x, y не меняются) — правка полей. */
  enter(b: Building): this {
    for (const m of this.p.men[TRIBE].singles) {
      if (m.workBuilding !== b.index || m.building) continue;
      m.building = b.index; b.workers.push(m.index); b.menInside++;
    }
    return this;
  }
  school(): Building {
    const b = this.p.buildings.find(x => x.type === BUILDING_TYPES.indexOf('School1'));
    if (!b) throw new Error('fb37: школы нет');
    return b;
  }
  /** Сутки Realm (пуск, такты по суткам, пауза), пока школа строится. */
  untilBuilt(): this {
    this.do({ type: 'resume' });
    for (let d = 0; d < MAX_DAYS && this.school().underConstruction; d++) this.r.stepBy(this.s.save.game.realm.msPerDay * US_PER_MS);
    this.do({ type: 'pause' });
    if (this.school().underConstruction) throw new Error('fb37: школа не достроена');
    return this;
  }
  get done(): GameState { this.s.save = readSave(saveGame(this.s)); return this.s; }
}

/** Новая партия → 25: школа, 20 рабов, 30 с, Realm, сутки до готовности. Остаётся в Realm. */
function schoolBuilt(start: GameState, env: BuildEnv | undefined): Run {
  const run = new Run(start, env);
  run.do({ type: 'build', tribe: TRIBE, province: HOME, building: BUILDING_TYPES.indexOf('School1'), ...FB37_SCHOOL });
  const b = run.school();
  run.do({ type: 'assignWorkers', tribe: TRIBE, province: HOME, building: b.index, caste: SLAVE, count: FB37_BUILDERS });
  return run.enter(b).do({ type: 'leaveProvince' }).untilBuilt();
}

export const FB37_STATES: readonly BuiltState[] = [
  {
    id: 'fb37-school-built',
    title: 'Школа достроена в Realm, строители внутри, сняты с работы (строка 17)',
    description: 'Новая партия → 25: School1 в клетке (39, 78), 20 рабов на стройку, 30 с, Realm, сутки до «A Small School ' +
      'has built» (Building_ConstructStep 0x81b65f0: строителей и рабов-стройщиков снимает с работы — у школы рабы тоже: она ' +
      'ничего не делает и не берёт; внутри они остаются — +0xe9 не трогается) 📖. При входе оригинал выселяет всех из построек ' +
      '(FUN_081ca040) и ставит снятых у постройки (FUN_081ce810) ✅ эталон e37-school: школа пуста, 20 рабов рядом; до правки ' +
      'этапа 37 порт оставлял их внутри навсегда. Смотреть: view=play&cmd=enterProvince:province=25.',
    build: (s, env) => schoolBuilt(s, env).done,
  },
  {
    id: 'fb37-school-students',
    title: 'Школа с тремя учениками внутри, Realm (строка 18: «−» и выход всех)',
    description: 'Как fb37-school-built, затем вход в 25, 3 раба в школу (assignWorkers — как «+» ×3 у эталона e37-school), ' +
      'вошли (правка полей, как выше), выход в Realm. В провинции: «−» раба (cVOBldMIB, труба 0x1c) — один выходит и снимается с работы, ' +
      'кнопка выхода (tkhg, 0xdb) — выходят все ✅ эталон: 3 → 2 → 0, у школы никого не назначено. Смотреть: ' +
      'view=play&cmd=enterProvince:province=25.',
    build(s, env) {
      const run = schoolBuilt(s, env).do({ type: 'enterProvince', province: HOME });
      run.do({ type: 'assignWorkers', tribe: TRIBE, province: HOME, building: run.school().index, caste: SLAVE, count: FB37_STUDENTS });
      return run.enter(run.school()).do({ type: 'leaveProvince' }).done;
    },
  },
];
