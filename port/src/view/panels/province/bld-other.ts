// Подпанели остальных классов постройки (этап 14, кусок А4) — сделаны частично, 📖 по конструкторам и vslot1:
// надписи, картинки, фоны чисел, люди в постройке, кнопки базы. Числа из состояния, которые не разобраны (полосы здоровья
// cVOGadgetValueLine, счёт воинов, животных, катапульт), и кнопки с неразобранной доступностью — поля «todo:…» (маски
// сверки, out/assumptions.md ❓). Расчётные числа правил — места 'bld.*' / 'info.*'.
//   cVOBldHosp (FUN_080ee040, vslot6 0x80eed40, FUN_080eeea0, vslot1 0x80ef6c0): надписи (середина 0x50) Birthes_in_province
//     (0xb2), gYear (0x76, 0xcc — от левого края ✅ кадр), Province_army (0xf3), gHealth (0x10c), gCitizen (0x159), gHealth (0x172); число рождений
//     (0x3e, 200; kk1) — место 'info.birthsPerYear'; полосы здоровья войска / жителей cVOGadgetValueLine (0x35, 0x125) /
//     (0x35, 0x18b; kcs1) — todo; значки hosp/icon0 (тип 10: середина 0x50), icon3 (тип 0x10: середина 0x50), icon1 + icon3
//     (тип 0x25: середины 0x35 и 0x6a), y = 0x89. База: только dem.
//   cVOBldWeap (0x80f2d00, vslot6 0x80f34e0, vslot1 0x80f3620): Province_army (0x50, 0x9e), ghealth (0x50, 0xb5) —
//     середина; полоса здоровья войска (0x35, 0xcc; kcs1) — todo; числа со значками newc/weap/kardik, dardik, nyilik, heroik
//     (0x32, 0x115 / 0x136 / 0x158 / 0x17a) — воины по кастам (vslot2 0x80f3720, счёт не разобран) — todo. База: только dem.
//   cVOBldHWeap (конструктор, vslot1): cVOBldMIB (0, 0x9b); Next_catapult (0xf, 0x112), days_left (0x46, 0x12a);
//     hweap/kataplt.raw (0x53, 0x161); число дней (0x12, 0x128; kk1) — 'bld.daysLeft'; числа (10, 0x151; heavy/eikon),
//     (3, 0x177; wood), (0x2d, 0x1c2; wood), (0x6e, 0x164) — todo; cTextBox InPStore (0, 0x1a8; по центру). База: tkhg, dem.
//   cVOBldAnimal (0x80f45f0…): cVOBldMIB (0, 0x9b); «Next <каста>» (10, 0x112), days_left (0x46, 0x12a); emkeret (0x12,
//     0x147); cVOManPic (0x14, 0x149) — фон bg/<племя> и значок касты; число дней (0xf, 0x128) — 'bld.daysLeft'; No_master
//     (нет мастера 0x1d / 0x1e внутри), No_meat / No_corn (нет ресурса в провинции) (0x14, 0x19a / 0x1b8) ✅ кадры; число
//     животных (0x5a, 0xf6) — vslot6 вешает по условию (не разобрано; на кадрах нет) — todo. База: tkhg, dem.
//   cVOBldPyramid (0x80efe60, vslot6 0x80f0660, vslot1 0x80f0e10): MIB (0, 0x9b); «Next <каста>» (10, 0x112), days_left
//     (0x46, 0x12a), gEducate (0x23, 400); emkeret (0xf, 0x146); cVOBldManPic (0x12, 0x149); дни (0xf, 0x128); Ceremony
//     (0x12, 0x1b1; 0xe8) и Sacrifice (0x12, 0x1cf; 0xe9) — доступность (Pyramid_CanCeremony, флаги племени) не разобрана —
//     todo; cVOAdjustableNumber (0x62, 0x18c) — todo. База: tkhg, emp (люди внутри), dem.
//   Особые (+0xc8: Mhut*, Oracle, Ring, Vampire, Monsta, Scroll) — cVOBldSuper::vslot6 (только кнопки базы); cVOBldScroll,
//   cVOBldMonsta, cVOBldMen (Tent) — не сделаны ❓.
import { provinceStock, type Building } from '../../../core/index.ts';
import { blit, type Rect } from '../../frame.ts';
import type { Element, PanelCtx } from '../panel.ts';
import { baseButtons, FONT, gadget, gadgetRect, KK1, label, manPic, menByIndex, prov, ruleField, STORE_RULE, SUPER_RULE, WORK_RULE } from './bld-common.ts';
import { mibCastes, mibElements, PALACE_FILES } from './palace.ts';
import { paintTextBox } from '../realm/common.ts';
import { CASTE_ICONS, MAN_BG, RES_ICONS, SCHOOL_CASTE_TEXT } from './tables.gen.ts';

