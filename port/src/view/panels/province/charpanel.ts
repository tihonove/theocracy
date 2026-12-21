// Окно Character Info cVOCharPanel (этап 85, замечание 56): конструктор 0x80c9a80, Process 0x80cb050, Notify 0x80cb0d0, числа —
// FUN_080cad50 (каждый кадр, событие 0x40). Разбор — stages/85-char-info/out/research.md §2 (📖 код, ✅ кадры A06, C1–C6, H2, K02).
// Окно — cVOBitmap 563×486 в (0x28, 0x37) экрана (позицию конструктор задаёт сам), фон data/panel/charpanel/alapos.raw
// PutBitmapAMask_I (индекс 0 прозрачен — в углах рамки видна карта). Дети (порядок вставки = порядок рисования), от окна:
//   +0x78 портрет (0x34, 0x3a) — большой портрет vtable +0xcc (CHAR_CLASSES / герои по heroId), PutBitmap_I;
//   +0x7c / +0x80 слоты предметов cVOOPBitmap (0x11a, 0x3a) / (0x194, 0x3a): предмет — data/mitem/large/<код>.raw, надет (item +2) —
//     PutBitmap_I, не надет — PutBitmapAlfa_I; пусто — data/mitem/mi_default.raw (Alfa);
//   +0x84 заголовок cTextBox (0xba, 0xd, 0xbb, 0x14) big_black, по центру — char_panel_title;
//   +0x88 имя (0x104, 0x140, 200, 0xf) small_black — vtable +0xb8 (manClass().name);
//   +0x8c подписи (0x118, 200, 100, 0x96) — sprintf(BLDTEXT_Hit_Points_Food_, боец ? Experience/Stamina/Attack/Defense : «»);
//   +0x90 значения (0x17c, 200, 0x32, 0x96) и +0x94 максимумы (0x1ae, 200, 0x32, 0x96) — FUN_080cad50 (ST / 100);
//   +0x98 описание (0x5a, 0x154, 0x17c, 0x96) — vtable +0x0c (mandesc_*);
//   +0x9c Close cVOAButton (0xfa, 0x1c6) gomb.raw / gombb.raw, надпись char_panel_close; клавиша Escape (+0xbc = 1); пробел — Process
//     окна (событие 8, eKeyCode 0x51) закрывает его же (порт: вторая клавиша той же кнопки).
// Наведение на слот (сообщения 1/2 cVOOPBitmap::vslot2 0x80c9950) подменяет описание текстом предмета (item +0x10 = DESC_MI_<код>) —
// `shown` окна (состояние оболочки, app/panels/windows.ts); щелчок по слоту (сообщение 3) — команда ядра itemToggle (там же).
// Файлы окна — не обязательные для Prophecy (prophecy-files.txt их не знает): чего нет — не рисуется (окно не падает).
import type { Man } from '../../../core/index.ts';
import type { Frame } from '../../frame.ts';
import type { Element, Panel, PanelCtx } from '../panel.ts';
import { BIG_BLACK, paintTextBox, SMALL_BLACK, type TextBoxAlign } from '../realm/common.ts';
import { CHAR_CLASSES, CHAR_HERO0, CHAR_HERO_BIG, CHAR_HERO_DESC } from './charpanel.gen.ts';
import { itemNameKey, MI_SMALL } from './man-extra.ts';
import { manClass } from './man.ts';

