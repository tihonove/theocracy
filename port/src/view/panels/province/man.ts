// Панель одного человека cVOSelectedMan (конструктор FUN_080c7f40; vslot6 0x80c9050) — ребёнок панели людей cVOManPanel
// (+0x914) в (0, 0x89, 0xa0×0x1c2): ставится, когда выделен ровно один свой (cVOManPanel::vslot2 0x80c18a0). Всё ниже —
// относительно (0, 0x89) панели людей (📖; кадры man / side-after трёх состояний — out/scenarios.md).
//   cVOManInfo (0, 0, 0xa0×0x89; с именем — третий аргумент 1), vslot1 0x80c6980:
//     имя (vtable+0xb8 человека; MAN_CLASSES.name) PutText small_black.mft в (6, 5);
//     рамка data/panel/kker.raw (PutBitmapAMask_I) в (0, 0x15);
//     портрет cVOManPicOb (0xf, 0x2b) — Paint 0x80d6a60: фон MAN_BG[min(племя, 7)] (PutBitmap_I), поверх картинка
//       vtable+0xc8 (MAN_CLASSES.icon, AMask);
//     пять cVOManValue (0x3c, y; 200×0xf), FUN_080c6080: XP (y 0x20; только боец), HP (0x35; кроме касты 5), ST (0x44),
//       ATT (0x59), DEF (0x68) — ST/ATT/DEF только у бойца (vtable+0x10). Paint 0x80c47e0: подпись (x + 5, y)
//       small_black.mft; data/panel/ertek.raw (PutBitmap_I) в (x + 0x20, y + 4); полоса «максимум» и поверх «текущее»:
//       три строки по 1 пикс. с (x + 0x23, y + 7…9) длиной % · 0x30 / 100: цвет·LIGHT_INTENSITY, цвет, цвет·SHADOW_INTENSITY.
//       % = min(значение, предел)·100 / предел (предел — CAP_* / MAX_XP .data, balance/combat.md); у XP «максимума» нет
//       (+0x80 не пишется — 0). Текущее ниже CRITICAL_*_PERCENT от максимума — мигает (счётчик анимации DAT_085a3400 —
//       кадр недетерминирован; порт рисует фазу 0 = исходный цвет ❓).
//   cVOMotePanel (0, 0x85), конструктор 0x80c77f0: data/panel/mote.raw (AMask), кнопки promote0/promote1.raw (0x17, 6;
//     сообщение 0xd) и demote0/demote1.raw (0x67, 6; 0xe); недоступны, если vtable+0xe4 / +0xe0 = 0x2a (FUN_080c7e90).
//   cVOMagicItemPanel FUN_080d2430 (0x16, 0xcf): рамки mibor.raw появляются только с предметами (vslot2 0x80d2a20) ❓ не сделано.
//   cVOCommandPanel FUN_080c6dc0 (8, 0x172): stop0/stop1.raw (0, 0; 0x10; клавиша 0x1e) всегда; holdpos0/1 (0x28, 0; 0x11;
//     0x13) и patrol0/1 (0x50, 0; 0x12; 0x1b) — у бойца (FUN_080c74b0).
//   Доп. панели (vslot6 0x80c9050) — man-extra.ts: UNGROUP (0xd, 0xad), строй FUN_080de8d0, заклинания FUN_080d0060,
//     предметы FUN_080d2430, лама / погонщик; порядок: добавленные vslot6 — в голову списка детей (рисуются раньше
//     cVOManInfo/mote/команд), лама и погонщик — в хвост (поверх).
// Кнопки → команда-заготовка menOrder (труба команд провинции: stop 0x14, holdpos 0x16, promote 0x23, demote 0x24 —
//   cVOCommandPanel::Notify, cVOSelectedMan::Notify 0x80c8c00; patrol — режим мыши (mouseState = 1), не команда).
import type { Man, Params } from '../../../core/index.ts';
import { fill, rgb565, type Frame } from '../../frame.ts';
import { frozenView, type Element, type PanelCtx } from '../panel.ts';
import { HERO0, HERO_ICONS, HERO_NAMES, MAN_BG, MAN_BG_DOWN, MAN_CLASSES, MITEM_EMPTY } from './tables.gen.ts';
import { formationElements, itemElements, itemNameKey, lamaElements, MAN_EXTRA_FILES, spellElements, ungroupOneElements } from './man-extra.ts';