const KCS1 = 'data/panel/bldstat/newc/4all/kcs1.raw';
const NONE = 0x2a; // число: каста '*'
const HOSP_ICONS = { icon0: 'data/panel/bldstat/hosp/icon0.raw', icon1: 'data/panel/bldstat/hosp/icon1.raw', icon3: 'data/panel/bldstat/hosp/icon3.raw' };
const WEAP_ICONS = ['kardik', 'dardik', 'nyilik', 'heroik'].map(n => `data/panel/bldstat/newc/weap/${n}.raw`);
const EIKON = 'data/panel/bldstat/newc/heavy/eikon.raw', KATAPLT = 'data/panel/bldstat/hweap/kataplt.raw';
const ANIMAL_ICON: Readonly<Record<number, string>> = { 8: 'data/panel/bldstat/newc/allatos/jikon.raw', 12: 'data/panel/bldstat/newc/allatos/likon.raw' }; // число: типы Jaguarlair / Lamal

/** Поле, которое не сделано (маска сверки): прямоугольник картинки img в (x, y). */
const todo = (name: string, x: number, y: number, img: string, extra: Partial<Rect> = {}): Element =>
  ruleField(`todo:${name}`, c => { const i = c.res.image(img); return { x, y, w: i.width, h: i.height, ...extra }; }, { kind: 'custom', files: () => [img], paint: () => {} });
const todoGadget = (name: string, x: number, y: number, icon?: string): Element[] => {
  const d = { x, y, bg: KK1, icon: icon ?? null };
  return [...gadget({ ...d, value: () => null }), ruleField(`todo:${name}`, c => gadgetRect(c, d), { kind: 'custom', paint: () => {} })];
};
const mib = (c: PanelCtx, b: Building): Element[] => {
  const p = prov(c);
  if (!p) return [];
  const men = menByIndex(p);
  return mibElements(c, b, mibCastes(p, b, men), { x: 0, y: 0x9b }, cs => b.workers.filter(i => men.get(i)?.caste === cs).length); // число: cVOBldMIB (0, 0x9b)
};
const centered = (c: PanelCtx, img: string, cx: number, y: number): Element =>
  ({ kind: 'custom', files: () => [img], paint: (f, x, a) => { const i = x.res.image(img); blit(f, i, a.x + cx - (i.width >> 1), a.y + y, i.pal, 'copy'); } });
const nextCaste = (b: Building, x: number): Element => {
  const name = SCHOOL_CASTE_TEXT[b.school?.educatedCaste ?? NONE];
  return { kind: 'text', x, y: 0x112, font: FONT, text: c => `${c.res.str('BLDTEXT_gNext')} ${name ? c.res.str(name) : ''}` }; // число: vslot1 (x, 0x112)
};

