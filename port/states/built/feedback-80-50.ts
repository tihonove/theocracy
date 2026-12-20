// Состояние каталога этапа 80, замечание 50 (stages/80-feedback-17/out/research.md): «в Transportation Panel бегунок списка
// людей каравана нарисован, но не берётся». Новая партия; у города 25 — караван (погонщик и ламы, как trade-camp этапа 16) и
// по «консольному» человеку ещё 13 каст: каст в отряде больше, чем помещается в область людей cClient (0x1fc пикс. —
// FB80_CASTES.length + 2 портрета по 44 пикс. > 0x1fb), — бегунок ползунка уже дорожки, его можно тащить. Отряд собран
// командой march модуля Realm (states/built/trade.ts camp). Правил игры здесь нет. Модуль `states` — слой sim: только ядро.
import { CASTES, manExtraOf, menOf, startNewGame, type GameState } from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';
import { camp, needRealm } from './trade.ts';

const caste = (n: string): number => CASTES.indexOf(n);
/** Касты одиночек отряда (не вожаки — addManToList кладёт их в одиночки): бойцы, рабочие, жрец, шпион, торговец. */
export const FB80_CASTES: readonly number[] = ['JudasPriest', 'Spearman', 'Jaguar', 'Archer', 'Builder', 'Kezmuves', 'Farmer', 'Woodc', 'Miner',
  'Slave', 'Swordsman', 'Spy', 'Trader'].map(caste);
const LAMAS = 3; // число: ламы с погонщиком (своё; как trade-trader — вместимость > 0, Tharm1)

function build(s0: GameState, env?: BuildEnv): GameState {
  const e = needRealm(env), s = startNewGame(s0);
  const u = s.save.game.realm.realmUnits.items[camp(s, e, [...FB80_CASTES], LAMAS)]!;
  // жрец — работник cWorker: место работы в памяти есть всегда (0), как после чтения сохранения (index.ts priestWorkplaces —
  // только для провинций; здесь жрец в отряде)
  for (const m of menOf(u.men)) if (manExtraOf(m.caste) === 'priest' && m.workBuilding === undefined) m.workBuilding = 0;
  return s;
}

export const FB80_STATES: readonly BuiltState[] = [
  {
    id: 'fb80-caravan-scroll',
    title: 'Transportation Panel: каст в караване больше, чем видно (замечание 50)',
    description: `Новая партия; у города 25 — отряд из погонщика, ${LAMAS} лам и по человеку ${FB80_CASTES.length} каст — ` +
      `${FB80_CASTES.length + 2} портретов в области людей Transportation Panel шириной 0x1fc пикс.: бегунок ползунка уже дорожки, его можно тащить. ` + // число: + погонщик и лама
      'Смотреть: view=play — щелчок по отряду у города 25 (выделить), второй щелчок — Transportation Panel; или вид realm-trade (unit=0) ' +
      'с tscroll=<значение>,<бегунок>.',
    build,
  },
];
