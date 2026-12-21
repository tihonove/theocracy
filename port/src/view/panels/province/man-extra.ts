// Доп. панели одного человека cVOSelectedMan (конструктор FUN_080c7f40, vslot6 0x80c9050; всё относительно (0, 0x89)
// панели людей, как в man.ts).
//   Панель строя cVOFormationPanel FUN_080de8d0 (0, 0xff, 0xa0×0xa0) — только у ведущего строй (vtable+0x98 человека:
//     MAN_CLASSES.leads / formationLeading): vslot1 0x80df200 — фон data/panel/fker.raw (cGD +0x30 PutBitmapAMask — key)
//     в (0, 0); кнопки cVOAButton: j.raw / jb.raw (0x53, 0xf; сообщение 4), b.raw / bb.raw (0x21, 0xf; 5); переключатели
//     cVOSwitch 1…4gombk.raw / 1…4gombb.raw в (8, 0x45), (0x2d, 0x45), (0x52, 0x45), (0x77, 0x45) (сообщения 9…0xc).
//     FUN_080df830: нажат переключатель строя Man+0x1bc (0…3; загрузчик — unk1bc), остальные отпущены.
//     cVOFormationPanel::Notify 0x80df470: 4 → труба 0x31 (человек), 5 → 0x32, 9…0xc → 0x2f (человек, строй 0…3).
//   Панель заклинаний cVOSpellPanel FUN_080d0060 (0, 0x104) — только при сфере Man+0x1b8 ≠ 5: фон data/panel/vker.raw
//     (cVOBitmap, +0x74 = 1 → key); переключатели cVOSwitch сферы s: заклинание i в ([0xc, 0x3b, 0x6a][i >> 1], [10, 0x34][i & 1]),
//     картинки data/panel/<sun|moon|stars|nature|soul><i + 1>[b].raw, сообщения 0x9a + s·6 + i; SpellPanel_Build 0x80d14c0:
//     заклинания 0…3 всегда, 4…5 — только верховному жрецу (vtable+0x8c — isHighPriest); нажато — Man.spellNo (+0x1b4,
//     Process 0x80d1a10: Press кнопки spellNo каждый кадр); в сохранении поля нет (cMan::cMan(stream) его не читает), у
//     нового жреца — 0 ✅ кадр priest; после загрузки — 0 ❓ (память объекта не разобрана). Полоса маны cVOSelectedShortSumLine построена, но в дерево не
//     входит (📖: нет CalcAbsCoordTree) — не рисуется. Notify 0x80d1c80: заклинание (сообщение − 0x9a) % 6 → труба 0x20.
//   Предметы cVOMagicItemPanel FUN_080d2430 (0x16, 0xcf), vslot2 0x80d2a20: при предметах — рамки data/panel/mgomb/mibor.raw
//     (copy) в (0, 0) и (0x46, 0), в них кнопка cVOMagicItemButton (3, 3): data/mitem/small/<код>[b].raw (MI_SMALL),
//     Paint 0x80d1e20 — без флага item+2 (MagicItem.flag ❓) Alfa, иначе copy; сообщения 0xeb / 0xec — бросить предмет.
//   Лама cVOLamaPanel2 0x80d3460 (каста 0x1c) и погонщик cVOLamaDriverPanel 0x80d3fc0 (0x1e) в (9, 0xdb): шесть
//     cVOGadgetNumber со значком (ctor 0x81703f0) — значок data/panel/bldstat/resicon/<ресурс>.raw (key), фон kk1.raw (key),
//     число вправо с отступом 8; у ламы — Man.cargo[k] (FUN_080d3e20), у погонщика — Σ cargo[k] подчинённых (FUN_080d4980).
//   UNGROUP одного (cVOTextedButton, ctor FUN_080c7f40) (0xd, 0xad) gug.raw / gugb.raw, подпись BLDTEXT_gUNGROUP, сообщение 8
//     (клавиша U, 0x20): не лидер в отряде (не ягуар) или лидер с подчинёнными (не MoJaguar) — vslot6 0x80c9050;
//     Notify 0x80c8c00 — труба 0x2c (выйти из отряда) по человеку / по каждому подчинённому лидера.
import type { Man, Province } from '../../../core/index.ts';
import { blit } from '../../frame.ts';
import { putText, textLength } from '../../text.ts';
import type { Element, PanelCtx } from '../panel.ts';
import { paintTextBox } from '../realm/common.ts';
import { LEADER_CASTE } from './tables.gen.ts';

