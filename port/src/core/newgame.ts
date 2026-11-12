// Старт новой партии Prophecy и правила, которые оригинал исполняет при входе в провинцию (не экономика — общие).
// Источник — псевдокод theocracy.real (stages/4-balance/out/readable; адреса в комментариях). Пометки: ✅ эталон,
// 📖 код, ❓ предположение. Сверка — tests/newgame.test.ts (С6 этапа 5: init.dat → новая партия эталона → Y.tsg).
//
// Что делает оригинал от «Prophecy» до первого кадра (📖):
//   cApplication::Start 0x8144650, пункт 1 «Single Player»: RandomServer = (0, 0x2a); FUN_081457e0(2):
//     FUN_0817ad60 → «data/campaign/init.dat»; FUN_081a07f0(путь, 0) — тот же загрузчик, что «Load Game»
//     (cGameInfo+0x50 = 0, как и у «Load Game»); FUN_081f9430 — снять запирание таймера Realm;
//     gameInfo->playerTribe = DAT_0864538a — глобальная, которую FUN_0817c800 ставит в 0 (единственная запись вне сети).
//   FUN_0817b1c0 — номер обучения (+0x3c, в сохранение не идёт). FUN_08146010 — экран Realm и его цикл FUN_081a67a0:
//     cScenarioCampaign::vslot1 0x82297b0: cGameInfo+0x50 = 0 и iScenario+0xc ≠ 0 (scenarioFlag init.dat = 1) —
//     josda.mpg, заставка MissionInfo_Show, Ok → FUN_081fa470(realm, 25) — вход в провинцию 25 (это — приложение);
//     перерисовка карты Realm cMapBitmap (FUN_081a7720) → FUN_081f9ff0 — какие провинции видит игрок (unk40a30).
//   Запись: iScenario::vslot2 0x82259f0 пишет iScenario+0xc = cGameInfo+0x50 (0 в одиночной игре).
// FUN_081f9bb0 (удаление ИИ племён ≠ 0, playerTribe = 0) — разрушение Realm при выходе в меню (FUN_08146010 после
// цикла), к старту партии НЕ относится 📖: ИИ племён 1…7 в init.dat остаются (✅ Y.tsg: empireAI как в init.dat).

import { loadGame, type GameState } from './state.ts';
import type { Params } from './params/index.ts';
import type { SaveData } from './save/index.ts';

/** Племя игрока одиночной игры: DAT_0864538a = 0 (FUN_0817c800) → gameInfo->playerTribe (FUN_081457e0) 📖 ✅ Y.tsg. */
export const SINGLE_PLAYER_TRIBE = 0;
/** cGameInfo+0x50 в одиночной игре (FUN_081a07f0(…, 0) у «Single Player» и «Load Game») 📖 — его пишет запись сохранения. */
const GAMEINFO_FLAG50 = 0;
/** +0x51 без файла .gamesettings: local_24 = 0x50 в FUN_0817b410 📖 (✅ .gamesettings эталона тоже 80). */
export const GAMESETTINGS_DEFAULT_51 = 0x50; // число: умолчание FUN_0817b410 (не selap.txt)

/** Новая партия Prophecy из байтов init.dat (и .gamesettings, если есть): загрузка как у «Load Game» + startNewGame. */
export function newGame(initBytes: Uint8Array, settingsBytes?: Uint8Array | null): GameState {
  return startNewGame(loadGame(initBytes, settingsBytes));
}

/** То, чем новая партия отличается от загрузки init.dat (меняет `s` на месте и возвращает его). */
export function startNewGame(s: GameState): GameState {
  const g = s.save.game;
  // FUN_0817b410 (чтение .gamesettings при каждой загрузке): файла нет — «GameSetings Using Default», +0x51 = 0x50 📖 ✅ Y.tsg.
  // loadGame ядра без файла оставляет значение сохранения (init.dat: 50) — для новой партии ставим умолчание оригинала.
  if (!s.settings) g.settings51 = GAMESETTINGS_DEFAULT_51;
  g.playerTribe = SINGLE_PLAYER_TRIBE; // FUN_081457e0: gameInfo->playerTribe = DAT_0864538a (= 0) 📖 ✅
  // iScenario::vslot2 0x82259f0: при записи +0xc := cGameInfo+0x50 (0). Оригинал держит 1 в памяти до записи — его
  // читает только cScenarioCampaign::vslot1 (заставка кампании при старте); в порте заставку ведёт приложение
  // (startProphecy), поэтому ставим сразу 📖 ✅ Y.tsg (1 → 0).
  g.scenarioFlag = GAMEINFO_FLAG50;
  updateKnownProvinces(s.save); // cMapBitmap → FUN_081f9ff0 при первой перерисовке карты Realm 📖 ✅ Y.tsg
  return s;
}

