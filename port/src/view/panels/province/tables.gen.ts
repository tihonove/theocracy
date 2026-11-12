// СГЕНЕРИРОВАНО stages/14-panels/src/panel_tables.py из кода вида оригинала (читаемый псевдокод этапа 4) — руками не править.
// Панель построек BuildPanel_Create 0x80d6f20: кнопка = картинка, нажатая, сообщение, тип постройки (+0xf0);
// раскладка FUN_080dcf10: страница → [кнопка, рамка 0…23].

export interface BuildButtonDef { off: number; img: string; pressedImg: string; msg: number; type: number }

export const BUILD_BUTTONS: readonly BuildButtonDef[] = [
  { off: 0x148, img: 'data/panel/build/farm1.raw', pressedImg: 'data/panel/build/farm1b.raw', msg: 0x71, type: 0 },
  { off: 0x23c, img: 'data/panel/build/farm2.raw', pressedImg: 'data/panel/build/farm2b.raw', msg: 0x72, type: 21 },
  { off: 0x330, img: 'data/panel/build/diszno.raw', pressedImg: 'data/panel/build/disznob.raw', msg: 0x73, type: 11 },
  { off: 0x424, img: 'data/panel/build/woodc1.raw', pressedImg: 'data/panel/build/woodc1b.raw', msg: 0x74, type: 17 },
  { off: 0x518, img: 'data/panel/build/lama.raw', pressedImg: 'data/panel/build/lamab.raw', msg: 0x75, type: 12 },
  { off: 0x60c, img: 'data/panel/build/halas.raw', pressedImg: 'data/panel/build/halasb.raw', msg: 0x76, type: 7 },
  { off: 0x700, img: 'data/panel/build/iskola3.raw', pressedImg: 'data/panel/build/iskola3b.raw', msg: 0x77, type: 19 },
  { off: 0x7f4, img: 'data/panel/build/iskola2.raw', pressedImg: 'data/panel/build/iskola2b.raw', msg: 0x78, type: 23 },
  { off: 0x8e8, img: 'data/panel/build/iskola1.raw', pressedImg: 'data/panel/build/iskola1b.raw', msg: 0x79, type: 24 },
  { off: 0x9dc, img: 'data/panel/build/iskolb3.raw', pressedImg: 'data/panel/build/iskolb3b.raw', msg: 0x7a, type: 25 },
  { off: 0xad0, img: 'data/panel/build/iskolb2.raw', pressedImg: 'data/panel/build/iskolb2b.raw', msg: 0x7b, type: 26 },
  { off: 0xbc4, img: 'data/panel/build/iskolb1.raw', pressedImg: 'data/panel/build/iskolb1b.raw', msg: 0x7c, type: 27 },
  { off: 0xcb8, img: 'data/panel/build/baraka1.raw', pressedImg: 'data/panel/build/baraka1b.raw', msg: 0x7d, type: 30 },
  { off: 0xdac, img: 'data/panel/build/baraka2.raw', pressedImg: 'data/panel/build/baraka2b.raw', msg: 0x7e, type: 31 },
  { off: 0xea0, img: 'data/panel/build/baraka3.raw', pressedImg: 'data/panel/build/baraka3b.raw', msg: 0x7f, type: 9 },
  { off: 0xf94, img: 'data/panel/build/barakb1.raw', pressedImg: 'data/panel/build/barakb1b.raw', msg: 0x80, type: 28 },
  { off: 0x1088, img: 'data/panel/build/barakb2.raw', pressedImg: 'data/panel/build/barakb2b.raw', msg: 0x81, type: 20 },
  { off: 0x117c, img: 'data/panel/build/barakb3.raw', pressedImg: 'data/panel/build/barakb3b.raw', msg: 0x82, type: 29 },
  { off: 0x1270, img: 'data/panel/build/store.raw', pressedImg: 'data/panel/build/storeb.raw', msg: 0x83, type: 18 },
  { off: 0x1364, img: 'data/panel/build/aranymu.raw', pressedImg: 'data/panel/build/aranymub.raw', msg: 0x84, type: 4 },
  { off: 0x1458, img: 'data/panel/build/boss.raw', pressedImg: 'data/panel/build/bossb.raw', msg: 0x85, type: 38 },
  { off: 0x154c, img: 'data/panel/build/pal3.raw', pressedImg: 'data/panel/build/pal3b.raw', msg: 0x86, type: 1 },
  { off: 0x1640, img: 'data/panel/build/pal2.raw', pressedImg: 'data/panel/build/pal2b.raw', msg: 0x87, type: 32 },
  { off: 0x1734, img: 'data/panel/build/pal1.raw', pressedImg: 'data/panel/build/pal1b.raw', msg: 0x88, type: 33 },
  { off: 0x1828, img: 'data/panel/build/korhaz3.raw', pressedImg: 'data/panel/build/korhaz3b.raw', msg: 0x89, type: 10 },
  { off: 0x191c, img: 'data/panel/build/korhaz2.raw', pressedImg: 'data/panel/build/korhaz2b.raw', msg: 0x8a, type: 16 },
  { off: 0x1a10, img: 'data/panel/build/korhaz1.raw', pressedImg: 'data/panel/build/korhaz1b.raw', msg: 0x8b, type: 37 },
  { off: 0x1b04, img: 'data/panel/build/jaguar.raw', pressedImg: 'data/panel/build/jaguarb.raw', msg: 0x8c, type: 8 },
  { off: 0x1bf8, img: 'data/panel/build/kovacs.raw', pressedImg: 'data/panel/build/kovacsb.raw', msg: 0x8d, type: 5 },
  { off: 0x1cec, img: 'data/panel/build/gyar.raw', pressedImg: 'data/panel/build/gyarb.raw', msg: 0x8e, type: 6 },
  { off: 0x1de0, img: 'data/panel/build/tenoc3.raw', pressedImg: 'data/panel/build/tenoc3b.raw', msg: 0x8f, type: 13 },
  { off: 0x1ed4, img: 'data/panel/build/tenoc2.raw', pressedImg: 'data/panel/build/tenoc2b.raw', msg: 0x90, type: 34 },
  { off: 0x1fc8, img: 'data/panel/build/terpir2.raw', pressedImg: 'data/panel/build/terpir2b.raw', msg: 0x91, type: 35 },
  { off: 0x20bc, img: 'data/panel/build/terpir1.raw', pressedImg: 'data/panel/build/terpir1b.raw', msg: 0x92, type: 36 },
  { off: 0x21b0, img: 'data/panel/build/tikal3.raw', pressedImg: 'data/panel/build/tikal3b.raw', msg: 0x93, type: 40 },
  { off: 0x22a4, img: 'data/panel/build/tikal2.raw', pressedImg: 'data/panel/build/tikal2b.raw', msg: 0x94, type: 39 },
  { off: 0x2398, img: 'data/panel/build/wario3.raw', pressedImg: 'data/panel/build/wario3b.raw', msg: 0x95, type: 42 },
  { off: 0x248c, img: 'data/panel/build/wario2.raw', pressedImg: 'data/panel/build/wario2b.raw', msg: 0x96, type: 41 },
  { off: 0x2580, img: 'data/panel/build/holdp2.raw', pressedImg: 'data/panel/build/holdp2b.raw', msg: 0x97, type: 43 },
  { off: 0x2674, img: 'data/panel/build/holdp1.raw', pressedImg: 'data/panel/build/holdp1b.raw', msg: 0x98, type: 44 },
];

