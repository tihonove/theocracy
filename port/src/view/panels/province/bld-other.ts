// Подпанели остальных классов постройки (этап 14, куски А4, А6), 📖 по конструкторам, vslot1 и vslot2: надписи, картинки,
// фоны чисел, люди в постройке, полосы здоровья, счёт воинов/лам, числа оружейной, кнопки базы. Кнопки с неразобранной
// доступностью (пирамида) — поля «todo:…» (маски сверки, out/assumptions.md ❓). Расчётные числа правил — места 'bld.*' / 'info.*'.
//   cVOBldHosp (FUN_080ee040, vslot6 0x80eed40, FUN_080eeea0, vslot1 0x80ef6c0): надписи (середина 0x50) Birthes_in_province
//     (0xb2), gYear (0x76, 0xcc — от левого края ✅ кадр), Province_army (0xf3), gHealth (0x10c), gCitizen (0x159), gHealth (0x172); число рождений
//     (0x3e, 200; kk1) — место 'info.birthsPerYear'; полосы здоровья войска / жителей cVOGadgetValueLine (0x35, 0x125) /
//     (0x35, 0x18b; kcs1) — Σ HP / Σ max HP (vslot2 0x80ef9a0, healthSum); значки hosp/icon0 (тип 10: середина 0x50), icon3 (тип 0x10: середина 0x50), icon1 + icon3
//     (тип 0x25: середины 0x35 и 0x6a), y = 0x89. База: только dem.
//   cVOBldWeap (0x80f2d00, vslot6 0x80f34e0, vslot1 0x80f3620): Province_army (0x50, 0x9e), ghealth (0x50, 0xb5) —
//     середина; полоса здоровья войска (0x35, 0xcc; kcs1) — healthSum; числа со значками newc/weap/kardik, dardik, nyilik, heroik
//     (0x32, 0x115 / 0x136 / 0x158 / 0x17a) — воины по кастам (vslot2 0x80f3720, weapCounts). База: только dem.
//   cVOBldHWeap (конструктор, vslot1): cVOBldMIB (0, 0x9b); Next_catapult (0xf, 0x112), days_left (0x46, 0x12a);
//     hweap/kataplt.raw (0x53, 0x161); число дней (0x12, 0x128; kk1) — 'bld.daysLeft'; числа (10, 0x151; heavy/eikon),
//     (3, 0x177; wood), (0x2d, 0x1c2; wood), (0x6e, 0x164) — vslot2 0x80f2be0 (hweapNumbers); картинка
//     рецепта w1…w4 (0x48, 0x15d) — vslot1 (hweapPics); cTextBox InPStore (0, 0x1a8; по центру). База: tkhg, dem.
//   cVOBldAnimal (0x80f45f0…): cVOBldMIB (0, 0x9b); «Next <каста>» (10, 0x112), days_left (0x46, 0x12a); emkeret (0x12,
//     0x147); cVOManPic (0x14, 0x149) — фон bg/<племя> и значок касты; число дней (0xf, 0x128) — 'bld.daysLeft'; No_master
//     (нет мастера 0x1d / 0x1e внутри), No_meat / No_corn (нет ресурса в провинции) (0x14, 0x19a / 0x1b8) ✅ кадры; число
//     лам внутри (0x5a, 0xf6) — под MIB (рисуется раньше него ✅ кадры). База: tkhg, dem.
//   cVOBldPyramid (0x80efe60, vslot6 0x80f0660, vslot1 0x80f0e10): MIB (0, 0x9b); «Next <каста>» (10, 0x112), days_left
//     (0x46, 0x12a), gEducate (0x23, 400); emkeret (0xf, 0x146); cVOBldManPic (0x12, 0x149); дни (0xf, 0x128); Ceremony
//     (0x12, 0x1b1; 0xe8) и Sacrifice (0x12, 0x1cf; 0xe9) — доступность по местам магии 'bld.pyramid.*' (этап 9), подсказка
//     Ceremony — место 'bld.pyramid.ceremonyHelp' (этап 16); число рабов cVOAdjustableNumber (0x62, 0x18c; FUN_080ffa80) —
//     место 'bld.pyramid.slaves' (School_SlavesNeeded, vslot2 0x80f1320), стрелки → educationCount (этап 16). Полоса
//     cVOGadgetValueLine (0x61, 0x168; School_EducationLevel) конструктор создаёт, но в дерево не вставляет — не рисуется ✅
//     кадры. База: tkhg, emp (люди внутри), dem.
//   cVOBldSacrifice (FUN_080f6890, vslot1 0x80f7450, FUN_080f8060): конструктор cVOBldPanel его создаёт (+0x7dfc), FUN_080fa550
//     обновляет у пирамид, но в дерево cVOBldPanel его не вставляет ни одна функция (+0x7e08 = родитель только проверяется) —
//     у оригинала не показывается ✅ кадры пирамид (этап 16), у порта нет.
//   Особые (+0xc8: Mhut*, Oracle, Ring, Vampire, Monsta, Scroll) — cVOBldSuper::vslot6 (только кнопки базы). cVOBldScroll
//   (0x80f4f80) и cVOBldMonsta (0x80f4fd0): vslot1 и vslot2 пустые, vslot6 — тот же cVOBldSuper::vslot6, кнопки на тех же
//   местах — рисуются подпанелью 'super' (вторая копия тех же пикселей опущена) ✅ кадры этапа 16. Панель зависит только от
//   людей внутри (tkhg); dem нет никогда (vslot48 +0xc8 = 1), emp — не пирамида. Человек в готовой своей Scroll / Monsta у
//   оригинала не держится: cMan::Process 0x80a1838 → FUN_081b4140 → vslot11 (+0x34) здания = 0 (cBld_Scroll 0x82e7b50,
//   cBld_Monsta 0x82943f0) → FUN_080a8b60 (userCmd 5 «выйти») 📖; tkhg с людьми — составной кадр (тест). cVOBldMen — bld-men.ts.
import { provinceStock, type Building, type Man } from '../../../core/index.ts';
import { blit, fill, rgb565, type Rect } from '../../frame.ts';
import type { Element, PanelCtx } from '../panel.ts';
import { baseButtons, FONT, gadget, helpArea, helpText, KK1, label, manPic, menByIndex, prov, ruleField, STORE_RULE, SUPER_RULE, WORK_RULE } from './bld-common.ts';
import { gadgetText, mibCastes, mibElements, PALACE_FILES } from './palace.ts';
import { PROC_PICS } from './bld-work.ts';
import { paintTextBox } from '../realm/common.ts';
import { putText, textLength } from '../../text.ts';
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
const mib = (c: PanelCtx, b: Building, help?: string): Element[] => {
  const p = prov(c);
  if (!p) return [];
  const men = menByIndex(p);
  return mibElements(c, b, mibCastes(p, b, men), { x: 0, y: 0x9b }, cs => b.workers.filter(i => men.get(i)?.caste === cs).length, help); // число: cVOBldMIB (0, 0x9b)
};
// Подсказки (этап 24, кусок В2) — +0x50 детей в конструкторах и vslot6 подпанелей (адреса у функций ниже); прямоугольники —
// объекты: числа — gadgetObjRect, полосы cVOGadgetValueLine — фон kcs1.raw, значки больницы — картинка ❓ размер объекта.
const centered = (c: PanelCtx, img: string, cx: number, y: number): Element =>
  ({ kind: 'custom', files: () => [img], paint: (f, x, a) => { const i = x.res.image(img); blit(f, i, a.x + cx - (i.width >> 1), a.y + y, i.pal, 'copy'); } });