declare module '../../../core/command.ts' {
  interface CommandMap {
    /** Панель строя ведущего (cVOFormationPanel::Notify 0x80df470): строй 0…3 (труба 0x2f), поворот j/b (0x31 / 0x32).
     *  Заготовка — исполняет этап 8. */
    formation: { tribe: number; province: number; man: number; formation?: number; turn?: 'j' | 'b'; code: number };
    /** Предметы (cVOMagicItemPanel::Notify 0x80d3030, 0xeb / 0xec): бросить предмет слота 0/1 (FUN_080a83b0). Этап 9. */
    dropItem: { tribe: number; province: number; man: number; slot: number };
    /** UNGROUP одного (cVOSelectedMan::Notify 0x80c8c00, сообщение 8): выйти из отряда (труба 0x2c). Этап 8. */
    leaveSquad: { tribe: number; province: number; men: number[] };
  }
}

const AT = { x: 0, y: 0x89 }; // число: cVOSelectedMan в панели людей (0, 0x89) — как MAN_AT (man.ts)
export const FORMATION_AT = { x: AT.x, y: AT.y + 0xff }; // число: FUN_080c7f40 — FUN_080de8d0(+0x498, {0, 0xff, 0xa0, 0xa0})
export const FKER = 'data/panel/fker.raw';
const P = (n: string) => `data/panel/${n}.raw`;
export const FORMATION_KEY_F9 = 0x2e; // число: eKeyCode F9 — клавиша переключателя строя 1 (FUN_080de8d0 +0x314)
/** Кнопки панели строя (FUN_080de8d0): место, картинки, сообщение, код трубы (Notify 0x80df470), горячая клавиша (+0xbc). */
export const FORMATION_BUTTONS = [
  { id: 'form-j', x: 0x53, y: 0xf, img: P('j'), pressedImg: P('jb'), msg: 4, code: 0x31, turn: 'j' as const, hotkey: 0x44 }, // число: (0x53, 0xf), сообщение 4, труба 0x31; клавиша «=» (+0x134 = 0x44, этап 69)
  { id: 'form-b', x: 0x21, y: 0xf, img: P('b'), pressedImg: P('bb'), msg: 5, code: 0x32, turn: 'b' as const, hotkey: 0x43 }, // число: (0x21, 0xf), 5, 0x32; клавиша «-» (+0x224 = 0x43, этап 69)
] as const;
export const FORMATION_SWITCHES = [8, 0x2d, 0x52, 0x77].map((x, i) => ({ // число: x переключателей (FUN_080de8d0), y 0x45
  id: `form-${i}`, x, y: 0x45, img: P(`${i + 1}gombk`), pressedImg: P(`${i + 1}gombb`), msg: 9 + i, code: 0x2f, // число: сообщения 9…0xc, труба 0x2f
  hotkey: FORMATION_KEY_F9 + i, // этап 69: F9…F12 (+0x314 / +0x404 / +0x4f4 / +0x5e4 = 0x2e…0x31, модификатор 0)
}));
export const FORMATION_FILES: readonly string[] = [FKER, ...FORMATION_BUTTONS.flatMap(b => [b.img, b.pressedImg]), ...FORMATION_SWITCHES.flatMap(b => [b.img, b.pressedImg])];