/** Место 'man.charinfoName' (имя последнего вызова FUN_080c6810 — общий буфер подсказки портрета); нет — null. */
const charinfoName = (c: PanelCtx): string | null => { const v = c.values['man.charinfoName']?.(c); return typeof v === 'string' ? v : null; };

declare module '../../../core/command.ts' {
  interface CommandMap {
    /** Приказ выделенным людям провинции (труба команд cProvince: код — первый байт сообщения после длины). Исполняет
     *  модуль боя (combat/orders.ts): stop, holdpos (этап 8), demote (этап 17), promote (этап 76, замечание 46). */
    menOrder: { tribe: number; province: number; men: number[]; order: 'stop' | 'holdpos' | 'promote' | 'demote'; code: number };
  }
}

const FONT = 'data/fonts/small_black.mft';
export const MAN_AT = { x: 0, y: 0x89 }; // число: cVOManPanel ctor — cVOSelectedMan(+0x914, {0, 0x89, 0xa0, 0x1c2})
export const KKER = 'data/panel/kker.raw', ERTEK = 'data/panel/ertek.raw', MOTE = 'data/panel/mote.raw';
const KKER_AT = { x: 0, y: 0x15 }, NAME_AT = { x: 6, y: 5 }, PIC_AT = { x: 0xf, y: 0x2b }; // число: cVOManInfo::vslot1 (6, 5), (0, 0x15); ctor cVOManPicOb (0xf, 0x2b)
const NO_CASTE = 0x2a; // число: vtable+0xe0/+0xe4 — «нельзя» ('*')
const MITEM = 5; // число: каста cMitemObj — без HP (FUN_080c6080: caste == 5)
const TRIBE_MAX = 7; // число: cVOManPicOb::Paint — племя > 6 → 7
const ST_SCALE = 100; // число: ST хранится в сотых (Man.cur[1]; подсказка — целые)
const VALUE_W = 200, VALUE_H = 0xf; // число: cVOManValue (0x3c, y, 200, 0xf) — FUN_080c6080
const VALUE_X = 0x3c, LABEL_DX = 5, ERTEK_DX = 0x20, ERTEK_DY = 4, BAR_DX = 0x23, BAR_DY = 7, BAR_LEN = 0x30; // число: cVOManValue ctor/Paint 0x80c47e0
const PCT = 100; // число: проценты (FUN_080c6080: v·100 / предел)
/** Пределы полос (.data 0x84c861d…; balance/combat.md §2): не параметры selap — константы кода. */
export const MAN_CAPS = { xp: 1000, hp: 300, st: 25000, att: 200, def: 90 }; // число: MAX_XP, CAP_HP, CAP_ST, CAP_ATT, CAP_DEF (.data, balance/combat.md)

type Rgb3 = readonly [number, number, number];
interface ValueDef { key: string; y: number; stat: 'xp' | 'hp' | 'st' | 'att' | 'def'; cur: Rgb3; max: Rgb3; crit: keyof ManParams | null }
/** Пять полос (cVOManInfo ctor 0x80c5a10…: подпись — manpanel_manvalue_*, цвета — аргументы cVOManValue). */
export const MAN_VALUES: readonly ValueDef[] = [
  { key: 'manpanel_manvalue_xp', y: 0x20, stat: 'xp', cur: [0xe7, 0xe7, 0xdb], max: [0, 0, 0], crit: null }, // число: (0x3c, 0x20), 0xdbe7e7
  { key: 'manpanel_manvalue_hp', y: 0x35, stat: 'hp', cur: [0x78, 0xdc, 0x2d], max: [0x64, 0x87, 0x1e], crit: 'CRITICAL_HP_PERCENT' }, // число: (0x3c, 0x35), 0x2ddc78 / 0x1e8764
  { key: 'manpanel_manvalue_st', y: 0x44, stat: 'st', cur: [0x78, 0xdc, 0x2d], max: [0x64, 0x87, 0x1e], crit: 'CRITICAL_STAMINA_PERCENT' }, // число: (0x3c, 0x44)
  { key: 'manpanel_manvalue_att', y: 0x59, stat: 'att', cur: [0xdc, 0xa0, 0], max: [0xa0, 0x64, 0], crit: 'CRITICAL_ATTACK_PERCENT' }, // число: (0x3c, 0x59), 0xa0dc / 0x64a0
  { key: 'manpanel_manvalue_def', y: 0x68, stat: 'def', cur: [0xdc, 0xa0, 0], max: [0xa0, 0x64, 0], crit: 'CRITICAL_DEFENSE_PERCENT' }, // число: (0x3c, 0x68)
];
const STAT_INDEX = { hp: 0, st: 1, att: 2, def: 3 } as const; // число: Man.cur / Man.max — HP, ST, ATT, DEF

