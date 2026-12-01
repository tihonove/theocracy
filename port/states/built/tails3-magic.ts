// Состояния каталога этапа 40, кусок Г — заклинание правой кнопкой в дальнем виде (stages/40-shell-tails-3/out/part-d-magic.md).
// Основа — состояния магии этапа 9 (states/built/magic.ts): жрецы у врагов-мечников племени 1; здесь — дальний вид при входе
// (Province.enterView = 1), камера на жрецах и врагах, жрецы выделены (бит 0x80 поля +0xf8). Модуль `states` — слой sim: знает только ядро.
import { CASTES, menOf, type GameState } from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';
import { MAGIC_STATES } from './magic.ts';

const PROV = 25; // число: провинция игрока в Prophecy (Halls of Freedom)
const FAR = 1; // число: Province.enterView — 1 дальний
const FAR_CAM = { x: 400, y: 220 }; // число: камера дальнего вида — жрецы (118, 240…242) и враги (126…127, 241…243) в середине окна (клетка 6×2 пикс.)
const SELECTED = 0x80; // число: бит «выделен» поля +0xf8 (SelectedMen.Add 0x81c053b)
const PRIESTS = ['JudasPriest', 'JudasPriest2', 'JudasPriest3', 'JudasPriest4', 'JudasPriest5'].map(n => CASTES.indexOf(n));

function farPriests(id: string, start: GameState, env: BuildEnv | undefined): GameState {
  const s = MAGIC_STATES.find(x => x.id === id)!.build(start, env);
  const p = s.save.game.realm.provinces.items[PROV]!;
  p.enterView = FAR; p.viewX = FAR_CAM.x; p.viewY = FAR_CAM.y; p.panelToggle = 1;
  for (const m of menOf(p.men[0]!)) if (PRIESTS.includes(m.caste)) m.unkF8 |= SELECTED;
  return s;
}

const how = 'Лаборатория: view=far-orders&state=built/<id>&spell=<кнопка>&order=x,y — команды правого щелчка в точке (x, y) дальнего ' +
  'вида (обычный приказ FUN_081e0510 и за ним заклинание 0x21/0x22). В игре: Load → 25 → щелчок/рамка по жрецу → горячая клавиша ' +
  'кнопки (Insert/Delete/Home/End) → правый щелчок по врагу или земле в дальнем виде.';

export const TAILS3_MAGIC_STATES: readonly BuiltState[] = [
  {
    id: 't40-far-moon',
    title: 'дальний вид: жрец Луны выделен у врагов — заклинание правой кнопкой',
    description: 'magic-moon этапа 9 (жрец Moon на (118, 240), мечники племени 1 на (126, 241), (126, 243), (127, 243), мана 1000) в ' +
      `дальнем виде (enterView = 1, камера (${FAR_CAM.x}, ${FAR_CAM.y})), жрец выделен. Кнопка 0 Anger of the Moon — по врагу (CastAt), ` +
      `2 White Wind — в клетку (CastAtPoint), 3 Skin of Stone — по своему. ${how}`,
    build: (s, env) => farPriests('magic-moon', s, env),
  },
  {
    id: 't40-far-group',
    title: 'дальний вид: два жреца (Sun, Moon) и отряд — правой кнопкой колдуют все выделенные',
    description: 'magic-group этапа 9 (жрецы Sun (118, 240) и Moon (118, 242), отряд Comm1 с 4 мечниками, враги — 3 мечника) в дальнем ' +
      'виде; оба жреца выделены. Правый щелчок по врагу: «идти» (жрецы не бьют) и CastAt каждому жрецу, у кого выбрано заклинание ' +
      `по врагу (FUN_081c23c0 обходит весь набор) — до этапа 40 колдовал только один выделенный и только в ближнем виде. ${how}`,
    build: (s, env) => farPriests('magic-group', s, env),
  },
];
