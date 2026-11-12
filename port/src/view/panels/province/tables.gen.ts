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

/** Фон портрета человека по племени (cVOManPicOb::Paint 0x80d6a60: DAT_085a9680 + min(племя, 7)·0x4c; нажатый — DAT_085a9420). */
export const MAN_BG: readonly (string | null)[] = [
  'data/icon/bg/0.raw', // 0
  'data/icon/bg/1.raw', // 1
  'data/icon/bg/2.raw', // 2
  'data/icon/bg/3.raw', // 3
  'data/icon/bg/4.raw', // 4
  'data/icon/bg/5.raw', // 5
  'data/icon/bg/6.raw', // 6
  'data/icon/bg/7.raw', // 7
];

/** Нажатый фон портрета по племени (cVOManPic::Paint 0x80d6450: DAT_085a9420 + min(племя, 7)·0x4c). */
export const MAN_BG_DOWN: readonly (string | null)[] = [
  'data/icon/bg/0b.raw', // 0
  'data/icon/bg/1b.raw', // 1
  'data/icon/bg/2b.raw', // 2
  'data/icon/bg/3b.raw', // 3
  'data/icon/bg/4b.raw', // 4
  'data/icon/bg/5b.raw', // 5
  'data/icon/bg/6b.raw', // 6
  'data/icon/bg/7b.raw', // 7
];

/** Значок касты (люди в постройке cVOBldMIB::vslot1 0x80e1020, портрет cVOBldManPic::vslot1 0x80e0740: DAT_085a9ae0 + каста·0x4c). */
export const CASTE_ICONS: readonly (string | null)[] = [
  'data/icon/pap4.raw', // 0
  'data/icon/dardas.raw', // 1
  'data/icon/jaguar.raw', // 2
  'data/icon/shadow.raw', // 3
  'data/icon/stone.raw', // 4
  'data/icon/mitemobj.raw', // 5
  'data/icon/ijasz.raw', // 6
  'data/icon/boss.raw', // 7
  'data/icon/epito.raw', // 8
  'data/icon/kem.raw', // 9
  'data/icon/szazad1.raw', // 10
  'data/icon/szazad2.raw', // 11
  'data/icon/szazad3.raw', // 12
  'data/icon/cortes.raw', // 13
  'data/icon/kezmuves.raw', // 14
  'data/icon/farmer.raw', // 15
  'data/icon/agyus.raw', // 16
  'data/icon/lovas.raw', // 17
  'data/icon/pusketas.raw', // 18
  'data/icon/favago.raw', // 19
  'data/icon/banyasz.raw', // 20
  'data/icon/pap2.raw', // 21
  'data/icon/pap3.raw', // 22
  'data/icon/pap1.raw', // 23
  'data/icon/polg.raw', // 24
  'data/icon/slave.raw', // 25
  'data/icon/kardos.raw', // 26
  'data/icon/keresztpap.raw', // 27
  'data/icon/lama.raw', // 28
  'data/icon/szazad2.raw', // 29
  'data/icon/kpap.raw', // 30
  'data/icon/kem.raw', // 31
  'data/icon/kereskedo.raw', // 32
  'data/icon/hero/hero7.raw', // 33
  'data/icon/hero/hero1.raw', // 34
  'data/icon/hero/hero12.raw', // 35
  'data/icon/lovas.raw', // 36
  'data/icon/muskfk.raw', // 37
  'data/icon/kem.raw', // 38
  'data/icon/kem.raw', // 39
  'data/icon/katik.raw', // 40
  'data/icon/kem.raw', // 41
];

/** Фон портрета cVOBldManPic::vslot1 0x80e0740: DAT_085a99e0 + (каста % 3)·0x4c. */
export const CASTE_ICON_BG: readonly (string | null)[] = [
  'data/icon/00bg1.raw', // 0
  'data/icon/00bg2.raw', // 1
  'data/icon/00bg3.raw', // 2
];

