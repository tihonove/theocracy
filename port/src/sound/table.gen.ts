// СГЕНЕРИРОВАНО stages/21-sound/src/gen_port_table.ts из stages/21-sound/out/sound-table.json (его выводит extract.ts из
// кода и данных оригинала). Не править руками. Адреса — theocracy.real; 📖 по коду, ✅ эталон.

/** Серверы звука: 0 — интерфейс (кнопки, ползунки), 1 — игра; каналов на сервер. */
export const SERVERS = { ui: 0, game: 1, count: 2, channels: 16 } as const; // 0x084c9308 0x08144ca0 FUN_08144ca0 (cApplication.c:4584); 0x084c9304 0x08144650 cApplication::Start(int, char **) (cApplication.c:4332)
/** Громкости без .gamesettings (Soundfx 0…255, Ambient 0…500). */
export const DEFAULTS = { fx: 179, ambient: 204 } as const; // 0x0817b410 FUN_0817b410 (_other/08170000-0817ffff.c:1258)
/** FUN_081a2900 → FUN_081a2360: радиусы ближнего и дальнего вида (push), смещение дальнего вида, множитель делителя дальнего вида
 *  (DAT_084c9752) и делители мест вызова (.data 0x84c9756…0x84c975c). */
export const POSITIONAL = {
  nearR: 256, farR: 1344, farOffX: -2100, farOffY: -1300, farMul: 40, // 0x081a2900 FUN_081a2900 (_other/081a0000-081affff.c:507); 0x081a2360 FUN_081a2360 (_other/081a0000-081affff.c:314)
  man: 2, // 0x084c9758 — 0x080a012f FUN_080a0030 (cMan.c:7599)
  spell: 2, // 0x084c975c — 0x08158600 FUN_08158520 (cSpell.c:1841)
  dragon: 1, // 0x084c975a — 0x08178de8 FUN_08178d80 (cDragon.c:1089)
  building: 3, // 0x084c9756 — 0x081b4abb cBuilding::vslot55() (cBuilding.c:1501)
  wall: 2, // 0x084c9758 — 0x08215c18 FUN_08215bb0 (cWallDestruct.c:264)
  bullet: 2, // 0x084c9758 — 0x0825933a FUN_08259250 (cBullet.c:615)
  lair: 3, // 0x084c9756 — 0x08281d37 cBld_Jaguarlair::vslot1() (cBld_Jaguarlair.c:292)
} as const;

/** Таблица событий DAT_08648280[32] (FUN_081a3d30): номер → сэмпл; AO таблицы — громкость и приоритет FUN_081a2f70. */
export const EVENT_FILES: readonly (string | null)[] = [null,"data/sounds/events/message1.wav","data/sounds/events/level1.wav","data/sounds/events/tamadas.wav","data/sounds/events/karavan.wav","data/sounds/events/timestop1.wav","data/sounds/events/button2.wav","data/sounds/events/button3.wav","data/sounds/events/tilt3.wav","data/sounds/events/button1.wav","data/sounds/events/place.wav","data/sounds/events/cannot.wav","data/sounds/events/demolish.wav","data/sounds/events/gun.wav","data/sounds/events/gbullet.wav","data/sounds/gadgets/slider3.wav","data/sounds/events/parancs5.wav","data/sounds/events/parancs2.wav",null,"data/sounds/events/parancs4.wav","data/sounds/events/parancs1.wav","data/sounds/events/parancs3.wav","data/sounds/events/parancs6.wav","data/sounds/events/parancs7.wav","data/sounds/events/parancs8.wav","data/sounds/events/fopap.wav","data/sounds/events/governor.wav",null,"data/sounds/events/walldest.wav","data/sounds/events/dattack.wav","data/sounds/events/dragon.wav","data/sounds/events/ddeath.wav"]; // 0x081a3d30 FUN_081a3d30 (cCDPlayer.c:361)
export const EVENT_AO = { L: 255, R: 255, priority: 0 } as const; // 0x081a2fa7 FUN_081a2f70 (cCDPlayer.c:19)
/** Места вызова обёрток FUN_081a3000…3110 по событию (подписи — src/annotations.tsv): операция, номер события таблицы. */
export const CALLS: Readonly<Record<string, readonly { op: string; index: number; volume?: readonly number[] }[]>> = {
  "build": [{ op: "play", index: 10 }], // 0x081e13c5 FUN_081e0510 (cProvince.c:33443)
  "buildRefused": [{ op: "play", index: 11 }], // 0x081e1738 FUN_081e0510 (cProvince.c:33443)
  "demolish": [{ op: "play", index: 12 }], // 0x080fab76 cVOBldPanel::Notify(sVOMessage const &) (cVOBldPanel.c:2558)
  "dragon:attack": [{ op: "playVolume", index: 30 }], // 0x08178b64 cDragon::vslot2() (cDragon.c:700)
  "dragon:die": [{ op: "playVolume", index: 31 }], // 0x08178875 cDragon::vslot2() (cDragon.c:700)
  "dragon:hide": [{ op: "playVolume", index: 29 }], // 0x08178bc8 cDragon::vslot2() (cDragon.c:700)
  "dragon:show": [{ op: "playVolume", index: 29 }], // 0x081789a1 cDragon::vslot2() (cDragon.c:700)
  "dragon:vol:hide|die": [{ op: "setVolume", index: 31 }], // 0x08178d3c cDragon::vslot2() (cDragon.c:700) ← 0x08178d35
  "dragon:vol:show": [{ op: "setVolume", index: 29 }], // 0x08178d3c cDragon::vslot2() (cDragon.c:700) ← 0x08178acd
  "enteredProvince": [{ op: "stop", index: 15 }], // 0x081807bf FUN_08180230 (cProvince.c:9637)
  "formation": [{ op: "playVolume", index: 21 }, { op: "playVolume", index: 22 }, { op: "playVolume", index: 23 }, { op: "playVolume", index: 24 }, { op: "play", index: 6 }, { op: "playVolume", index: 18 }, { op: "playVolume", index: 19 }, { op: "playVolume", index: 20 }], // 0x081e0162 FUN_081dfdb0 (cProvince.c:33036); 0x081e018b FUN_081dfdb0 (cProvince.c:33036); 0x081e0408 FUN_081dfdb0 (cProvince.c:33036)
  "highPriest|ceremony": [{ op: "play", index: 25 }], // 0x080f12bc cVOBldPyramid::Notify(sVOMessage const &) (cVOBldPyramid.c:653)
  "leftProvince": [{ op: "stop", index: 15 }], // 0x081c917e cProvince::vslot2() (cProvince.c:19153)
  "NEW:missileHit": [{ op: "playVolume", index: 14 }], // 0x0825873f cBullet::vslot2() (cBullet.c:50)
  "NEW:orderAck": [{ op: "play", index: 7 }], // 0x081c1d57 FUN_081c1c30 (cProvince.c:15491)
  "UI:buttonPress+buyGovernor": [{ op: "play", index: 26 }], // 0x080edefe cVOBldPalace::Notify(sVOMessage const &) (cVOBldPalace.c:610)
  "UI:buttonPress+upgradePalace": [{ op: "play", index: 26 }], // 0x080edf2d cVOBldPalace::Notify(sVOMessage const &) (cVOBldPalace.c:610)
  "UI:debugKeyN": [{ op: "play", index: 6 }], // 0x081e3897 FUN_081e2330 (cProvince.c:34432)
  "UI:realmClick": [{ op: "play", index: 7 }], // 0x081a954a FUN_081a9500 (cBigMap.c:1234)
  "UI:select": [{ op: "play", index: 9 }], // 0x081de7d1 FUN_081de5d0 (cProvince.c:32122)
  "UI:sidePanel": [{ op: "stop", index: 15 }, { op: "isPlaying", index: 15 }, { op: "playLoopVolume", index: 15, volume: [100,100] }], // 0x0807b8f7 FUN_0807b7e0 (_other/08070000-0807ffff.c:2688); 0x080fd2c4 cVOSidePanel::vslot2() (cVOSidePanel.c:983); 0x080fd2e7 cVOSidePanel::vslot2() (cVOSidePanel.c:983)
  "wallDestroyed": [{ op: "play", index: 28 }, { op: "setVolume", index: 28 }], // 0x082156c2 cWallDestruct::cWallDestruct(?) (cWallDestruct.c:14); 0x08215b99 cWallDestruct::vslot2() (cWallDestruct.c:226)
};
/** AO кнопки cVOAButton и ползунка cVOSlider (libmvos): громкость, приоритет; сэмплы. */
export const UI_AO = { L: 256, R: 256, priority: 0 } as const; // stages/21-sound/out/records/menu-click-1.sound.log (✅ эталон: cVOAButton::Press libmvos+0x46570)
export const UI_FILES = { button: "data/sounds/events/button1.wav", slider: "data/sounds/gadgets/slider3.wav" } as const; // cVOAButton::SetSample (184 вызовов), 0x082ceee0 cVOSlider::vslot2() (cVOSlider.c:234)