const imgRect = (img: string, x: number, y: number, centerX = false) => (c: PanelCtx) => {
  const i = c.res.has(img) ? c.res.image(img) : { width: 0, height: 0 };
  return { x: centerX ? x - (i.width >> 1) : x, y, w: i.width, h: i.height };
};
const nextCaste = (b: Building, x: number): Element => {
  const name = SCHOOL_CASTE_TEXT[b.school?.educatedCaste ?? NONE];
  return { kind: 'text', x, y: 0x112, font: FONT, text: c => `${c.res.str('BLDTEXT_gNext')} ${name ? c.res.str(name) : ''}` }; // число: vslot1 (x, 0x112)
};

/** Полоса cVOGadgetValueLine (Paint 0x8172840): фон kcs1 (x, y), затем, если максимум ≠ 0, три строки по 1 пикс. длиной
 *  trunc(len · value / max) с (x + dx, y + dy): цвет·LIGHT_INTENSITY, цвет, цвет·SHADOW_INTENSITY (канал ≤ 255). */
export interface ValueLineDef { x: number; y: number; len: number; dx: number; dy: number; rgb: readonly [number, number, number] }
export function valueLine(d: ValueLineDef, value: (c: PanelCtx) => [number, number]): Element {
  return { kind: 'custom', files: () => [KCS1], paint: (f, c, a) => {
    const g = c.res.image(KCS1);
    blit(f, g, a.x + d.x, a.y + d.y, g.pal, 'key');
    const [v, max] = value(c);
    if (!max) return;
    const len = Math.trunc((d.len * Math.min(v, max)) / max); // SetValue FUN_081727b0: не больше максимума
    if (len <= 0) return;
    const light = c.params?.LIGHT_INTENSITY ?? 1, shadow = c.params?.SHADOW_INTENSITY ?? 1;
    const row = (k: number, dy: number) => fill(f, rgb565(ch(d.rgb[0] * k), ch(d.rgb[1] * k), ch(d.rgb[2] * k)), { x: a.x + d.x + d.dx, y: a.y + d.y + d.dy + dy, w: len, h: 1 });
    row(light, 0); row(1, 1); row(shadow, 2); // число: три строки (dy, dy + 1, dy + 2)
  } };
}
const ch = (v: number) => (v >= 255 ? 255 : v <= 0 ? 0 : Math.trunc(v)); // число: канал 0…255 (Paint: приведение float → int отсекает ✅ кадры Weap)
const LINE = { len: 0x30, dx: 3, dy: 3 }; // число: cVOGadgetValueLine(…, kcs1, 0x30, 3, 3, …) — FUN_080ee040 / 0x80f2d00

