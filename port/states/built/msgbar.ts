// Состояния каталога этапа 24, кусок Б — предупреждения cWarningMsg в полосе сообщений провинции (вид лаборатории msgbar:
// src/app/msgbar-lab.ts). Полоса — состояние вида (в сохранении её нет): состояние задаёт условия, при которых оригинал
// шлёт предупреждение; вид без msgs показывает, что дают условия (app/warnings.ts). Правки полей — как консоль эталона
// (`man governor 0 1` — наместник; улучшение дворца; пирамида с рабами), правил игры здесь нет.
import { BUILDING_TYPES, menOf, type GameState, type Province } from '../../src/core/index.ts';
import type { BuiltState } from './index.ts';
import { SPECIAL_STATES } from './special.ts';

const PROV_25 = 0x19; // число: провинция 25 (Halls of Freedom)
const SLAVE = 25, GOVERNOR = 7; // число: касты Slave, Governor (CASTES)
const p25 = (s: GameState): Province => s.save.game.realm.provinces.items[PROV_25]!;

/** Последний раб провинции 25 — наместник (каста 7, без cWorker): Province_HasGovernor / обход FUN_081d86d0 его видят. */
function governor(s: GameState): GameState {
  const m = menOf(p25(s).men[0]!).filter(x => x.caste === SLAVE).at(-1)!;
  delete m.workBuilding;
  m.caste = GOVERNOR; m.casteField = GOVERNOR;
  return s;
}

export const MSGBAR_STATES: readonly BuiltState[] = [
  {
    id: 'msgbar-governor',
    title: 'Предупреждение наместника: «The Governor divides the work…»',
    description: 'Провинция 25: последний раб стал наместником (каста 7), дворец Bossbld есть — обход FUN_081d86d0 = 1: ручное ' +
      'назначение работника (стрелка cVOBldMIB → assignWorkers) в постройку не-школу (кроме оружейной) даёт warning_governor1, ' +
      'не чаще раза в 100 кадров. Вид msgbar без msgs — это предупреждение в полосе.',
    build: governor,
  },
  {
    id: 'msgbar-ecenter',
    title: 'Предупреждение наместника: «…if you do not start to educate…» (Education Centre)',
    description: 'Как msgbar-governor, дворец улучшен до Education Centre (upgraded = 1, cBld_Bossbld::vslot26) — обход = 2: ' +
      'назначение в школу (cSchoolBuilding, кроме звериных) даёт warning_governor2; в прочие — warning_governor1. ' +
      '✅ кадры этапа 31 governor2 («+» рабов казармы, tests/warn-session.test.ts).',
    build: s => { governor(s); for (const b of p25(s).buildings) if (b.type === BUILDING_TYPES.indexOf('Bossbld')) b.upgraded = 1; return s; },
  },
  {
    id: 'msgbar-noslave',
    title: 'Пирамида: «No trainable man inside the building»',
    description: 'High Moon Pyramid с 6 рабами (special-pyramid-slaves), educateCount = 6 = назначенным рабам: стрелка «больше» ' +
      '(educationCount +1) — IncEducationCount FUN_081b92d0 не прибавляет и в открытой провинции шлёт warning_noslaveedu.',
    build: s => {
      SPECIAL_STATES.find(x => x.id === 'special-pyramid-slaves')!.build(s);
      for (const b of p25(s).buildings) if (b.school && b.type === BUILDING_TYPES.indexOf('Pyramd2')) b.school.educateCount = b.assignedMen[SLAVE];
      return s;
    },
  },
];