/** Сообщения панели (FUN_0806b1a0): k → интервал (с), событие при скорости −1 (+8) и иначе (+0xc), скорость по умолчанию (+0x40). */
export const MESSAGES: readonly { interval: number; noChange: number; other: number; speed: number }[] = [
  { interval: 0, noChange: 3, other: 3, speed: -1 }, // 0 message_attack — 0x0806b1a0 FUN_0806b1a0 (_other/08060000-0806ffff.c:2757) DAT_859b900+4/+8/+0xc/+0x40
  { interval: 0, noChange: 3, other: 3, speed: -1 }, // 1 message_unitattack — 0x0806b1a0 FUN_0806b1a0 (_other/08060000-0806ffff.c:2757) DAT_859b944+4/+8/+0xc/+0x40
  { interval: 0, noChange: 1, other: 5, speed: -1 }, // 2 message_build_complette — 0x0806b1a0 FUN_0806b1a0 (_other/08060000-0806ffff.c:2757) DAT_859b988+4/+8/+0xc/+0x40
  { interval: 60, noChange: 1, other: 5, speed: 0 }, // 3 message_starving — 0x0806b1a0 FUN_0806b1a0 (_other/08060000-0806ffff.c:2757) DAT_859b9cc+4/+8/+0xc/+0x40
  { interval: 60, noChange: 1, other: 5, speed: -1 }, // 4 message_storefull — 0x0806b1a0 FUN_0806b1a0 (_other/08060000-0806ffff.c:2757) DAT_859ba10+4/+8/+0xc/+0x40
  { interval: 60, noChange: 1, other: 5, speed: -1 }, // 5 message_manrest — 0x0806b1a0 FUN_0806b1a0 (_other/08060000-0806ffff.c:2757) DAT_859ba54+4/+8/+0xc/+0x40
  { interval: 60, noChange: 1, other: 5, speed: -1 }, // 6 message_noresource — 0x0806b1a0 FUN_0806b1a0 (_other/08060000-0806ffff.c:2757) DAT_859ba98+4/+8/+0xc/+0x40
  { interval: 60, noChange: 1, other: 5, speed: -1 }, // 7 message_notenoughresource — 0x0806b1a0 FUN_0806b1a0 (_other/08060000-0806ffff.c:2757) DAT_859badc+4/+8/+0xc/+0x40
  { interval: 60, noChange: 1, other: 5, speed: -1 }, // 8 message_noslaveresource — 0x0806b1a0 FUN_0806b1a0 (_other/08060000-0806ffff.c:2757) DAT_859bb20+4/+8/+0xc/+0x40
  { interval: 60, noChange: 1, other: 5, speed: -1 }, // 9 message_noworkerbuild — 0x0806b1a0 FUN_0806b1a0 (_other/08060000-0806ffff.c:2757) DAT_859bb64+4/+8/+0xc/+0x40
  { interval: 60, noChange: 1, other: 5, speed: -1 }, // 10 message_chnatural — 0x0806b1a0 FUN_0806b1a0 (_other/08060000-0806ffff.c:2757) DAT_859bba8+4/+8/+0xc/+0x40
  { interval: 60, noChange: 1, other: 5, speed: -1 }, // 11 message_unitarrive — 0x0806b1a0 FUN_0806b1a0 (_other/08060000-0806ffff.c:2757) DAT_859bbec+4/+8/+0xc/+0x40
  { interval: 60, noChange: 1, other: 5, speed: -1 }, // 12 message_unitnofood — 0x0806b1a0 FUN_0806b1a0 (_other/08060000-0806ffff.c:2757) DAT_859bc30+4/+8/+0xc/+0x40
  { interval: 60, noChange: 1, other: 5, speed: -1 }, // 13 message_unitstarving — 0x0806b1a0 FUN_0806b1a0 (_other/08060000-0806ffff.c:2757) DAT_859bc74+4/+8/+0xc/+0x40
  { interval: 60, noChange: 1, other: 5, speed: -1 }, // 14 message_unitwait — 0x0806b1a0 FUN_0806b1a0 (_other/08060000-0806ffff.c:2757) DAT_859bcb8+4/+8/+0xc/+0x40
  { interval: 60, noChange: 1, other: 5, speed: -1 }, // 15 message_unitdie — 0x0806b1a0 FUN_0806b1a0 (_other/08060000-0806ffff.c:2757) DAT_859bcfc+4/+8/+0xc/+0x40
  { interval: 60, noChange: 1, other: 5, speed: -1 }, // 16 message_unitnores — 0x0806b1a0 FUN_0806b1a0 (_other/08060000-0806ffff.c:2757) DAT_859bd40+4/+8/+0xc/+0x40
  { interval: 60, noChange: 1, other: 5, speed: -1 }, // 17 message_mineempty — 0x0806b1a0 FUN_0806b1a0 (_other/08060000-0806ffff.c:2757) DAT_859bd84+4/+8/+0xc/+0x40
]; // проигрывает 0x08069f40 FUN_08069f40 (_other/08060000-0806ffff.c:2381)

