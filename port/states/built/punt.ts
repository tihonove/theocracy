// Состояния каталога этапа 23 — лодка испанцев cPunt (stages/23-mechanics/out/punt.md): поверх «новой партии» (startNewGame
// ядра) — флаг провинции puntChecked (+0x40a51, в .tsg 📖; его ставит высадка испанцев — ✅ сохранения эталона spain/L1-post),
// владелец (вход — только в свою провинцию) и камера ближнего вида на лодке (viewX/viewY +0x40dc0/4, enterView 0). Лодки в
// сохранении нет (ufoList — живое состояние): она встаёт при входе — адрес лаборатории
// `view=punt&state=built/<id>&modules=missions=original&cmd=enterProvince:province=<p>&t=2`.
// Те же правки — у «до» сценариев эталона (stages/23-mechanics/src/punt/punt_oracle.py).
// Модуль `states` — слой sim: знает только ядро; числа — с пометкой «число: …».

import { startNewGame, type GameState } from '../../src/core/index.ts';
import type { BuiltState } from './index.ts';
import { MISSION_STATES } from './missions.ts';

const PLAYER = 0; // число: племя игрока Prophecy (✅ .tsg эталона)
/** Точки лодки DAT_0865a1e0 + 8·p (как PUNT_POINTS модуля миссий — состояния модули не импортируют). */
const POINT: Readonly<Record<number, { x: number; y: number }>> = {
  15: { x: 5719, y: 1486 }, 25: { x: 3556, y: 712 }, 32: { x: 2432, y: 913 }, // число: DAT_0865a1e0 + 8·p 📖 (punt.md §1)
};
/** Камера: лодка 428×373 (punt_anim.spn) по центру окна карты 800×546 ближнего вида. */
export const PUNT_CAMERA_SHIFT = { x: 186, y: 86 }; // число: ((800 − 428) / 2, (546 − 373) / 2) — показ, своё

/** Провинция `prov`: puntChecked := 1, владелец — игрок, ближний вид с лодкой в окне. */
export function withPunt(s: GameState, prov: number, own = true): GameState {
  const p = s.save.game.realm.provinces.items[prov];
  p.puntChecked = 1;
  if (own) p.owner = PLAYER;
  const at = POINT[prov];
  if (at) { p.viewX = at.x - PUNT_CAMERA_SHIFT.x; p.viewY = at.y - PUNT_CAMERA_SHIFT.y; p.enterView = 0; }
  return s;
}

/** Камера провинции на точке лодки (без флага) — для «кануна высадки». */
function cameraOnly(s: GameState, prov: number): GameState {
  const p = s.save.game.realm.provinces.items[prov], at = POINT[prov];
  p.viewX = at.x - PUNT_CAMERA_SHIFT.x; p.viewY = at.y - PUNT_CAMERA_SHIFT.y; p.enterView = 0;
  return s;
}

export const PUNT_STATES: readonly BuiltState[] = [
  {
    id: 'punt-25',
    title: 'лодка испанцев: Halls of Freedom (25) — у берега',
    description: 'Новая партия; провинции 25 puntChecked = 1 (как после высадки ✅ spain/L1-post), камера на лодке. Вход в 25 → ' +
      'FUN_081ed050: лодка cPunt в точке (3556, 712) 📖 — корпус и тень (вычитание); стоит, пока игрок в провинции.',
    build: s0 => withPunt(startNewGame(s0), 25), // число: провинция 25
  },
  {
    id: 'punt-15',
    title: 'лодка испанцев: провинция 15 — у берега',
    description: 'Новая партия; провинция 15 отдана игроку (owner 0), puntChecked = 1, камера на лодке. Вход в 15 → лодка в точке ' +
      '(5719, 1486) 📖.',
    build: s0 => withPunt(startNewGame(s0), 15), // число: провинция 15
  },
  {
    id: 'punt-32',
    title: 'лодка испанцев: провинция 32 — у берега',
    description: 'Новая партия; провинция 32 отдана игроку (owner 0), puntChecked = 1, камера на лодке. Вход в 32 → лодка в точке ' +
      '(2432, 913) 📖.',
    build: s0 => withPunt(startNewGame(s0), 32), // число: провинция 32
  },
  {
    id: 'punt-5',
    title: 'лодка испанцев: провинция 5 — высадка была, лодки нет',
    description: 'Новая партия; провинция 5 (четвёртая из таблицы высадок) отдана игроку, puntChecked = 1. Вход в 5 → флаг есть, ' +
      'но FUN_081ed050 ставит лодку только в 15, 25, 32 📖 — лодки нет.',
    build: s0 => withPunt(startNewGame(s0), 5), // число: провинция 5
  },
  {
    id: 'punt-landing-eve',
    title: 'лодка испанцев: накануне первой высадки (камера 25 на берегу)',
    description: 'Как spain-first-eve этапа 12 (сутки → первая высадка; у игрока из 15/25/32/5 только 25 — высадка в 25 ✅ ' +
      'spain-win), плюс камера 25 на точке лодки. Сутки → puntChecked[25] = 1 (игрок на Realm — лодки ещё нет); вход в 25 → лодка ' +
      '(и испанцы у входа). Адрес: `modules=missions=original&t=24&cmd=20@enterProvince:province=25`.',
    build(s0) {
      const eve = MISSION_STATES.find(b => b.id === 'spain-first-eve');
      if (!eve) throw new Error('нет состояния spain-first-eve (states/built/missions.ts)');
      return cameraOnly(eve.build(s0), 25); // число: провинция 25
    },
  },
];