/** Касты войска и жителей полос здоровья (FUN_080e3ab0: +0x348 — 14 байт, +0x358 — 8 байт; циклы vslot2 идут по 16 и 9 —
 *  байты +0x356, +0x357, +0x360 конструктор не пишет ❓ — считаем, что ни с кем не совпадают). */
export const ARMY_CASTES: readonly number[] = [0, 1, 2, 3, 6, 10, 0x10, 0x11, 0x12, 0x15, 0x16, 0x17, 0x18, 0x1a]; // число: FUN_080e3ab0 +0x348…+0x355
export const CITIZEN_CASTES: readonly number[] = [7, 8, 0xe, 0xf, 0x13, 0x14, 0x1c, 0x19]; // число: FUN_080e3ab0 +0x358…+0x35f
const DOING_2 = 2, DOING_GHOST = 10; // число: cMan+0x11c — vslot2 пропускает действия 2 и 10
/** Живой для полос и счёта (vslot2 Hosp/Weap): HP > 0 (+0x60), действие (+0x11c) не 2 и не 10. */
const counted = (m: Man): boolean => (m.cur[0] ?? 0) > 0 && m.doing !== DOING_2 && m.doing !== DOING_GHOST;
/** Люди племени игрока в провинции (cProvince +0x40b98 + 0x30·племя): лидеры с подчинёнными, затем одиночки (+0x40bb0). */
function playerMen(c: PanelCtx): { leaders: Man[]; inferiors: Man[]; singles: Man[] } {
  const l = prov(c)?.men[c.tribe];
  return { leaders: l?.groups.map(g => g.leader) ?? [], inferiors: l?.groups.flatMap(g => g.members) ?? [], singles: l?.singles ?? [] };
}
/** Σ текущих HP / Σ максимумов HP живых людей каст castes (Man_GetCurStats / FUN_08093c50 — cur[0] / max[0]). */
export function healthSum(c: PanelCtx, castes: readonly number[]): [number, number] {
  const { leaders, inferiors, singles } = playerMen(c);
  let cur = 0, max = 0;
  for (const m of [...leaders, ...inferiors, ...singles]) if (castes.includes(m.caste) && counted(m)) { cur += m.cur[0] ?? 0; max += m.max[0] ?? 0; }
  return [cur, max];
}
const SWORDSMAN = 0x1a, SPEARMAN = 1, ARCHER = 6, HEROES = [0x21, 0x22, 0x23]; // число: касты (cVOBldWeap::vslot2 0x80f3720: '\x1a', '\x01', '\x06', '!', '"', '#')
/** Воины по кастам (cVOBldWeap::vslot2): мечники, копейщики, лучники — подчинённые и одиночки (лидеры не считаются); герои — все. */
export function weapCounts(c: PanelCtx): [number, number, number, number] {
  const { leaders, inferiors, singles } = playerMen(c);
  const n = (ms: Man[], cs: readonly number[]) => ms.filter(m => cs.includes(m.caste) && counted(m)).length;
  const troops = [...inferiors, ...singles];
  return [n(troops, [SWORDSMAN]), n(troops, [SPEARMAN]), n(troops, [ARCHER]), n([...leaders, ...troops], HEROES)];
}

