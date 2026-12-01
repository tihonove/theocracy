// Состояния каталога этапа 40, кусок В (прокрутки и автоповтор; stages/40-shell-tails-3/out/part-c-scroll.md). Правки — поля
// модели сохранения (копии людей провинции 25 с новыми номерами, как консоль эталона `man <тип> 0 n`) и команды Realm (отряды).
// Модуль `states` — слой sim: знает только ядро.
import { menOf, startNewGame, type GameState, type Man, type Province } from '../../src/core/index.ts';
import type { BuiltState } from './index.ts';
import { tradeUnitsAt25 } from './trade.ts';
import { FB37_STATES } from './feedback-37.ts';
import { MEN_EXTRA_STATES } from './men-extra.ts';
import { SPECIAL_STATES } from './special.ts';

const PROV_25 = 0x19; // число: провинция 25 (Halls of Freedom)
const CELL_W = 96, CELL_H = 30, CAM_DX = 300, CAM_DY = 250; // число: клетка ближнего вида (96 × 30), сдвиг камеры — пирамида около середины окна карты
const BOSSBLD = 0x26; // число: тип храма (BUILDING_TYPES: Bossbld)
const SLAVE = 25, SPEARMAN = 1, COMM1 = 10; // число: касты (CASTES)
const SLAVES_MORE = 40, SPEARMEN_MORE = 150, COMMANDERS_MORE = 10; // число: как консоль эталона (e40-explore, e40-team)
const p25 = (s: GameState): Province => s.save.game.realm.provinces.items[PROV_25]!;
const maxIndex = (s: GameState): number => s.save.game.realm.provinces.items.flatMap(p => p.men.flatMap(menOf)).reduce((a, m) => Math.max(a, m.index), 0);

/** n копий человека касты (одиночки, новые номера, клетки рядом — 8 в ряд). */
function clones(s: GameState, proto: Man, n: number): Man[] {
  let next = maxIndex(s) + 1;
  return Array.from({ length: n }, (_, i) => ({ ...structuredClone(proto), index: next++, x: proto.x + (i % 8), y: proto.y + 2 * Math.trunc(i / 8) })); // число: 8 в ряд, шаг строки 2
}
function moreSingles(s: GameState, caste: number, n: number): GameState {
  const l = p25(s).men[0]!, proto = l.singles.find(m => m.caste === caste)!;
  l.singles.push(...clones(s, proto, n));
  return s;
}
/** Командиры без отряда — копии Comm1 провинции (группа без подчинённых; сетки строя — его же). */
function moreCommanders(s: GameState, n: number): GameState {
  const l = p25(s).men[0]!, g = l.groups.find(x => x.leader.caste === COMM1)!;
  for (const m of clones(s, g.leader, n)) l.groups.push({ ...structuredClone({ ...g, members: [] }), leader: m, members: [] });
  return s;
}

