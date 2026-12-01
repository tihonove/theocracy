// Состояния каталога этапа 40, кусок Б (критерии 11, 15): подсветка провинции под курсором и полоса подсказок экрана Realm и окна
// торговли (app/realm-help.ts). Собраны сборщиками этапов 34 (realm-marks — отряд воинов) и 16 (trade — караваны): здесь — только
// описание, что смотреть. Модуль `states` — слой sim: только ядро.
import type { GameState } from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';
import { REALM_MARK_STATES } from './realm-marks.ts';
import { TRADE_STATES } from './trade.ts';

const from = (states: readonly BuiltState[], id: string) => (s: GameState, env?: BuildEnv): GameState => {
  const b = states.find(x => x.id === id);
  if (!b) throw new Error(`нет состояния ${id}`);
  return b.build(s, env);
};

export const TAILS3_REALM_STATES: readonly BuiltState[] = [
  {
    id: 't40-realm-army', title: 'Realm: подсветка провинции под курсором и окно команды (этап 40, кр. 15)',
    description: 'Как built/realm-marks-warriors: новая партия → 25 → Realm, отряд 24 воинов из 25 (march на 32, время на паузе — стоит у 25). ' +
      'Курсор над провинцией два кадра — она подсвечивается (FUN_081f9300, флаг +0x40aac); окно команды (выделить отряд, правый щелчок по 32) ' +
      'модально — подсветка застывает (✅ кадр c1/cmd.png этапа 13). Смотреть: view=realm-help&state=built/t40-realm-army&at=455,385 ' +
      '(32 горит, в полосе «Mirror of Kauni»); окно торговли отряда — &trade=0&at=180,190 (Tharm0); на /play.html — сохранить .tsg и Load.',
    build: from(REALM_MARK_STATES, 'realm-marks-warriors'),
  },
  {
    id: 't40-realm-caravan', title: 'Realm: окно торговли каравана лам — подсказки Tharm1 (этап 40, кр. 11)',
    description: 'Как built/trade-camp (этап 16): погонщик и 10 лам у города 25 — Transportation Panel в режиме Tharm1 (ящики груза). ' +
      'Строки объектов окна (FUN_08196c70): NV*_help у дней еды, Trade_xesw у ящика, Trade_hesw у «выбросить», TradeTharm1Res<i> у запаса. ' +
      'Смотреть: view=realm-help&state=built/t40-realm-caravan&trade=0&at=150,173 (ящик 0), &at=215,166 (дни еды лам «NVL_help»).',
    build: from(TRADE_STATES, 'trade-camp'),
  },
  {
    id: 't40-realm-route', title: 'Realm: окно торговли с маршрутом — подсказки Tharm2 (этап 40, кр. 11)',
    description: 'Как built/trade-route (этап 16): торговец с ламами, маршрут 25 ↔ 31 — Tharm2 (Price, Eat, «грузить здесь/там»). ' +
      'Строки: Trade_Price1/2, Trade_Eat1/2, Trade_Inw/Outw, TradeTharm2Res<i> — по коду (📖: кадров эталона Tharm2 с полосой нет). ' +
      'Смотреть: view=realm-help&state=built/t40-realm-route&trade=0&dest=31&at=…',
    build: from(TRADE_STATES, 'trade-route'),
  },
];
