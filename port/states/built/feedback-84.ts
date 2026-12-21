// Состояния каталога этапа 84, замечание 55 (stages/84-feedback-21/out/research.md): рамка человека под курсором и блок
// сведений в правой панели. Кто под курсором — не состояние партии (cProvince +0x40e44 / +0x40e48 ставит кадр по мыши), поэтому
// точка курсора — в адресе вида лаборатории `hover` (at=x,y; src/app/hover-lab.ts), а состояние задаёт выделение (бит 0x80
// поля +0xf8 — selmen=f8), вид и камеру. Две основы:
//   новая партия, своя 25 (как запись эталона oracle55, сеанс A: кадры A2–A12 сняты сразу после входа — люди на местах
//   старта; точки курсора — из cursor.txt записи ✅);
//   built/hit-foe этапа 33 — свой мечник и стоящие враги-мечники (как сеанс B: враг под курсором, курсор-меч 📖).
// Модуль `states` — слой sim: знает только ядро.
import { menOf, startNewGame, type GameState, type Man } from '../../src/core/index.ts';
import { HIT_FOE_STATES } from './hit-foe.ts';
import type { BuildEnv, BuiltState } from './index.ts';

const HOME = 25; // число: Halls of Freedom — своя на старте Prophecy
const SELECTED = 0x80; // число: бит «выделен» поля +0xf8 (SelectedMen.Add 0x81c053b)
export const FB84_COMMANDER = 1612; // число: Comm1 — выделен в кадрах A8–A12 записи oracle55 (щелчок по (291, 290))
export const FB84_SPEAR = 768; // число: Spearman_Hero у командира — под курсором в A11 (243, 262)
const FB84_THIRD = 764; // число: ещё один свой рядом с командиром (член отряда A этапа 69) — третий выделенный
export const FB84_OWN = 1643, FB84_SLAVE = 1644, FB84_FOE = 1645; // число: номера людей built/hit-foe (свой мечник, свой раб, враг)
const NEAR = 0, FAR = 1; // число: Province.enterView — ближний, дальний
const CAM = { x: 3549, y: 1978 }; // число: камера 25 новой партии (init.dat)
const CAM_FAR = { x: 405, y: 177 }; // число: тот же центр окна карты 640×546 в дальнем виде: (3549 + 320)·18/96 − 320, (1978 + 273)·12/60 − 273
const RIGHT_EDGE_DX = -340, TOP_EDGE_DY = 260, WIDE_DX = -720; // число: сдвиги камеры — командир (281, 276) у правого края окна 640, у верхней полосы, в правой части широкого кадра 1280

type Build = (s: GameState, env?: BuildEnv) => GameState;
const select = (s: GameState, sel: readonly number[]): GameState => {
  const p = s.save.game.realm.provinces.items[HOME]!, set = new Set(sel);
  for (const l of p.men) for (const m of menOf(l) as Man[]) if (set.has(m.index)) m.unkF8 |= SELECTED;
  return s;
};
const start = (sel: readonly number[], o: { view?: number; dx?: number; dy?: number } = {}): Build => s0 => {
  const s = select(startNewGame(s0), sel), p = s.save.game.realm.provinces.items[HOME]!;
  p.enterView = o.view ?? NEAR;
  if (o.view === FAR) { p.viewX = CAM_FAR.x; p.viewY = CAM_FAR.y; }
  if (o.dx || o.dy) { p.viewX = CAM.x + (o.dx ?? 0); p.viewY = CAM.y + (o.dy ?? 0); }
  return s;
};
const foe = (far: boolean, sel: readonly number[]): Build => (s, env) => select(HIT_FOE_STATES[far ? 1 : 0]!.build(s, env), sel);

const look = (a: string) => `Смотреть: view=hover&state=built/<id>&selmen=f8&${a} (лаборатория, src/app/hover-lab.ts); игра: /play.html → 25, курсор на человека.`;

