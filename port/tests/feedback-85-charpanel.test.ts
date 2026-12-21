// Этап 85, замечание 56: состав окна Character Info по состоянию человека (view/panels/province/charpanel.ts) — без файлов игры.
// Источник — stages/85-char-info/out/research.md §2 (📖 cVOCharPanel 0x80c9a80, FUN_080cad50, cHero vslot1/vslot49,
// cMan_JudasPriest::vslot49 0x823e000) и таблица out/charpanel-table.json (генератор — src/gen_charpanel_ts.py).
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CASTES, type Man } from '../src/core/index.ts';
import { CHAR_CLASSES, CHAR_HERO0 } from '../src/view/panels/province/charpanel.gen.ts';
import { charPanelColumns, charPanelData, charDescBig, CHARPANEL_CLOSE, CHARINFO_BUTTON, CHARINFO_HOTKEY, CHARINFO_UI, itemLarge,
  MAN_CLASSES, manElements, type ButtonElement } from '../src/view/panels/index.ts';
import { windowsFired, windowsOpen, windowStack } from '../src/app/panels/windows.ts';
import { defaultParams } from '../src/core/index.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const c = (n: string) => CASTES.indexOf(n);
const man = (caste: number, o: Partial<Man> = {}): Man => ({ caste, index: 7, tribe: 0, xp: 120, cur: [150, 13050, 10, 25], max: [160, 13099, 12, 30], items: [], ...o }) as Man;
const STR: Record<string, string> = { BLDTEXT_Hit_Points_Food_: '%s\nHit Points \n%s\n%s\n%s', BLDTEXT_Experience_: 'Experience', BLDTEXT_Stamina_: 'Stamina', BLDTEXT_Attack_: 'Attack', BLDTEXT_Defense_: 'Defense' };
const str = (k: string) => STR[k] ?? k;