/** Значок ресурса (cVOGadgetNumber со значком: food.raw + ресурс·0x4c — cVOBldProducer::vslot2 0x80e4df0, cVOBldStore 0x80e66f0). */
export const RES_ICONS: readonly (string | null)[] = [
  'data/panel/bldstat/resicon/food.raw', // 0
  'data/panel/bldstat/resicon/meat.raw', // 1
  'data/panel/bldstat/resicon/wood.raw', // 2
  'data/panel/bldstat/resicon/stone.raw', // 3
  'data/panel/bldstat/resicon/gold.raw', // 4
  'data/panel/bldstat/resicon/jade.raw', // 5
  'data/panel/bldstat/resicon/jewel.raw', // 6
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

/** Человек по касте — слоты vtable класса (cMan_<Класс>), нужные панели одного (cVOSelectedMan FUN_080c7f40,
 *  vslot6 0x80c9050; cVOManInfo FUN_080c6080, vslot1 0x80c6980; cVOManPicOb::Paint 0x80d6a60; FUN_080c7e90):
 *  soldier +0x10 (боец: XP/ST/ATT/DEF, holdpos/patrol), leads +0x98 (ведёт строй), name +0xb8 (ключ english.sdb),
 *  icon +0xc8 (портрет), demote +0xe0 / promote +0xe4 (каста; 0x2a — нельзя). Массив [обычный, верховный] —
 *  жрецы (isHighPriest); null — значение из поля объекта (Comm1 troopCaste, cFormationLeader, cHero heroId,
 *  cMitemObj предмет) — разбирает province/man.ts. */
export interface ManClassDef { soldier: number | null; leads: number | null; name: string | readonly string[] | null;
  icon: string | readonly string[] | null; demote: number | readonly number[] | null; promote: number | readonly number[] | null;
  /** +0xac (vslot41): кадр data/teamh/people.spn в списке людей Province Info (FUN_0807b7e0). */ infoFrame: number | readonly number[] | null;
  /** +0xbc (vslot45): 1 — мирный (полоса Villagers), 0 — войско (Army) — здоровье Province Info (FUN_0807b7e0). */ civil: number | readonly number[] | null }
export const MAN_CLASSES: readonly (ManClassDef | null)[] = [
  { soldier: 1, leads: 0, name: ['manname_sunpriest', 'HTLE_GS_N_HighSunPriest'], icon: ['data/icon/pap4.raw', 'data/icon/fopap4.raw'], demote: [25, 0], promote: 42, infoFrame: 6, civil: 0 }, // 0 JudasPriest (+0xb8 0x823df40, +0xc8 0x823dfd0)
  { soldier: 1, leads: 0, name: 'manname_spearman', icon: 'data/icon/dardas.raw', demote: 25, promote: 10, infoFrame: 16, civil: 0 }, // 1 Spearman (+0xb8 0x823ec00, +0xc8 0x823ec60)
  { soldier: 1, leads: 0, name: 'manname_jaguar', icon: 'data/icon/jaguar.raw', demote: 42, promote: 42, infoFrame: 20, civil: 0 }, // 2 Jaguar (+0xb8 0x823f970, +0xc8 0x823f9d0)
  { soldier: 1, leads: 0, name: 'manname_shadow', icon: 'data/icon/shadow.raw', demote: 42, promote: 42, infoFrame: 22, civil: 0 }, // 3 Shadow (+0xb8 0x8240fc0, +0xc8 0x8241020)
  { soldier: 1, leads: 0, name: 'manname_stone', icon: 'data/icon/stone.raw', demote: 42, promote: 42, infoFrame: 1, civil: 0 }, // 4 Stonewarrior (+0xb8 0x8241870, +0xc8 0x82418d0)
  { soldier: 0, leads: 0, name: null, icon: null, demote: 42, promote: 42, infoFrame: 0, civil: 1 }, // 5 MitemObj (+0xb8 0x8242a90, +0xc8 0x8242b20)
  { soldier: 1, leads: 0, name: 'manname_archer', icon: 'data/icon/ijasz.raw', demote: 25, promote: 10, infoFrame: 17, civil: 0 }, // 6 Archer (+0xb8 0x82436a0, +0xc8 0x8243700)
  { soldier: 0, leads: 0, name: 'manname_governor', icon: 'data/icon/boss.raw', demote: 25, promote: 42, infoFrame: 38, civil: 1 }, // 7 Governor (+0xb8 0x8243f30, +0xc8 0x8243f90)
  { soldier: 0, leads: 0, name: 'manname_builder', icon: 'data/icon/epito.raw', demote: 25, promote: 42, infoFrame: 28, civil: 1 }, // 8 Builder (+0xb8 0x8244730, +0xc8 0x8244790)
  null, // 9
  { soldier: 1, leads: null, name: 'manname_commander', icon: 'data/icon/szazad1.raw', demote: null, promote: 42, infoFrame: 7, civil: 0 }, // 10 Comm1 (+0xb8 0x8245aa0, +0xc8 0x8245b00)
  null, // 11
  null, // 12
  { soldier: 1, leads: null, name: 'manname_cortes', icon: 'data/icon/cortes.raw', demote: 42, promote: 42, infoFrame: 31, civil: 0 }, // 13 Cortes (+0xb8 0x82463c0, +0xc8 0x8246420)
  { soldier: 0, leads: 0, name: 'manname_craftsman', icon: 'data/icon/kezmuves.raw', demote: 25, promote: 42, infoFrame: 23, civil: 1 }, // 14 Kezmuves (+0xb8 0x8246c90, +0xc8 0x8246cf0)
  { soldier: 0, leads: 0, name: 'manname_farmer', icon: 'data/icon/farmer.raw', demote: 25, promote: 42, infoFrame: 25, civil: 1 }, // 15 Farmer (+0xb8 0x8247c90, +0xc8 0x8247cf0)
  { soldier: 1, leads: 0, name: 'manname_gun', icon: 'data/icon/agyus.raw', demote: 42, promote: 42, infoFrame: 33, civil: 0 }, // 16 Agyus (+0xb8 0x8248570, +0xc8 0x82485d0)
  { soldier: 1, leads: 0, name: 'manname_knight', icon: 'data/icon/lovas.raw', demote: 42, promote: 36, infoFrame: 34, civil: 0 }, // 17 Lovas (+0xb8 0x8248df0, +0xc8 0x8248e50)
  { soldier: 1, leads: 0, name: 'manname_musketeer', icon: 'data/icon/pusketas.raw', demote: 42, promote: 37, infoFrame: 30, civil: 0 }, // 18 Musketas (+0xb8 0x8249fe0, +0xc8 0x824a040)
  { soldier: 0, leads: 0, name: 'manname_lumberjack', icon: 'data/icon/favago.raw', demote: 25, promote: 42, infoFrame: 24, civil: 1 }, // 19 Woodc (+0xb8 0x824b220, +0xc8 0x824b280)
  { soldier: 0, leads: 0, name: 'manname_miner', icon: 'data/icon/banyasz.raw', demote: 25, promote: 42, infoFrame: 26, civil: 1 }, // 20 Miner (+0xb8 0x824ba40, +0xc8 0x824baa0)
  { soldier: 1, leads: 0, name: ['manname_moonpriest', 'HTLE_GS_N_HighMoonPriest'], icon: ['data/icon/pap2.raw', 'data/icon/fopap2.raw'], demote: [25, 21], promote: 42, infoFrame: 12, civil: 0 }, // 21 JudasPriest2 (+0xb8 0x824ce90, +0xc8 0x824cf20)
  { soldier: 1, leads: 0, name: ['manname_starspriest', 'HTLE_GS_N_HighStarPriest'], icon: ['data/icon/pap3.raw', 'data/icon/fopap3.raw'], demote: [25, 22], promote: 42, infoFrame: 8, civil: 0 }, // 22 JudasPriest3 (+0xb8 0x824de20, +0xc8 0x824deb0)
  { soldier: 1, leads: 0, name: ['manname_naturepriest', 'HTLE_GS_N_HighNaturePriest'], icon: ['data/icon/pap1.raw', 'data/icon/fopap1.raw'], demote: [25, 23], promote: 42, infoFrame: 11, civil: 0 }, // 23 JudasPriest4 (+0xb8 0x824ed80, +0xc8 0x824ee10)
  { soldier: 1, leads: 0, name: ['manname_soulpriest', 'HTLE_GS_N_HighSoulPriest'], icon: ['data/icon/polg.raw', 'data/icon/fopolg.raw'], demote: [25, 24], promote: 42, infoFrame: 39, civil: 0 }, // 24 JudasPriest5 (+0xb8 0x824fd20, +0xc8 0x824fdb0)
  { soldier: 0, leads: 0, name: 'manname_slave', icon: 'data/icon/slave.raw', demote: 42, promote: 42, infoFrame: 27, civil: 1 }, // 25 Slave (+0xb8 0x8250df0, +0xc8 0x8250e50)
  { soldier: 1, leads: 0, name: 'manname_swordsman', icon: 'data/icon/kardos.raw', demote: 25, promote: 10, infoFrame: 15, civil: 0 }, // 26 Swordsman (+0xb8 0x8253c30, +0xc8 0x8253c90)
  { soldier: 1, leads: 0, name: 'manname_chpriest', icon: 'data/icon/keresztpap.raw', demote: 42, promote: 42, infoFrame: 32, civil: 0 }, // 27 ChPriest (+0xb8 0x82450f0, +0xc8 0x8245150)
  { soldier: 0, leads: 0, name: 'manname_lama', icon: 'data/icon/lama.raw', demote: 42, promote: 42, infoFrame: 21, civil: 1 }, // 28 Lama (+0xb8 0x8240460, +0xc8 0x8240530)
  { soldier: 1, leads: 0, name: 'manname_mojaguar', icon: 'data/icon/szazad2.raw', demote: 25, promote: 42, infoFrame: 9, civil: 0 }, // 29 MoJaguar (+0xb8 0x824c260, +0xc8 0x824c2c0)
  { soldier: 0, leads: 0, name: 'manname_lamadriver', icon: 'data/icon/kpap.raw', demote: 25, promote: 42, infoFrame: 5, civil: 1 }, // 30 LamaDriver (+0xb8 0x8247490, +0xc8 0x82474f0)
  { soldier: 1, leads: 0, name: 'manname_spy', icon: 'data/icon/kem.raw', demote: 25, promote: 42, infoFrame: 14, civil: 0 }, // 31 Spy (+0xb8 0x82523a0, +0xc8 0x8252400)
  { soldier: 0, leads: 0, name: 'manname_trader', icon: 'data/icon/kereskedo.raw', demote: 25, promote: 42, infoFrame: 4, civil: 1 }, // 32 Trader (+0xb8 0x8253450, +0xc8 0x82534b0)
  { soldier: 1, leads: null, name: null, icon: null, demote: 42, promote: 42, infoFrame: 10, civil: 0 }, // 33 Swordsman_Hero (+0xb8 0x80b2b00, +0xc8 0x80b2d00)
  { soldier: 1, leads: null, name: null, icon: null, demote: 42, promote: 42, infoFrame: 2, civil: 0 }, // 34 Spearman_Hero (+0xb8 0x80b2b00, +0xc8 0x80b2d00)
  { soldier: 1, leads: null, name: null, icon: null, demote: 42, promote: 42, infoFrame: 3, civil: 0 }, // 35 Archer_Hero (+0xb8 0x80b2b00, +0xc8 0x80b2d00)
  { soldier: 1, leads: null, name: 'manname_bigknight', icon: 'data/icon/lovas.raw', demote: 17, promote: 42, infoFrame: 35, civil: 0 }, // 36 MainKnight (+0xb8 0x8249660, +0xc8 0x82496c0)
  { soldier: 1, leads: null, name: 'manname_bigmusketeer', icon: 'data/icon/muskfk.raw', demote: 18, promote: 42, infoFrame: 29, civil: 0 }, // 37 MainMusketeer (+0xb8 0x824a930, +0xc8 0x824a990)
  { soldier: 1, leads: 0, name: 'manname_littlevampire', icon: 'data/icon/lvampir.raw', demote: 42, promote: 42, infoFrame: 36, civil: 1 }, // 38 Vampire (+0xb8 0x8255bc0, +0xc8 0x8255c20)
  { soldier: 1, leads: 0, name: 'manname_vampireking', icon: 'data/icon/hero/hero9.raw', demote: 42, promote: 42, infoFrame: 37, civil: 1 }, // 39 BigVampire (+0xb8 0x82564c0, +0xc8 0x8256520)
  { soldier: 1, leads: 0, name: 'manname_dragonkiller', icon: 'data/icon/katik.raw', demote: 42, promote: 42, infoFrame: 19, civil: 0 }, // 40 Dragonkiller (+0xb8 0x8256e50, +0xc8 0x8256eb0)
  { soldier: 0, leads: 0, name: 'manname_dog', icon: 'data/icon/eb.raw', demote: 25, promote: 42, infoFrame: 13, civil: 1 }, // 41 Dog (+0xb8 0x8252c20, +0xc8 0x8252c80)
];

/** Герои cHero (vslot44 0x80b2b00 / vslot48 0x80b2d00): heroId 1…16 — имя DAT_085a41e0 + (id − 1)·0x18,
 *  портрет DAT_085a3a00 + (id − 1)·0x4c. */
export const HERO_NAMES: readonly (string | null)[] = ['manname_hero1', 'manname_hero2', 'manname_hero3', 'manname_hero4', 'manname_hero5', 'manname_hero6', 'manname_hero7', 'manname_hero8', 'manname_hero9', 'manname_hero10', 'manname_hero11', 'manname_hero12', 'manname_hero13', 'manname_hero14', 'manname_hero15', 'manname_hero16'];
export const HERO_ICONS: readonly (string | null)[] = ['data/icon/hero/hero1.raw', 'data/icon/hero/hero2.raw', 'data/icon/hero/hero3.raw', 'data/icon/hero/hero4.raw', 'data/icon/hero/hero5.raw', 'data/icon/hero/hero6.raw', 'data/icon/hero/hero7.raw', 'data/icon/hero/hero8.raw', 'data/icon/hero/hero9.raw', 'data/icon/hero/hero10.raw', 'data/icon/hero/hero11.raw', 'data/icon/hero/hero12.raw', 'data/icon/hero/hero13.raw', 'data/icon/hero/hero14.raw', 'data/icon/hero/hero15.raw', 'data/icon/hero/hero16.raw'];
/** Герой без heroId — по касте (0x21 Swordsman_Hero, 0x22 Spearman_Hero, 0x23 Archer_Hero): [имя, портрет]. */
export const HERO0: Readonly<Record<number, readonly [string, string]>> = { 0x21: ['manname_hero_swordsman', 'data/icon/hero/hero10.raw'], 0x22: ['manname_hero_spearman', 'data/icon/hero/hero5.raw'], 0x23: ['manname_hero_archer', 'data/icon/hero/hero12.raw'] };
/** Предмет-человек cMitemObj (vslot44 0x8242a90 / vslot48 0x8242b20) без предмета: [имя, портрет]. */
export const MITEM_EMPTY: readonly [string, string] = ['manname_magicitem', 'data/icon/mitemobj.raw'];

/** Места значков каст cVOBldMIB (FUN_080e16f0 / vslot1: DAT_084c9000 + (n − 1)·0xc + k·4) — x при n видимых кастах. */
export const MIB_SLOTS: readonly (readonly number[])[] = [[44], [15, 73], [0, 44, 88]];
/** Каста мастера по ресурсу постройки (vtable+0x18): DAT_084c8f62[ресурс] — счётчик mester (cVOBuildingInfo::vslot2 0x80c34d0). */
export const MASTER_BY_RESOURCE: readonly number[] = [15, 15, 19, 20, 20, 20, 14];
/** Пределы полос человека (.data 0x84c861d: CAP_HP, CAP_ST, CAP_ATT, CAP_DEF, следующее слово) — balance/combat.md §2. */
export const DATA_CAPS: readonly number[] = [300, 25000, 200, 90, 250];

/** Постройка по типу — слоты vtable cBld_<Тип> (FUN_080f9120 выбирает подпанель): resource +0x18 (7 — нет; null —
 *  поле объекта), mine +0x7c, farm +0x80 (null — по полю), hut +0x9c, animal +0xa0, processor +0xa4, store +0xa8,
 *  school +0xac, barrack +0xb0, hosp +0xb4, pyramid +0xb8, hweap +0xc0, weap +0xc4, slaveWork +0x68, cc +0xcc;
 *  у производящих resource — из …Building_SetProduction(this, ресурс, …); room — ключ selap мест (+0xaa);
 *  super +0xc8 (особая постройка: без сноса, cVOBldSuper); castes — +0xba (касты cVOBldMIB, .data конструктора);
 *  cost — ключи selap цены стройки по ресурсу (cost[k], cVOBldConstr). */
export interface BldClassDef { resource: number | null; mine: number | null; farm: number | null; hut: number | null; animal: number | null; processor: number | null; store: number | null; school: number | null; barrack: number | null; hosp: number | null; pyramid: number | null; hweap: number | null; weap: number | null; slaveWork: number | null; cc: number | null; super: number | null; room: string | null; castes: readonly number[] | null; cost: Readonly<Record<number, string>> }
export const BLD_CLASSES: readonly (BldClassDef | null)[] = [
  { resource: 0, mine: 0, farm: 1, hut: 0, animal: 0, processor: 0, store: 0, school: 0, barrack: 0, hosp: 0, pyramid: 0, hweap: 0, weap: 0, slaveWork: 0, cc: 5, super: 0, room: 'FARM1_ROOM_FOR_PEOPLE', castes: [15, 42, 25], cost: { 2: 'FARM1_WOOD' } }, // 0 Farm1
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 1, school: 0, barrack: 0, hosp: 0, pyramid: 0, hweap: 0, weap: 0, slaveWork: 0, cc: 5, super: 0, room: 'STORE1_ROOM_FOR_PEOPLE', castes: null, cost: { 2: 'STORE1_WOOD', 3: 'STORE1_STONE' } }, // 1 Store1
  null, // 2 RoadStone_N
  { resource: 3, mine: 1, farm: 0, hut: 0, animal: 0, processor: 0, store: 0, school: 0, barrack: 0, hosp: 0, pyramid: 0, hweap: 0, weap: 0, slaveWork: 0, cc: 5, super: 0, room: 'QUARRY_ROOM_FOR_PEOPLE', castes: [20, 42, 25], cost: {} }, // 3 Quarry
  { resource: 6, mine: 0, farm: 0, hut: 0, animal: 0, processor: 1, store: 0, school: 0, barrack: 0, hosp: 0, pyramid: 0, hweap: 0, weap: 0, slaveWork: 0, cc: 5, super: 0, room: 'GOLDSMITH_ROOM_FOR_PEOPLE', castes: [14, 42, 25], cost: { 2: 'GOLDSMITH_WOOD', 3: 'GOLDSMITH_STONE' } }, // 4 Goldsmith1
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 0, school: 0, barrack: 0, hosp: 0, pyramid: 0, hweap: 0, weap: 1, slaveWork: 0, cc: 5, super: 0, room: 'BLACKSMITH_ROOM_FOR_PEOPLE', castes: [26, 1, 6], cost: { 2: 'BLACKSMITH_WOOD', 3: 'BLACKSMITH_STONE', 6: 'BLACKSMITH_JEWEL' } }, // 5 Blacksmith
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 0, school: 0, barrack: 0, hosp: 0, pyramid: 0, hweap: 1, weap: 0, slaveWork: 0, cc: 5, super: 0, room: 'H_ARMOURER_ROOM_FOR_PEOPLE', castes: [42, 42, 25], cost: { 2: 'H_ARMOURER_WOOD', 3: 'H_ARMOURER_STONE', 6: 'H_ARMOURER_JEWEL' } }, // 6 Armourer
  { resource: 1, mine: 0, farm: 1, hut: 0, animal: 0, processor: 0, store: 0, school: 0, barrack: 0, hosp: 0, pyramid: 0, hweap: 0, weap: 0, slaveWork: 0, cc: 5, super: 0, room: 'BOATHOUSE_ROOM_FOR_PEOPLE', castes: [15, 42, 25], cost: { 2: 'BOATHOUSE_WOOD' } }, // 7 Boathouse
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 1, processor: 0, store: 0, school: 0, barrack: 0, hosp: 0, pyramid: 0, hweap: 0, weap: 0, slaveWork: 1, cc: 5, super: 0, room: 'JLAIR_ROOM_FOR_PEOPLE', castes: [29, 2, 25], cost: { 2: 'JLAIR_WOOD', 3: 'JLAIR_STONE', 6: 'JLAIR_JEWEL' } }, // 8 Jaguarlair
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 0, school: 0, barrack: 1, hosp: 0, pyramid: 0, hweap: 0, weap: 0, slaveWork: 1, cc: 5, super: 0, room: 'BARRACKA1_ROOM_FOR_PEOPLE', castes: [26, 42, 25], cost: { 2: 'BARRACKA1_WOOD', 3: 'BARRACKA1_STONE' } }, // 9 Barrack1
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 0, school: 0, barrack: 0, hosp: 1, pyramid: 0, hweap: 0, weap: 0, slaveWork: 0, cc: 5, super: 0, room: 'HOSPITAL1_ROOM_FOR_PEOPLE', castes: null, cost: { 2: 'HOSPITAL1_WOOD', 3: 'HOSPITAL1_STONE' } }, // 10 Hosp1
  { resource: 1, mine: 0, farm: 1, hut: 0, animal: 0, processor: 0, store: 0, school: 0, barrack: 0, hosp: 0, pyramid: 0, hweap: 0, weap: 0, slaveWork: 0, cc: 5, super: 0, room: 'RANCH_ROOM_FOR_PEOPLE', castes: [15, 42, 25], cost: { 2: 'RANCH_WOOD' } }, // 11 Ranch
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 1, processor: 0, store: 0, school: 0, barrack: 0, hosp: 0, pyramid: 0, hweap: 0, weap: 0, slaveWork: 1, cc: 5, super: 0, room: 'LLAIR_ROOM_FOR_PEOPLE', castes: [30, 28, 25], cost: { 2: 'LLAIR_WOOD', 3: 'LLAIR_STONE', 6: 'LLAIR_JEWEL' } }, // 12 Lamal
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 0, school: 0, barrack: 0, hosp: 0, pyramid: 1, hweap: 0, weap: 0, slaveWork: 1, cc: 4, super: 0, room: 'PYRAMIDA1_ROOM_FOR_PEOPLE', castes: [24, 42, 25], cost: { 2: 'PYRAMIDA1_WOOD', 3: 'PYRAMIDA1_STONE', 6: 'PYRAMIDA1_JEWEL' } }, // 13 PyramidA1
  { resource: 5, mine: 1, farm: 0, hut: 0, animal: 0, processor: 0, store: 0, school: 0, barrack: 0, hosp: 0, pyramid: 0, hweap: 0, weap: 0, slaveWork: 0, cc: 5, super: 0, room: 'JADEMINE_ROOM_FOR_PEOPLE', castes: [20, 42, 25], cost: {} }, // 14 JadeMine
  { resource: 4, mine: 1, farm: 0, hut: 0, animal: 0, processor: 0, store: 0, school: 0, barrack: 0, hosp: 0, pyramid: 0, hweap: 0, weap: 0, slaveWork: 0, cc: 5, super: 0, room: 'GOLDMINE_ROOM_FOR_PEOPLE', castes: [20, 42, 25], cost: {} }, // 15 GoldMine
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 0, school: 0, barrack: 0, hosp: 1, pyramid: 0, hweap: 0, weap: 0, slaveWork: 0, cc: 5, super: 0, room: 'HOSPITAL2_ROOM_FOR_PEOPLE', castes: null, cost: { 2: 'HOSPITAL2_WOOD', 3: 'HOSPITAL2_STONE' } }, // 16 Hosp2
  { resource: 2, mine: 0, farm: 0, hut: 1, animal: 0, processor: 0, store: 0, school: 0, barrack: 0, hosp: 0, pyramid: 0, hweap: 0, weap: 0, slaveWork: 0, cc: 5, super: 0, room: 'HUT_ROOM_FOR_PEOPLE', castes: [19, 42, 25], cost: { 2: 'HUT_WOOD' } }, // 17 Hut
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 1, school: 0, barrack: 0, hosp: 0, pyramid: 0, hweap: 0, weap: 0, slaveWork: 0, cc: 5, super: 0, room: 'MSTORE_ROOM_FOR_PEOPLE', castes: null, cost: { 2: 'MSTORE_WOOD' } }, // 18 Mstore
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 0, school: 1, barrack: 0, hosp: 0, pyramid: 0, hweap: 0, weap: 0, slaveWork: 1, cc: 5, super: 0, room: 'SCHOOLA1_ROOM_FOR_PEOPLE', castes: [14, 42, 25], cost: { 2: 'SCHOOLA1_WOOD', 3: 'SCHOOLA1_STONE' } }, // 19 School1
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 0, school: 0, barrack: 1, hosp: 0, pyramid: 0, hweap: 0, weap: 0, slaveWork: 1, cc: 5, super: 0, room: 'BARRACKA2_ROOM_FOR_PEOPLE', castes: [26, 42, 25], cost: { 2: 'BARRACKB2_WOOD', 3: 'BARRACKB2_STONE' } }, // 20 Barrackb2
  { resource: 0, mine: 0, farm: 1, hut: 0, animal: 0, processor: 0, store: 0, school: 0, barrack: 0, hosp: 0, pyramid: 0, hweap: 0, weap: 0, slaveWork: 0, cc: 5, super: 0, room: 'FARM2_ROOM_FOR_PEOPLE', castes: [15, 42, 25], cost: { 2: 'FARM2_WOOD' } }, // 21 Farm2
  { resource: 0, mine: 0, farm: 1, hut: 0, animal: 0, processor: 0, store: 0, school: 0, barrack: 0, hosp: 0, pyramid: 0, hweap: 0, weap: 0, slaveWork: 0, cc: 5, super: 0, room: 'FARM3_ROOM_FOR_PEOPLE', castes: [15, 42, 25], cost: { 2: 'FARM3_WOOD' } }, // 22 Farm3
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 0, school: 1, barrack: 0, hosp: 0, pyramid: 0, hweap: 0, weap: 0, slaveWork: 1, cc: 5, super: 0, room: 'SCHOOLA2_ROOM_FOR_PEOPLE', castes: [42, 42, 25], cost: { 2: 'SCHOOLA2_WOOD', 3: 'SCHOOLA2_STONE' } }, // 23 School2
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 0, school: 1, barrack: 0, hosp: 0, pyramid: 0, hweap: 0, weap: 0, slaveWork: 1, cc: 5, super: 0, room: 'SCHOOLA3_ROOM_FOR_PEOPLE', castes: [19, 42, 25], cost: { 2: 'SCHOOLA3_WOOD', 3: 'SCHOOLA3_STONE', 6: 'SCHOOLA3_JEWEL' } }, // 24 School3
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 0, school: 1, barrack: 0, hosp: 0, pyramid: 0, hweap: 0, weap: 0, slaveWork: 1, cc: 5, super: 0, room: 'SCHOOLB1_ROOM_FOR_PEOPLE', castes: [42, 42, 25], cost: { 2: 'SCHOOLB1_WOOD', 3: 'SCHOOLB1_STONE' } }, // 25 Schoolb1
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 0, school: 1, barrack: 0, hosp: 0, pyramid: 0, hweap: 0, weap: 0, slaveWork: 1, cc: 5, super: 0, room: 'SCHOOLB2_ROOM_FOR_PEOPLE', castes: [42, 42, 25], cost: { 2: 'SCHOOLB2_WOOD', 3: 'SCHOOLB2_STONE' } }, // 26 Schoolb2
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 0, school: 1, barrack: 0, hosp: 0, pyramid: 0, hweap: 0, weap: 0, slaveWork: 1, cc: 5, super: 0, room: 'SCHOOLB3_ROOM_FOR_PEOPLE', castes: [42, 42, 25], cost: { 2: 'SCHOOLB3_WOOD', 3: 'SCHOOLB3_STONE', 6: 'SCHOOLB3_JEWEL' } }, // 27 Schoolb3
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 0, school: 0, barrack: 1, hosp: 0, pyramid: 0, hweap: 0, weap: 0, slaveWork: 1, cc: 5, super: 0, room: 'BARRACKA1_ROOM_FOR_PEOPLE', castes: [26, 42, 25], cost: { 2: 'BARRACKB1_WOOD', 3: 'BARRACKB1_STONE' } }, // 28 Barrackb1
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 0, school: 0, barrack: 1, hosp: 0, pyramid: 0, hweap: 0, weap: 0, slaveWork: 1, cc: 5, super: 0, room: 'BARRACKA3_ROOM_FOR_PEOPLE', castes: [26, 42, 25], cost: { 2: 'BARRACKB3_WOOD', 3: 'BARRACKB3_STONE', 6: 'BARRACKB3_JEWEL' } }, // 29 Barrackb3
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 0, school: 0, barrack: 1, hosp: 0, pyramid: 0, hweap: 0, weap: 0, slaveWork: 1, cc: 5, super: 0, room: 'BARRACKA3_ROOM_FOR_PEOPLE', castes: [26, 42, 25], cost: { 2: 'BARRACKA3_WOOD', 3: 'BARRACKA3_STONE', 6: 'BARRACKA3_JEWEL' } }, // 30 Barracka1
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 0, school: 0, barrack: 1, hosp: 0, pyramid: 0, hweap: 0, weap: 0, slaveWork: 1, cc: 5, super: 0, room: 'BARRACKA2_ROOM_FOR_PEOPLE', castes: [26, 42, 25], cost: { 2: 'BARRACKA2_WOOD', 3: 'BARRACKA2_STONE' } }, // 31 Barracka2
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 1, school: 0, barrack: 0, hosp: 0, pyramid: 0, hweap: 0, weap: 0, slaveWork: 0, cc: 5, super: 0, room: 'STORE2_ROOM_FOR_PEOPLE', castes: null, cost: { 2: 'STORE2_WOOD', 3: 'STORE2_STONE' } }, // 32 Store2
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 1, school: 0, barrack: 0, hosp: 0, pyramid: 0, hweap: 0, weap: 0, slaveWork: 0, cc: 5, super: 0, room: 'STORE3_ROOM_FOR_PEOPLE', castes: null, cost: { 2: 'STORE3_WOOD', 3: 'STORE3_STONE', 6: 'STORE3_JEWEL' } }, // 33 Store3
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 0, school: 0, barrack: 0, hosp: 0, pyramid: 1, hweap: 0, weap: 0, slaveWork: 1, cc: 4, super: 0, room: 'PYRAMIDA2_ROOM_FOR_PEOPLE', castes: [24, 42, 25], cost: { 2: 'PYRAMIDA2_WOOD', 3: 'PYRAMIDA2_STONE', 6: 'PYRAMIDA2_JEWEL' } }, // 34 Pyrama2
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 0, school: 0, barrack: 0, hosp: 0, pyramid: 1, hweap: 0, weap: 0, slaveWork: 1, cc: 3, super: 0, room: 'PYRAMIDB1_ROOM_FOR_PEOPLE', castes: [23, 42, 25], cost: { 2: 'PYRAMIDB1_WOOD', 3: 'PYRAMIDB1_STONE', 6: 'PYRAMIDB1_JEWEL' } }, // 35 Pyramb1
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 0, school: 0, barrack: 0, hosp: 0, pyramid: 1, hweap: 0, weap: 0, slaveWork: 1, cc: 3, super: 0, room: 'PYRAMIDB2_ROOM_FOR_PEOPLE', castes: [23, 42, 25], cost: { 2: 'PYRAMIDB2_WOOD', 3: 'PYRAMIDB2_STONE', 6: 'PYRAMIDB2_JEWEL' } }, // 36 Pyramb2
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 0, school: 0, barrack: 0, hosp: 1, pyramid: 0, hweap: 0, weap: 0, slaveWork: 0, cc: 5, super: 0, room: 'HOSPITAL3_ROOM_FOR_PEOPLE', castes: null, cost: { 2: 'HOSPITAL3_WOOD', 3: 'HOSPITAL3_STONE', 6: 'HOSPITAL3_JEWEL' } }, // 37 Hosp3
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 0, school: 0, barrack: 0, hosp: 0, pyramid: 0, hweap: 0, weap: 0, slaveWork: 1, cc: 5, super: 0, room: 'PALACE_ROOM_FOR_PEOPLE', castes: [32, 42, 25], cost: { 2: 'PALACE_WOOD', 3: 'PALACE_STONE', 6: 'PALACE_JEWEL' } }, // 38 Bossbld
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 0, school: 0, barrack: 0, hosp: 0, pyramid: 1, hweap: 0, weap: 0, slaveWork: 1, cc: 0, super: 0, room: 'PYRAMIDC2_ROOM_FOR_PEOPLE', castes: [0, 42, 25], cost: { 2: 'PYRAMIDC2_WOOD', 3: 'PYRAMIDC2_STONE', 6: 'PYRAMIDC2_JEWEL' } }, // 39 Pyramc2
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 0, school: 0, barrack: 0, hosp: 0, pyramid: 1, hweap: 0, weap: 0, slaveWork: 1, cc: 0, super: 0, room: 'PYRAMIDC1_ROOM_FOR_PEOPLE', castes: [0, 42, 25], cost: { 2: 'PYRAMIDC1_WOOD', 3: 'PYRAMIDC1_STONE', 6: 'PYRAMIDC1_JEWEL' } }, // 40 Pyramc1
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 0, school: 0, barrack: 0, hosp: 0, pyramid: 1, hweap: 0, weap: 0, slaveWork: 1, cc: 1, super: 0, room: 'PYRAMIDD2_ROOM_FOR_PEOPLE', castes: [21, 42, 25], cost: { 2: 'PYRAMIDD2_WOOD', 3: 'PYRAMIDD2_STONE', 6: 'PYRAMIDD2_JEWEL' } }, // 41 Pyramd2
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 0, school: 0, barrack: 0, hosp: 0, pyramid: 1, hweap: 0, weap: 0, slaveWork: 1, cc: 1, super: 0, room: 'PYRAMIDD1_ROOM_FOR_PEOPLE', castes: [21, 42, 25], cost: { 2: 'PYRAMIDD1_WOOD', 3: 'PYRAMIDD1_STONE', 6: 'PYRAMIDD1_JEWEL' } }, // 42 Pyramd1
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 0, school: 0, barrack: 0, hosp: 0, pyramid: 1, hweap: 0, weap: 0, slaveWork: 1, cc: 2, super: 0, room: 'PYRAMIDE1_ROOM_FOR_PEOPLE', castes: [22, 42, 25], cost: { 2: 'PYRAMIDE1_WOOD', 3: 'PYRAMIDE1_STONE', 6: 'PYRAMIDE1_JEWEL' } }, // 43 Pyrame1
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 0, school: 0, barrack: 0, hosp: 0, pyramid: 1, hweap: 0, weap: 0, slaveWork: 1, cc: 2, super: 0, room: 'PYRAMIDE2_ROOM_FOR_PEOPLE', castes: [22, 42, 25], cost: { 2: 'PYRAMIDE2_WOOD', 3: 'PYRAMIDE2_STONE', 6: 'PYRAMIDE2_JEWEL' } }, // 44 Pyrame2
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 0, school: 0, barrack: 0, hosp: 0, pyramid: 0, hweap: 0, weap: 0, slaveWork: 0, cc: 5, super: 1, room: 'MONSTA_ROOM_FOR_PEOPLE', castes: null, cost: {} }, // 45 Monsta
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 0, school: 0, barrack: 0, hosp: 0, pyramid: 0, hweap: 0, weap: 0, slaveWork: 0, cc: 5, super: 1, room: 'SCROLLHOUSE_ROOM_FOR_PEOPLE', castes: null, cost: {} }, // 46 Scroll
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 0, school: 0, barrack: 0, hosp: 0, pyramid: 0, hweap: 0, weap: 0, slaveWork: 0, cc: 5, super: 1, room: 'MHUT1_ROOM_FOR_PEOPLE', castes: null, cost: {} }, // 47 Mhut1
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 0, school: 0, barrack: 0, hosp: 0, pyramid: 0, hweap: 0, weap: 0, slaveWork: 0, cc: 5, super: 1, room: 'MHUT2_ROOM_FOR_PEOPLE', castes: null, cost: {} }, // 48 Mhut2
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 0, school: 0, barrack: 0, hosp: 0, pyramid: 0, hweap: 0, weap: 0, slaveWork: 0, cc: 5, super: 1, room: 'MHUT3_ROOM_FOR_PEOPLE', castes: null, cost: {} }, // 49 Mhut3
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 0, school: 0, barrack: 0, hosp: 0, pyramid: 0, hweap: 0, weap: 0, slaveWork: 0, cc: 5, super: 1, room: 'MHUT4_ROOM_FOR_PEOPLE', castes: null, cost: {} }, // 50 Mhut4
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 0, school: 0, barrack: 0, hosp: 0, pyramid: 0, hweap: 0, weap: 0, slaveWork: 0, cc: 5, super: 1, room: 'VAMPIREHOUSE_ROOM_FOR_PEOPLE', castes: null, cost: {} }, // 51 Vampire
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 0, school: 0, barrack: 0, hosp: 0, pyramid: 0, hweap: 0, weap: 0, slaveWork: 0, cc: 5, super: 0, room: null, castes: null, cost: {} }, // 52 Tent
  null, // 53 RoadStone_S
  null, // 54 RoadStone_W
  null, // 55 RoadStone_E
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 0, school: 0, barrack: 0, hosp: 0, pyramid: 0, hweap: 0, weap: 0, slaveWork: 0, cc: 5, super: 1, room: 'ORACLE_ROOM_FOR_PEOPLE', castes: null, cost: {} }, // 56 Oracle
  { resource: 7, mine: 0, farm: 0, hut: 0, animal: 0, processor: 0, store: 0, school: 0, barrack: 0, hosp: 0, pyramid: 0, hweap: 0, weap: 0, slaveWork: 0, cc: 5, super: 1, room: 'RINGBLD_ROOM_FOR_PEOPLE', castes: null, cost: {} }, // 57 Ring
];