function hosp(c: PanelCtx, b: Building): Element[] {
  const out: Element[] = [label('BLDTEXT_Birthes_in_province', 0x50, 0xb2, true), label('BLDTEXT_gYear', 0x76, 0xcc), label('BLDTEXT_Province_army', 0x50, 0xf3, true), // число: vslot1
    label('BLDTEXT_gHealth', 0x50, 0x10c, true), label('BLDTEXT_gCitizen', 0x50, 0x159, true), label('BLDTEXT_gHealth', 0x50, 0x172, true)]; // число: vslot1
  // FUN_080ee040: +0x460 число (0x3e, 200) HTLE_GT_Bld_Birthes, +0x4f8 полоса (0x35, 0x125) _PHealth, +0x588 (0x35, 0x18b) _CHealth
  out.push(...gadget({ x: 0x3e, y: 200, bg: KK1, value: 'info.birthsPerYear', help: 'HTLE_GT_Bld_Birthes' })); // число: (0x3e, 200)
  out.push(helpArea(imgRect(KCS1, 0x35, 0x125), 'HTLE_GT_Bld_PHealth'), helpArea(imgRect(KCS1, 0x35, 0x18b), 'HTLE_GT_Bld_CHealth')); // число: полосы
  // полосы здоровья (FUN_080ee040; цвета — FUN_08172820 в cVOBldPanel 0x80f9120): войско (0x35, 0x125) (0xfa, 0x14, 0x14), жители (0x35, 0x18b) (10, 0x96, 10)
  out.push(valueLine({ x: 0x35, y: 0x125, ...LINE, rgb: [0xfa, 0x14, 0x14] }, x => healthSum(x, ARMY_CASTES))); // число: (0x35, 0x125), цвет
  out.push(valueLine({ x: 0x35, y: 0x18b, ...LINE, rgb: [10, 0x96, 10] }, x => healthSum(x, CITIZEN_CASTES))); // число: (0x35, 0x18b), цвет
  const icons: (readonly [string, number])[] = b.type === 10 ? [[HOSP_ICONS.icon0, 0x50]] : b.type === 0x10 ? [[HOSP_ICONS.icon3, 0x50]] : [[HOSP_ICONS.icon1, 0x35], [HOSP_ICONS.icon3, 0x6a]]; // число: FUN_080eeea0 — типы 10 / 0x10 / 0x25, середины
  for (const [img, cx] of icons) out.push(centered(c, img, cx, 0x89)); // число: y 0x89
  // vslot 0x80eeea0: тип 0x10 — значок +0x6b8 HTLE_GT_Bld_HIcon3; тип 10 — +0x5c8 _HIcon1; прочие (0x25) — +0x640 _HIcon2 и +0x6b8 _HIcon3
  const iconHelp = b.type === 10 ? ['HTLE_GT_Bld_HIcon1'] : b.type === 0x10 ? ['HTLE_GT_Bld_HIcon3'] : ['HTLE_GT_Bld_HIcon2', 'HTLE_GT_Bld_HIcon3']; // число: типы 10 / 0x10
  icons.forEach(([img, cx], i) => out.push(helpArea(imgRect(img, cx, 0x89, true), iconHelp[i]!))); // число: y 0x89
  return [...out, ...baseButtons(c, b, STORE_RULE)];
}

function weap(c: PanelCtx, b: Building): Element[] {
  const out: Element[] = [label('BLDTEXT_Province_army', 0x50, 0x9e, true), label('BLDTEXT_ghealth', 0x50, 0xb5, true)]; // число: vslot1
  out.push(valueLine({ x: 0x35, y: 0xcc, ...LINE, rgb: [0xff, 0x1e, 0x1e] }, x => healthSum(x, ARMY_CASTES))); // число: (0x35, 0xcc), цвет (ctor: FUN_08172820)
  out.push(helpArea(imgRect(KCS1, 0x35, 0xcc), 'HTLE_GT_Bld_PHealth')); // число: cVOBldWeap 0x80f2d00 +0x45c
  const counts = weapCounts(c);
  const WEAP_HELP = ['HTLE_GT_Bld_Swordsman', 'HTLE_GT_Bld_Spearman', 'HTLE_GT_Bld_Archer', 'HTLE_GT_Bld_Hero']; // +0x4ec, +0x584, +0x61c, +0x6b4
  [0x115, 0x136, 0x158, 0x17a].forEach((y, i) => out.push(...gadget({ x: 0x32, y, bg: KK1, icon: WEAP_ICONS[i], value: () => gadgetText(counts[i]!, 0), help: WEAP_HELP[i] }))); // число: (0x32, y)
  return [...out, ...baseButtons(c, b, STORE_RULE)];
}