/** Панель строя ведущего (только когда vtable+0x98 = 1). */
export function formationElements(m: Man): Element[] {
  const o = FORMATION_AT;
  const out: Element[] = [{ kind: 'image', x: o.x, y: o.y, img: FKER, mode: 'key' }];
  for (const b of FORMATION_BUTTONS) {
    out.push({ kind: 'button', id: b.id, x: o.x + b.x, y: o.y + b.y, img: b.img, pressedImg: b.pressedImg, msg: b.msg, hotkey: b.hotkey,
      command: c => ({ type: 'formation', tribe: c.tribe, province: c.province, man: m.index, turn: b.turn, code: b.code }),
      help: c => c.res.str(b.turn === 'j' ? 'HTLE_TurnRight45degree' : 'HTLE_TurnLeft45degree') }); // этап 24, кусок В2: FUN_080de8d0 +0xc8 (j — вправо) / +0x1b8 (b — влево)
  }
  FORMATION_SWITCHES.forEach((s, i) => {
    const on = m.unk1bc === i; // FUN_080df830: нажат строй Man+0x1bc
    out.push({ kind: 'button', id: s.id, x: o.x + s.x, y: o.y + s.y, img: on ? s.pressedImg : s.img, pressedImg: s.pressedImg, msg: s.msg, hotkey: s.hotkey,
      command: c => ({ type: 'formation', tribe: c.tribe, province: c.province, man: m.index, formation: i, code: s.code }),
      help: c => c.res.str(`HTLE_Formation${i + 1}`) }); // этап 24, кусок В2: FUN_080de8d0 +0x2a8 / +0x398 / +0x488 / +0x578
  });
  return out;
}

// ---------------------------------------------------------------- заклинания жреца

export const SPELL_AT = { x: AT.x, y: AT.y + 0x104 }; // число: FUN_080c7f40 — FUN_080d0060(+0xab0, {0, 0x104})
export const VKER = 'data/panel/vker.raw';
const SPHERE_STEM = ['sun', 'moon', 'stars', 'nature', 'soul']; // число: картинки кнопок по сфере 0…4 (FUN_080d0060)
const NO_SPHERE = 5; // число: сфера 5 — не жрец (vslot6: Man+0x1b8 == 5 — панели нет)
const SPELL_NO = 0; // число: Man.spellNo по умолчанию (не сохраняется; ✅ кадр priest)
const SPELL_X = [0xc, 0x3b, 0x6a], SPELL_Y = [10, 0x34], SPELL_MSG = 0x9a, LOW_SPELLS = 4, SPELLS = 6; // число: FUN_080d0060 — места, сообщения 0x9a…; SpellPanel_Build: 0…3 всегда, 4…5 — верховному
export const spellImg = (sphere: number, i: number, down = false): string => `data/panel/${SPHERE_STEM[sphere]}${i + 1}${down ? 'b' : ''}.raw`;
export const SPELL_FILES: readonly string[] = [VKER, ...SPHERE_STEM.flatMap((_, s) => Array.from({ length: SPELLS }, (_, i) => [spellImg(s, i), spellImg(s, i, true)]).flat())];

export function hasSpells(m: Man): boolean { return m.sphere !== NO_SPHERE && m.sphere < SPHERE_STEM.length; }

declare module '../values.ts' {
  interface PanelValueMap {
    /** Выбранная кнопка заклинания жреца Man.spellNo (+0x1b4, 0…5; в .tsg нет) — выделенного одного; нет источника — 0. Этап 9. */
    'man.spellNo': true;
    /** Цена заклинания кнопки i панели выделенного жреца (SpellPanel_Build 0x80d14c0: таблица *_MannaCost по сфере и кнопке) —
     *  модуль магии (app/magic-values.ts); нет источника — у кнопки своей строки нет. Этап 31, кусок А. */
    'man.spellCost.0': true; 'man.spellCost.1': true; 'man.spellCost.2': true;
    'man.spellCost.3': true; 'man.spellCost.4': true; 'man.spellCost.5': true;
    /** Ключ .sdb имени (vslot44) человека, с которым последний раз вызвана FUN_080c6810 (общий буфер DAT_085a5c60 подсказки
     *  портрета): выделение одного (cVOSelectedMan::vslot6) или смена человека под курсором (cVOManPanel::vslot2) — держит
     *  приложение (app/charinfo.ts); нет источника — имя выделенного. Этап 31, кусок А. */
    'man.charinfoName': true;
  }
}

