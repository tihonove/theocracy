// Состояния каталога этапа 68 (замечание 35): очередь сообщений полосы Realm (realm.msgBar, .tsg) — события разных видов
// (research.md §4). Вид лаборатории — realm-events (src/app/realm-events-lab.ts). Сообщения собираются как у оболочки:
// app/realm-msg.ts realmMsgOf по событию такта (номер, провинция, здание, племя, отряд) → core realmMsgPost (+1 счётчик
// провинции). Тексты — строки english.sdb (MSG_TEXT ниже; tests/realm-events.test.ts сверяет их с english.sdb ✅).
import { realmMsgAge, realmMsgPost, type GameState } from '../../src/core/index.ts';
import { msgEventOf, realmMsgOf } from '../../src/app/realm-msg.ts';
import type { BuildEnv, BuiltState } from './index.ts';
import { TRADE_STATES } from './trade.ts';

const PROV = 25; // число: Halls of Freedom — провинция игрока
const FOE_PROV = 31; // число: чужая провинция (сообщение есть, вход по щелчку — нет)
const ATTACKER = 2; // число: племя нападающего (TribeName_2)
/** Номера сообщений (FUN_0806a170 / FUN_08069fd0; app/realm-msg.ts MSG_KINDS). */
const M = { attack: 0, built: 2, starving: 3, storefull: 4, manrest: 5, noresource: 6, noslave: 8, lost: 10, unitStarving: 0xd, unitDie: 0xf, mine: 0x11, debug: 0x33 } as const; // число: номера сообщений; 0x33 — вне таблицы (отладочное)

/** Строки english.sdb, нужные состояниям (сверка — tests/realm-events.test.ts «MSG_TEXT = english.sdb»). */
export const MSG_TEXT: Readonly<Record<string, string>> = {
  message_attack: '%s: Under attack by the %s tribe',
  message_starving: '%s: Starving',
  message_build_complette: 'A %s has built in the %s',
  message_storefull: '%s: Stores are full',
  message_manrest: '%s: Unemployed workers',
  message_noresource: '%s: %s: No resources',
  message_noslaveresource: '%s: %s: No slave to bring resources',
  message_mineempty: '%s: A mine has run out of resources',
  message_unitstarving: 'One of your caravans is starving',
  message_unitdie: 'One of your caravans has died of starvation',
  message_chnatural: 'You have lost the %s',
  provincename_25: 'Halls of Freedom',
  provincename_31: 'Stairs of the Rain',
  TribeName_2: 'Yaxuna',
  building_boathouse: 'Fishing Hut',
};
const T = { str: (k: string): string => MSG_TEXT[k] ?? k };

interface Ev { type: 'realmMessage' | 'economyMessage'; code: number; province?: number; building?: number; tribe?: number; unit?: number }
/** Сообщение по событию — как оболочка (без интервала: каждое событие — сообщение). */
function post(s: GameState, ...evs: Ev[]): GameState {
  for (const e of evs) { const m = realmMsgOf(msgEventOf(e as never)!, s, T); if (m) realmMsgPost(s, m); }
  realmMsgAge(s, 0); // хвост Process полосы (0x818c640): кнопка письма — по сообщениям с флагом; часы не идут
  return s;
}
const firstBld = (s: GameState, p = PROV): number => s.save.game.realm.provinces.items[p]!.buildings[0]!.index;
const econ = (code: number, province = PROV, building?: number): Ev => ({ type: 'economyMessage', code, province, building });
const realm = (code: number, o: Partial<Ev> = {}): Ev => ({ type: 'realmMessage', code, ...o });
const playerUnit = (s: GameState): number => s.save.game.realm.realmUnits.items.findIndex(u => u?.fields[4] === s.save.game.playerTribe); // число: поле 4 — племя отряда