function hosp(c: PanelCtx, b: Building): Element[] {
  const out: Element[] = [label('BLDTEXT_Birthes_in_province', 0x50, 0xb2, true), label('BLDTEXT_gYear', 0x76, 0xcc), label('BLDTEXT_Province_army', 0x50, 0xf3, true), // число: vslot1
    label('BLDTEXT_gHealth', 0x50, 0x10c, true), label('BLDTEXT_gCitizen', 0x50, 0x159, true), label('BLDTEXT_gHealth', 0x50, 0x172, true)]; // число: vslot1
  out.push(...gadget({ x: 0x3e, y: 200, bg: KK1, value: 'info.birthsPerYear' })); // число: (0x3e, 200)
  out.push(todo('hosp.health.army', 0x35, 0x125, KCS1), todo('hosp.health.citizen', 0x35, 0x18b, KCS1)); // число: cVOGadgetValueLine
  const icons: (readonly [string, number])[] = b.type === 10 ? [[HOSP_ICONS.icon0, 0x50]] : b.type === 0x10 ? [[HOSP_ICONS.icon3, 0x50]] : [[HOSP_ICONS.icon1, 0x35], [HOSP_ICONS.icon3, 0x6a]]; // число: FUN_080eeea0 — типы 10 / 0x10 / 0x25, середины
  for (const [img, cx] of icons) out.push(centered(c, img, cx, 0x89)); // число: y 0x89
  return [...out, ...baseButtons(c, b, STORE_RULE)];
}

function weap(c: PanelCtx, b: Building): Element[] {
  const out: Element[] = [label('BLDTEXT_Province_army', 0x50, 0x9e, true), label('BLDTEXT_ghealth', 0x50, 0xb5, true)]; // число: vslot1
  out.push(todo('weap.health', 0x35, 0xcc, KCS1)); // число: cVOGadgetValueLine (0x35, 0xcc)
  [0x115, 0x136, 0x158, 0x17a].forEach((y, i) => out.push(...todoGadget(`weap.count.${i}`, 0x32, y, WEAP_ICONS[i]))); // число: (0x32, y)
  return [...out, ...baseButtons(c, b, STORE_RULE)];
}

function hweap(c: PanelCtx, b: Building): Element[] {
  const out: Element[] = [label('BLDTEXT_Next_catapult', 0xf, 0x112), label('BLDTEXT_days_left', 0x46, 0x12a)]; // число: vslot1
  out.push({ kind: 'image', x: 0x53, y: 0x161, img: KATAPLT, mode: 'key' }); // число: vslot1 (0x53, 0x161)
  out.push(todo('hweap.pic', 0x38, 0x14c, KATAPLT, { w: 0x1c, h: 0x40 })); // число: vslot1 (0x48, 0x15d) — w4.raw по условию полей cArmouryBuilding и скобка между числами — не разобраны
  out.push({ kind: 'custom', files: () => [FONT], paint: (f, x, a) => paintTextBox(f, x.res.font(FONT), x.res.str('BLDTEXT_InPStore'), { x: a.x, y: a.y + 0x1a8, w: 0xa0, h: 0x14 }, 0) }); // число: cTextBox (0, 0x1a8), по центру ✅ кадр
  out.push(...mib(c, b));
  out.push(...gadget({ x: 0x12, y: 0x128, bg: KK1, value: 'bld.daysLeft' })); // число: (0x12, 0x128)
  out.push(...todoGadget('hweap.men', 10, 0x151, EIKON), ...todoGadget('hweap.wood', 3, 0x177, RES_ICONS[2]!), ...todoGadget('hweap.wood2', 0x2d, 0x1c2, RES_ICONS[2]!), ...todoGadget('hweap.catapults', 0x6e, 0x164)); // число: конструктор
  return [...out, ...baseButtons(c, b, WORK_RULE)];
}