/** Нажатая кнопка панели заклинаний: место 'man.spellNo' (модуль магии / приложение), нет — SPELL_NO. */
const spellNoOf = (c: PanelCtx | undefined): number => { const v = c?.values['man.spellNo']?.(c); return typeof v === 'number' ? v : SPELL_NO; };

/** Ключи .sdb имени и описания заклинания кнопки i сферы s (таблицы DAT_085b2980 / DAT_085b2620: 0x90 на сферу, 0x18 на кнопку;
 *  записи — Locale_InitStaticTexts 0x8118910): у Природы на местах кнопок 3 и 4 — natural5 и natural4 (порядок записей). */
const SPELL_KEY_STEM = ['sun', 'moon', 'star', 'natural', 'soul']; // число: префиксы ключей english.sdb по сфере 0…4
const SPELL_KEY_NO: readonly (readonly number[])[] = [[1, 2, 3, 4, 5, 6], [1, 2, 3, 4, 5, 6], [1, 2, 3, 4, 5, 6], [1, 2, 3, 5, 4, 6], [1, 2, 3, 4, 5, 6]]; // число: номер ключа кнопки 0…5 (DAT_085b2b78 — natural5, DAT_085b2b90 — natural4)
export const spellNameKey = (sphere: number, i: number): string => `${SPELL_KEY_STEM[sphere]}${SPELL_KEY_NO[sphere]![i]}`;
export const spellDescKey = (sphere: number, i: number): string => `${spellNameKey(sphere, i)}_desc`;

/** Подсказка кнопки заклинания (SpellPanel_Build 0x80d14c0): sprintf(BLDTEXT____manna «%s - %d mana - %s», имя, цена, описание)
 *  в буфер DAT_085bb900 + i·1000 → +0x50 кнопки. Цена — место 'man.spellCost.i'; нет — null (строка родителя). */
export function spellHelp(c: PanelCtx, sphere: number, i: number): string | null {
  const cost = c.values[`man.spellCost.${i}` as 'man.spellCost.0']?.(c);
  if (typeof cost !== 'number') return null;
  return c.res.str('BLDTEXT____manna').replace('%s', c.res.str(spellNameKey(sphere, i))).replace('%d', String(cost)).replace('%s', c.res.str(spellDescKey(sphere, i)));
}

/** eKeyCode горячих клавиш кнопок заклинаний 0…5: Insert, Delete, Home, End, PgUp, PgDn (индексы KeyTableConvert — input/keys.ts). */
const SPELL_HOTKEYS: readonly number[] = [97, 98, 70, 71, 95, 96]; // число: eKeyCode (KEY_TABLE: 0xff63, 0xffff, 0xff50, 0xff57, 0xff55, 0xff56)

export function spellElements(m: Man, c?: PanelCtx): Element[] {
  if (!hasSpells(m)) return [];
  const o = SPELL_AT, s = m.sphere, sel = spellNoOf(c);
  const out: Element[] = [{ kind: 'image', x: o.x, y: o.y, img: VKER, mode: 'key' }];
  const n = m.isHighPriest ? SPELLS : LOW_SPELLS;
  for (let i = 0; i < n; i++) {
    out.push({ kind: 'button', id: `spell-${i}`, x: o.x + SPELL_X[i >> 1]!, y: o.y + SPELL_Y[i & 1]!, img: spellImg(s, i, i === sel), pressedImg: spellImg(s, i, true),
      msg: SPELL_MSG + s * SPELLS + i, command: c => ({ type: 'cast', tribe: c.tribe, province: c.province, spell: i }), // команда ядра cast (Notify 0x80d1c80: труба 0x20 — выбрать заклинание выделенным)
      hotkey: SPELL_HOTKEYS[i], // этап 30: горячие клавиши кнопок 0…5 (stages/9-magic/out/scenarios.md ✅ этап 3; c3 этапов 13 и 30 — Delete = кнопка 1)
      help: c => spellHelp(c, s, i) }); // этап 31, кусок А: SpellPanel_Build 0x80d14c0 — строка +0x50 кнопки
  }
  return out;
}