/** Место человека в списке людей Province Info по касте (FUN_0807f4a0; [обычный, верховный] — жрецы; 0x2a — нет). */
export const INFO_MAN_SLOT: readonly (number | readonly number[])[] = [[27, 26], 12, 15, 31, 32, 42, 13, 10, 4, 42, 14, 42, 42, 42, 5, 1, 42, 42, 42, 2, 3, [21, 20], [25, 24], [19, 18], [23, 22], 0, 11, 42, 6, 16, 7, 9, 8, 28, 29, 30, 42, 42, 42, 42, 17, 42];
/** Кадр data/teamh/highpriests.spn верховного жреца по касте (FUN_0807b7e0: local_134c[0, 0x15…0x18] = 0, 1…4). */
export const INFO_HIGHPRIEST_FRAME: Readonly<Record<number, number>> = { 0: 0, 0x15: 1, 0x16: 2, 0x17: 3, 0x18: 4 };
/** Каста — лидер отряда (IS_LEADER_CASTE, .data 0x84c7740, 42 байта; SelectedMen_CanFormSquad 0x81c4930, FUN_081c4bb0). */
export const LEADER_CASTE: readonly number[] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 1, 1, 1, 1, 1, 0, 1, 0, 0];
/** Кого может вести каста (FUN_08099190 CanLead: строка каст дескриптора PTR_DAT_084c9ee0[каста] + 0x14 до «*»); null — нет строки. */
export const LEADS: readonly (readonly number[] | null)[] = [[], [], [], [], [], null, [], [], [], null, [6, 1, 26, 0, 21, 22, 23, 24, 31], null, null, [17, 18, 27], [], [], [], [], [], [], [], [], [], [], [], [], [], [], [], [2], [28], [], [], [6, 1, 26, 0, 21, 22, 23, 24, 31], [6, 1, 26, 0, 21, 22, 23, 24, 31], [6, 1, 26, 0, 21, 22, 23, 24, 31], [17, 27], [18, 27], [], [], [], []];
/** Имя обучаемой касты для «Next …» (FUN_080e3ab0: +0x364 + каста·4 = текст). */
export const SCHOOL_CASTE_TEXT: readonly (string | null)[] = ['BLDTEXT_sun_priest', 'BLDTEXT_gspearmen', 'BLDTEXT_gjaguar', null, null, null, 'BLDTEXT_garcher', null, 'BLDTEXT_gbuilder', null, null, null, null, null, 'BLDTEXT_gcraftsman', 'BLDTEXT_gfarmer', null, null, null, 'BLDTEXT_glogger', 'BLDTEXT_gminer', 'BLDTEXT_moon_priest', 'BLDTEXT_star_priest', 'BLDTEXT_nature_priest', 'BLDTEXT_soul_priest', null, 'BLDTEXT_gswordsman', null, 'BLDTEXT_glama', 'BLDTEXT_jaguar_master', 'BLDTEXT_lama_driver', 'BLDTEXT_gspy', 'BLDTEXT_gtrader', null, null, null, null, null, null, null, null, null];
