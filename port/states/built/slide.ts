// Состояния каталога этапа 24, кусок Д — выезд боковой панели (вид лаборатории panel-slide: src/app/side-slide-lab.ts).
// Выезд — состояние вида (оболочки), в сохранении его нет: состояние задаёт только, видна ли панель до нажатия
// (Province.panelToggle +0x400f9 📖) и вид/камеру при входе (enterView +0x40dd0, viewX/viewY +0x40dc0/+0x40dc4 📖); фаза
// выезда — параметр адреса phase (кадров после нажатия).
import type { BuiltState } from './index.ts';

const PROV = 25; // число: провинция игрока в Prophecy (Halls of Freedom)
const FAR = 1; // число: Province.enterView — 1 дальний
const FAR_CAM = { x: 340, y: 192 }; // число: камера дальнего вида записи build-1 этапа 21 (ev=cam x=340 y=192 ✅)
const PANEL_W = 0xa0; // число: ширина боковой панели (cVOSidePanel +0x11d2e = 0xa0 📖) — сдвиг камеры состояния slide-hidden

export const SLIDE_STATES: readonly BuiltState[] = [
  {
    id: 'slide-hidden',
    title: 'выезд панели: скрыта → приезжает (ближний вид)',
    description: 'Провинция 25, боковая панель скрыта (panelToggle +0x400f9 = 0 📖), ближний вид; камера (viewX +0x40dc0 📖) ' +
      'сдвинута на ширину панели вправо от стартовой (3549 → 3709) — у init.dat панель и так скрыта, а под въезжающей панелью ' +
      'так видны люди у храма. Вид panel-slide: phase=k — кадр k после пробела: сдвиг 160 − 15·k (не меньше 0), окно карты ' +
      '640 + сдвиг; на кадре 12 — стоп slider3.',
    build(s) {
      const p = s.save.game.realm.provinces.items[PROV];
      p.panelToggle = 0; p.enterView = 0; p.viewX += PANEL_W; // число: enterView 0 — ближний
      return s;
    },
  },
  {
    id: 'slide-shown',
    title: 'выезд панели: видна → уезжает (ближний вид)',
    description: 'Провинция 25, боковая панель видна (panelToggle = 1 📖). Вид panel-slide: phase=k — сдвиг 15·k (не больше 160), ' +
      'child=build — уезжает сетка построек.',
    build(s) { s.save.game.realm.provinces.items[PROV].panelToggle = 1; return s; },
  },
  {
    id: 'slide-far',
    title: 'выезд панели: дальний вид, как в записи build-1 (кнопка build при скрытой панели)',
    description: 'Провинция 25, дальний вид (enterView = 1 📖), камера (340, 192), панель скрыта — как перед нажатием build в ' +
      'записи build-1 этапа 21: окно карты 785, 770 … 650, 640 на кадрах провинции 105–115 ✅ (ev=cam), slider3 ×2 на 104, стоп на 115.',
    build(s) {
      const p = s.save.game.realm.provinces.items[PROV];
      p.panelToggle = 0; p.enterView = FAR; p.viewX = FAR_CAM.x; p.viewY = FAR_CAM.y;
      return s;
    },
  },
];