export const REALM_EVENT_STATES: readonly BuiltState[] = [
  { id: 're-starving', title: 'Сообщение Realm: «Halls of Freedom: Starving» (голод, код 3)',
    description: 'cProvMsg провинции 25, режим входа 1, срок 6000 (600 кадров полосы). Провинция мерцает синим, строка small_red в полосе с x 200, кнопка письма. ✅ e68-save2 (то же сообщение в .tsg эталона).',
    build: s => post(s, econ(M.starving)) },
  { id: 're-unemployed', title: 'Сообщение Realm: «Halls of Freedom: Unemployed workers» (код 5)',
    description: 'Безработные (FUN_081cf4f0). ✅ кадры e68-realm m01…m07 (строка, кнопка письма, мерцание), e68-hist h1 (окно).',
    build: s => post(s, econ(M.manrest)) },
  { id: 're-built', title: 'Сообщение Realm: «A … has built in the Halls of Freedom» (код 2, к зданию)',
    description: 'Постройка достроена: cProvMsg, режим 2, x/y здания (+0x98/+0x9c). Имя здания — building_* по типу (vslot8). Порядок %s — по смыслу ❓.',
    build: s => post(s, econ(M.built, PROV, firstBld(s))) },
  { id: 're-attack', title: 'Сообщение Realm: «Halls of Freedom: Under attack by the … tribe» (код 0)',
    description: 'Нападение на провинцию 25 племени 2: режим входа 4. Имя племени — TribeName_<номер> (FUN_08159f70).',
    build: s => post(s, realm(M.attack, { province: PROV, tribe: ATTACKER })) },
  { id: 're-storefull', title: 'Сообщение Realm: «…: Stores are full» (код 4)',
    description: 'Склад полон: cProvMsg, режим 1.',
    build: s => post(s, econ(M.storefull)) },
  { id: 're-building-msgs', title: 'Сообщения Realm о здании: нет ресурсов (6), нет раба (8) — режим 2',
    description: 'Две строки «провинция: здание: …» одной провинции: счётчик 25 = 2, текущее — последнее; окно — две строки.',
    build: s => post(s, econ(M.noresource, PROV, firstBld(s)), econ(M.noslave, PROV, firstBld(s))) },
  { id: 're-mine', title: 'Сообщение Realm: «…: A mine has run out of resources» (код 0x11)',
    description: 'Шахта опустела: cProvMsg, режим 2, x/y шахты (здесь — первого здания провинции: шахты в стартовой 25 нет ❓).',
    build: s => post(s, econ(M.mine, PROV, firstBld(s))) },
  { id: 're-foreign', title: 'Сообщение Realm о чужой провинции (код 10, «You have lost the …»)',
    description: 'cProvMsg провинции 31 (не игрока): мерцает она; щелчок по строке окна — ничего (vslot6 — только своя провинция).',
    build: s => post(s, realm(M.lost, { province: FOE_PROV })) },
  { id: 're-caravan', title: 'Сообщения Realm каравана: «One of your caravans is starving» (0xd), «…has died…» (0xf)',
    description: 'Как built/trade-camp: отряд игрока у города 25. cUnitMsg (0xd, щелчок в окне — выделить отряд) и cMsg 0xf (флаг истории 1, small_red, провинции нет).',
    build: (s: GameState, env?: BuildEnv) => { s = TRADE_STATES.find(x => x.id === 'trade-camp')!.build(s, env); return post(s, realm(M.unitStarving, { unit: playerUnit(s) }), realm(M.unitDie)); } },
  { id: 're-debug', title: 'Отладочное сообщение «Warinig!! : fura uzenet : 51» (номер вне таблицы)',
    description: 'cMsg small_black без флага истории: строка есть, кнопки письма нет, в окне не видно, провинции не мерцают.',
    build: s => post(s, realm(M.debug)) },
  { id: 're-many', title: 'Очередь Realm: 24 сообщения — окно Message History переполнено',
    description: 'Разные коды по кругу: окно показывает, пока сообщение начинается выше нижней границы списка (h − 100); остальные не рисуются и не выбираются (прокрутки нет 📖).',
    build: s => { const b = firstBld(s); for (let i = 0; i < 4; i++) post( // число: 4 круга × 6 = 24 сообщения
      s, econ(M.starving), econ(M.manrest), econ(M.noresource, PROV, b), econ(M.built, PROV, b), realm(M.attack, { province: PROV, tribe: ATTACKER }), realm(M.lost, { province: FOE_PROV })); return s; } },
  { id: 're-expiring', title: 'Сообщение Realm на последнем кадре (остаток 5)',
    description: 'Как re-starving, остаток срока 5: следующий Process полосы (+10) убирает сообщение, провинция гаснет, кнопка письма скрывается.',
    build: s => { post(s, econ(M.starving)); s.save.game.realm.msgBar.lists[0]![0]!.left = 5; return s; } }, // число: остаток меньше шага 10
  { id: 're-read', title: 'Сообщение Realm прочитано (выход из провинции 25)',
    description: 'cProvMsg с флагом «прочитано» (+0x24 = 1, FUN_0818d5f0): следующий Process удаляет, счётчик провинции −1.',
    build: s => { post(s, econ(M.manrest)); s.save.game.realm.msgBar.lists[0]![0]!.extra[0] = 1; return s; } },
];
