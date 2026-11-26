// СГЕНЕРИРОВАНО stages/22-music/src/gen_music.ts из stages/22-music/out/music-table.json (его выводит extract.ts из
// дизассемблера theocracy.real). Не править руками. Адреса — theocracy.real; 📖 по коду. Разбор — stages/22-music/out/music-code.md.

/** Списки дорожек cCDPlayer по режиму (this+0x1c+режим·0x18, узлы cCDTrackREF в порядке вставки). */
export const TRACK_LISTS: readonly (readonly number[])[] = [
  [3], // режим 0: 0x081a3663 cCDPlayer::cCDPlayer
  [8], // режим 1: 0x081a36a1 cCDPlayer::cCDPlayer
  [6, 7], // режим 2: 0x081a3755, 0x081a3790 cCDPlayer::cCDPlayer
  [2, 5], // режим 3: 0x081a36df, 0x081a371a cCDPlayer::cCDPlayer
];
/** Режим «стоп» (this+0x18 = 4: музыки нет). */
export const STOP_MODE = 4; // 0x081a361f cCDPlayer::cCDPlayer (cCDPlayer.c:81); 0x081a3a9c FUN_081a3a70 (cCDPlayer.c:244)
/** ГСЧ cCDPlayer (свой cRandom this+0x7c): начальное состояние. */
export const CD_RNG_INIT = { count: 0, x: 0x7b9f846 } as const; // 0x081a37a1 cCDPlayer::cCDPlayer (cCDPlayer.c:150): cRandom this+0x7c, +4 x; 0x081a37a8 +0 счётчик := 0
/** Поток опроса: Sleep(sleepUs) × times между проверками «дорожка кончилась». */
export const POLL = { sleepUs: 100000, times: 50 } as const; // 0x081a39f7 Sleep(push); 0x081a3a05 cmp/jle — cCDPlayer::vslot9 (cCDPlayer.c:213)
/** Режим по экрану: место вызова FUN_081a3a70(this, режим) — каждый кадр цикла экрана. */
export const SCREEN_MODE = {
  menu: 0, // 0x08130521 push, 0x08130524 call — FUN_0812e980 главное меню (cApplication.c:3380) (подпись)
  scenarioMenu: 0, // 0x080668fc push, 0x080668ff call — FUN_080663e0 экран сценариев (cApplication.c:751) (подпись)
  realm: 1, // 0x081a702e push, 0x081a7031 call — FUN_081a67a0 цикл Realm (cApplication.c:5398) (подпись)
  briefing: 2, // 0x0820edee push, 0x0820edf1 call — MissionInfo_Show 0x820e7f0 (_other/08200000-0820ffff.c:456) (подпись)
  battle: 2, // 0x080bbe6d push, 0x080bbe79 call — FUN_080bb590 цикл провинции: vslot43 (hostilesPresent) ∨ FUN_081ecaa0 (battleSituation) (_other/080b0000-080bffff.c:3250) (подпись)
  province: 3, // 0x080bbe76 push, 0x080bbe79 call — FUN_080bb590 цикл провинции: иначе (_other/080b0000-080bffff.c:3250) (подпись)
  scenarioBriefing: 2, // 0x0822639e push, 0x082263a1 call — FUN_08225a50 брифинг сценария/обучения (iScenario.c:114) (подпись)
} as const;
/** CD Tracks по умолчанию (нет .gamesettings). */
export const CD_TRACKS_DEFAULT = true; // 0x0817b437 FUN_0817b410 (_other/08170000-0817ffff.c:1261): local_29 по умолчанию; последний байт .gamesettings (FUN_0817b230)
/** Ползунок CD volume (в оригинале создан, но не показан — недостижим). */
export const CD_VOLUME_RANGE = { min: 0, max: 255 } as const; // 0x0816820b SetRange FUN_082cf1b0 в FUN_08166950 (cRealmMenu.c:883): ползунок +0x448/+0x4b8 создан, но не добавлен в панель (этап 14)
/** Окна cVOMissionInfo через FUN_0820f500 (не MissionInfo_Show): музыку не меняют. Ключ текста — начало ключа english.sdb. */
export const NO_MUSIC_WINDOWS: readonly string[] = [
  "mission03_info", // 0x08216978 cMissionHandler::DailyTick (cMissionHandler.c:520): накладка DAT_08662e80 = data/mission/scb.raw
  "missionSpain_info_", // 0x082139f3 cMissionTimer_Spain0::Fire (cMissionTimer_Spain0.c:64)
  "gameover_", // 0x08217c4e, 0x08217c7c cMissionHandler::vslot4 0x8217bc0 — конец партии
];
