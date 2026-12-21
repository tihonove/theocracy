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
import { charPanelInput, charPanelOpen, frozenItems, windowsFired, windowsOpen, windowStack, type CharPanelUi } from '../src/app/panels/windows.ts';
import { CHARPANEL_RECT, CHARPANEL_SLOTS, CHARPANEL_SLOT_SIZE, charPanelSlotAt, frozenView, itemDescKey, type PanelCtx } from '../src/view/panels/index.ts';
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

describe('окно Character Info: слоты предметов (cVOOPBitmap::vslot2 0x80c9950 → cVOCharPanel::Notify 0x80cb0d0)', () => {
  const SLOT0 = { x: 375, y: 177 }, SLOT1 = { x: 497, y: 177 }, PARK = { x: 400, y: 590 }; // число: середины слотов и парковка — oracle85.py ITEM, PARK
  const nudge = (p: { x: number; y: number }, d = 3) => ({ x: p.x + d, y: p.y + d }); // число: второе движение — на 3 пикс. (как сеанс C)
  const hero = man(0x21, { index: 275, heroId: 7, items: [{ type: 5, flag: 1, handle: 0 }, { type: 9, flag: 1, handle: 0 }] }); // число: каста Swordsman_Hero, предметы 5 и 9
  const who = { tribe: 0, province: 25 }; // число: своя 25
  const mv = (cp: CharPanelUi, p: { x: number; y: number }, m: typeof hero | null = hero) => charPanelInput(cp, { kind: 'move', ...p }, m, who);
  const down = (cp: CharPanelUi, p: { x: number; y: number }, button = 0, m: typeof hero | null = hero) => charPanelInput(cp, { kind: 'down', ...p, button }, m, who);

  it('прямоугольники слотов (0x11a, 0x3a) и (0x194, 0x3a) от окна, 107×128; ключ описания предмета — DESC_MI_<код> (✅ K03, K05, K16)', () => {
    expect(CHARPANEL_SLOTS.map(s => [CHARPANEL_RECT.x + s.x, CHARPANEL_RECT.y + s.y])).toEqual([[322, 113], [444, 113]]); // число: экран
    expect(CHARPANEL_SLOT_SIZE).toEqual({ w: 107, h: 128 }); // число: размер картинок large
    expect([charPanelSlotAt(322, 113), charPanelSlotAt(428, 240), charPanelSlotAt(429, 177), charPanelSlotAt(444, 113), charPanelSlotAt(550, 240), charPanelSlotAt(551, 177), charPanelSlotAt(375, 241)])
      .toEqual([0, 0, null, 1, 1, null, null]); // число: углы и края слотов
    expect([itemDescKey(5), itemDescKey(9), itemDescKey(6), itemDescKey(27)]).toEqual(['DESC_MI_MDL', 'DESC_MI_SI', 'DESC_MI_MP', 'DESC_MI_SL']); // число: предметы
  });

  it('наведение — со второго движения внутри (H2, K03); уход — со второго движения снаружи (K04); с слота на слот (K05)', () => {
    let cp = charPanelOpen(null, 275, PARK); // число: Index героя
    expect(cp).toEqual({ man: 275, over: [false, false], shown: null });
    cp = mv(cp, SLOT0).cp;
    expect(cp.shown).toBeNull(); // одно движение — описание не сменилось ✅ H2
    cp = mv(cp, nudge(SLOT0)).cp;
    expect(cp.shown).toBe(0); // ✅ K03 — DESC_MI_MDL
    cp = mv(cp, PARK).cp;
    expect(cp.shown).toBe(0); // первое движение наружу лишь снимает флаг
    cp = mv(cp, nudge(PARK, -2)).cp;
    expect(cp.shown).toBeNull(); // ✅ K04
    cp = mv(mv(cp, SLOT0).cp, nudge(SLOT0)).cp;
    cp = mv(mv(cp, SLOT1).cp, nudge(SLOT1)).cp;
    expect(cp.shown).toBe(1); // с маски на щит — описание щита ✅ K05
    expect(windowStack({ charPanel: cp })[0]!.id).toBe('char-panel');
  });

  it('нажатие левой над слотом — команда itemToggle (на нажатии ✅ K07; отпускание — ничего ✅ K08); правая — ничего ✅ K11', () => {
    const cp = charPanelOpen(null, 275, SLOT0); // число: Index героя; окно открыли с курсором над слотом — флаг IsInFocus
    expect(cp.over).toEqual([true, false]);
    expect(down(cp, SLOT0).commands).toEqual([{ type: 'itemToggle', tribe: 0, province: 25, man: 275, slot: 0 }]); // число: своя 25
    expect(down(cp, SLOT1).commands).toEqual([{ type: 'itemToggle', tribe: 0, province: 25, man: 275, slot: 1 }]); // число: своя 25
    expect(down(cp, SLOT0, 2).commands).toEqual([]); // число: правая кнопка
    expect(charPanelInput(cp, { kind: 'up', ...SLOT0, button: 0 }, hero, who).commands).toEqual([]);
    expect(down(cp, PARK).commands).toEqual([]);
    expect(charPanelInput(cp, { kind: 'key', code: 0xe, qualifier: 0 }, hero, who)).toEqual({ cp, commands: [] }); // число: клавиша c
    expect(down(cp, SLOT0, 0, hero).cp.over).toEqual([true, false]); // нажатие флаг не трогает
  });

  it('пустой слот: ни описания, ни команды (Notify: слот 0 — itemCount ≥ 1, слот 1 — ≥ 2); человека нет — тоже', () => {
    const one = man(0x21, { index: 275, items: [{ type: 27, flag: 0, handle: 0 }] }); // число: каста, копьё
    let cp = charPanelOpen(null, 275, PARK); // число: Index героя
    cp = mv(mv(cp, SLOT1, one).cp, nudge(SLOT1), one).cp;
    expect(cp.shown).toBeNull();
    expect(down(cp, SLOT1, 0, one).commands).toEqual([]);
    expect(down(cp, SLOT0, 0, one).commands).toHaveLength(1);
    expect(down(cp, SLOT0, 0, null).commands).toEqual([]);
    expect(charPanelInput(cp, { kind: 'down', ...SLOT0, button: 0 }, one, null).commands).toEqual([]); // провинции нет — команды нет
  });

  it('панель одного под окном — числа и флаги на открытии (✅ K09: маска снята — полоса Def и кнопка прежние; K13: закрыто — по состоянию)', () => {
    const st = { save: { game: { realm: { provinces: { items: { 25: { men: [{ groups: [], singles: [hero] }] } } } } } } }; // число: своя 25
    const c = { state: st, province: 25 } as unknown as PanelCtx; // число: своя 25
    const cp = charPanelOpen(c, 275, PARK); // число: Index героя
    expect(cp.side).toEqual({ cur: hero.cur, max: hero.max, xp: hero.xp, flags: [1, 1] });
    const fz = frozenItems(cp);
    expect(fz).toEqual({ frozenMan: { man: 275, ...cp.side } }); // число: Index героя
    expect(frozenItems(null)).toEqual({});
    const off = { ...hero, cur: [150, 1, 2, 3], items: [{ type: 5, flag: 1, handle: 0 }, { type: 9, flag: 0, handle: 0 }] } as Man; // число: щит снят, числа другие
    const v = frozenView(off, fz.frozenMan);
    expect([v.cur, v.max, v.xp, v.items.map(i => i.flag)]).toEqual([hero.cur, hero.max, hero.xp, [1, 1]]);
    expect(frozenView(off, { ...fz.frozenMan!, man: 1 })).toBe(off); // число: чужой номер — по состоянию
    const mode = (ui: Partial<PanelCtx['ui']>) => manElements(off, defaultParams(), { ...c, ui: { selectedMen: [275], ...ui } } as unknown as PanelCtx) // число: Index героя
      .filter((e): e is ButtonElement => e.kind === 'button' && e.id.startsWith('item-')).map(e => e.mode);
    expect(mode({})).toEqual(['copy', 'alfa']);
    expect(mode(fz)).toEqual(['copy', 'copy']);
  });
});