/** Страница 0 — постройки, 1 — пирамиды (+0x70): [смещение кнопки, рамка]. */
export const BUILD_PAGES: readonly (readonly (readonly [number, number])[])[] = [
  [[0x148, 1], [0x23c, 2], [0x330, 4], [0x424, 0], [0x518, 21], [0x60c, 3], [0x700, 12], [0x7f4, 13], [0x8e8, 14], [0xcb8, 11], [0xdac, 10], [0xea0, 9], [0x1270, 5], [0x1364, 18], [0x1458, 20], [0x154c, 6], [0x1640, 7], [0x1734, 8], [0x1a10, 17], [0x191c, 16], [0x1828, 15], [0x1b04, 22], [0x1bf8, 19], [0x1cec, 23]],
  [[0x1de0, 0], [0x1ed4, 1], [0x1fc8, 2], [0x20bc, 3], [0x21b0, 4], [0x22a4, 5], [0x2398, 6], [0x248c, 7], [0x2580, 8], [0x2674, 9]],
];

/** Картинка постройки по типу (cVOBuildingInfo::vslot1 0x80c3a00: DAT_085aa940 + тип·0x4c), 0x3a типов. */
export const BLD_ICONS: readonly (string | null)[] = [
  'data/panel/bldstat/bldicons/flu1c1.raw', // 0
  'data/panel/bldstat/bldicons/3pal-c1.raw', // 1
  'data/panel/bldstat/bldicons/kbanya.raw', // 2
  'data/panel/bldstat/bldicons/kbanya.raw', // 3
  'data/panel/bldstat/bldicons/arany.raw', // 4
  'data/panel/bldstat/bldicons/kovacs.raw', // 5
  'data/panel/bldstat/bldicons/1gyar-c1.raw', // 6
  'data/panel/bldstat/bldicons/hal.raw', // 7
  'data/panel/bldstat/bldicons/jag.raw', // 8
  'data/panel/bldstat/bldicons/3aba-c1.raw', // 9
  'data/panel/bldstat/bldicons/3korh.raw', // 10
  'data/panel/bldstat/bldicons/diszno.raw', // 11
  'data/panel/bldstat/bldicons/lama.raw', // 12
  'data/panel/bldstat/bldicons/3tenoc.raw', // 13
  'data/panel/bldstat/bldicons/jade.raw', // 14
  'data/panel/bldstat/bldicons/ebanya.raw', // 15
  'data/panel/bldstat/bldicons/2korh.raw', // 16
  'data/panel/bldstat/bldicons/1fav.raw', // 17
  'data/panel/bldstat/bldicons/milit.raw', // 18
  'data/panel/bldstat/bldicons/3ais-c1.raw', // 19
  'data/panel/bldstat/bldicons/2bbar-c1.raw', // 20
  'data/panel/bldstat/bldicons/flu2c1.raw', // 21
  'data/panel/bldstat/bldicons/flu1c1.raw', // 22
  'data/panel/bldstat/bldicons/2ais-c1.raw', // 23
  'data/panel/bldstat/bldicons/1ais-c1.raw', // 24
  'data/panel/bldstat/bldicons/3bis-c1.raw', // 25
  'data/panel/bldstat/bldicons/2bis-c1.raw', // 26
  'data/panel/bldstat/bldicons/1bis-c1.raw', // 27
  'data/panel/bldstat/bldicons/3bbar-c1.raw', // 28
  'data/panel/bldstat/bldicons/1bbar11.raw', // 29
  'data/panel/bldstat/bldicons/1aba-c1.raw', // 30
  'data/panel/bldstat/bldicons/2aba-c1.raw', // 31
  'data/panel/bldstat/bldicons/2pal-c1.raw', // 32
  'data/panel/bldstat/bldicons/1pal-c1.raw', // 33
  'data/panel/bldstat/bldicons/2tenoc.raw', // 34
  'data/panel/bldstat/bldicons/2terp.raw', // 35
  'data/panel/bldstat/bldicons/1terp.raw', // 36
  'data/panel/bldstat/bldicons/1kor.raw', // 37
  'data/panel/bldstat/bldicons/boss-c1.raw', // 38
  'data/panel/bldstat/bldicons/2tika.raw', // 39
  'data/panel/bldstat/bldicons/3tika.raw', // 40
  'data/panel/bldstat/bldicons/2warr.raw', // 41
  'data/panel/bldstat/bldicons/3warr.raw', // 42
  'data/panel/bldstat/bldicons/2holdp.raw', // 43
  'data/panel/bldstat/bldicons/1holdp.raw', // 44
  'data/panel/bldstat/bldicons/monluk.raw', // 45
  'data/panel/bldstat/bldicons/scroll.raw', // 46
  'data/panel/bldstat/bldicons/visko1.raw', // 47
  'data/panel/bldstat/bldicons/visko2.raw', // 48
  'data/panel/bldstat/bldicons/visko3.raw', // 49
  'data/panel/bldstat/bldicons/visko4.raw', // 50
  'data/panel/bldstat/bldicons/vampir.raw', // 51
  'data/panel/bldstat/bldicons/sator.raw', // 52
  'data/panel/bldstat/bldicons/3tika.raw', // 53
  'data/panel/bldstat/bldicons/3tika.raw', // 54
  'data/panel/bldstat/bldicons/3tika.raw', // 55
  'data/panel/bldstat/bldicons/josda.raw', // 56
  'data/panel/bldstat/bldicons/gyurus.raw', // 57
];