const pick = <T>(v: T | readonly T[] | null, high: boolean): T | null => (v === null ? null : Array.isArray(v) ? (v as readonly T[])[high ? 1 : 0] : (v as T));

/** Что панель знает о человеке по касте (слоты vtable — MAN_CLASSES; герои, Comm1, предмет — по полям объекта). */
export function manClass(m: Man): { name: string | null; icon: string | null; soldier: boolean; leads: boolean; demote: number; promote: number } {
  const d = MAN_CLASSES[m.caste];
  if (!d) return { name: null, icon: null, soldier: false, leads: false, demote: NO_CASTE, promote: NO_CASTE };
  const high = !!m.isHighPriest;
  let name = pick(d.name, high), icon = pick(d.icon, high);
  let demote = pick(d.demote, high);
  if (d.name === null && HERO0[m.caste]) { // cHero vslot44/48: heroId 0 — по касте, иначе по heroId
    const id = m.heroId ?? 0;
    [name, icon] = id ? [HERO_NAMES[id - 1] ?? null, HERO_ICONS[id - 1] ?? null] : HERO0[m.caste];
  }
  if (d.name === null && m.caste === MITEM && !m.mitem?.item) [name, icon] = MITEM_EMPTY; // с предметом — картинка предмета ❓
  else if (d.name === null && m.caste === MITEM) name = itemNameKey(m.mitem!.item!.type); // этап 31, кусок А: cMitemObj::vslot44 0x8242a90 — текст item+0xc (MI_*)
  if (demote === null) demote = m.heroId ?? NO_CASTE; // Comm1: troopCaste (+0x27c — heroId загрузчика)
  const leads = d.leads === null ? !!m.formationLeading : !!d.leads;
  return { name, icon, soldier: !!d.soldier, leads, demote, promote: pick(d.promote, high) ?? NO_CASTE };
}

/** Проценты полосы: [текущее, максимум] (FUN_080c6080). */
export function manPercents(m: Man, stat: ValueDef['stat']): [number, number] {
  const pct = (v: number, cap: number) => Math.trunc((Math.min(v, cap) * PCT) / cap);
  if (stat === 'xp') return [pct(m.xp, MAN_CAPS.xp), 0];
  const i = STAT_INDEX[stat], cap = MAN_CAPS[stat];
  return [pct(m.cur[i] ?? 0, cap), pct(m.max[i] ?? 0, cap)];
}

/** Мигает ли полоса (cVOManValue::Paint: текущее ниже критического процента от максимума). */
export function manValueBlinks(cur: number, max: number, crit: number): boolean {
  return max === 0 ? cur < crit : Math.trunc((cur * PCT) / max) < crit;
}

const clamp255 = (v: number) => (v >= 255 ? 255 : v <= 0 ? 0 : Math.round(v)); // число: канал 0…255 (Paint)
function bar(f: Frame, x: number, y: number, len: number, c: Rgb3, light: number, shadow: number): void {
  if (len <= 0) return;
  const row = (k: number, dy: number) => fill(f, rgb565(clamp255(c[0] * k), clamp255(c[1] * k), clamp255(c[2] * k)), { x, y: y + dy, w: len, h: 1 });
  row(light, 0); row(1, 1); row(shadow, 2); // число: строки y + 7, + 8, + 9
}

export type ManParams = Pick<Params, 'LIGHT_INTENSITY' | 'SHADOW_INTENSITY' | 'CRITICAL_HP_PERCENT' | 'CRITICAL_STAMINA_PERCENT' | 'CRITICAL_ATTACK_PERCENT' | 'CRITICAL_DEFENSE_PERCENT'>;

const BTN = (n: string) => [`data/panel/${n}0.raw`, `data/panel/${n}1.raw`] as const;
const MOTE_AT = { x: MAN_AT.x, y: MAN_AT.y + 0x85 }; // число: cVOSelectedMan ctor — cVOMotePanel (0, 0x85)
/** Видимая часть mote.raw: строки 0x85…0x88 под прямоугольником cVOManInfo (0, 0, 0xa0×0x89) не видны ✅ кадры man (3 состояния;
 *  без отсечения — 608 пикс.): дети cVObject отсекаются прямоугольниками соседей поверх ❓ (механизм отсечения не разобран). */
