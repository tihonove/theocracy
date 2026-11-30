// Состояние каталога этапа 38, строка 20 (stages/38-feedback-8/out/feedback-20.md): «если зажимать кнопки добавления/убавления
// людей в здании — эффект как у зажатой клавиши, там тайминги». Как у замеров эталона (research-20 §4: стройка школы как у
// этапа 37, «+»/«−» раба — кнопки cVOBldMIB, SetRepeatValues(5, 750, 40, 3000)): новая партия → 25 → School1 в клетке (39, 78)
// (как e37-school ✅), никого не назначено, выход в Realm. Собрано КОМАНДАМИ прогоном ядра со всеми модулями игры (env.play).
// Модуль `states` — слой sim: знает только ядро.
import { BUILDING_TYPES, createRunner, readSave, saveGame, startNewGame, type Command, type GameState } from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';
import { FB37_SCHOOL } from './feedback-37.ts';

const HOME = 25; // число: Halls of Freedom — своя на старте Prophecy
const TRIBE = 0; // число: племя игрока

function site(start: GameState, env: BuildEnv | undefined): GameState {
  if (!env?.play) throw new Error('состояние этапа 38: нужен env.play (модули игры; каталог лаборатории даёт его сам)');
  const s = startNewGame(start), r = createRunner(s, env.play, env.params, undefined, env.world);
  const run = (c: Command) => {
    r.send(c);
    const bad = r.stepBy(0).filter(e => e.type === 'unhandled' || e.type === 'buildRefused');
    if (bad.length) throw new Error(`сборка состояния: команда не исполнена: ${JSON.stringify(bad)}`);
  };
  run({ type: 'enterProvince', province: HOME });
  run({ type: 'build', tribe: TRIBE, province: HOME, building: BUILDING_TYPES.indexOf('School1'), ...FB37_SCHOOL });
  run({ type: 'leaveProvince' });
  s.save = readSave(saveGame(s));
  return s;
}

export const FB38B_STATES: readonly BuiltState[] = [
  {
    id: 'fb38-hold-site',
    title: 'Стройка школы, никого не назначено — зажать «+»/«−» раба (строка 20)',
    description: 'Новая партия → 25: стройка School1 в клетке (39, 78), как у замеров эталона research-20 §4; выход в Realm. ' +
      'В провинции: щелчок по стройке → зажать «+» раба (726, 273): первое назначение — при нажатии, дальше по одному за кадр ' +
      'провинции после 5 кадров (cVOAButton, SetRepeatValues(5, 750, 40, 3000)) — за 1 с ≈ 12 кадров → 8 ✅ эталон: ' +
      '1 + max(0, F − 5). Смотреть: view=play&cmd=enterProvince:province=25; вид панели с нажатой «+» — ' +
      'view=panel-bld&state=built/fb38-hold-site&bld=<стройка>&down=mib-202.',
    build: (s, env) => site(s, env),
  },
];