/** Приоритет звука касты (FUN_081bf190, DAT_0865a160; каста ≥ 36 — 0). */
export const CASTE_PRIORITY: readonly number[] = [700,1600,1800,3100,3200,3300,1700,100,2500,3400,800,3500,3600,2700,2000,2200,2900,3000,2600,2100,2300,1300,900,1200,1100,2400,1500,2800,1900,1000,600,1400,500,200,300,400]; // 0x080a0150 FUN_080a0150 (cMan.c:7632)
/** Сэмплы людей по касте (массивы классов cMan_X, группы 1-based); группа кадров смерти и прочих (столбец 2 .idx). */
export const MEN: Readonly<Record<number, { groups: readonly (readonly string[])[]; die: number; act: number }>> = {
  0: { groups: [["data/sounds/men/spearman/die23.wav"]], die: 1, act: 0 }, // cMan_JudasPriest 0x0823db00 0x084ca664
  1: { groups: [["data/sounds/men/spearman/darda2.wav"],["data/sounds/men/swordsm/die21.wav","data/sounds/men/spearman/die23.wav","data/sounds/men/death/death11.wav","data/sounds/men/death/death12.wav","data/sounds/men/death/death13.wav","data/sounds/men/death/death14.wav","data/sounds/men/death/death15.wav","data/sounds/men/death/death16.wav","data/sounds/men/death/death17.wav","data/sounds/men/death/death18.wav","data/sounds/men/death/death19.wav","data/sounds/men/death/die22.wav"]], die: 2, act: 1 }, // cMan_Spearman 0x0823eaa0 0x084ca860
  2: { groups: [["data/sounds/men/jaguar/jagatt.wav"],["data/sounds/men/jaguar/animal3.wav"]], die: 2, act: 1 }, // cMan_Jaguar 0x0823f460 0x084caa64
  28: { groups: [["data/sounds/men/lama/ldie.wav"]], die: 1, act: 0 }, // cMan_Lama 0x082401c0 0x084cace4
  3: { groups: [["data/sounds/men/shadow/shadow.wav"],["data/sounds/men/swordsm/die21.wav"]], die: 2, act: 1 }, // cMan_Shadow 0x08240e60 0x084cae44
  4: { groups: [["data/sounds/men/swordsm/suhint2.wav","data/sounds/men/shadow/shadow.wav","data/sounds/men/shadow/shadow.wav","data/sounds/men/swordsm/suhint3.wav","data/sounds/men/swordsm/suhint4.wav","data/sounds/men/swordsm/suhint5.wav"],["data/sounds/men/swordsm/die21.wav"]], die: 2, act: 1 }, // cMan_Stonewarrior 0x082417c0 0x084cafa0
  6: { groups: [["data/sounds/men/archer/ijpend3.wav"],["data/sounds/men/swordsm/die21.wav","data/sounds/men/spearman/die23.wav","data/sounds/men/death/death11.wav","data/sounds/men/death/death12.wav","data/sounds/men/death/death13.wav","data/sounds/men/death/death14.wav","data/sounds/men/death/death15.wav","data/sounds/men/death/death16.wav","data/sounds/men/death/death17.wav","data/sounds/men/death/death18.wav","data/sounds/men/death/death19.wav","data/sounds/men/death/die22.wav"]], die: 2, act: 1 }, // cMan_Archer 0x08243540 0x084cb220
  7: { groups: [["data/sounds/men/archer/die24.wav"]], die: 1, act: 0 }, // cMan_Governor 0x08243e90 0x084cb400
  8: { groups: [["data/sounds/men/archer/die24.wav"]], die: 1, act: 0 }, // cMan_Builder 0x08244680 0x084cb564
  27: { groups: [["data/sounds/men/chpriest/papcsoda.wav"],["data/sounds/men/archer/die24.wav"]], die: 2, act: 1 }, // cMan_ChPriest 0x08244ea0 0x084cb704
  10: { groups: [["data/sounds/men/spearman/darda2.wav"],["data/sounds/men/spearman/die23.wav"]], die: 2, act: 1 }, // cMan_Comm1 0x08245920 0x084cb8e0
  13: { groups: [["data/sounds/men/swordsm/suhint2.wav"],["data/sounds/men/swordsm/die21.wav"]], die: 2, act: 1 }, // cMan_Cortes 0x08246310 0x084cbac0
  14: { groups: [["data/sounds/men/archer/die24.wav"]], die: 1, act: 0 }, // cMan_Kezmuves 0x08246be0 0x084cbbe4
  30: { groups: [["data/sounds/men/archer/die24.wav"]], die: 1, act: 0 }, // cMan_LamaDriver 0x082473e0 0x084cbd40
  15: { groups: [["data/sounds/men/archer/die24.wav"]], die: 1, act: 0 }, // cMan_Farmer 0x08247be0 0x084cbee4
  16: { groups: [["data/sounds/men/gun/gun3.wav"],["data/sounds/men/archer/die24.wav"]], die: 2, act: 1 }, // cMan_Agyus 0x08248400 0x084cc084
  17: { groups: [["data/sounds/men/swordsm/suhint2.wav"],["data/sounds/men/swordsm/die21.wav"]], die: 2, act: 1 }, // cMan_Lovas 0x08248d50 0x084cc200
  36: { groups: [["data/sounds/men/swordsm/suhint2.wav"],["data/sounds/men/swordsm/die21.wav"]], die: 2, act: 1 }, // cMan_MainKnight 0x082495c0 0x084cc340
  18: { groups: [["data/sounds/men/musket/gun2.wav"],["data/sounds/men/archer/die24.wav"]], die: 2, act: 1 }, // cMan_Musketas 0x08249e80 0x084cc4a4
  37: { groups: [["data/sounds/men/musket/gun1.wav"],["data/sounds/men/archer/die24.wav"]], die: 2, act: 1 }, // cMan_MainMusketeer 0x0824a7d0 0x084cc684
  19: { groups: [["data/sounds/men/archer/die24.wav"]], die: 1, act: 0 }, // cMan_Woodc 0x0824b170 0x084cc864
  20: { groups: [["data/sounds/men/archer/die24.wav"]], die: 1, act: 0 }, // cMan_Miner 0x0824b990 0x084cca04
  29: { groups: [["data/sounds/men/spearman/darda2.wav"],["data/sounds/men/spearman/die23.wav"]], die: 2, act: 1 }, // cMan_MoJaguar 0x0824c1b0 0x084ccba0
  21: { groups: [["data/sounds/men/spearman/die23.wav"]], die: 1, act: 0 }, // cMan_JudasPriest2 0x0824ca30 0x084ccd84
  22: { groups: [["data/sounds/men/spearman/die23.wav"]], die: 1, act: 0 }, // cMan_JudasPriest3 0x0824d9f0 0x084ccf64
  23: { groups: [["data/sounds/men/spearman/die23.wav"]], die: 1, act: 0 }, // cMan_JudasPriest4 0x0824e980 0x084cd144
  24: { groups: [["data/sounds/men/spearman/die23.wav"]], die: 1, act: 0 }, // cMan_JudasPriest5 0x0824f8e0 0x084cd3a4
  25: { groups: [["data/sounds/men/archer/die24.wav"]], die: 1, act: 0 }, // cMan_Slave 0x08250880 0x084cd584
  31: { groups: [["data/sounds/men/swordsm/die21.wav"]], die: 1, act: 0 }, // cMan_Spy 0x082522f0 0x084cd7a0
  41: { groups: [], die: 0, act: 0 }, // cMan_Dog 0x08252b00 0x084cd8c0
  32: { groups: [["data/sounds/men/archer/die24.wav"]], die: 1, act: 0 }, // cMan_Trader 0x082533b0 0x084cd9e0
  26: { groups: [["data/sounds/men/swordsm/suhint2.wav","data/sounds/men/shadow/shadow.wav","data/sounds/men/shadow/shadow.wav","data/sounds/men/swordsm/suhint3.wav","data/sounds/men/swordsm/suhint4.wav","data/sounds/men/swordsm/suhint5.wav"],["data/sounds/men/swordsm/die21.wav","data/sounds/men/spearman/die23.wav","data/sounds/men/death/death11.wav","data/sounds/men/death/death12.wav","data/sounds/men/death/death13.wav","data/sounds/men/death/death14.wav","data/sounds/men/death/death15.wav","data/sounds/men/death/death16.wav","data/sounds/men/death/death17.wav","data/sounds/men/death/death18.wav","data/sounds/men/death/death19.wav","data/sounds/men/death/die22.wav"]], die: 2, act: 1 }, // cMan_Swordsman 0x08253b90 0x084cdb80
  33: { groups: [["data/sounds/men/swordsm/suhint2.wav"],["data/sounds/men/swordsm/die21.wav"]], die: 2, act: 1 }, // cMan_Swordsman_Hero 0x08254400 0x084cdd60
  34: { groups: [["data/sounds/men/spearman/darda2.wav"],["data/sounds/men/spearman/die23.wav"]], die: 2, act: 1 }, // cMan_Spearman_Hero 0x08254b00 0x084cdf24
  35: { groups: [["data/sounds/men/archer/ijpend3.wav"],["data/sounds/men/archer/die24.wav"]], die: 2, act: 1 }, // cMan_Archer_Hero 0x082553d0 0x084ce124
  38: { groups: [["data/sounds/men/vampir/vampatt.wav"],["data/sounds/men/vampir/vampdie.wav"]], die: 2, act: 1 }, // cMan_Vampire 0x08255a90 0x084ce3a4
  39: { groups: [["data/sounds/men/vampir/vampatt.wav"],["data/sounds/men/vampir/vampdie.wav"]], die: 2, act: 1 }, // cMan_BigVampire 0x08256390 0x084ce564
  40: { groups: [["data/sounds/men/dkiller/katapult.wav"],["data/sounds/men/dkiller/dkdie.wav"]], die: 2, act: 1 }, // cMan_Dragonkiller 0x08256ce0 0x084ce724
}; // 0x0809fec0 FUN_0809fec0 (cMan.c:7523)
export const BLIND = { file: "data/sounds/men/para.wav", priority: 500, mask: 63 } as const; // cMan::ctorNew 0x8093df0 (this->aoSample=&DAT_085c0280, aoPriority=500); играет cMan::Process 0x80a0c60 @0x80a129d (blindTimer); маска — 0x080a1268 cMan::Process (cMan.c:8200)
/** Отклик на приказ (FUN_081c1c30): случайная группа 0x085bfe60 (FUN_081a33f0 0x080ab7ec FUN_080ab6f0 (cMan.c:16595)), приоритет, немые касты, событие вне слышимости. */
export const ORDER_ACK = { files: ["data/sounds/events/parancs1.wav","data/sounds/events/parancs2.wav","data/sounds/events/parancs3.wav","data/sounds/events/parancs4.wav","data/sounds/events/parancs5.wav","data/sounds/events/parancs6.wav","data/sounds/events/parancs7.wav","data/sounds/events/parancs8.wav","data/sounds/events/parancs9.wav","data/sounds/events/parancs10.wav","data/sounds/events/parancs11.wav","data/sounds/events/parancs12.wav","data/sounds/events/parancs13.wav","data/sounds/events/parancs14.wav","data/sounds/events/parancs15.wav","data/sounds/events/parancs16.wav","data/sounds/events/parancs17.wav","data/sounds/events/parancs18.wav","data/sounds/events/parancs19.wav","data/sounds/events/parancs20.wav"], priority: 20, silent: [28,2,41], farEvent: 7 } as const; // 0x081c1d46 FUN_081c1c30 (cProvince.c:15491): cmpb +0xb3 $… (немые касты), FUN_081a34a0(группа, громкость FUN_080a0030, приоритет); тишина ((L+R)/2 = 0) → FUN_081a3000(событие) @0x081c1d57