const MOTE_CLIP = { x: MAN_AT.x, y: MAN_AT.y + 0x89, w: 0xa0, h: 0x40 }; // число: низ cVOManInfo (0x89); высота с запасом (mote.raw ниже)
const CMD_AT = { x: MAN_AT.x + 8, y: MAN_AT.y + 0x172 }; // число: cVOSelectedMan ctor — FUN_080c6dc0 (8, 0x172)
export const MAN_BUTTONS = {
  promote: { x: MOTE_AT.x + 0x17, y: MOTE_AT.y + 6, img: BTN('promote'), msg: 0xd, code: 0x23 }, // число: cVOMotePanel (0x17, 6), 0xd; труба 0x23
  demote: { x: MOTE_AT.x + 0x67, y: MOTE_AT.y + 6, img: BTN('demote'), msg: 0xe, code: 0x24 }, // число: (0x67, 6), 0xe; труба 0x24 (после подтверждения)
  stop: { x: CMD_AT.x, y: CMD_AT.y, img: BTN('stop'), msg: 0x10, hotkey: 0x1e, code: 0x14 }, // число: FUN_080c6dc0 (0, 0), 0x10, клавиша 0x1e; труба 0x14
  holdpos: { x: CMD_AT.x + 0x28, y: CMD_AT.y, img: BTN('holdpos'), msg: 0x11, hotkey: 0x13, code: 0x16 }, // число: (0x28, 0), 0x11, 0x13; труба 0x16
  patrol: { x: CMD_AT.x + 0x50, y: CMD_AT.y, img: BTN('patrol'), msg: 0x12, hotkey: 0x1b, code: 0 }, // число: (0x50, 0), 0x12, 0x1b; режим мыши
} as const;

/** Файлы панели одного (без портретов — они по касте, см. manFiles). */
export const MAN_FILES: readonly string[] = [FONT, KKER, ERTEK, MOTE, ...MAN_EXTRA_FILES, ...Object.values(MAN_BUTTONS).flatMap(b => [...b.img]),
  ...[...MAN_BG, ...MAN_BG_DOWN].filter((x): x is string => !!x)];
/** Этап 85 (замечание 56): портрет cVOManPicOb панели одного — кнопка (id 0x14, cVOManInfo::Notify 0x80c6c00 → окно Character Info
 *  cVOCharPanel); клавиша c (eKeyCode 0xe: +0x458 FUN_080c7f40 = +0xbc кнопки-портрета); нажатый — фон bg/<племя>b.raw ✅ A04. */
export const CHARINFO_BUTTON = 'man-charinfo';
export const CHARINFO_HOTKEY = 0xe; // число: eKeyCode c (FUN_080c7f40: +0x458 = 0xe)
const CHARINFO_MSG = 0x14; // число: id кнопки-портрета (push $0x14 в 0x80c5bf6; research.md §1)
export const CHARINFO_UI = 'charpanel:'; // действие оболочки: «charpanel:<номер человека>» — открыть окно
/** Портреты всех каст (для предзагрузки). */
export const MAN_ICONS: readonly string[] = [...new Set([...MAN_CLASSES.flatMap(d => (d ? [d.icon].flat() : [])), ...HERO_ICONS, ...Object.values(HERO0).map(h => h[1]), MITEM_EMPTY[1]]
  .filter((x): x is string => !!x))];

/** cVOManInfo (0, 0, 0xa0×0x89 от `base`; vslot1 0x80c6980): имя, kker, портрет, пять полос — верх панели одного (base = MAN_AT) и
 *  блок человека под курсором (этап 84, замечание 55: cVOManPanel +0x70 в (0, 0) панели людей ✅ кадры oracle55). */