function animal(c: PanelCtx, b: Building): Element[] {
  const p = prov(c), men = p ? menByIndex(p) : new Map();
  const out: Element[] = [nextCaste(b, 10), label('BLDTEXT_days_left', 0x46, 0x12a)]; // число: vslot1
  out.push({ kind: 'image', x: 0x12, y: 0x147, img: PALACE_FILES.emkeret, mode: 'key' }); // число: (0x12, 0x147)
  // vslot1 0x80f45f0: нет мастера внутри (Jaguarlair — каста 0x1d, Lamal — 0x1e) — No_master; нет мяса / кукурузы в провинции
  // (cProvince vslot68 resTotal = provinceStock ядра) — No_meat / No_corn
  const master = b.type === JAGUARLAIR ? 0x1d : 0x1e; // число: касты мастера логова (vslot1)
  if (!b.workers.some(i => men.get(i)?.caste === master)) out.push(label('BLDTEXT_No_master', 0x14, 0x19a)); // число: (0x14, 0x19a)
  const stock = p ? provinceStock(p) : [];
  const food = b.type === JAGUARLAIR ? 1 : 0; // число: ресурс 1 — мясо (логово ягуаров), 0 — кукуруза (ламы)
  if (!stock[food]) out.push(label(b.type === JAGUARLAIR ? 'BLDTEXT_No_meat' : 'BLDTEXT_No_corn', 0x14, 0x1b8)); // число: (0x14, 0x1b8)
  out.push(...mib(c, b));
  // портрет cVOManPic (Paint 0x80d6450): фон data/icon/bg/<племя>.raw (MAN_BG, копия), поверх значок касты (CASTE_ICONS, AMask)
  const cs = b.school?.educatedCaste ?? NONE, bg = MAN_BG[Math.min(b.tribe, MAN_BG.length - 1)], ic = CASTE_ICONS[cs];
  out.push({ kind: 'custom', files: () => [bg, ic].filter((x): x is string => !!x), paint: (f, x, a) => {
    if (bg) { const i = x.res.image(bg); blit(f, i, a.x + 0x14, a.y + 0x149, i.pal, 'copy'); } // число: cVOManPic (0x14, 0x149)
    if (ic) { const i = x.res.image(ic); blit(f, i, a.x + 0x14, a.y + 0x149, i.pal, 'key'); } // число: (0x14, 0x149)
  } });
  out.push(...gadget({ x: 0xf, y: 0x128, bg: KK1, value: 'bld.daysLeft' })); // число: (0xf, 0x128)
  // число животных (0x5a, 0xf6; allatos/likon, jikon) — vslot6 вешает по условию (не разобрано), на кадрах его нет
  out.push(ruleField('todo:animal.count', () => ({ x: 0x5a, y: 0xf6, w: 0x46, h: 0x14 }), { kind: 'custom', paint: () => {} })); // число: поле (0x5a, 0xf6)
  return [...out, ...baseButtons(c, b, WORK_RULE)];
}
const JAGUARLAIR = 8; // число: тип Jaguarlair

function pyramid(c: PanelCtx, b: Building): Element[] {
  const out: Element[] = [nextCaste(b, 10), label('BLDTEXT_days_left', 0x46, 0x12a), label('BLDTEXT_gEducate', 0x23, 400)]; // число: vslot1
  out.push({ kind: 'image', x: 0xf, y: 0x146, img: PALACE_FILES.emkeret, mode: 'key' }); // число: (0xf, 0x146)
  out.push(...mib(c, b));
  out.push(...manPic(0x12, 0x149, b.school?.educatedCaste ?? NONE)); // число: cVOBldManPic (0x12, 0x149)
  out.push(...gadget({ x: 0xf, y: 0x128, bg: KK1, value: 'bld.daysLeft' })); // число: (0xf, 0x128)
  out.push(todo('pyramid.buttons', 0x12, 0x1b1, PALACE_FILES.tini, { h: 0x3c }), todo('pyramid.slaves', 0x62, 0x18c, KK1)); // число: Ceremony (0x12, 0x1b1), Sacrifice (0x12, 0x1cf); (0x62, 0x18c)
  return [...out, ...baseButtons(c, b, SUPER_RULE)];
}

export function otherElements(kind: string, c: PanelCtx, b: Building): Element[] {
  switch (kind) {
    case 'hosp': return hosp(c, b);
    case 'weap': return weap(c, b);
    case 'hweap': return hweap(c, b);
    case 'animal': return animal(c, b);
    case 'pyramid': return pyramid(c, b);
    case 'super': return baseButtons(c, b, SUPER_RULE);
    default: return []; // scroll, monsta, men — не сделаны ❓
  }
}

export const OTHER_FILES: readonly string[] = [KCS1, EIKON, KATAPLT, ...Object.values(HOSP_ICONS), ...WEAP_ICONS, ...Object.values(ANIMAL_ICON)];
