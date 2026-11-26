// Состояния каталога этапа 24, кусок Г — палатка лагеря «в руке» (вид лаборатории tent-hand: src/app/tent-lab.ts).
// Постройка в руке — состояние ввода (cProvince+0x40998 placingBuilding, mouseState 5), в сохранении её нет: состояние задаёт
// провинцию, вид и камеру при входе (enterView +0x40dd0, viewX/viewY +0x40dc0/+0x40dc4 📖), точку курсора — адрес (at=x,y).
// Точки и клетки — кадры эталона tent_frames.py (work/24-ui-tails/tent) ✅.
import type { BuiltState } from './index.ts';

const PROV = 25; // число: провинция игрока в Prophecy (Halls of Freedom)
const NEAR = 0, FAR = 1; // число: Province.enterView — 0 ближний, 1 дальний
const FAR_CAM = { x: 340, y: 192 }; // число: камера дальнего вида после F2 (метка эталона tent 05-far-ok ✅)

export const TENT_STATES: readonly BuiltState[] = [
  {
    id: 'tent-near',
    title: 'палатка в руке: ближний вид, боковая панель видна (новая партия, провинция 25)',
    description: 'Провинция 25 новой партии, ближний вид (enterView = 0 📖), камера стартовая (3549, 1978), боковая панель видна ' +
      '(panelToggle +0x400f9 = 1 📖: окно карты 640 — призрак отсекается краем панели, курсор над панелью — placingOnMap = 0, призрака ' +
      'нет). Вид tent-hand: at=350,480 — годное место (клетка (41, 79), палитра племени ✅ tent 01), at=200,480 — «Cannot close down ' +
      'areas» (клетка (39, 79), палитра 0x10 ✅ tent 02/03), at=60,470 — «You can only build on grassed plain» (✅ tent 04), ' +
      'at=700,300 — над панелью.',
    build(s) {
      const p = s.save.game.realm.provinces.items[PROV];
      p.enterView = NEAR; p.panelToggle = 1; // число: панель видна
      return s;
    },
  },
  {
    id: 'tent-far',
    title: 'палатка в руке: дальний вид, камера (340, 192)',
    description: 'Провинция 25, дальний вид (enterView = 1 📖), камера (340, 192) — как после F2 у эталона. Вид tent-hand: at=300,480 — ' +
      'годное место (клетка (36, 105) ✅ tent 05; сдвиг картинки FUN_081b1ae0 — l1·9 − 0x15), at=300,120 — негодное (✅ tent 06).',
    build(s) {
      const p = s.save.game.realm.provinces.items[PROV];
      p.enterView = FAR; p.viewX = FAR_CAM.x; p.viewY = FAR_CAM.y;
      return s;
    },
  },
];
