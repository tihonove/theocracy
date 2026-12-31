// Состояния каталога этапа 109 (замечание человека 80, stages/109-squad-stop/out/research.md): отряд на марше, Stop / Hold.
// Отряд — как в записях эталона (work/109-squad-stop/oracle/big.tsg после GROUP): командир Comm1 в (119, 240), 13 мечников и
// 4 лучника на тех же клетках строя; марш через узкий проход у (125…134, 243) — строй растягивается. Враги — 4 мечника племени 1
// там, где их ставила консоль эталона, или ближе к проходу. Приказ в .tsg не хранится — он в описании (адрес, клавиши).
// Модуль `states` — слой sim: знает только ядро.
import { homeProvince, startNewGame, type GameState, type Man } from '../../src/core/index.ts';
import { squad, tribeMan } from './combat.ts';
import type { BuildEnv, BuiltState } from './index.ts';

const SW = 'Swordsman', AR = 'Archer';
export const S109_LEADER_AT = { x: 119, y: 240 }; // число: клетка командира 280 в big.tsg
/** Клетки подчинённых в big.tsg (строй стоит). */
const MEN: readonly (readonly [string, number, number])[] = [
  [SW, 119, 242], [SW, 120, 242], [SW, 120, 240], [SW, 118, 238], [SW, 121, 240], [SW, 121, 242], [SW, 121, 246], [SW, 123, 244], // число: клетки
  [SW, 122, 244], [SW, 120, 246], [SW, 121, 248], [SW, 122, 246], [SW, 121, 244], [AR, 115, 244], [AR, 115, 246], [AR, 116, 246], [AR, 116, 244], // число: клетки
];
export const S109_LEADER = 1643; // число: номер командира — первый свободный после init.dat (tests/squad-stop-109-lab.test.ts)
export const S109_MEN = MEN.length;
export const S109_DEST = { x: 151, y: 254 }; // число: точка марша записей эталона
const FOE_TRIBE = 1, DIR_LEFT = 6; // число: племя врага; направление 6 — влево
const FOES_FAR: readonly (readonly [number, number])[] = [[145, 247], [145, 249], [146, 249], [146, 247]]; // число: клетки врагов консоли эталона
const FOES_NEAR: readonly (readonly [number, number])[] = [[137, 245], [137, 247], [138, 247], [138, 245]]; // число: клетки — у выхода из прохода (своё)

function build(start: GameState, env: BuildEnv | undefined, foes: readonly (readonly [number, number])[]): GameState {
  if (!env) throw new Error('s109: нужен BuildEnv (параметры selap; каталог лаборатории даёт его сам)');
  const s = startNewGame(start), p = homeProvince(s.save);
  const L = squad(s, env.params, p, 0, ['Comm1', S109_LEADER_AT.x, S109_LEADER_AT.y], MEN);
  const made = new Set<Man>();
  for (const [x, y] of foes) made.add(tribeMan(s, env.params, p, SW, FOE_TRIBE, x, y, DIR_LEFT));
  const l = p.men[0]; // killtribe 0: прочие свои — прочь
  l.singles = []; l.groups = l.groups.filter(g => g.leader === L);
  return s;
}

const VIEW = 'view=play&modules=economy=original,combat=original,magic=original&state=built/';
const ORDER = `cmd=enterProvince:province=25&cmd=2@manMove:tribe=0,province=25,men=${S109_LEADER}.,x=${S109_DEST.x},y=${S109_DEST.y}`;
const STOP_AT = 54, TUBE_STOP = 0x14; // число: такт приказа — командир посреди шага; «труба» Stop (FUN_081de5d0)
const STOP = `cmd=${STOP_AT}@menOrder:tribe=0,province=25,men=${S109_LEADER}.,order=stop,code=${TUBE_STOP}`;
const HOW = 'Вход, марш и Stop отдаёт адрес; Hold — order=holdpos,code=22. Клавиши s / h — в /play.html (сохранить .tsg → в слот).';

export const S109_STATES: readonly BuiltState[] = [
  {
    id: 's109-march',
    title: 'Stop на марше без врага: командир и 17 подчинённых перед узким проходом',
    description: `Провинция 25, свои — только отряд: Comm1 и ${S109_MEN} подчинённых на клетках записи эталона stop-none. Stop, пока командир ` +
      'доделывает шаг: часть отряда часто идёт к местам у ЦЕЛИ МАРША и потом возвращается (FUN_080a85d0) ✅ эталон так же. ' +
      `${VIEW}s109-march&${ORDER}&${STOP} . ${HOW}`,
    build: (s, env) => build(s, env, []),
  },
  {
    id: 's109-foe-far',
    title: 'Stop / Hold на марше, 4 мечника врага за проходом',
    description: 'Тот же отряд; враги племени 1 на клетках записей эталона stop-far / hold-far. После Stop командир раздаёт врагов по одному ' +
      'бойцу за осмотр строя (раз в ~20 кадров); после Hold атакует только тот, кто достаёт врага со своего места ✅ эталон. ' +
      `${VIEW}s109-foe-far&${ORDER}&${STOP} . ${HOW}`,
    build: (s, env) => build(s, env, FOES_FAR),
  },
  {
    id: 's109-foe-near',
    title: 'Stop / Hold на марше, 4 мечника врага у выхода из прохода',
    description: 'Тот же отряд; враги племени 1 у самого прохода — встреча, пока строй растянут (как записи stop-near / hold-near ✅; клетки ' +
      `врагов здесь свои). ${VIEW}s109-foe-near&${ORDER}&${STOP} . ${HOW}`,
    build: (s, env) => build(s, env, FOES_NEAR),
  },
];