export const CHARPANEL_ID = 'char-panel';
export const CHARPANEL_CLOSE = 'charpanel-close';
export const CHARPANEL_BG = 'data/panel/charpanel/alapos.raw';
export const CHARPANEL_SLOT_EMPTY = 'data/mitem/mi_default.raw';
export const CHARPANEL_BTN = 'data/mission/objective/gomb.raw';
export const CHARPANEL_BTN_DOWN = 'data/mission/objective/gombb.raw';
/** Окно на экране (конструктор 0x80c9a80: cVOBitmap(0x28, 0x37), размер — картинка alapos.raw 563×486). */
export const CHARPANEL_RECT = { x: 0x28, y: 0x37, w: 563, h: 486 }; // число: ctor (0x28, 0x37); 563×486 — размер alapos.raw
type Box = readonly [number, number, number, number];
const PIC_AT = { x: 0x34, y: 0x3a }; // число: ctor — +0x78 cVOBitmap (0x34, 0x3a)
/** Слоты предметов (+0x7c / +0x80 cVOOPBitmap, ids 0x5b / 0x5c). */
export const CHARPANEL_SLOTS = [{ x: 0x11a, y: 0x3a }, { x: 0x194, y: 0x3a }] as const; // число: ctor — (0x11a, 0x3a), (0x194, 0x3a)
/** Размер слота (cVOOPBitmap ctor 0x80c9450: +0x30/+0x34 = размер картинки +0x20/+0x24) — картинки large/* и mi_default.raw 107×128
 *  (проверяет tests/feedback-85-charpanel-items.test.ts); по нему IsInFocus слота. */
export const CHARPANEL_SLOT_SIZE = { w: 107, h: 128 }; // число: размер картинок data/mitem/large/*.raw и mi_default.raw
const TITLE: Box = [0xba, 0xd, 0xbb, 0x14]; // число: ctor — +0x84 cTextBox
const NAME: Box = [0x104, 0x140, 200, 0xf]; // число: ctor — +0x88
const LABELS: Box = [0x118, 200, 100, 0x96]; // число: ctor — +0x8c
const VALUES: Box = [0x17c, 200, 0x32, 0x96]; // число: ctor — +0x90
const MAXES: Box = [0x1ae, 200, 0x32, 0x96]; // число: ctor — +0x94
const DESC: Box = [0x5a, 0x154, 0x17c, 0x96]; // число: ctor — +0x98
export const CHARPANEL_CLOSE_AT = { x: 0xfa, y: 0x1c6 }; // число: ctor — +0x9c cVOAButton (0xfa, 0x1c6)
const MSG_CLOSE = 99; // число: id кнопки Close (Notify: 99 → +0x4c = 1)
const KEY_ESCAPE = 1, KEY_SPACE = 0x51; // число: eKeyCode Escape (+0xbc кнопки Close), пробел (Process 0x80cb050)
const ALIGN_CENTER: TextBoxAlign = 0, ALIGN_LEFT: TextBoxAlign = -1; // число: FUN_0816d6b0 — 0 по центру, −1 влево
const ST_SCALE = 100; // число: FUN_080cad50 — ST (+0x64 / +0x74) / 100
const SLOTS = 2; // число: два слота (+0xd0 / +0xd4)
/** Строки FUN_080cad50 (форматы .rodata 📖): значения «%s\n%d\n%s\n%s\n%s», максимумы «\n/%d\n%s\n%s\n%s»; у бойца — «%d» / «/%d». */
const LABEL_KEYS = ['BLDTEXT_Experience_', 'BLDTEXT_Stamina_', 'BLDTEXT_Attack_', 'BLDTEXT_Defense_'] as const;

const pick = <T>(v: T | readonly [T, T], high: boolean): T => (Array.isArray(v) ? (v as readonly [T, T])[high ? 1 : 0] : (v as T));

/** Что окно показывает о человеке (по коду: vtable +0x0c, +0x10, +0xb8, +0xcc; FUN_080cad50; слоты +0xd0/+0xd4). */
export interface CharPanelData {
  /** Ключ .sdb имени (vtable +0xb8), описания (vtable +0x0c); null — у класса нет. */
  name: string | null;
  desc: string | null;
  /** Большой портрет (vtable +0xcc); null — нет. */
  big: string | null;
  soldier: boolean;
  /** Значения и максимумы по строкам: опыт, HP, ST/100, ATT, DEF (null — строка пустая: у не-бойца всё, кроме HP). */
  values: readonly (number | null)[];
  maxes: readonly (number | null)[];
  /** Слоты: картинка и режим (copy — надет, alfa — не надет или пусто). */
  slots: readonly { img: string; mode: 'copy' | 'alfa'; item: number | null }[];
}