/** Числа оружейной (cVOBldHWeap::vslot2 0x80f2be0) из полей cArmouryBuilding (names/fields.tsv): woodPerItem +0x178 и
 *  slavesPerItem +0x17c — рецепт из параметров (ArmouryBuilding_SetRecipe: H_ARMOURER_WoodToCatapult / _SLAVE_IN_CATAPULT),
 *  slavesUsed +0x184 и woodUsed +0x188 — сохранение (armoury[0], [1]); назначено рабов +0xf0 = assignedMen[25]. */
export function hweapNumbers(c: PanelCtx, b: Building): { slavesNeeded: number; woodLeft: number; provinceWood: number; working: number; assigned: number } {
  const woodPer = c.params?.H_ARMOURER_WoodToCatapult ?? 0, slavesPer = c.params?.H_ARMOURER_SLAVE_IN_CATAPULT ?? 0;
  const [slavesUsed = 0, woodUsed = 0] = b.armoury ?? [];
  const assigned = b.assignedMen[SLAVE] ?? 0;
  const slavesLeft = (slavesPer - slavesUsed) >>> 0; // uint (vslot2)
  const slavesNeeded = assigned < slavesLeft ? slavesLeft - assigned : 0;
  const woodLeft = woodPer - woodUsed; // FUN_081bcc70
  const p = prov(c), provinceWood = p ? provinceStock(p)[WOOD] ?? 0 : 0; // cProvince vtable+0x118 (resTotal, ресурс 2)
  const working = woodLeft !== 0 && provinceWood !== 0 && assigned !== 0 ? 1 : 0; // cArmouryBuilding::vslot62 0x81bccf0
  return { slavesNeeded, woodLeft, provinceWood, working, assigned };
}
const SLAVE = 25, WOOD = 2; // число: каста раба (assignedMen[25] = +0xf0); ресурс 2 — дерево
/** Картинки рецепта (cVOBldHWeap::vslot1 0x80f2040, все в (0x48, 0x15d), по порядку): w4 — дерева нет в провинции и рабов
 *  нет; w2 — дерева нет, рабы есть; w3 — (дерево есть, рабов нет) или (дерево набрано и рабов меньше нужного); w1 — (дерево
 *  есть, рабы есть) или (дерево набрано и рабов не меньше нужного). «Дерево набрано» — woodLeft = 0. */
export function hweapPics(n: ReturnType<typeof hweapNumbers>): string[] {
  const wl = n.woodLeft !== 0, pw = n.provinceWood !== 0, a = n.assigned;
  const short = n.assigned < n.slavesNeeded; // vslot1: uVar4 < uVar5
  const out: string[] = [];
  if (wl && !pw && !a) out.push(PROC_PIC.w4);
  if (a && wl && !pw) out.push(PROC_PIC.w2);
  if ((wl && pw && !a) || (!wl && short)) out.push(PROC_PIC.w3);
  if ((wl && pw && a) || (!wl && !short)) out.push(PROC_PIC.w1);
  return out;
}
const PROC_PIC = { w1: PROC_PICS[0]!, w2: PROC_PICS[1]!, w3: PROC_PICS[2]!, w4: PROC_PICS[3]! };