export const FB84_STATES: readonly BuiltState[] = [
  { id: 'fb84-start', title: 'Наведение: новая партия, 25, никто не выделен (как A2–A7 эталона)',
    description: 'Новая партия, своя 25 на месте старта. Курсор на разведчике (112, 184) — рамка 20×30 и блок cVOManInfo в (0, 0) панели ✅ A2; ' +
      'на командире (291, 290) ✅ A3; на рабе (577, 368) — 18×28 ✅ A4; на храме (520, 150) — шапка cVOBuildingInfo, рамки нет ✅ A5; ' +
      'на статуе (288, 352) — ничего ✅ A6. ' + look('at=112,184'), build: start([]) },
  { id: 'fb84-sel', title: 'Наведение: выделен командир 1612, курсор на другом / на нём самом (A9–A11)',
    description: `Как fb84-start, выделен Comm1 ${FB84_COMMANDER}. Курсор на разведчике — блок наведённого (0, 0) над блоком ` +
      'выделенного (0, 0x89) ✅ A9; на самом командире — два одинаковых блока ✅ A10; на копейщике (243, 262) ✅ A11. ' + look('at=112,184'),
    build: start([FB84_COMMANDER]) },
  { id: 'fb84-group', title: 'Наведение: выделены трое (командир, копейщик и ещё), курсор на разведчике — блок над панелью группы',
    description: `Выделены ${FB84_COMMANDER}, ${FB84_SPEAR} и ${FB84_THIRD}: панель группы cVOSelectedMen (0, 0x89) и блок наведённого в (0, 0) 📖 ` +
      '(cVOManPanel::vslot2 0x80c18a0: блок +0x70 показывается при любом числе выделенных; кадра с группой нет ❓). ' + look('at=112,184'),
    build: start([FB84_COMMANDER, FB84_SPEAR, FB84_THIRD]) },
  { id: 'fb84-far', title: 'Наведение: дальний вид (F2), выделен командир — рамка 4×4',
    description: 'Как fb84-sel, вход в дальнем виде: рамка FUN_080992d0 4×4 ✅ кадры F-* записи oracle55. ' + look('at=<середина рамки командира>'),
    build: start([FB84_COMMANDER], { view: FAR }) },
  { id: 'fb84-edge-right', title: 'Наведение: командир у правого края окна карты (панель открыта) — рамка срезана окном',
    description: 'Камера сдвинута на 340 влево: рамка командира 20×30 на x 621…640 — правая линия за окном 640 не рисуется ' +
      '(отсечение окном карты provinceMapVO +0x28 📖). ' + look('at=631,290'), build: start([], { dx: RIGHT_EDGE_DX }) },
  { id: 'fb84-edge-top', title: 'Наведение: командир у верхней полосы — верх рамки срезан окном карты',
    description: 'Камера сдвинута на 260 вниз: рамка командира на y 16…45 — часть над окном (y < 30) не рисуется 📖. ' + look('at=291,40'),
    build: start([], { dy: TOP_EDGE_DY }) },
  { id: 'fb84-wide', title: 'Наведение в веб-режиме: широкий кадр 1280, командир в правой части окна карты',
    description: 'Камера сдвинута на 720 влево: командир на x ≈ 1001…1020 широкого кадра (fw=1280; в классическом 800 его не видно). ' +
      'Рамка — тем же кодом по окну широкого кадра, блок — в панели у правого края (веб-режим, сверять не с чем ❓ — out/differences.md). ' + look('fw=1280&at=1011,290'),
    build: start([], { dx: WIDE_DX }) },
  { id: 'fb84-foe', title: 'Наведение на врага без выделения: рамка и блок врага (как B-n* эталона)',
    description: 'built/hit-foe: свой мечник, враг-мечник (117, 206) стоит. Никто не выделен: курсор на враге — рамка 20×30 и блок ' +
      'врага ✅ кадры B-n06…08 (рамка), курсор «ход». ' + look('at=288,115'), build: foe(false, []) },
  { id: 'fb84-foe-sel', title: 'Выделен свой мечник, курсор на враге: рамка, блок врага над блоком своего, курсор-меч',
    description: `built/hit-foe, выделен свой ${FB84_OWN}: рамка на враге ✅ B-s14/16, курсор attack (приказ — атака, этап 33) 📖 ` +
      '(курсор в записи не снят). ' + look('at=288,115'), build: foe(false, [FB84_OWN]) },
  { id: 'fb84-foe-group', title: 'Выделены свой мечник и раб, курсор на враге: блок врага над панелью группы, курсор-меч',
    description: `built/hit-foe, выделены ${FB84_OWN} и ${FB84_SLAVE} (раб не бьёт, мечник бьёт — меч, FUN_081c20c0) 📖. ` + look('at=288,115'),
    build: foe(false, [FB84_OWN, FB84_SLAVE]) },
  { id: 'fb84-foe-far', title: 'Дальний вид: выделен свой мечник, курсор на враге — рамка 4×4 и меч',
    description: `built/hit-foe-far, выделен ${FB84_OWN}: рамка 4×4 на враге, курсор attack 📖. ` + look('at=0,0 (точка врага — в тесте лаборатории)'),
    build: foe(true, [FB84_OWN]) },
];