/** Фон (FUN_081d5310): петля по типу местности DAT_0865a8e0[t]; тип клетки → местность (FUN_081e8b00). */
export const AMBIENT = { loops: [null,"data/sounds/ambient/wind2.wav","data/sounds/ambient/siksag2.wav","data/sounds/ambient/erdo.wav","data/sounds/ambient/opart.wav","data/sounds/ambient/wind1.wav","data/sounds/ambient/mocsar2.wav","data/sounds/ambient/wind2.wav",null,null,null,null,null,null,null], terrainOf: {"1":1,"2":2,"3":3,"4":4,"5":5,"6":6,"7":7,"8":8,"9":4,"10":4} as Readonly<Record<string, number>> } as const; // 0x081ed430 FUN_081ed430 (cProvince.c:40377); 0x081d5310 FUN_081d5310 (cProvince.c:26343); 0x081e8b00 FUN_081e8b00 (cProvince.c:37390)
/** Логово ягуаров: очередь FUN_081a3150 (сэмплы, пауза min…max кадров; при создании — Rnd звука на сэмпл); имя типа (core BUILDING_TYPES). */
export const LAIR = { type: "Jaguarlair", files: ["data/sounds/builds/jaglair.wav"], min: 20, max: 200, priority: 50 } as const; // 0x08281271 cBld_Jaguarlair::ctorAt(?) (cBld_Jaguarlair.c:76); 0x0828141f cBld_Jaguarlair::ctorLoad(?) (cBld_Jaguarlair.c:127); тик — 0x08281c20 cBld_Jaguarlair::vslot1() (cBld_Jaguarlair.c:292)