/** Значок касты работников (cVOBuildingInfo::vslot1: DAT_085a72a0 + i·0x4c; i по касте 0x13→0, 0x14→1, 0xf→2, 0xe→3, 8→4, 0x1a→5, 1→6, 6→7). */
export const WORKER_ICONS: readonly (string | null)[] = [
  'data/panel/bldstat/school/icons/logger.raw', // 0
  'data/panel/bldstat/school/icons/miner.raw', // 1
  'data/panel/bldstat/school/icons/farmer.raw', // 2
  'data/panel/bldstat/school/icons/craftsman.raw', // 3
  'data/panel/bldstat/school/icons/builder.raw', // 4
  'data/panel/bldstat/school/icons/swordsman.raw', // 5
  'data/panel/bldstat/school/icons/spearman.raw', // 6
  'data/panel/bldstat/school/icons/archer.raw', // 7
];

/** Ключ имени постройки в english.sdb по типу (cBld_<Тип>: this->name = текст cLocaleEntry; cBuilding::vslot8 0x81be870). */
export const BLD_NAME_KEYS: readonly (string | null)[] = [
  'building_farm1', // 0 Farm1
  'building_store1', // 1 Store1
  null, // 2 RoadStone_N
  'building_quarry', // 3 Quarry
  'building_jewelry', // 4 Goldsmith1
  'building_blacksmith', // 5 Blacksmith
  'building_armourer', // 6 Armourer
  'building_boathouse', // 7 Boathouse
  'building_jaguarlair', // 8 Jaguarlair
  'building_barracka1', // 9 Barrack1
  'building_hospital1', // 10 Hosp1
  'building_ranch', // 11 Ranch
  'building_lamalair', // 12 Lamal
  'building_pyramida1', // 13 PyramidA1
  null, // 14 JadeMine
  null, // 15 GoldMine
  'building_hospital2', // 16 Hosp2
  'building_hut', // 17 Hut
  'building_mstore', // 18 Mstore
  'building_schoola1', // 19 School1
  'building_barrackb2', // 20 Barrackb2
  'building_farm2', // 21 Farm2
  'building_farm3', // 22 Farm3
  'building_schoola2', // 23 School2
  'building_schoola3', // 24 School3
  'building_schoolb1', // 25 Schoolb1
  'building_schoolb2', // 26 Schoolb2
  'building_schoolb3', // 27 Schoolb3
  'building_barrackb1', // 28 Barrackb1
  'building_barrackb3', // 29 Barrackb3
  'building_barracka3', // 30 Barracka1
  'building_barracka2', // 31 Barracka2
  'building_store2', // 32 Store2
  'building_store3', // 33 Store3
  'building_pyramida2', // 34 Pyrama2
  'building_pyramidb1', // 35 Pyramb1
  'building_pyramidb2', // 36 Pyramb2
  'building_hospital3', // 37 Hosp3
  'building_palace', // 38 Bossbld
  'building_pyramidc2', // 39 Pyramc2
  'building_pyramidc1', // 40 Pyramc1
  'building_pyramidd2', // 41 Pyramd2
  'building_pyramidd1', // 42 Pyramd1
  'building_pyramide1', // 43 Pyrame1
  'building_pyramide2', // 44 Pyrame2
  'building_dragon', // 45 Monsta
  'building_scrollhouse', // 46 Scroll
  'building_mhut1', // 47 Mhut1
  'building_mhut2', // 48 Mhut2
  'building_mhut3', // 49 Mhut3
  'building_mhut4', // 50 Mhut4
  'building_vampire', // 51 Vampire
  'building_tent', // 52 Tent
  null, // 53 RoadStone_S
  null, // 54 RoadStone_W
  null, // 55 RoadStone_E
  'building_oracle', // 56 Oracle
  'building_ringbld', // 57 Ring
];