function hweap(c: PanelCtx, b: Building): Element[] {
  const n = hweapNumbers(c, b);
  const out: Element[] = [label('BLDTEXT_Next_catapult', 0xf, 0x112), label('BLDTEXT_days_left', 0x46, 0x12a)]; // число: vslot1
  out.push({ kind: 'image', x: 0x53, y: 0x161, img: KATAPLT, mode: 'key' }); // число: vslot1 (0x53, 0x161)
  for (const img of hweapPics(n)) out.push({ kind: 'image', x: 0x48, y: 0x15d, img, mode: 'key' }); // число: vslot1 (0x48, 0x15d)
  out.push({ kind: 'custom', files: () => [FONT], paint: (f, x, a) => paintTextBox(f, x.res.font(FONT), x.res.str('BLDTEXT_InPStore'), { x: a.x, y: a.y + 0x1a8, w: 0xa0, h: 0x14 }, 0) }); // число: cTextBox (0, 0x1a8), по центру ✅ кадр
  out.push(...mib(c, b)); // cVOBldHWeap 0x80f13a0: +0x460 HTLE_GT_Bld_MIB, +0x50c _DaysLeft, +0x5a4 _ManNum, +0x63c _WoodNum, +0x6d4 HTLE_GT_Catapult_Wood, +0x76c _Catapult
  out.push(...gadget({ x: 0x12, y: 0x128, bg: KK1, value: 'bld.daysLeft', help: 'HTLE_GT_Bld_DaysLeft' })); // число: (0x12, 0x128)
  const num = (v: number) => () => gadgetText(v, 0);
  out.push(...gadget({ x: 10, y: 0x151, bg: KK1, icon: EIKON, value: num(n.slavesNeeded), help: 'HTLE_GT_Bld_ManNum' }), ...gadget({ x: 3, y: 0x177, bg: KK1, icon: RES_ICONS[WOOD]!, value: num(n.woodLeft), help: 'HTLE_GT_Bld_WoodNum' }), // число: конструктор 0x80f13a0
    ...gadget({ x: 0x2d, y: 0x1c2, bg: KK1, icon: RES_ICONS[WOOD]!, value: num(n.provinceWood), help: 'HTLE_GT_Catapult_Wood' }), ...gadget({ x: 0x6e, y: 0x164, bg: KK1, value: num(n.working), help: 'HTLE_GT_Bld_Catapult' })); // число: конструктор 0x80f13a0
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
  // число лам внутри (vslot2 0x80f4e60: люди +0x94 касты 0x1c) — cVOGadgetNumber (0x5a, 0xf6; kk1 + likon / jikon у логова
  // ягуаров, vslot6) входит в дерево в конструкторе, но лежит под блоком MIB (на кадрах не видно ✅): рисуем до MIB
  out.push(...gadget({ x: 0x5a, y: 0xf6, bg: KK1, icon: ANIMAL_ICON[b.type === JAGUARLAIR ? JAGUARLAIR : LAMAL], value: () => gadgetText(b.workers.filter(i => men.get(i)?.caste === LAMA).length, 0), help: 'HTLE_GT_Bld_AnimalNum' })); // число: (0x5a, 0xf6)
  out.push(...mib(c, b)); // cVOBldAnimal 0x80f3c20: +0x460 HTLE_GT_Bld_MIB, +0x50c портрет _AnimalPic, +0x600 _DaysLeft, +0x698 _AnimalNum
  // портрет cVOManPic (Paint 0x80d6450): фон data/icon/bg/<племя>.raw (MAN_BG, копия), поверх значок касты (CASTE_ICONS, AMask)
  const cs = b.school?.educatedCaste ?? NONE, bg = MAN_BG[Math.min(b.tribe, MAN_BG.length - 1)], ic = CASTE_ICONS[cs];
  out.push({ kind: 'custom', files: () => [bg, ic].filter((x): x is string => !!x), paint: (f, x, a) => {
    if (bg) { const i = x.res.image(bg); blit(f, i, a.x + 0x14, a.y + 0x149, i.pal, 'copy'); } // число: cVOManPic (0x14, 0x149)
    if (ic) { const i = x.res.image(ic); blit(f, i, a.x + 0x14, a.y + 0x149, i.pal, 'key'); } // число: (0x14, 0x149)
  } });
  if (bg) out.push(helpArea(imgRect(bg, 0x14, 0x149), 'HTLE_GT_Bld_AnimalPic')); // число: cVOManPic (0x14, 0x149) — размер фона ❓
  out.push(...gadget({ x: 0xf, y: 0x128, bg: KK1, value: 'bld.daysLeft', help: 'HTLE_GT_Bld_DaysLeft' })); // число: (0xf, 0x128)
  return [...out, ...baseButtons(c, b, WORK_RULE)];
}
const JAGUARLAIR = 8, LAMAL = 12, LAMA = 0x1c; // число: типы Jaguarlair / Lamal; каста ламы (vslot2 '\x1c')