export function manInfoElements(m: Man, p: ManParams, base: { x: number; y: number }, button = false): Element[] {
  const k = manClass(m);
  const at = (x: number, y: number) => ({ x: base.x + x, y: base.y + y });
  const out: Element[] = [];
  const n = at(NAME_AT.x, NAME_AT.y);
  if (k.name) { const key = k.name; out.push({ kind: 'text', ...n, font: FONT, text: c => c.res.str(key) }); }
  out.push({ kind: 'image', ...at(KKER_AT.x, KKER_AT.y), img: KKER, mode: 'key' });
  const bg = MAN_BG[Math.min(m.tribe, TRIBE_MAX)]!, bgDown = MAN_BG_DOWN[Math.min(m.tribe, TRIBE_MAX)] ?? bg;
  // этап 85: портрет панели одного — кнопка (button); блок наведённого (этап 84) — нет (клавишу ставит только FUN_080c7f40)
  const down = (c: PanelCtx) => button && c.ui.down === CHARINFO_BUTTON;
  out.push({ kind: 'image', ...at(PIC_AT.x, PIC_AT.y), img: bg, mode: 'copy', when: c => !down(c) });
  if (button) out.push({ kind: 'image', ...at(PIC_AT.x, PIC_AT.y), img: bgDown, mode: 'copy', when: down });
  // этап 24, кусок В2: портрет cVOManPicOb — manpanel_charinfo («%s - Click here…», имя vslot44); размер — фон портрета ❓
  if (k.name) { const nk = k.name; out.push({ kind: 'help', rect: c2 => { const i = c2.res.has(bg) ? c2.res.image(bg) : { width: 0, height: 0 }; const p0 = at(PIC_AT.x, PIC_AT.y); return { ...p0, w: i.width, h: i.height }; },
    text: c2 => c2.res.str('manpanel_charinfo').replace('%s', c2.res.str(charinfoName(c2) ?? nk)) }); }
  if (k.icon) out.push({ kind: 'image', ...at(PIC_AT.x, PIC_AT.y), img: k.icon, mode: 'key' });
  if (button) out.push({ kind: 'button', id: CHARINFO_BUTTON, hidden: true, ...at(PIC_AT.x, PIC_AT.y), img: bg, pressedImg: bgDown, msg: CHARINFO_MSG,
    hotkey: CHARINFO_HOTKEY, ui: `${CHARINFO_UI}${m.index}` });
  for (const v of MAN_VALUES) {
    const shown = v.stat === 'hp' ? m.caste !== MITEM : k.soldier;
    if (!shown) continue;
    const [cur, max] = manPercents(m, v.stat);
    const o = at(VALUE_X, v.y);
    // этап 24, кусок В2: cVOManValue::GetHelpText 0x80c56e0 — «подпись: значение» (+0x81) и «/максимум» (+0x85 ≥ 0; у XP не
    // пишется — −1); значения — FUN_080c6080 (XP — опыт; HP, ST, ATT, DEF — текущее и Man.max ❓ какое из полей — +0x17d / +0x181)
    // подпись +0x74 — полная (manpanel_manvalue_*_full), ST — в сотых (FUN_080c6080: /100 ❓ по памяти эталона: 13000 → 130)
    const div = v.stat === 'st' ? ST_SCALE : 1;
    const raw = v.stat === 'xp' ? [m.xp, -1] : [Math.trunc((m.cur[STAT_INDEX[v.stat]] ?? 0) / div), Math.trunc((m.max[STAT_INDEX[v.stat]] ?? 0) / div)];
    out.push({ kind: 'help', rect: { x: o.x, y: o.y, w: VALUE_W, h: VALUE_H }, text: c => `${c.res.str(`${v.key}_full`)}: ${raw[0]}${raw[1]! >= 0 ? `/${raw[1]}` : ''}` });
    out.push({ kind: 'text', x: o.x + LABEL_DX, y: o.y, font: FONT, text: c => c.res.str(v.key) });
    out.push({ kind: 'image', x: o.x + ERTEK_DX, y: o.y + ERTEK_DY, img: ERTEK, mode: 'copy' });
    out.push({ kind: 'custom', paint: (f, _c, a) => {
      const x = a.x + o.x + BAR_DX, y = a.y + o.y + BAR_DY;
      bar(f, x, y, Math.trunc((max * BAR_LEN) / PCT), v.max, p.LIGHT_INTENSITY, p.SHADOW_INTENSITY);
      bar(f, x, y, Math.trunc((cur * BAR_LEN) / PCT), v.cur, p.LIGHT_INTENSITY, p.SHADOW_INTENSITY);
    } });
  }
  return out;
}

