// Создано stages/85-char-info/src/gen_charpanel_ts.py из stages/85-char-info/out/charpanel-table.json и таблиц cHero
// (vslot1 0x80b2c00, vslot49 0x80b2d80). Не править руками.
/* eslint-disable */

/** Окно Character Info по касте (индекс — каста): описание vtable +0x0c, большой портрет vtable +0xcc (жрецы — [обычный,
 *  верховный] по vtable +0x8c), «боец» vtable +0x10. null — у касты нет класса с vtable (5 MitemObj) или это герой (CHAR_HERO*). */
export const CHAR_CLASSES: readonly ({ desc: string; big: string | readonly [string, string]; soldier: boolean } | null)[] = [
  { desc: 'mandesc_sunpriest', big: ['data/panel/charpanel/emberek/pap4.raw', 'data/panel/charpanel/emberek/fopap4.raw'], soldier: true }, // 0
  { desc: 'mandesc_spearman', big: 'data/panel/charpanel/emberek/dardas.raw', soldier: true }, // 1
  { desc: 'mandesc_jaguar', big: 'data/panel/charpanel/emberek/jaguar.raw', soldier: true }, // 2
  { desc: 'mandesc_shadow', big: 'data/panel/charpanel/emberek/shadow.raw', soldier: true }, // 3
  { desc: 'mandesc_stone', big: 'data/panel/charpanel/emberek/stone.raw', soldier: true }, // 4
  null, // 5
  { desc: 'mandesc_archer', big: 'data/panel/charpanel/emberek/ijasz.raw', soldier: true }, // 6
  { desc: 'mandesc_governor', big: 'data/panel/charpanel/emberek/boss.raw', soldier: false }, // 7
  { desc: 'mandesc_builder', big: 'data/panel/charpanel/emberek/epito.raw', soldier: false }, // 8
  null, // 9
  { desc: 'mandesc_commander', big: 'data/panel/charpanel/emberek/szazad1.raw', soldier: true }, // 10
  null, // 11
  null, // 12
  { desc: 'mandesc_cortes', big: 'data/panel/charpanel/emberek/cortes.raw', soldier: true }, // 13
  { desc: 'mandesc_craftsman', big: 'data/panel/charpanel/emberek/kezmuves.raw', soldier: false }, // 14
  { desc: 'mandesc_farmer', big: 'data/panel/charpanel/emberek/farmer.raw', soldier: false }, // 15
  { desc: 'mandesc_gun', big: 'data/panel/charpanel/emberek/agyus.raw', soldier: true }, // 16
  { desc: 'mandesc_knight', big: 'data/panel/charpanel/emberek/lovas.raw', soldier: true }, // 17
  { desc: 'mandesc_musketeer', big: 'data/panel/charpanel/emberek/pusketas.raw', soldier: true }, // 18
  { desc: 'mandesc_lumberjack', big: 'data/panel/charpanel/emberek/favago.raw', soldier: false }, // 19
  { desc: 'mandesc_miner', big: 'data/panel/charpanel/emberek/banyasz.raw', soldier: false }, // 20
  { desc: 'mandesc_moonpriest', big: ['data/panel/charpanel/emberek/pap2.raw', 'data/panel/charpanel/emberek/fopap2.raw'], soldier: true }, // 21
  { desc: 'mandesc_starspriest', big: ['data/panel/charpanel/emberek/pap3.raw', 'data/panel/charpanel/emberek/fopap3.raw'], soldier: true }, // 22
  { desc: 'mandesc_naturepriest', big: ['data/panel/charpanel/emberek/pap1.raw', 'data/panel/charpanel/emberek/fopap1.raw'], soldier: true }, // 23
  { desc: 'mandesc_soulpriest', big: ['data/panel/charpanel/emberek/polg.raw', 'data/panel/charpanel/emberek/fopolg.raw'], soldier: true }, // 24
  { desc: 'mandesc_slave', big: 'data/panel/charpanel/emberek/slave.raw', soldier: false }, // 25
  { desc: 'mandesc_swordsman', big: 'data/panel/charpanel/emberek/kardos.raw', soldier: true }, // 26
  { desc: 'mandesc_chpriest', big: 'data/panel/charpanel/emberek/kerpap.raw', soldier: true }, // 27
  { desc: 'mandesc_lama', big: 'data/panel/charpanel/emberek/lama.raw', soldier: false }, // 28
  { desc: 'mandesc_mojaguar', big: 'data/panel/charpanel/emberek/szazad2.raw', soldier: true }, // 29
  { desc: 'mandesc_lamadriver', big: 'data/panel/charpanel/emberek/kpap.raw', soldier: false }, // 30
  { desc: 'mandesc_spy', big: 'data/panel/charpanel/emberek/kem.raw', soldier: true }, // 31
  { desc: 'mandesc_trader', big: 'data/panel/charpanel/emberek/kereskedo.raw', soldier: false }, // 32
  null, // 33
  null, // 34
  null, // 35
  { desc: 'mandesc_bigknight', big: 'data/panel/charpanel/emberek/lovas.raw', soldier: true }, // 36
  { desc: 'mandesc_bigmusketeer', big: 'data/panel/charpanel/emberek/muskfn.raw', soldier: true }, // 37
  { desc: 'mandesc_littlevampire', big: 'data/panel/charpanel/emberek/kem.raw', soldier: true }, // 38
  { desc: 'mandesc_vampireking', big: 'data/panel/charpanel/emberek/hero/hero9.raw', soldier: true }, // 39
  { desc: 'mandesc_dragonkiller', big: 'data/panel/charpanel/emberek/katik.raw', soldier: true }, // 40
  { desc: 'mandesc_dog', big: 'data/panel/charpanel/emberek/kem.raw', soldier: false }, // 41
];