declare module '../values.ts' {
  interface PanelValueMap {
    /** Пирамида: кнопка Ceremony (cVOBldPyramid::vslot6 0x80f0660): null — нет кнопки (у племени игрока уже есть верховный
     *  сферы пирамиды или пирамида не High — vslot +0xbc), 0 — недоступна (Pyramid_CanCeremony = 0, DPal), 1 — доступна. Этап 9. */
    'bld.pyramid.ceremony': true;
    /** Пирамида: кнопка Sacrifice — есть, если FUN_081b9d20 (есть кого принести в жертву): 1 — есть, null — нет. Этап 9. */
    'bld.pyramid.sacrifice': true;
    /** Пирамида: число рабов, которых учить (cVOAdjustableNumber, vslot2 0x80f1320 → School_SlavesNeeded 0x81b9420). Этап 16. */
    'bld.pyramid.slaves': true;
    /** Пирамида: ключ подсказки кнопки Ceremony (vslot6: HTLE_GT_Bld_CeremonyB / _NoPriest / _NoXP / _NoJewel), null — нет. Этап 16. */
    'bld.pyramid.ceremonyHelp': true;
  }
}

declare module '../../../core/command.ts' {
  interface CommandMap {
    /** Пирамида: стрелки числа рабов cVOAdjustableNumber (кнопки kk31 / kk32, сообщения 0 / 1 → cVOBldPyramid::Notify
     *  0x80f1270: Inc/DecEducationCount FUN_081b92d0 / FUN_081b93c0). delta 1 / −1. Этап 16 (исполняет экономика — `educate`). */
    educationCount: { tribe: number; province: number; building: number; delta: number };
  }
}

/** Подсказка кнопки Ceremony (vslot6 0x80f0660): ключ строки и цена церемонии (%d — EGY_DB_FOPAP_ARA). */
export function ceremonyHelpText(c: PanelCtx): string | null {
  const key = c.values['bld.pyramid.ceremonyHelp']?.(c);
  if (typeof key !== 'string') return null;
  return c.res.str(key).replace('%d', String(c.params?.EGY_DB_FOPAP_ARA ?? ''));
}

/** Кнопки пирамиды (конструктор 0x80efe60): tinibutt.raw / tinibuttb.raw с надписью, Ceremony (0x12, 0x1b1; сообщение 0xe8 →
 *  Pyramid_DoCeremony) и Sacrifice (0x12, 0x1cf; 0xe9 → Pyramid_StartSacrifice) 📖; видимость и доступность — vslot6. */
function pyramidButtons(b: Building): Element[] {
  const num = (c: PanelCtx, name: 'bld.pyramid.ceremony' | 'bld.pyramid.sacrifice') => { const v = c.values[name]?.(c); return typeof v === 'number' ? v : null; };
  const at = (x: PanelCtx) => ({ tribe: x.tribe, province: x.province, building: b.index });
  return [
    { kind: 'button', id: 'bld-ceremony', x: 0x12, y: 0x1b1, img: PALACE_FILES.tini, pressedImg: PALACE_FILES.tiniB, msg: 0xe8, // число: (0x12, 0x1b1), 0xe8
      label: { font: FONT, text: x => x.res.str('BLDTEXT_gCeremony') }, when: x => num(x, 'bld.pyramid.ceremony') !== null,
      disabled: x => num(x, 'bld.pyramid.ceremony') === 0, command: x => ({ type: 'ceremony', ...at(x) }), help: ceremonyHelpText },
    { kind: 'button', id: 'bld-sacrifice', x: 0x12, y: 0x1cf, img: PALACE_FILES.tini, pressedImg: PALACE_FILES.tiniB, msg: 0xe9, // число: (0x12, 0x1cf), 0xe9
      label: { font: FONT, text: x => x.res.str('BLDTEXT_gSacrifice') }, when: x => num(x, 'bld.pyramid.sacrifice') !== null, command: x => ({ type: 'sacrifice', ...at(x) }), help: helpText('HTLE_GT_Bld_SacrificeB') },
  ];
}

const MKER = 'data/panel/bldstat/newc/heavy/mker1.raw'; // DAT_085acf80 — фон cVOAdjustableNumber
const KK31 = { img: 'data/panel/bldstat/newc/4all/kk31.raw', pressedImg: 'data/panel/bldstat/newc/4all/kk31b.raw' }; // DAT_085ad460 / 085ad400
const KK32 = { img: 'data/panel/bldstat/newc/4all/kk32.raw', pressedImg: 'data/panel/bldstat/newc/4all/kk32b.raw' }; // DAT_085ad3a0 / 085ad340
const ADJ = { x: 0x62, y: 0x18c, w: 0x2e, h: 0x18, textX: 0x1d, textY: 4, upX: 0x20, upY: 3, downY: 0xc }; // число: cVOBldPyramid ctor (0x62, 0x18c); FUN_080ffa80 (0x2e×0x18, кнопки (0x20, 3) / (0x20, 0xc)); vslot1 0x80ffee0 (x + 0x1d, y + 4)
/** cVOAdjustableNumber пирамиды: фон mker1 (AMask), число «%d» (PutText, выравнивание 2 — конец строки в x + 0x1d), кнопки
 *  kk31 (сообщение 0 — больше) и kk32 (1 — меньше). Число — место 'bld.pyramid.slaves' (нет источника — поле пусто, маска). */