// ------------------------------------------------------------------ FUN_081f9ff0: провинции, видимые игроку

const TRIBE_NONE_A = 9, TRIBE_NONE_B = 10; // число: cTribe::IsSameSide 0x815… — племена 9 и 10 ни с кем не «свои»
const ALLIED = 5; // число: Tribe_IsAllied — отношение 5 (союз)

/** cTribe::IsSameSide (_other/08150000: сам — да; 9/10 — нет; иначе Tribe_IsKnown (relation ≠ 0) и союз) 📖. */
export function isSameSide(save: SaveData, a: number, b: number): boolean {
  if (a === b) return true;
  if (a === TRIBE_NONE_A || a === TRIBE_NONE_B || b === TRIBE_NONE_A || b === TRIBE_NONE_B) return false;
  const rel = save.game.tribes[a]?.relation[b] ?? 0;
  return rel !== 0 && rel === ALLIED;
}

/** Поля объектов Realm, которые читает FUN_081f9ff0 (раскладка — загрузчики, codec.ts). */
const ROAD_FROM = 0, ROAD_TO = 2; // число: cRoad +0x8 и +0x10 — поля 0 и 2 Road.fields (cRoad::cRoad 0x8129240) 📖
const UNIT_PROVINCE = 0, UNIT_TRIBE = 4; // число: cRealmUnit +0x24 и +0x20 — поля 0 и 4 RealmUnit.fields (0x812ac60) 📖

/**
 * FUN_081f9ff0 (_other/081f0000): Province.unk40a30 — «провинция открыта игроку»:
 *  1) каждая провинция: IsSameSide(игрок, владелец) ? 1 : 0;
 *  2) перекрёсток (Cross) открытой провинции открывает провинции обоих концов каждой своей дороги
 *     (cCross+0x38 — номера дорог = Cross.longs; концы дороги +0x8/+0x10 — номера перекрёстков; +0x20 перекрёстка —
 *     номер провинции, FUN_08128560 переводит его в указатель);
 *  3) провинция, где стоит отряд Realm игрока (FUN_0812c1e0 +0x20 — племя, FUN_0812c490 +0x24 — провинция ❓ номер).
 * Метки шагов 2–3 копятся отдельно и ставятся в конце (шаг 2 смотрит только итог шага 1) 📖.
 */
export function updateKnownProvinces(save: SaveData): void {
  const realm = save.game.realm, provs = realm.provinces.items, player = save.game.playerTribe;
  const mark = new Uint8Array(provs.length);
  provs.forEach(p => { p.unk40a30 = isSameSide(save, player, p.owner) ? 1 : 0; });
  const crosses = realm.crosses.items, roads = realm.roads.items;
  const markCross = (c: number) => { const pr = crosses[c]?.province; if (pr !== undefined && pr < mark.length) mark[pr] = 1; };
  for (const c of crosses) {
    if (!provs[c.province]?.unk40a30) continue;
    for (const r of c.longs.values) {
      const road = roads[r];
      if (!road) continue;
      markCross(road.fields[ROAD_FROM]);
      markCross(road.fields[ROAD_TO]);
    }
  }
  for (const u of realm.realmUnits.items)
    if (u.fields[UNIT_TRIBE] === player && u.fields[UNIT_PROVINCE] < mark.length) mark[u.fields[UNIT_PROVINCE]] = 1;
  mark.forEach((m, i) => { if (m) provs[i].unk40a30 = 1; });
}

// ------------------------------------------------------------------ вход в провинцию: мана ИИ

/** Порог и прибавка маны ИИ при входе: литерал кода cProvince::vslot1 0x81c81d0 (не из selap.txt) 📖. */
const AI_MANA_GIFT = 1000000; // число: литерал кода cProvince::vslot1 (if mana < 1000000: AddMana(1000000))
const SPHERES = 5; // число: сфер маны (Tribe.mana, 5 × u32)

/**
 * cProvince::vslot1 0x81c81d0 (вход в провинцию, одиночная игра, cGameInfo+0x50 = 0): каждому племени, кроме игрока
 * (все 11), каждой сфере: если мана < 1000000 — Tribe_AddMana(1000000) с потолком MAX_MANA (0x815a100) 📖 ✅ Y.tsg
 * (племена 1…10: 0 → 70000 после входа в провинцию 25).
 */
export function aiManaOnProvinceEnter(save: SaveData, params: Pick<Params, 'MAX_MANA'>): void {
  const player = save.game.playerTribe;
  save.game.tribes.forEach((t, i) => {
    if (i === player) return;
    for (let k = 0; k < SPHERES; k++)
      if (t.mana[k] >>> 0 < AI_MANA_GIFT) t.mana[k] = Math.min(t.mana[k] + AI_MANA_GIFT, params.MAX_MANA);
  });
}
