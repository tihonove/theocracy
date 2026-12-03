// Состояние каталога этапа 51, кусок К (критерий 14) — неквадратная постройка «в руке» (вид лаборатории tent-hand, type=тип:
// src/app/tent-lab.ts). Постройка в руке — состояние ввода (placingBuilding +0x40998), в сохранении её нет: состояние задаёт
// провинцию, вид и боковую панель, точку курсора и тип — адрес. Точки — кадры эталона k_ghost.py (work/51-verify-tails-2/k/ghost) ✅.
import type { BuiltState } from './index.ts';

const PROV = 25; // число: провинция игрока в Prophecy (Halls of Freedom)
const NEAR = 0; // число: Province.enterView — 0 ближний

export const K51_STATES: readonly BuiltState[] = [
  {
    id: 'k51-ghost',
    title: 'Store1 / Farm1 в руке: ближний вид, боковая панель видна (новая партия, провинция 25)',
    description: 'Провинция 25 новой партии, ближний вид, камера стартовая (3549, 1978), боковая панель видна (после b — панель ' +
      'построек). Вид tent-hand: type=1 (Store1 3×2) at=240,460 — годное место (✅ кадр k_ghost 01-store-ok), at=400,300 — ' +
      'негодное, палитра 0x10 (✅ 03-store-bad); type=0 (Farm1 4×3) at=400,300 — негодное (✅ 05-farm-bad).',
    build(s) {
      const p = s.save.game.realm.provinces.items[PROV];
      p.enterView = NEAR; p.panelToggle = 1; // число: панель видна
      return s;
    },
  },
];
