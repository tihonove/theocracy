// Состояния каталога этапа 24, кусок Е — выделение и приказы в дальнем виде, выделение в симуляции (manSelect).
// Выделение — набор SelectedMen провинции (cProvince +0x40de4) и бит 0x80 поля +0xf8 у выделенных (SelectedMen.Add 0x81c053b 📖);
// набор в .tsg не пишется, бит +0xf8 — пишется (Man.unkF8). Модуль `states` — слой sim: знает только ядро.
import { CASTES, menOf, type GameState } from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';
import { MAGIC_STATES } from './magic.ts';

const PROV = 25; // число: провинция игрока в Prophecy (Halls of Freedom)
const FAR = 1; // число: Province.enterView — 1 дальний
const FAR_CAM = { x: 340, y: 192 }; // число: камера дальнего вида записи build-1 этапа 21 (ev=cam x=340 y=192 ✅)
const SELECTED = 0x80; // число: бит «выделен» поля +0xf8 (posFlags; SelectedMen.Add 0x81c053b)
const PRIEST_SUN = 'JudasPriest'; // каста жреца Sun (CASTES)

/** Состояние «жрец Sun у врагов» этапа 9 (states/built/magic.ts, magic-sun): жрец на (118, 240), враги — мечники племени 1. */
function sunPriest(start: GameState, env: BuildEnv | undefined, selected: boolean): GameState {
  const s = MAGIC_STATES.find(x => x.id === 'magic-sun')!.build(start, env);
  const p = s.save.game.realm.provinces.items[PROV];
  const pr = menOf(p.men[0]).find(m => m.caste === CASTES.indexOf(PRIEST_SUN));
  if (!pr) throw new Error('состояние этапа 24: нет жреца Sun');
  if (selected) pr.unkF8 |= SELECTED;
  return s;
}

export const FAR_SELECT_STATES: readonly BuiltState[] = [
  {
    id: 'far-select',
    title: 'дальний вид: выделение рамкой и приказ правой кнопкой (как запись build-1)',
    description: 'Провинция 25, дальний вид (enterView = 1 📖), камера (340, 192), боковая панель видна (panelToggle = 1) — как ' +
      'в записи build-1 этапа 21 перед рамкой. Вид far-orders: sel=x0,y0,x1,y1 — рамка (FUN_081de1f0, рамки людей FUN_080992d0), ' +
      'order=x,y — правая кнопка (FUN_081e0510 событие 2: человек под курсором FUN_081dd990 / постройка в клетке FUN_0813bde0 / ' +
      'клетка); строка — выделенные в порядке набора SelectedMen (порядок откликов), manSelect, команды приказа.',
    build(s) {
      const p = s.save.game.realm.provinces.items[PROV];
      p.panelToggle = 1; p.enterView = FAR; p.viewX = FAR_CAM.x; p.viewY = FAR_CAM.y;
      return s;
    },
  },
  {
    id: 'guard-priest',
    title: 'охрана: жрец Sun у врагов, не выделен — колдует сам',
    description: 'Состояние magic-sun этапа 9 (жрец Sun на (118, 240), враги — мечники племени 1 рядом); бит +0xf8 0x80 у жреца — 0. ' +
      'Вид province/magic с modules=combat=original,magic=original и cmd=enterProvince:province=25: охраной жрец сам берёт цель ' +
      'и колдует (cMan::Process 0x80a4a38: невыделенный — ищет цель 📖 ✅ этап 27). Враги подходят и через ~200 кадров жреца убивают.',
    build: (st, env) => sunPriest(st, env, false),
  },
  {
    id: 'guard-priest-selected',
    title: 'охрана: жрец Sun у врагов, выделен один — сам не колдует',
    description: 'То же, что guard-priest, но жрец выделен один (бит +0xf8 0x80 — как после команды manSelect, которую шлёт ' +
      'оболочка при щелчке по нему): охраной цель сам не ищет (0x80a4a38: posFlags & 0x80 и SelectedMen = 1 ✅ этап 27). ' +
      'Шаги в лаборатории — заклинаний нет; cmd=1@manSelect:tribe=0,province=25,men=0. (снять: человека 0 нет) — снова колдует.',
    build: (st, env) => sunPriest(st, env, true),
  },
];