/** Описание и большой портрет (vtable +0x0c, +0xcc): герой (cHero vslot1 0x80b2c00 / vslot49 0x80b2d80) — по heroId, без него —
 *  по касте; прочие — CHAR_CLASSES (жрец — верховный по vtable +0x8c = isHighPriest). */
export function charDescBig(m: Man): { desc: string | null; big: string | null } {
  const h0 = CHAR_HERO0[m.caste];
  if (h0) {
    const id = m.heroId ?? 0;
    return id ? { desc: CHAR_HERO_DESC[id - 1] ?? null, big: CHAR_HERO_BIG[id - 1] ?? null } : { desc: h0[0], big: h0[1] };
  }
  const d = CHAR_CLASSES[m.caste];
  return d ? { desc: d.desc, big: pick(d.big, !!m.isHighPriest) } : { desc: null, big: null };
}

/** Картинка предмета большая: data/mitem/large/<код>.raw (код — тот же, что у small, дескриптор класса FUN_082004b0). */
export const itemLarge = (type: number): string => (MI_SMALL[type] ? `data/mitem/large/${MI_SMALL[type]}.raw` : CHARPANEL_SLOT_EMPTY);

export function charPanelData(m: Man): CharPanelData {
  const k = manClass(m), { desc, big } = charDescBig(m), s = k.soldier;
  const values = [s ? m.xp : null, m.cur[0] ?? 0, s ? Math.trunc((m.cur[1] ?? 0) / ST_SCALE) : null, s ? m.cur[2] ?? 0 : null, s ? m.cur[3] ?? 0 : null];
  const maxes = [null, m.max[0] ?? 0, s ? Math.trunc((m.max[1] ?? 0) / ST_SCALE) : null, s ? m.max[2] ?? 0 : null, s ? m.max[3] ?? 0 : null];
  const slots = Array.from({ length: SLOTS }, (_, i) => {
    const it = (m.items ?? [])[i];
    return it ? { img: itemLarge(it.type), mode: it.flag ? 'copy' as const : 'alfa' as const, item: it.type } : { img: CHARPANEL_SLOT_EMPTY, mode: 'alfa' as const, item: null };
  });
  return { name: k.name, desc, big, soldier: s, values, maxes, slots };
}

/** Три столбца чисел (строки по «\n», как sprintf оригинала). */
export function charPanelColumns(d: CharPanelData, str: (key: string) => string): { labels: string; values: string; maxes: string } {
  const lab = d.soldier ? LABEL_KEYS.map(str) : ['', '', '', ''];
  const labels = str('BLDTEXT_Hit_Points_Food_').replace(/%s/g, () => lab.shift() ?? '');
  const v = d.values.map(x => (x === null ? '' : String(x)));
  const mx = d.maxes.map(x => (x === null ? '' : `/${x}`));
  return { labels, values: v.join('\n'), maxes: mx.join('\n') };
}

/** Человек окна в открытой провинции (null — нет: погиб и убран, ушёл). */
export function charPanelMan(c: PanelCtx, man: number): Man | null {
  const p = c.state?.save?.game.realm.provinces.items[c.province];
  if (!p) return null;
  for (const l of p.men) {
    if (!l) continue;
    for (const g of l.groups) { if (g.leader.index === man) return g.leader; const x = g.members.find(m => m.index === man); if (x) return x; }
    const x = l.singles.find(m => m.index === man);
    if (x) return x;
  }
  return null;
}

const box = (b: Box) => ({ x: CHARPANEL_RECT.x + b[0], y: CHARPANEL_RECT.y + b[1], w: b[2], h: b[3] });
function textBox(f: Frame, c: PanelCtx, font: string, s: string, b: Box, align: TextBoxAlign): void {
  if (c.res.has(font)) paintTextBox(f, c.res.font(font), s, box(b), align);
}

/** Текст предмета для описания окна (item +0x10 — запись .sdb дескриптора класса: DESC_MI_<код>) ✅ K03, K05, K16. */
export const itemDescKey = (type: number): string => `DESC_${itemNameKey(type)}`;