/** Элементы панели одного человека (относительно панели людей). */
export function manElements(m0: Man, p: ManParams, c?: PanelCtx): Element[] {
  const m = frozenView(m0, c?.ui.frozenMan); // этап 85: под окном Character Info — снимок на открытии
  const k = manClass(m);
  const out: Element[] = manInfoElements(m, p, MAN_AT, true);
  // vslot6 0x80c9050: UNGROUP, строй (vtable+0x98), заклинания (сфера ≠ 5), предметы (FUN_080d3090 / vslot2 0x80d2a20)
  if (c) out.push(...ungroupOneElements(c, m));
  if (k.leads) out.push(...formationElements(m));
  out.push(...spellElements(m, c), ...itemElements(m));
  out.push(...moteAndCommands([m.index], k.promote === NO_CASTE, k.demote === NO_CASTE, k.soldier, MOTE_CLIP, 'demote'));
  out.push(...lamaElements(m)); // хвост списка детей cVOSelectedMan (+0x1c) ❓ порядок
  return out;
}

/** Повысить/понизить (cVOMotePanel) и командная панель (FUN_080c6dc0) — у одного и у группы (FUN_080cdb10: те же
 *  (0, 0x85) и (8, 0x172)). holdpos/patrol — у бойца (одного: FUN_080c74b0; у группы — всегда, как после конструктора). */
export function moteAndCommands(men: number[], promoteOff: boolean, demoteOff: boolean, soldier: boolean, clip?: { x: number; y: number; w: number; h: number },
  confirm: 'demote' | 'demote2' = 'demote2'): Element[] {
  const out: Element[] = [{ kind: 'image', x: MOTE_AT.x, y: MOTE_AT.y, img: MOTE, mode: 'key', clip }];
  const order = (o: 'stop' | 'holdpos' | 'promote' | 'demote') => (c: PanelCtx) =>
    ({ type: 'menOrder' as const, tribe: c.tribe, province: c.province, men, order: o, code: MAN_BUTTONS[o].code });
  const b = MAN_BUTTONS;
  // этап 24, кусок В2: FUN_080c7c50 (флаг — группа): +0xc0 promote — HTLE_Promotethisman / …thesemen, +0x1b0 demote — HTLE_Demotethisman / …thesemen
  const one = confirm === 'demote';
  out.push({ kind: 'button', id: 'man-promote', x: b.promote.x, y: b.promote.y, img: b.promote.img[0], pressedImg: b.promote.img[1], msg: b.promote.msg,
    disabled: () => promoteOff, command: order('promote'), help: c => c.res.str(one ? 'HTLE_Promotethisman' : 'HTLE_Promotethesemen') });
  out.push({ kind: 'button', id: 'man-demote', x: b.demote.x, y: b.demote.y, img: b.demote.img[0], pressedImg: b.demote.img[1], msg: b.demote.msg,
    disabled: () => demoteOff, help: c => c.res.str(one ? 'HTLE_Demotethisman' : 'HTLE_Demotethesemen'), ui: `confirm:${confirm}`, command: order('demote') }); // сообщение 0xe: окно cConfirmVO (BLDTEXT_DemoteConfirm — один, …2 — группа); команда — после Yes (этап 16, В1)
  out.push({ kind: 'button', id: 'man-stop', x: b.stop.x, y: b.stop.y, img: b.stop.img[0], pressedImg: b.stop.img[1], msg: b.stop.msg, hotkey: b.stop.hotkey, command: order('stop'),
    help: c => c.res.str('manpanel_cmd_stop') }); // этап 24, кусок В2: manpanel_cmd_* (✅ память эталона)
  if (soldier) {
    out.push({ kind: 'button', id: 'man-holdpos', x: b.holdpos.x, y: b.holdpos.y, img: b.holdpos.img[0], pressedImg: b.holdpos.img[1], msg: b.holdpos.msg, hotkey: b.holdpos.hotkey, command: order('holdpos'), help: c => c.res.str('manpanel_cmd_holdpos') });
    out.push({ kind: 'button', id: 'man-patrol', x: b.patrol.x, y: b.patrol.y, img: b.patrol.img[0], pressedImg: b.patrol.img[1], msg: b.patrol.msg, hotkey: b.patrol.hotkey, ui: 'man-patrol', help: c => c.res.str('manpanel_cmd_patrol') });
  }
  return out;
}

/** Полосы, которые сейчас мигают (для масок сверки и лаборатории): ключи подписи. */
export function manBlinking(m: Man, p: ManParams): string[] {
  return MAN_VALUES.filter(v => v.crit && manValueBlinks(...manPercents(m, v.stat), p[v.crit] as number)).map(v => v.key);
}