// ---------------------------------------------------------------- предметы

export const ITEMS_AT = { x: AT.x + 0x16, y: AT.y + 0xcf }; // число: FUN_080c7f40 — FUN_080d2430(+0x283c, {0x16, 0xcf, 0x78, 0x2f})
export const MIBOR = 'data/panel/mgomb/mibor.raw';
const ITEM_FRAME_X = [0, 0x46], ITEM_BTN = 3, ITEM_MSG = 0xeb; // число: FUN_080d2430 — рамки (0, 0), (0x46, 0); кнопка (3, 3); сообщения 0xeb / 0xec
/** Картинка предмета по типу 1…50 (дескриптор класса cMI_*, FUN_082004b0): data/mitem/small/<код>.raw; 0 — mi_none. */
export const MI_SMALL: readonly string[] = ['', 'masl', 'mash', 'masd', 'mase', 'maso', 'masp', 'masp', 'ship', 'shii', 'shiw', 'shif', 'shil', 'shig', 'axef', 'axen', 'axes', 'axed', 'axew', 'axeh', 'macs',
  'rind', 'rinr', 'rinf', 'rp1', 'rp2', 'roc', 'spel', 'spep', 'spem', 'spej', 'spef', 'speg', 'bowj', 'bows', 'bowa', 'swom', 'blah', 'blaa', 'svom', 'blaf', 'blan', 'blad', 'earl', 'earb', 'ears',
  'meda', 'symp', 'symm', 'poli', 'horb'];
/** Имя предмета по типу 1…50 (cMI_<класс> ctor: +0xc — запись .sdb дескриптора, FUN_082004b0; тот же порядок, что MI_SMALL);
 *  0 — MI_DEFAULT (cMI_Default). Подсказка кнопки предмета (cVOMagicItemPanel::vslot2 0x80d2a20: +0x50 = текст item+0xc). */
export const MI_KEYS: readonly string[] = ['DEFAULT', 'ML', 'MH', 'MD', 'ME', 'MDL', 'MP', 'MG', 'SPT', 'SI', 'SFW', 'SFI', 'SLS', 'SGH', 'AF', 'AN', 'AS', 'AD', 'AW', 'AHC', 'ASM',
  'RD', 'RR', 'RF', 'RP1', 'RP2', 'RPT', 'SL', 'SP', 'SM', 'SJK', 'SF', 'SG', 'BJ', 'BS', 'BA', 'SWM', 'SWHB', 'SWAB', 'SWMB', 'SWFB', 'SWNB', 'SWDB', 'ERL', 'ERB', 'ERS',
  'MEA', 'MSP', 'MSM', 'MPI', 'MBH'].map(k => `MI_${k}`);
export const itemNameKey = (type: number): string => MI_KEYS[type] ?? MI_KEYS[0]!;
export const itemImg = (type: number, down = false): string => MI_SMALL[type] ? `data/mitem/small/${MI_SMALL[type]}${down ? 'b' : ''}.raw` : `data/mitem/mi_none${down ? 'b' : ''}.raw`;

/** Кнопки предметов панели одного. `flags` — «надет» по слотам вместо состояния (этап 85: под окном Character Info кнопки не
 *  обновляются — PanelUi.itemFlags). */