/** Постройки, cBuilding::vslot55 (каждый кадр провинции): стройка — петля сэмпла AO +0x48, «рабочие есть» — assignedMen этих каст
 *  (vslot61 при стройке); тип (vslot3), у которого ветка «без проверки рабочих»; смещение ближнего вида — высота постройки · rowPx. */
export const BUILD = { construction: "data/sounds/builds/epites2.wav", builders: [25,8], anyType: 5, rowPx: 30 } as const; // 0x081b4db0 cBuilding::cBuilding(?) (cBuilding.c:1719); 0x081b4980 cBuilding::vslot55() (cBuilding.c:1501); 0x081b5b50 cBuilding::vslot61() (cBuilding.c:2213)
/** Классы построек (vtable cBld_X, readable): сэмпл работы (+0x44), флаги ветки vslot40/43/44, тип (vslot3), условие «работает»
 *  (vslot62: always / never / master / school / sacrificing / armoury / animal), раб (assignedMen условия), мастер (vslot20 или
 *  ProdBuilding_SetProduction), корм логова (vslot67). Ключ — имя типа (core BUILDING_TYPES). */
export const BUILDINGS: Readonly<Record<string, { work: string | null; v40: number; v43: number; v44: number; type: number | null;
  run: string; slave: number | null; master: number | null; food: number | null }>> = {
  "Armourer": { work: "data/sounds/builds/harmor.wav", v40: 0, v43: 0, v44: 0, type: 6, run: "armoury", slave: 25, master: null, food: null }, // cArmouryBuilding::vslot62 0x081bccf0; 0x0827e9c0
  "Barrack1": { work: "data/sounds/builds/barmuk2.wav", v40: 0, v43: 0, v44: 0, type: 9, run: "school", slave: 25, master: null, food: null }, // cSchoolBuilding::vslot62 0x081bd300; 0x082dd670
  "Barracka1": { work: "data/sounds/builds/barmuk2.wav", v40: 0, v43: 0, v44: 0, type: 30, run: "school", slave: 25, master: null, food: null }, // cSchoolBuilding::vslot62 0x081bd300; 0x082e3e00
  "Barracka2": { work: "data/sounds/builds/barmuk2.wav", v40: 0, v43: 0, v44: 0, type: 31, run: "school", slave: 25, master: null, food: null }, // cSchoolBuilding::vslot62 0x081bd300; 0x082e4d10
  "Barrackb1": { work: "data/sounds/builds/barmuk2.wav", v40: 0, v43: 0, v44: 0, type: 28, run: "school", slave: 25, master: null, food: null }, // cSchoolBuilding::vslot62 0x081bd300; 0x082e2c20
  "Barrackb2": { work: "data/sounds/builds/barmuk2.wav", v40: 0, v43: 0, v44: 0, type: 20, run: "school", slave: 25, master: null, food: null }, // cSchoolBuilding::vslot62 0x081bd300; 0x082df550
  "Barrackb3": { work: "data/sounds/builds/barmuk2.wav", v40: 0, v43: 0, v44: 0, type: 29, run: "school", slave: 25, master: null, food: null }, // cSchoolBuilding::vslot62 0x081bd300; 0x082e2f10
  "Blacksmith": { work: "data/sounds/builds/kovacs.wav", v40: 0, v43: 0, v44: 0, type: 5, run: "always", slave: null, master: null, food: null }, // cBld_Blacksmith::vslot62 0x082dc700; 0x082dc760
  "Boathouse": { work: "data/sounds/builds/boath.wav", v40: 0, v43: 0, v44: 0, type: 7, run: "master", slave: 25, master: 15, food: null }, // cProdBuilding::vslot62 0x081bdeb0; 0x0827fb20; мастер 0x0827f9c6
  "Bossbld": { work: "data/sounds/builds/moraj2.wav", v40: 0, v43: 0, v44: 0, type: 38, run: "school", slave: 25, master: null, food: null }, // cSchoolBuilding::vslot62 0x081bd300; 0x08290ab0
  "Farm1": { work: null, v40: 0, v43: 0, v44: 0, type: 0, run: "master", slave: 25, master: 15, food: null }, // cProdBuilding::vslot62 0x081bdeb0; мастер 0x0827a046
  "Farm2": { work: null, v40: 0, v43: 0, v44: 0, type: 21, run: "master", slave: 25, master: null, food: null }, // cProdBuilding::vslot62 0x081bdeb0
  "Farm3": { work: null, v40: 0, v43: 0, v44: 0, type: 22, run: "master", slave: 25, master: null, food: null }, // cProdBuilding::vslot62 0x081bdeb0
  "GoldMine": { work: "data/sounds/builds/banya.wav", v40: 0, v43: 0, v44: 0, type: 15, run: "master", slave: 25, master: 20, food: null }, // cMineBuilding::vslot62 0x081bd8a0; 0x08285960
  "Goldsmith1": { work: "data/sounds/builds/kovacs.wav", v40: 0, v43: 0, v44: 0, type: 4, run: "master", slave: 25, master: 14, food: null }, // cProdBuilding::vslot62 0x081bdeb0; 0x0827dae0; мастер 0x0827d926
  "Hosp1": { work: "data/sounds/builds/hosp.wav", v40: 0, v43: 1, v44: 0, type: 10, run: "always", slave: null, master: null, food: null }, // cHealBuilding::vslot62 0x081bd110; 0x082dd8f0
  "Hosp2": { work: "data/sounds/builds/hosp.wav", v40: 0, v43: 1, v44: 0, type: 16, run: "always", slave: null, master: null, food: null }, // cHealBuilding::vslot62 0x081bd110; 0x082ddb00
  "Hosp3": { work: "data/sounds/builds/hosp.wav", v40: 0, v43: 1, v44: 0, type: 37, run: "always", slave: null, master: null, food: null }, // cHealBuilding::vslot62 0x081bd110; 0x082ddd10
  "Hut": { work: "data/sounds/builds/fureszel.wav", v40: 0, v43: 0, v44: 0, type: 17, run: "master", slave: 25, master: 19, food: null }, // cProdBuilding::vslot62 0x081bdeb0; 0x08286660; мастер 0x08286506
  "JadeMine": { work: "data/sounds/builds/banya.wav", v40: 0, v43: 0, v44: 0, type: 14, run: "master", slave: 25, master: 20, food: null }, // cMineBuilding::vslot62 0x081bd8a0; 0x08284c00
  "Jaguarlair": { work: null, v40: 0, v43: 0, v44: 0, type: 8, run: "animal", slave: null, master: null, food: 1 }, // cAnimalBuilding::vslot62 0x081b9a30
  "Lamal": { work: null, v40: 0, v43: 0, v44: 0, type: 12, run: "animal", slave: null, master: null, food: 0 }, // cAnimalBuilding::vslot62 0x081b9a30
  "Mhut1": { work: null, v40: 0, v43: 0, v44: 0, type: 47, run: "never", slave: null, master: null, food: null }, // cBuilding::vslot62 0x081be160
  "Mhut2": { work: null, v40: 0, v43: 0, v44: 0, type: 48, run: "never", slave: null, master: null, food: null }, // cBuilding::vslot62 0x081be160
  "Mhut3": { work: null, v40: 0, v43: 0, v44: 0, type: 49, run: "never", slave: null, master: null, food: null }, // cBuilding::vslot62 0x081be160
  "Mhut4": { work: null, v40: 0, v43: 0, v44: 0, type: 50, run: "never", slave: null, master: null, food: null }, // cBuilding::vslot62 0x081be160
  "Monsta": { work: null, v40: 0, v43: 0, v44: 0, type: 45, run: "never", slave: null, master: null, food: null }, // cBuilding::vslot62 0x081be160
  "Mstore": { work: "data/sounds/builds/store.wav", v40: 1, v43: 0, v44: 0, type: 18, run: "always", slave: null, master: null, food: null }, // cStoreBuilding::vslot62 0x081bcfc0; 0x082de3c0
  "Oracle": { work: null, v40: 0, v43: 0, v44: 0, type: 56, run: "never", slave: null, master: null, food: null }, // cBuilding::vslot62 0x081be160
  "Pyrama2": { work: "data/sounds/builds/p1muk.wav", v40: 0, v43: 0, v44: 1, type: 34, run: "sacrificing", slave: null, master: null, food: null }, // cPyramidBuilding::vslot62 0x081bc5e0; 0x082e5630
  "Pyramb1": { work: "data/sounds/builds/p2muk.wav", v40: 0, v43: 0, v44: 1, type: 35, run: "sacrificing", slave: null, master: null, food: null }, // cPyramidBuilding::vslot62 0x081bc5e0; 0x082e5a80
  "Pyramb2": { work: "data/sounds/builds/p2muk.wav", v40: 0, v43: 0, v44: 1, type: 36, run: "sacrificing", slave: null, master: null, food: null }, // cPyramidBuilding::vslot62 0x081bc5e0; 0x082e5ed0
  "Pyramc1": { work: "data/sounds/builds/p3muk.wav", v40: 0, v43: 0, v44: 1, type: 40, run: "sacrificing", slave: null, master: null, food: null }, // cPyramidBuilding::vslot62 0x081bc5e0; 0x082e6770
  "Pyramc2": { work: "data/sounds/builds/p3muk.wav", v40: 0, v43: 0, v44: 1, type: 39, run: "sacrificing", slave: null, master: null, food: null }, // cPyramidBuilding::vslot62 0x081bc5e0; 0x082e6320
  "Pyramd1": { work: "data/sounds/builds/p4muk.wav", v40: 0, v43: 0, v44: 1, type: 42, run: "sacrificing", slave: null, master: null, food: null }, // cPyramidBuilding::vslot62 0x081bc5e0; 0x082e7020
  "Pyramd2": { work: "data/sounds/builds/p4muk.wav", v40: 0, v43: 0, v44: 1, type: 41, run: "sacrificing", slave: null, master: null, food: null }, // cPyramidBuilding::vslot62 0x081bc5e0; 0x082e6bd0
  "Pyrame1": { work: "data/sounds/builds/p5muk.wav", v40: 0, v43: 0, v44: 1, type: 43, run: "sacrificing", slave: null, master: null, food: null }, // cPyramidBuilding::vslot62 0x081bc5e0; 0x082e7470
  "Pyrame2": { work: "data/sounds/builds/p5muk.wav", v40: 0, v43: 0, v44: 1, type: 44, run: "sacrificing", slave: null, master: null, food: null }, // cPyramidBuilding::vslot62 0x081bc5e0; 0x082e78d0
  "PyramidA1": { work: "data/sounds/builds/p1muk.wav", v40: 0, v43: 0, v44: 1, type: 13, run: "sacrificing", slave: null, master: null, food: null }, // cPyramidBuilding::vslot62 0x081bc5e0; 0x082de0d0
  "Quarry": { work: "data/sounds/builds/banya.wav", v40: 0, v43: 0, v44: 0, type: 3, run: "master", slave: 25, master: 20, food: null }, // cMineBuilding::vslot62 0x081bd8a0; 0x0827cdf0
  "Ranch": { work: "data/sounds/builds/diszno.wav", v40: 0, v43: 0, v44: 0, type: 11, run: "master", slave: 25, master: 15, food: null }, // cProdBuilding::vslot62 0x081bdeb0; 0x082809b0; мастер 0x08280856
  "Ring": { work: null, v40: 0, v43: 0, v44: 0, type: 57, run: "never", slave: null, master: null, food: null }, // cBuilding::vslot62 0x081be160
  "RoadStone": { work: null, v40: 0, v43: 0, v44: 0, type: null, run: "never", slave: null, master: null, food: null }, // cBuilding::vslot62 0x081be160
  "School1": { work: null, v40: 0, v43: 0, v44: 0, type: 19, run: "school", slave: 25, master: null, food: null }, // cSchoolBuilding::vslot62 0x081bd300
  "School2": { work: null, v40: 0, v43: 0, v44: 0, type: 23, run: "school", slave: 25, master: null, food: null }, // cSchoolBuilding::vslot62 0x081bd300
  "School3": { work: null, v40: 0, v43: 0, v44: 0, type: 24, run: "school", slave: 25, master: null, food: null }, // cSchoolBuilding::vslot62 0x081bd300
  "Schoolb1": { work: null, v40: 0, v43: 0, v44: 0, type: 25, run: "school", slave: 25, master: null, food: null }, // cSchoolBuilding::vslot62 0x081bd300
  "Schoolb2": { work: null, v40: 0, v43: 0, v44: 0, type: 26, run: "school", slave: 25, master: null, food: null }, // cSchoolBuilding::vslot62 0x081bd300
  "Schoolb3": { work: null, v40: 0, v43: 0, v44: 0, type: 27, run: "school", slave: 25, master: null, food: null }, // cSchoolBuilding::vslot62 0x081bd300
  "Scroll": { work: null, v40: 0, v43: 0, v44: 0, type: 46, run: "never", slave: null, master: null, food: null }, // cBuilding::vslot62 0x081be160
  "Store1": { work: "data/sounds/builds/store.wav", v40: 1, v43: 0, v44: 0, type: 1, run: "always", slave: null, master: null, food: null }, // cStoreBuilding::vslot62 0x081bcfc0; 0x082dc480
  "Store2": { work: "data/sounds/builds/store.wav", v40: 1, v43: 0, v44: 0, type: 32, run: "always", slave: null, master: null, food: null }, // cStoreBuilding::vslot62 0x081bcfc0; 0x082e4fe0
  "Store3": { work: "data/sounds/builds/store.wav", v40: 1, v43: 0, v44: 0, type: 33, run: "always", slave: null, master: null, food: null }, // cStoreBuilding::vslot62 0x081bcfc0; 0x082e5250
  "Tent": { work: null, v40: 0, v43: 0, v44: 0, type: 52, run: "never", slave: null, master: null, food: null }, // cBuilding::vslot62 0x081be160
  "Vampire": { work: "data/sounds/ambient/wind2.wav", v40: 0, v43: 0, v44: 0, type: 51, run: "never", slave: null, master: null, food: null }, // cBuilding::vslot62 0x081be160; 0x082e83f0
};

