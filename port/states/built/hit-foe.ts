// Состояния каталога этапа 33, кусок Б — приказ правой кнопкой по врагу (замечания человека 11, 12): свой мечник и
// стоящий враг вне радиуса охраны, ближний и дальний вид. Расстановка — как приказ A1 эталона этапа 8 (stages/8-combat/src/orders.py:
// свой в (118, 240), враг-мечник племени 1 на 34 ряда выше — (117, 206) ✅ трасса A1, «стоит»). Модуль `states` — слой sim.
import { homeProvince, type GameState } from '../../src/core/index.ts';
import { battle } from './combat.ts';
import type { BuildEnv, BuiltState } from './index.ts';

const NEAR = 0, FAR = 1; // число: Province.enterView — 0 ближний, 1 дальний
const NEAR_CAM = { x: 3472, y: 1960 }; // число: камера — оба на экране (герой ≈ (320, 470), враг ≈ (288, 130)) — своё
const FAR_CAM = { x: 391, y: 212 }; // число: то же в дальнем виде (× 18/96, × 12/60) — своё
const OWN = 'Swordsman'; // как A1 эталона (герой против одного врага — враг сразу сдаётся: капитуляция по силам)

function build(start: GameState, env: BuildEnv | undefined, view: number, foe: string): GameState {
  // ещё четверо врагов в стороне (x 125…126) — без них одиночка сразу сдаётся (бой кончается)
  const s = battle(start, env, [[OWN, 118, 240, 2]], [[foe, 117, 206, 4], [foe, 125, 200, 4], [foe, 126, 200, 4], [foe, 125, 202, 4], [foe, 126, 202, 4]]); // число: клетки A1 эталона этапа 8 и четверо в стороне
  const p = homeProvince(s.save);
  p.enterView = view;
  const cam = view === FAR ? FAR_CAM : NEAR_CAM;
  p.viewX = cam.x; p.viewY = cam.y;
  return s;
}

export const HIT_FOE_STATES: readonly BuiltState[] = [
  {
    id: 'hit-foe',
    title: 'приказ по врагу: свой и стоящий враг (ближний вид)',
    description: 'Провинция 25 без своих (killtribe 0), свой мечник в (118, 240), мечник племени 1 в (117, 206) и ещё четверо в стороне (x 125…126) — вне радиуса ' +
      'охраны, стоят (как A1 эталона этапа 8). Ближний вид, камера (3472, 1960): оба на экране. Выделить своего щелчком, правый ' +
      'щелчок по спрайту врага — «атаковать» (manAttack), если точка в рамке человека FUN_080991d0 (человек под курсором ' +
      'FUN_081dd510, cProvince +0x40e44); мимо рамки — «идти» (замечание 11).',
    build: (s, env) => build(s, env, NEAR, 'Swordsman'),
  },
  {
    id: 'hit-foe-far',
    title: 'приказ по врагу: свой и стоящий враг (дальний вид, F2)',
    description: 'То же, что hit-foe, но вход в дальнем виде (enterView = 1), камера (391, 212). Человек под курсором — FUN_081dd990 ' +
      '(рамка 4×4 FUN_080992d0): правый щелчок по точке врага — «атаковать», рядом — «идти» (замечание 12).',
    build: (s, env) => build(s, env, FAR, 'Swordsman'),
  },
];