/** Герой по heroId (1…): описание DAT_085a3fc0 + (heroId − 1)·0x18. */
export const CHAR_HERO_DESC: readonly string[] = ['mandesc_hero1', 'mandesc_hero2', 'mandesc_hero3', 'mandesc_hero4', 'mandesc_hero5', 'mandesc_hero6', 'mandesc_hero7', 'mandesc_hero8', 'mandesc_hero9', 'mandesc_hero10', 'mandesc_hero11', 'mandesc_hero12', 'mandesc_hero13', 'mandesc_hero14', 'mandesc_hero15', 'mandesc_hero16', 'mandesc_hero17', 'mandesc_hero18', 'mandesc_hero19'];
/** Герой по heroId (1…): большой портрет DAT_085a3440 + (heroId − 1)·0x4c. */
export const CHAR_HERO_BIG: readonly string[] = ['data/panel/charpanel/emberek/hero/hero1.raw', 'data/panel/charpanel/emberek/hero/hero2.raw', 'data/panel/charpanel/emberek/hero/hero3.raw', 'data/panel/charpanel/emberek/hero/hero4.raw', 'data/panel/charpanel/emberek/hero/hero5.raw', 'data/panel/charpanel/emberek/hero/hero6.raw', 'data/panel/charpanel/emberek/hero/hero7.raw', 'data/panel/charpanel/emberek/hero/hero8.raw', 'data/panel/charpanel/emberek/hero/hero9.raw', 'data/panel/charpanel/emberek/hero/hero10.raw', 'data/panel/charpanel/emberek/hero/hero11.raw', 'data/panel/charpanel/emberek/hero/hero12.raw', 'data/panel/charpanel/emberek/hero/hero13.raw', 'data/panel/charpanel/emberek/hero/hero14.raw', 'data/panel/charpanel/emberek/hero/hero15.raw', 'data/panel/charpanel/emberek/hero/hero16.raw', 'data/panel/charpanel/emberek/hero/hero17.raw', 'data/panel/charpanel/emberek/hero/hero18.raw', 'data/panel/charpanel/emberek/hero/hero19.raw'];
/** Герой без heroId — по касте: [описание, большой портрет]. */
export const CHAR_HERO0: Readonly<Record<number, readonly [string, string]>> = { 0x21: ['mandesc_hero_swordsman', 'data/panel/charpanel/emberek/hero/hero10.raw'], 0x22: ['mandesc_hero_spearman', 'data/panel/charpanel/emberek/hero/hero5.raw'], 0x23: ['mandesc_hero_archer', 'data/panel/charpanel/emberek/hero/hero12.raw'] };