/** Слот окна под точкой кадра 800×600 (IsInFocus cVOOPBitmap: прямоугольник слота) или null. */
export function charPanelSlotAt(x: number, y: number): number | null {
  const i = CHARPANEL_SLOTS.findIndex(s => {
    const sx = CHARPANEL_RECT.x + s.x, sy = CHARPANEL_RECT.y + s.y;
    return x >= sx && y >= sy && x < sx + CHARPANEL_SLOT_SIZE.w && y < sy + CHARPANEL_SLOT_SIZE.h;
  });
  return i < 0 ? null : i;
}

/** Окно Character Info человека `man` открытой провинции (числа — из состояния на каждый кадр). `shown` — слот, чей предмет
 *  описан вместо человека (Notify: +0x1bfa / +0x1bfb), null — описание человека. */
export function charPanel(man: number, shown: number | null = null): Panel {
  return {
    id: CHARPANEL_ID, rect: CHARPANEL_RECT, source: 'cVOCharPanel 0x80c9a80 (Process 0x80cb050, FUN_080cad50)',
    elements: c => {
      const m = charPanelMan(c, man), d = m ? charPanelData(m) : null;
      const has = (img: string) => (cc: PanelCtx) => cc.res.has(img);
      const out: Element[] = [{ kind: 'image', x: 0, y: 0, img: CHARPANEL_BG, mode: 'key', when: has(CHARPANEL_BG) }];
      if (d?.big) out.push({ kind: 'image', ...PIC_AT, img: d.big, mode: 'copy', when: has(d.big) });
      d?.slots.forEach((s, i) => out.push({ kind: 'image', ...CHARPANEL_SLOTS[i]!, img: s.img, mode: s.mode, when: has(s.img) }));
      out.push({ kind: 'custom', files: () => [BIG_BLACK, SMALL_BLACK], paint: (f, cc) => {
        textBox(f, cc, BIG_BLACK, cc.res.str('char_panel_title'), TITLE, ALIGN_CENTER);
        if (!d) return;
        if (d.name) textBox(f, cc, SMALL_BLACK, cc.res.str(d.name), NAME, ALIGN_LEFT);
        const col = charPanelColumns(d, k => cc.res.str(k));
        textBox(f, cc, SMALL_BLACK, col.labels, LABELS, ALIGN_LEFT);
        textBox(f, cc, SMALL_BLACK, col.values, VALUES, ALIGN_LEFT);
        textBox(f, cc, SMALL_BLACK, col.maxes, MAXES, ALIGN_LEFT);
        const it = shown !== null ? d.slots[shown]?.item ?? null : null, desc = it !== null ? itemDescKey(it) : d.desc;
        if (desc) textBox(f, cc, SMALL_BLACK, cc.res.str(desc), DESC, ALIGN_LEFT);
      } });
      out.push({ kind: 'button', id: CHARPANEL_CLOSE, ...CHARPANEL_CLOSE_AT, img: CHARPANEL_BTN, pressedImg: CHARPANEL_BTN_DOWN, msg: MSG_CLOSE,
        hotkey: KEY_ESCAPE, extraHotkeys: [KEY_SPACE], label: { font: SMALL_BLACK, text: cc => cc.res.str('char_panel_close') },
        help: cc => cc.res.str('HTLE_Quit'), when: has(CHARPANEL_BTN) });
      return out;
    },
  };
}

/** Файлы окна человека (для догрузки при открытии): фон, кнопка, портрет, картинки слотов, шрифты. */
export function charPanelFiles(m: Man | null): string[] {
  const d = m ? charPanelData(m) : null;
  return [...new Set([CHARPANEL_BG, CHARPANEL_BTN, CHARPANEL_BTN_DOWN, CHARPANEL_SLOT_EMPTY, BIG_BLACK, SMALL_BLACK, ...(d?.big ? [d.big] : []), ...(d?.slots.map(s => s.img) ?? [])])];
}