export const TAILS3_STATES: readonly BuiltState[] = [
  {
    id: 't40-units-six', title: 'Список отрядов cUnitReq: 6 отрядов у 25 — прокрутка на одну строку',
    description: 'Как trade-seven, но 6 отрядов (n − 5 = 1): бегунок (0x83 − 4)·5/6 = 105 пикс., ход 22 пикс. — значение 0 или 1 ' +
      '(view/panels/realm/unitreq.ts, «ползунок»). Адрес: view=realm-unitreq&state=built/t40-units-six&scroll=1; в игре — щелчок по ' +
      'отрядам у 25 и протянуть бегунок справа вниз.',
    build: (s, env) => tradeUnitsAt25(s, env, 6), // число: 6 отрядов
  },
  {
    id: 't40-slaves-many', title: 'Провинция 25 + 40 рабов (как консоль эталона) — «−» касты выделенных зажатием',
    description: `${SLAVES_MORE} копий раба-одиночки (новые номера) — как \`man slave 0 40\` замера e40-explore. В игре: 25 → Alt+s ` +
      '(все рабы) → зажать «−» под значком раба: первое снятие при нажатии, затем по кадрам провинции (cVOManIcon, (4, 50, 20, 10000) ✅ ' +
      'память эталона; накопитель живёт между удержаниями).',
    build: s => moreSingles(startNewGame(s), SLAVE, SLAVES_MORE), // новая партия (startNewGame) — Load ведёт в Realm, 25 открывается
  },
  {
    id: 't40-team-commanders', title: 'TeamHandler: 13 командиров — окно лидеров прокручивается',
    description: `${COMMANDERS_MORE} копий Comm1 провинции 25 без подчинённых (как \`man commander 0 10\` прогона e40-team) — в окне ` +
      'лидеров 13·0x2e − 0x14c = 266 пикс. прокрутки (FUN_08185e20). Адрес: view=teamhandler&state=built/t40-team-commanders&ldry=160 ' +
      '(бегунок в y 160 — значение 133); в игре: 25 → t → протянуть бегунок окна лидеров (справа).',
    build: s => moreCommanders(startNewGame(s), COMMANDERS_MORE),
  },
  {
    id: 't40-team-lonely', title: 'TeamHandler: 13 командиров и больше 170 «одиноких» — оба окна прокручиваются',
    description: `То же, что t40-team-commanders, и ${SPEARMEN_MORE} копий копейщика (как \`man spearman 0 150\` e40-team): ` +
      '12 рядов «одиноких», 12·0x30 − 0x1e4 = 92 пикс. прокрутки (FUN_08187fa0). Адрес: ' +
      'view=teamhandler&state=built/t40-team-lonely&lonelyy=400 (значение 76 ✅ память эталона).',
    build: s => moreSingles(moreCommanders(startNewGame(s), COMMANDERS_MORE), SPEARMAN, SPEARMEN_MORE),
  },
  {
    id: 't40-edu-governor', title: 'Province Info: ящик обучения доступен (школа достроена, наместник включён)',
    description: 'fb37-school-built (School1 достроена, учит касту 0xf) + panels-info-governor (раб — наместник, governorOn = 1) + ' +
      'храм улучшен (Bossbld upgraded = 1) — ящик обучения касты школы в Province Info доступен (view/panels/province/info-windows.ts ' +
      'education); ▲ зажатием — квота разгоняется (cVOValueBox, М2; пределы 0…999999 ✅ память эталона). Улучшение храма — правка ' +
      'поля, не командами ❓.',
    build: (s, env) => {
      const r = MEN_EXTRA_STATES.find(b => b.id === 'panels-info-governor')!.build(FB37_STATES.find(b => b.id === 'fb37-school-built')!.build(s, env), env);
      for (const b of p25(r).buildings) if (b.type === BOSSBLD) b.upgraded = 1;
      return r;
    },
  },
  {
    id: 't40-pyramid-slaves', title: 'Пирамида с 6 рабами внутри — «выгнать» epm зажатием (новая партия)',
    description: 'special-pyramid-slaves (этап 16: High Moon Pyramid, 6 рабов внутри) как новая партия (startNewGame — Load ведёт в ' +
      'Realm), камера провинции — на пирамиде. В игре: 25 → щелчок по пирамиде → кнопка людей постройки (749, 545) → зажать «−» под рабом: первый выходит сразу, ' +
      'затем по кадру провинции после 5 кадров ((5, 750, 40, 3000) ✅ память эталона).',
    build: (s, env) => {
      const r = startNewGame(SPECIAL_STATES.find(b => b.id === 'special-pyramid-slaves')!.build(s, env)), p = p25(r);
      const b = p.buildings.find(x => x.workers.some(w => w))!;
      p.viewX = b.x * CELL_W - CAM_DX; p.viewY = b.y * CELL_H - CAM_DY; // камера провинции (+0x40dc0) — пирамида в окне карты при входе
      return r;
    },
  },
];