function adjustableNumber(b: Building): Element[] {
  const at = (x: PanelCtx, delta: number) => ({ type: 'educationCount' as const, tribe: x.tribe, province: x.province, building: b.index, delta });
  return [
    { kind: 'image', x: ADJ.x, y: ADJ.y, img: MKER, mode: 'key' },
    ruleField('bld.pyramid.slaves', () => ({ x: ADJ.x, y: ADJ.y + ADJ.textY, w: ADJ.textX, h: KK1_TEXT_H }), { kind: 'custom', files: () => [FONT], paint: (f, x, a) => {
      const v = x.values['bld.pyramid.slaves']?.(x);
      if (v === null || v === undefined) return;
      const font = x.res.font(FONT), s = String(v);
      putText(f, font, s, a.x + ADJ.x + ADJ.textX - textLength(font, s), a.y + ADJ.y + ADJ.textY);
    } }),
    { kind: 'button', id: 'bld-slaves-up', x: ADJ.x + ADJ.upX, y: ADJ.y + ADJ.upY, ...KK31, msg: 0, command: x => at(x, 1) },
    { kind: 'button', id: 'bld-slaves-down', x: ADJ.x + ADJ.upX, y: ADJ.y + ADJ.downY, ...KK32, msg: 1, command: x => at(x, -1) },
  ];
}
const KK1_TEXT_H = 0xc; // число: высота строки small_black.mft с выносными (как bldValueRects)

function pyramid(c: PanelCtx, b: Building): Element[] {
  const out: Element[] = [nextCaste(b, 10), label('BLDTEXT_days_left', 0x46, 0x12a), label('BLDTEXT_gEducate', 0x23, 400)]; // число: vslot1
  out.push({ kind: 'image', x: 0xf, y: 0x146, img: PALACE_FILES.emkeret, mode: 'key' }); // число: (0xf, 0x146)
  // cVOBldPyramid 0x80efe60: +0x460 MIB HTLE_GT_Bld_PyrMIB, +0x50c портрет _PyramydManPic, +0x760 (0xf, 0x128) _DaysLeft, +0x7f8
  // cVOAdjustableNumber (0x62, 0x18c, 0x2e×0x18) _EduCount; vslot6 0x80f0660: Sacrifice +0x670 _SacrificeB, Ceremony — ceremonyHelpText
  out.push(...mib(c, b, 'HTLE_GT_Bld_PyrMIB'));
  out.push(...manPic(0x12, 0x149, b.school?.educatedCaste ?? NONE, 'HTLE_GT_Bld_PyramydManPic')); // число: cVOBldManPic (0x12, 0x149)
  out.push(...gadget({ x: 0xf, y: 0x128, bg: KK1, value: 'bld.daysLeft', help: 'HTLE_GT_Bld_DaysLeft' })); // число: (0xf, 0x128)
  out.push(helpArea({ x: ADJ.x, y: ADJ.y, w: ADJ.w, h: ADJ.h }, 'HTLE_GT_Bld_EduCount'));
  // Ceremony / Sacrifice (этап 9): доступность — правила магии через места 'bld.pyramid.*' (нет источника — заглушка, поле todo)
  if (c.values['bld.pyramid.ceremony'] && c.values['bld.pyramid.sacrifice']) out.push(...pyramidButtons(b));
  else out.push(todo('pyramid.buttons', 0x12, 0x1b1, PALACE_FILES.tini, { h: 0x3c })); // число: Ceremony (0x12, 0x1b1), Sacrifice (0x12, 0x1cf)
  out.push(...adjustableNumber(b));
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
    default: return []; // scroll, monsta: кнопки — у 'super' (тот же vslot6); men — bld-men.ts
  }
}

export const OTHER_FILES: readonly string[] = [KCS1, EIKON, KATAPLT, MKER, KK31.img, KK31.pressedImg, KK32.img, KK32.pressedImg, ...Object.values(HOSP_ICONS), ...WEAP_ICONS, ...Object.values(ANIMAL_ICON)];