/** Значок постройки в Province Info по типу (cBld_<Тип>: this->unk_68 = cData_Bitmap data/provinfo/bldicons/…). */
export const INFO_BLD_ICONS: readonly (string | null)[] = [
  'data/provinfo/bldicons/farm.raw', // 0 Farm1
  'data/provinfo/bldicons/3pal.raw', // 1 Store1
  null, // 2 RoadStone_N
  'data/provinfo/bldicons/kbanya.raw', // 3 Quarry
  'data/provinfo/bldicons/arany.raw', // 4 Goldsmith1
  'data/provinfo/bldicons/kovacs.raw', // 5 Blacksmith
  'data/provinfo/bldicons/gyar.raw', // 6 Armourer
  'data/provinfo/bldicons/halas.raw', // 7 Boathouse
  'data/provinfo/bldicons/jaguar.raw', // 8 Jaguarlair
  'data/provinfo/bldicons/3abar.raw', // 9 Barrack1
  'data/provinfo/bldicons/3kor.raw', // 10 Hosp1
  'data/provinfo/bldicons/diszno.raw', // 11 Ranch
  'data/provinfo/bldicons/lama.raw', // 12 Lamal
  'data/provinfo/bldicons/3tenoc.raw', // 13 PyramidA1
  'data/provinfo/bldicons/jbanya.raw', // 14 JadeMine
  'data/provinfo/bldicons/ebanya.raw', // 15 GoldMine
  'data/provinfo/bldicons/2kor.raw', // 16 Hosp2
  'data/provinfo/bldicons/favago.raw', // 17 Hut
  'data/provinfo/bldicons/store.raw', // 18 Mstore
  'data/provinfo/bldicons/3ais.raw', // 19 School1
  'data/provinfo/bldicons/2bbar.raw', // 20 Barrackb2
  'data/provinfo/bldicons/farm2.raw', // 21 Farm2
  'data/provinfo/bldicons/farm.raw', // 22 Farm3
  'data/provinfo/bldicons/2ais.raw', // 23 School2
  'data/provinfo/bldicons/1ais.raw', // 24 School3
  'data/provinfo/bldicons/3bis.raw', // 25 Schoolb1
  'data/provinfo/bldicons/2bis.raw', // 26 Schoolb2
  'data/provinfo/bldicons/1bis.raw', // 27 Schoolb3
  'data/provinfo/bldicons/3bbar.raw', // 28 Barrackb1
  'data/provinfo/bldicons/1bbar.raw', // 29 Barrackb3
  'data/provinfo/bldicons/1abar.raw', // 30 Barracka1
  'data/provinfo/bldicons/2abar.raw', // 31 Barracka2
  'data/provinfo/bldicons/2pal.raw', // 32 Store2
  'data/provinfo/bldicons/1pal.raw', // 33 Store3
  'data/provinfo/bldicons/2tenoc.raw', // 34 Pyrama2
  'data/provinfo/bldicons/3terpir.raw', // 35 Pyramb1
  'data/provinfo/bldicons/2terpir.raw', // 36 Pyramb2
  'data/provinfo/bldicons/1kor.raw', // 37 Hosp3
  'data/provinfo/bldicons/boss.raw', // 38 Bossbld
  'data/provinfo/bldicons/2tikal.raw', // 39 Pyramc2
  'data/provinfo/bldicons/3tikal.raw', // 40 Pyramc1
  'data/provinfo/bldicons/2war.raw', // 41 Pyramd2
  'data/provinfo/bldicons/3war.raw', // 42 Pyramd1
  'data/provinfo/bldicons/2holdpir.raw', // 43 Pyrame1
  'data/provinfo/bldicons/3holdpir.raw', // 44 Pyrame2
  null, // 45 Monsta
  null, // 46 Scroll
  null, // 47 Mhut1
  null, // 48 Mhut2
  null, // 49 Mhut3
  null, // 50 Mhut4
  null, // 51 Vampire
  null, // 52 Tent
  null, // 53 RoadStone_S
  null, // 54 RoadStone_W
  null, // 55 RoadStone_E
  null, // 56 Oracle
  null, // 57 Ring
];

/** Место постройки в списке Province Info по типу (FUN_0807f6c0; 0x3a — не показывается). */
export const INFO_BLD_SLOT: readonly number[] = [4, 9, 58, 0, 20, 24, 25, 6, 19, 14, 21, 7, 18, 29, 2, 1, 22, 3, 8, 15, 13, 5, 4, 16, 17, 15, 16, 17, 12, 14, 12, 13, 10, 11, 34, 27, 32, 23, 26, 36, 31, 33, 28, 30, 35, 58, 58, 58, 58, 58, 58, 58, 58, 58, 58, 58, 58, 58];