export function itemElements(m: Man, flags?: readonly number[]): Element[] {
  const out: Element[] = [];
  (m.items ?? []).slice(0, 2).forEach((it, k) => { // число: два слота (Man+0xd0 / +0xd8)
    const x = ITEMS_AT.x + ITEM_FRAME_X[k]!, y = ITEMS_AT.y;
    out.push({ kind: 'image', x, y, img: MIBOR, mode: 'copy' });
    out.push({ kind: 'button', id: `item-${k}`, x: x + ITEM_BTN, y: y + ITEM_BTN, img: itemImg(it.type), pressedImg: itemImg(it.type, true), msg: ITEM_MSG + k,
      mode: (flags?.[k] ?? it.flag) ? 'copy' : 'alfa', command: c => ({ type: 'dropItem', tribe: c.tribe, province: c.province, man: m.index, slot: k }),
      help: c => c.res.str(itemNameKey(it.type)) }); // этап 31, кусок А: vslot2 0x80d2a20 — +0x50 кнопки = имя предмета (item+0xc)
  });
  return out;
}

// ---------------------------------------------------------------- лама и погонщик

export const LAMA_AT = { x: AT.x + 9, y: AT.y + 0xdb }; // число: FUN_080c7f40 — cVOLamaPanel2 / cVOLamaDriverPanel (9, 0xdb)
export const LAMA = 0x1c, DRIVER = 0x1e; // число: касты Lama, LamaDriver
const RES = (n: string) => `data/panel/bldstat/resicon/${n}.raw`;
const KK1 = 'data/panel/bldstat/newc/4all/kk1.raw';
const FONT = 'data/fonts/small_black.mft';
/** Шесть чисел (ctor 0x80d3460 / 0x80d3fc0): место, значок, ресурс груза (Man.cargo[k]). */
export const LAMA_GADGETS = [
  { x: 0, y: 0, icon: RES('food') }, { x: 0, y: 0x1e, icon: RES('meat') }, { x: 0, y: 0x3c, icon: RES('wood') }, // число: (0, 0/0x1e/0x3c)
  { x: 0x4a, y: 0, icon: RES('stone') }, { x: 0x4a, y: 0x1e, icon: RES('gold') }, { x: 0x4a, y: 0x3c, icon: RES('jade') }, // число: (0x4a, …)
] as const;
const GADGET_MARGIN = 8, GADGET_FONT_H = 10; // число: cVOGadgetNumber +0x83 = 8, +0x81 = 10
export const LAMA_FILES: readonly string[] = [KK1, FONT, ...LAMA_GADGETS.map(g => g.icon)];

/** Отряды племени: лидер → подчинённые (сохранение: ManList.groups). */
export function squads(p: Province | undefined, tribe: number): { members: Map<number, Man[]>; leaderOf: Map<number, Man> } {
  const members = new Map<number, Man[]>(), leaderOf = new Map<number, Man>();
  for (const g of p?.men[tribe]?.groups ?? []) { members.set(g.leader.index, g.members); for (const x of g.members) leaderOf.set(x.index, g.leader); }
  return { members, leaderOf };
}

/** Груз для чисел: лама — свой (FUN_080d3e20), погонщик — Σ подчинённых (FUN_080d4980: только у лидера). */
export function lamaCargo(c: PanelCtx, m: Man): number[] {
  if (m.caste !== DRIVER) return LAMA_GADGETS.map((_, k) => m.cargo[k] ?? 0);
  const sub = LEADER_CASTE[m.caste] ? squads(c.state.save.game.realm.provinces.items[c.province], m.tribe).members.get(m.index) ?? [] : [];
  return LAMA_GADGETS.map((_, k) => sub.reduce((a, x) => a + (x.cargo[k] ?? 0), 0));
}