/** Заклинания: номер (сфера·6 + номер класса) → 5 ячеек сэмплов и флаги петли (cSpell::cSpell → FUN_08159380). */
export const SPELLS: Readonly<Record<number, { slots: readonly (string | null)[]; loop: readonly number[] }>> = {
  1: { slots: ["data/sounds/spells/su0conc.wav",null,"data/sounds/spells/su1/su1fly.wav","data/sounds/spells/su1/su1end.wav",null], loop: [0,0,0,0,0] }, // cSpell_Sun1 0x0825c500 ячейки 0x0866fa68, петли 0x084ce85a
  2: { slots: ["data/sounds/spells/su0conc.wav",null,"data/sounds/spells/su2/su2alive.wav","data/sounds/spells/su2/su2fly.wav",null], loop: [0,0,0,1,0] }, // cSpell_Sun2 0x0825d370 ячейки 0x0866fb5c, петли 0x084ce862
  3: { slots: ["data/sounds/spells/su0conc.wav",null,"data/sounds/spells/su3/su3alive.wav",null,"data/sounds/spells/su3/su3end.wav"], loop: [0,0,1,0,0] }, // cSpell_Sun3 0x0825e700 ячейки 0x0866fc28, петли 0x084ce86a
  4: { slots: ["data/sounds/spells/su0conc.wav",null,"data/sounds/spells/su4/su4fly.wav","data/sounds/spells/su4/su4alive.wav",null], loop: [0,0,0,1,0] }, // cSpell_Sun4 0x0825f2b0 ячейки 0x0866fdbc, петли 0x084ce872
  5: { slots: ["data/sounds/spells/su0conc.wav",null,null,"data/sounds/spells/su5/su5end.wav",null], loop: [0,0,0,0,0] }, // cSpell_Sun5 0x08260330 ячейки 0x0866fde8, петли 0x084ce87a
  6: { slots: ["data/sounds/spells/su0conc.wav",null,null,"data/sounds/spells/su6/su6end.wav",null], loop: [0,0,0,0,0] }, // cSpell_Sun6 0x08261230 ячейки 0x0866fec8, петли 0x084ce882
  7: { slots: ["data/sounds/spells/mo0conc.wav",null,null,"data/sounds/spells/mo1/mo1end.wav",null], loop: [0,0,0,0,0] }, // cSpell_Moon1 0x08262070 ячейки 0x0866ffa8, петли 0x084ce88a
  8: { slots: ["data/sounds/spells/mo0conc.wav",null,"data/sounds/spells/mo2/mo2alive.wav","data/sounds/spells/mo2/mo2alive.wav","data/sounds/spells/mo2/mo2alive.wav"], loop: [0,0,1,1,0] }, // cSpell_Moon2 0x08262d90 ячейки 0x084ce894, петли 0x084ce8a8
  9: { slots: ["data/sounds/spells/mo0conc.wav",null,"data/sounds/spells/mo3/mo3alive.wav",null,null], loop: [0,0,1,0,0] }, // cSpell_Moon3 0x08263b00 ячейки 0x08670148, петли 0x084ce8b2
  10: { slots: ["data/sounds/spells/mo0conc.wav",null,null,"data/sounds/spells/mo2/mo2alive.wav",null], loop: [0,0,0,1,0] }, // cSpell_Moon4 0x08264f10 ячейки 0x084ce8bc, петли 0x084ce8d0
  11: { slots: ["data/sounds/spells/mo0conc.wav",null,null,"data/sounds/spells/mo5/mo5alive.wav",null], loop: [0,0,0,1,0] }, // cSpell_Moon5 0x08265f00 ячейки 0x084ce8dc, петли 0x084ce8f0
  12: { slots: ["data/sounds/spells/mo0conc.wav",null,null,"data/sounds/spells/mo6/mo6fly.wav",null], loop: [0,0,0,0,0] }, // cSpell_Moon6 0x08266690 ячейки 0x08670308, петли 0x084ce8fa
  13: { slots: ["data/sounds/spells/st0conc.wav",null,null,"data/sounds/spells/st1/st1fly.wav",null], loop: [0,0,0,0,0] }, // cSpell_Stars1 0x08266ea0 ячейки 0x086703e8, петли 0x084ce902
  14: { slots: ["data/sounds/spells/st0conc.wav",null,null,"data/sounds/spells/st2/st2alive.wav",null], loop: [0,0,0,1,0] }, // cSpell_Stars2 0x08267f20 ячейки 0x086704c8, петли 0x084ce91e
  15: { slots: ["data/sounds/spells/st0conc.wav",null,"data/sounds/spells/st3/st3alive.wav",null,null], loop: [0,0,1,0,0] }, // cSpell_Stars3 0x08268c40 ячейки 0x08670648, петли 0x084ce926
  16: { slots: ["data/sounds/spells/st0conc.wav",null,"data/sounds/spells/mo2/mo2alive.wav","data/sounds/spells/mo2/mo2alive.wav","data/sounds/spells/mo2/mo2alive.wav"], loop: [0,0,1,1,0] }, // cSpell_Stars4 0x0826a240 ячейки 0x084ce930, петли 0x084ce944
  17: { slots: ["data/sounds/spells/st0conc.wav",null,null,"data/sounds/spells/st5/st5alive.wav",null], loop: [0,0,0,1,0] }, // cSpell_Stars5 0x0826b1f0 ячейки 0x08670890, петли 0x084ce94e
  18: { slots: ["data/sounds/spells/st0conc.wav",null,null,"data/sounds/spells/mo5/mo5alive.wav",null], loop: [0,0,0,0,0] }, // cSpell_Stars6 0x0826c0f0 ячейки 0x084ce958, петли 0x084ce96c
  19: { slots: ["data/sounds/spells/na0conc.wav",null,null,"data/sounds/spells/na1/na1fly.wav",null], loop: [0,0,0,0,0] }, // cSpell_Nature1 0x0826c860 ячейки 0x08670a48, петли 0x084ce976
  20: { slots: ["data/sounds/spells/na0conc.wav",null,"data/sounds/spells/mo2/mo2alive.wav","data/sounds/spells/mo2/mo2alive.wav","data/sounds/spells/mo2/mo2alive.wav"], loop: [0,0,1,1,0] }, // cSpell_Nature2 0x0826d2b0 ячейки 0x084ce980, петли 0x084ce994
  21: { slots: ["data/sounds/spells/na0conc.wav",null,null,"data/sounds/spells/na3/na3fly.wav",null], loop: [0,0,0,1,0] }, // cSpell_Nature3 0x0826dcd0 ячейки 0x08670c28, петли 0x084ce99e
  22: { slots: ["data/sounds/spells/na0conc.wav",null,null,"data/sounds/spells/na4/na4fly.wav",null], loop: [0,0,0,0,0] }, // cSpell_Nature4 0x0826ede0 ячейки 0x08670da8, петли 0x084ce9a6
  23: { slots: ["data/sounds/spells/na0conc.wav",null,null,"data/sounds/spells/na5/na5alive.wav",null], loop: [0,0,0,1,0] }, // cSpell_Nature5 0x0826fed0 ячейки 0x08670ea8, петли 0x084ce9ae
  24: { slots: ["data/sounds/spells/na0conc.wav",null,"data/sounds/spells/so5/so5fly.wav","data/sounds/spells/na6/na6fly.wav",null], loop: [0,0,1,0,0] }, // cSpell_Nature6 0x08270fd0 ячейки 0x08670f88, петли 0x084ce9b6
  25: { slots: ["data/sounds/spells/so0conc.wav","data/sounds/spells/so1/so1fly.wav","data/sounds/spells/so1/so1aliv.wav",null,null], loop: [0,0,1,0,0] }, // cSpell_Soul1 0x08271fe0 ячейки 0x08671068, петли 0x084ce9be
  26: { slots: ["data/sounds/spells/so0conc.wav",null,null,"data/sounds/spells/na5/na5alive.wav",null], loop: [0,0,0,1,0] }, // cSpell_Soul2 0x08273f30 ячейки 0x084ce9c8, петли 0x084ce9dc
  27: { slots: ["data/sounds/spells/so0conc.wav",null,null,"data/sounds/spells/so3/so3alive.wav",null], loop: [0,0,0,1,0] }, // cSpell_Soul3 0x08274a10 ячейки 0x08671208, петли 0x084ce9e6
  28: { slots: ["data/sounds/spells/so0conc.wav",null,"data/sounds/spells/so4/so4fly.wav","data/sounds/spells/so4/so4fly.wav",null], loop: [0,0,1,1,0] }, // cSpell_Soul4 0x08276620 ячейки 0x084ce9f0, петли 0x084cea04
  29: { slots: ["data/sounds/spells/so0conc.wav",null,null,"data/sounds/spells/so5/so5fly.wav",null], loop: [0,0,0,0,0] }, // cSpell_Soul5 0x08277d00 ячейки 0x086714a8, петли 0x084cea0e
  30: { slots: ["data/sounds/spells/so0conc.wav",null,null,"data/sounds/spells/so1/so1fly.wav",null], loop: [0,0,0,0,0] }, // cSpell_Soul6 0x08278fe0 ячейки 0x08671528, петли 0x084cea16
}; // 0x08158d30 FUN_08158d30 (cSpell.c:2178); 0x08159430 FUN_08159430 (cSpellStat.c:293)