describe('окно Character Info: состав по состоянию', () => {
  it('боец (командир): пять строк — опыт, HP, ST/100 (целочисленно), ATT, DEF; максимумы «/N», у опыта нет', () => {
    const d = charPanelData(man(c('Comm1'), { heroId: 26 })); // число: Comm1 troopCaste (heroId загрузчика) — не герой
    expect(d).toMatchObject({ name: 'manname_commander', desc: 'mandesc_commander', big: 'data/panel/charpanel/emberek/szazad1.raw', soldier: true });
    expect(d.values).toEqual([120, 150, 130, 10, 25]); // число: 13050 / 100 = 130
    expect(d.maxes).toEqual([null, 160, 130, 12, 30]); // число: 13099 / 100 = 130
    expect(charPanelColumns(d, str)).toEqual({ labels: 'Experience\nHit Points \nStamina\nAttack\nDefense', values: '120\n150\n130\n10\n25', maxes: '\n/160\n/130\n/12\n/30' });
  });
  it('не боец (раб, лама): только Hit Points второй строкой (✅ C1, C5)', () => {
    for (const k of ['Slave', 'Lama', 'Farmer']) {
      const d = charPanelData(man(c(k)));
      expect(d.soldier, k).toBe(false);
      expect(charPanelColumns(d, str), k).toEqual({ labels: '\nHit Points \n\n\n', values: '\n150\n\n\n', maxes: '\n/160\n\n\n' });
    }
    expect(charPanelData(man(c('Slave'))).big).toBe('data/panel/charpanel/emberek/slave.raw');
  });
  it('жрец: обычный — pap, верховный (vtable +0x8c — isHighPriest) — fopap; описание по сфере', () => {
    expect(charDescBig(man(c('JudasPriest'), { isHighPriest: 0 }))).toEqual({ desc: 'mandesc_sunpriest', big: 'data/panel/charpanel/emberek/pap4.raw' });
    expect(charDescBig(man(c('JudasPriest'), { isHighPriest: 1 }))).toEqual({ desc: 'mandesc_sunpriest', big: 'data/panel/charpanel/emberek/fopap4.raw' });
    expect(charDescBig(man(c('JudasPriest3'), { isHighPriest: 1 })).big).toBe('data/panel/charpanel/emberek/fopap3.raw');
    expect(charDescBig(man(c('JudasPriest5'))).big).toBe('data/panel/charpanel/emberek/polg.raw');
  });
  it('герой: по heroId — hero<N>, mandesc_hero<N>, имя manname_hero<N>; без heroId — по касте 0x21/0x22/0x23', () => {
    const h = charPanelData(man(c('Swordsman_Hero'), { heroId: 7 }));
    expect(h).toMatchObject({ name: 'manname_hero7', desc: 'mandesc_hero7', big: 'data/panel/charpanel/emberek/hero/hero7.raw', soldier: true });
    expect(charDescBig(man(0x21, { heroId: 0 }))).toEqual({ desc: 'mandesc_hero_swordsman', big: 'data/panel/charpanel/emberek/hero/hero10.raw' }); // число: каста 0x21
    expect(charDescBig(man(0x22, { heroId: 0 }))).toEqual({ desc: 'mandesc_hero_spearman', big: 'data/panel/charpanel/emberek/hero/hero5.raw' }); // число: каста 0x22
    expect(charDescBig(man(0x23))).toEqual({ desc: 'mandesc_hero_archer', big: 'data/panel/charpanel/emberek/hero/hero12.raw' }); // число: каста 0x23
    expect(Object.keys(CHAR_HERO0).map(Number)).toEqual([0x21, 0x22, 0x23]); // число: касты героев
  });
  it('слоты: пусто — mi_default Alfa; предмет надет — large копией, не надет — Alfa (✅ A06, H2, K02)', () => {
    expect(charPanelData(man(c('Swordsman'))).slots).toEqual([{ img: 'data/mitem/mi_default.raw', mode: 'alfa', item: null }, { img: 'data/mitem/mi_default.raw', mode: 'alfa', item: null }]);
    const k = charPanelData(man(0x21, { heroId: 7, items: [{ type: 5, flag: 1, handle: 0 }, { type: 9, flag: 0, handle: 0 }] })); // число: предметы 5 и 9
    expect(k.slots).toEqual([{ img: 'data/mitem/large/maso.raw', mode: 'copy', item: 5 }, { img: 'data/mitem/large/shii.raw', mode: 'alfa', item: 9 }]);
    const h = charPanelData(man(0x21, { heroId: 7, items: [{ type: 27, flag: 0, handle: 0 }] })); // число: копьё 27
    expect(h.slots.map(s => [s.img, s.mode])).toEqual([['data/mitem/large/spel.raw', 'alfa'], ['data/mitem/mi_default.raw', 'alfa']]);
    expect(itemLarge(0)).toBe('data/mitem/mi_default.raw');
  });
  it('таблица по касте сходится с исходной (charpanel-table.json) и с «бойцом» вида панели (MAN_CLASSES.soldier)', () => {
    const rows = JSON.parse(readFileSync(resolve(root, 'stages/85-char-info/out/charpanel-table.json'), 'utf8')) as { caste: number; desc?: { values: string[] }; soldier?: { returns: string[] } }[];
    for (const r of rows) {
      const t = CHAR_CLASSES[r.caste];
      if (!r.desc || CHAR_HERO0[r.caste]) { expect(t, `${r.caste}`).toBeNull(); continue; }
      expect(t?.desc, `${r.caste}`).toBe(r.desc.values[0]);
      expect(t?.soldier, `${r.caste}`).toBe(r.soldier!.returns[0] === '1');
      expect(!!MAN_CLASSES[r.caste]?.soldier, `${r.caste} MAN_CLASSES`).toBe(t!.soldier);
    }
  });
});

describe('окно Character Info: ввод (оболочка)', () => {
  it('портрет панели одного — кнопка без отрисовки, клавиша c (0xe), действие «charpanel:<номер>»; у блока наведённого — нет', () => {
    const els = manElements(man(c('Swordsman'), { index: 775 }), defaultParams()); // число: номер человека
    const b = els.find((e): e is ButtonElement => e.kind === 'button' && e.id === CHARINFO_BUTTON)!;
    expect(b).toMatchObject({ hidden: true, hotkey: CHARINFO_HOTKEY, ui: `${CHARINFO_UI}775`, x: 0xf, y: 0x89 + 0x2b }); // число: (0xf, 0x2b) от (0, 0x89)
    expect(CHARINFO_HOTKEY).toBe(0xe); // число: eKeyCode c
  });
  it('windowsFired: Close закрывает; окно в стеке и модально (открытие щелчком и c — tests/feedback-85-charpanel-app.test.ts)', () => {
    const w = { charPanel: { man: 1612 } }; // число: номер человека
    expect(windowsOpen(w)).toBe(true);
    expect(windowStack(w).map(p => p.id)).toEqual(['char-panel']);
    expect(windowsFired(w, ['bstat-ok'], null).state.charPanel).toEqual({ man: 1612 });
    expect(windowsFired(w, [CHARPANEL_CLOSE], null).state.charPanel).toBeNull();
    // итоги боя поверх окна: ввод — им, Character Info остаётся
    const both = windowsFired({ ...w, battleStat: { victory: true, cols: [] } }, [CHARPANEL_CLOSE, 'bstat-ok'], null).state;
    expect([both.battleStat, both.charPanel]).toEqual([null, { man: 1612 }]);
  });
});