const LAMA_HELP = ['panel_lama_corn', 'panel_lama_meat', 'panel_lama_wood', 'panel_lama_stone', 'panel_lama_gold', 'panel_lama_jade'];
export function lamaElements(m: Man): Element[] {
  if (m.caste !== LAMA && m.caste !== DRIVER) return [];
  // этап 24, кусок В2: +0x50 чисел груза — panel_lama_* (✅ память эталона a5 driver); прямоугольник — значок + фон × высота ❓
  const help: Element[] = LAMA_GADGETS.map((g, k) => ({ kind: 'help', rect: (c: PanelCtx) => {
    const bg = c.res.has(KK1) ? c.res.image(KK1) : { width: 0, height: 0 }, ic = c.res.has(g.icon) ? c.res.image(g.icon) : { width: 0, height: 0 };
    return { x: LAMA_AT.x + g.x, y: LAMA_AT.y + g.y, w: ic.width + bg.width, h: Math.max(bg.height, ic.height) };
  }, text: (c: PanelCtx) => c.res.str(LAMA_HELP[k]!) }));
  return [...help, { kind: 'custom', files: () => [...LAMA_FILES], paint: (f, c, a) => {
    const v = lamaCargo(c, m), bg = c.res.image(KK1), font = c.res.font(FONT);
    LAMA_GADGETS.forEach((g, k) => {
      const ic = c.res.image(g.icon), H = Math.max(bg.height, ic.height);
      const x = a.x + LAMA_AT.x + g.x, y = a.y + LAMA_AT.y + g.y;
      // cVOGadgetNumber со значком (ctor 0x81703f0, vslot1 0x81708b0): значок, за ним фон — оба по середине высоты H
      blit(f, ic, x, y + (H >> 1) - (ic.height >> 1), ic.pal, 'key');
      blit(f, bg, x + ic.width, y + (H >> 1) - (bg.height >> 1), bg.pal, 'key');
      const s = String(v[k]);
      putText(f, font, s, x + ic.width + bg.width - (textLength(font, s) + GADGET_MARGIN), y + (H >> 1) - (GADGET_FONT_H >> 1));
    });
  } }];
}

// ---------------------------------------------------------------- UNGROUP одного

export const UNGROUP_AT = { x: AT.x + 0xd, y: AT.y + 0xad }; // число: FUN_080c7f40 — cVOTextedButton (0xd, 0xad)
const GUG = 'data/panel/gug.raw', GUGB = 'data/panel/gugb.raw', LABEL_DY = 7, MSG_UNGROUP1 = 8, KEY_U = 0x20; // число: подпись cTextBox (0, 7, w, h − 7); сообщение 8; клавиша U (eKeyCode 0x20)
const JAGUAR = 2, MOJAGUAR = 0x1d; // число: касты Jaguar, MoJaguar (vslot6 0x80c9050)

export function canUngroupOne(c: PanelCtx, m: Man): boolean {
  const q = squads(c.state.save.game.realm.provinces.items[c.province], m.tribe);
  if (!LEADER_CASTE[m.caste]) return q.leaderOf.has(m.index) && m.caste !== JAGUAR;
  return (q.members.get(m.index)?.length ?? 0) > 0 && m.caste !== MOJAGUAR;
}

export function ungroupOneElements(c: PanelCtx, m: Man): Element[] {
  if (!canUngroupOne(c, m)) return [];
  const q = squads(c.state.save.game.realm.provinces.items[c.province], m.tribe);
  const men = LEADER_CASTE[m.caste] ? (q.members.get(m.index) ?? []).map(x => x.index) : [m.index];
  return [
    { kind: 'button', id: 'man-ungroup', x: UNGROUP_AT.x, y: UNGROUP_AT.y, img: GUG, pressedImg: GUGB, msg: MSG_UNGROUP1, hotkey: KEY_U,
      help: x => x.res.str('HTLE_GT_Ungroupper'), // этап 24, кусок В2: FUN_080c7f40 +0x3208
      command: x => ({ type: 'leaveSquad', tribe: x.tribe, province: x.province, men }) },
    { kind: 'custom', files: () => [FONT, GUG], paint: (f, x, a) => {
      const im = x.res.image(GUG);
      paintTextBox(f, x.res.font(FONT), x.res.str('BLDTEXT_gUNGROUP'), { x: a.x + UNGROUP_AT.x, y: a.y + UNGROUP_AT.y + LABEL_DY, w: im.width, h: im.height - LABEL_DY }, 0);
    } },
  ];
}

export const MAN_EXTRA_FILES: readonly string[] = [...FORMATION_FILES, ...SPELL_FILES, MIBOR, ...MI_SMALL.flatMap((_, t) => [itemImg(t), itemImg(t, true)]), ...LAMA_FILES, GUG, GUGB];
