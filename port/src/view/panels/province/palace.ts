// Подпанель дворца cVOBldPalace (конструктор 0x80ecb10, vslot6 0x80ed640, vslot1 0x80edb40, Notify 0x80edee0) — она же
// панель обучения: дворец — cSchoolBuilding (учит разведчика 0x1f или торговца 0x20). Всё относительно панели постройки
// (подпанели cVOBldPanel — в (0, 0, 0xa0×0x21c)), 📖; кадры bld (храм = Bossbld) трёх состояний — out/scenarios.md.
//   vslot1: «BLDTEXT_gNext <имя касты>» (SCHOOL_CASTE_TEXT[educatedCaste]) PutText small_black.mft в (10, 0x112);
//     BLDTEXT_days_left в (0x46, 0x12a); рамка data/panel/bldstat/newc/4all/emkeret.raw (AMask) в (0x12, 0x147).
//   дети: cVOBldMIB (0, 0x9b) — люди в постройке (bldMib ниже); cVOBldManPic (0x14, 0x149) — портрет обучаемой касты
//     (vslot1 0x80e0740: фон CASTE_ICON_BG[каста % 3] и CASTE_ICONS[каста], AMask; каста > 0x29 — ничего);
//     кнопки tinibutt.raw с надписью: Governor (0x12, 0x1ab; 0xdf) — пока в провинции нет живого наместника (vtable+0x108
//     0x828f710), недоступна, если не хватает драгоценностей (+0x110: EGY_DB_GOVERNOR_ARA − казна); Upgrade (0x12, 0x1c7;
//     0xe7) — пока не улучшен (+0x70 upgraded), недоступна, если казна < JEWEL_TO_ECENTER (+0x74);
//     cVOGadgetNumber (0x12, 0x128; фон kk1.raw) — дни до выпуска (School_DaysLeft — правило, место 'bld.daysLeft');
//     cVORadioB (0x44, 0x148; 3 в ряд) — spy0/spy1.raw, trader0/trader1.raw (0xe0: обучать 0x1f / 0x20).
//   база FUN_080e3ab0: dem.raw (0x2f, 0x1f5) — если не шахта (+0x7c), не +0xc8 и не провинция +0xb4 ❓; tkhg.raw (7, 0x1f5)
//     — если внутри есть люди (vslot6: счётчик по +0x94) ❓ условие счёта не разобрано — берём «есть кто-то».
// Не сделано (❓): cVOAdjustableNumber (0x62, 0x1a0) и cVOGadgetValueLine (0x61, 0x172) создаются, но в дерево не входят.
import type { Building, Province } from '../../../core/index.ts';
import type { Frame } from '../../frame.ts';
import { blit } from '../../frame.ts';
import { putText, textLength } from '../../text.ts';
import type { Element, PanelCtx } from '../panel.ts';
import { BLD_CLASSES, CASTE_ICON_BG, CASTE_ICONS, MIB_SLOTS, SCHOOL_CASTE_TEXT } from './tables.gen.ts';
import { helpArea, MIB_H, MIB_W } from './help.ts';

declare module '../../../core/command.ts' {
  interface CommandMap {
    /** Школа/дворец: какую касту учить (cVOBldPalace::Notify 0xe0 → vtable+0xdc постройки, SetEducatedType). Этап 7. */
    setEducation: { tribe: number; province: number; building: number; caste: number };
    /** Дворец: купить наместника (0xdf → vtable+0x10c Palace_BuyGovernor). Этап 7. */
    buyGovernor: { tribe: number; province: number; building: number };
    /** Дворец → Education Centre (0xe7 → vtable+0x78). Этап 7. */
    upgradePalace: { tribe: number; province: number; building: number };
    /** Люди в постройке: кнопки −/+ касты в cVOBldMIB (Notify 0x80e1f70: 0xc6 + 2·k — убрать, 0xc7 + 2·k — послать свободного
     *  человека касты; труба 0x1d — человек, постройка). Этап 7 выбирает человека. */
    assignMen: { tribe: number; province: number; building: number; caste: number; add: boolean };
  }
}

const FONT = 'data/fonts/small_black.mft';
export const PALACE_FILES = {
  emkeret: 'data/panel/bldstat/newc/4all/emkeret.raw', kk1: 'data/panel/bldstat/newc/4all/kk1.raw',
  tini: 'data/panel/bldstat/4all/tinibutt.raw', tiniB: 'data/panel/bldstat/4all/tinibuttb.raw',
  spy: ['data/panel/bldstat/school/radios/spy0.raw', 'data/panel/bldstat/school/radios/spy1.raw'],
  trader: ['data/panel/bldstat/school/radios/trader0.raw', 'data/panel/bldstat/school/radios/trader1.raw'],
  embk: 'data/panel/bldstat/4all/embk.raw', sz1: 'data/panel/bldstat/4all/sz1.raw',
  pg1: ['data/panel/bldstat/pyram/pg1.raw', 'data/panel/bldstat/pyram/pg1b.raw'], pg2: ['data/panel/bldstat/pyram/pg2.raw', 'data/panel/bldstat/pyram/pg2b.raw'],
} as const;
export const BOSSBLD = 0x26; // число: тип дворца (Bossbld, cVOBldPanel FUN_080f9120: vtable+0x14 == 0x26)
const SPY = 0x1f, TRADER = 0x20, GOVERNOR = 7, SLAVE = 0x19, NONE = 0x2a, BUILDER = 8; // число: касты (CASTES загрузчика), 0x2a — '*'
const NO_RESOURCE = 7; // число: vtable+0x18 = 7 — не производит
const GHOST = 10, DYING = 2; // число: Man.doing — призрак / умирает (vslot64 0x828f710: piVar3[0x47] != 2 && != 10)
const CASTE_MAX = 0x29; // число: cVOBldManPic::vslot1 — каста > 0x29 не рисуется

/** Касты блока «люди в постройке» (cVOBldMIB, FUN_080e16f0): стройка — [строитель, —, раб]; дворец — [наместник, если
 *  он внутри, —, раб]; школа и казарма (vtable+0xac / +0xb0) — [—, —, раб]; прочие — +0xba (BLD_CLASSES.castes,
 *  .data конструктора типа; нет — все «*»). */
export function mibCastes(p: Province, b: Building, byIndex: Map<number, { caste: number }>): number[] {
  void p;
  if (b.underConstruction) return [BUILDER, NONE, SLAVE];
  const k = BLD_CLASSES[b.type];
  if (k?.school || k?.barrack) return [NONE, NONE, SLAVE];
  if (b.type === BOSSBLD) return [b.workers.some(i => byIndex.get(i)?.caste === GOVERNOR) ? GOVERNOR : NONE, NONE, SLAVE];
  return [...(k?.castes ?? [NONE, NONE, NONE])];
}

/** Числа рабов «всегда парой» (FUN_080e16f0: FUN_081b7870 — стройка, производящая постройка (cProdBuilding: vslot19 — свой
 *  ресурс; ювелирная — золото/нефрит; Armourer — vslot18) или мастер — раб): у слотов с кастой раба +0x71 = 1 → «%d(%d)». Стройка — ещё
 *  третий слот (+0xa8). */
export function mibPairSlots(b: Building, castes: readonly number[]): boolean[] {
  const k = BLD_CLASSES[b.type];
  const prod = !!b.underConstruction || (k?.resource !== null && k?.resource !== undefined && k.resource < NO_RESOURCE) || !!k?.processor || !!k?.hweap; // hweap — cBld_Armourer::vslot18 (берёт дерево)
  return castes.map((cs, j) => (prod && cs === SLAVE) || (!!b.underConstruction && j === 2)); // число: 2 — третий слот (+0xa8)
}

/** Число cVOGadgetNumber без фона (vslot1 0x81708b0): ширина поля = цифр · ширина '0' (FUN_081707c0); текст прижат вправо
 *  с отступом 8 (+0x83); формат: значение < 0 — «----»; второе (+0x7b) больше — «%d(%d)», иначе «%d». */
export function gadgetText(value: number, second: number, alwaysPair = false): string {
  if (value < 0) return '----';
  return alwaysPair || second > value ? `${value}(${second})` : String(value);
}
const GADGET_MARGIN = 8, GADGET_FONT_H = 10; // число: cVOGadgetNumber +0x83 = 8, +0x81 = 10
const MIB_DIGITS = 3; // число: cVOBldMIB ctor — cVOGadgetNumber(…, 0, 3, …): 3 цифры

/** Блок cVOBldMIB (0, 0x9b): фон, значки каст, числа «внутри(назначено)», кнопки −/+ (pg1/pg2) — vslot1 0x80e1020, FUN_080e16f0. */
export function mibElements(c: PanelCtx, b: Building, castes: readonly number[], at: { x: number; y: number }, inside: (caste: number) => number,
  helpKey = 'HTLE_GT_Bld_MIB'): Element[] {
  // этап 24, кусок В2: объект cVOBldMIB (x, y, 0xa0×0x74 — все конструкторы подпанелей) — +0x50 подпанели (+0x460): обычно
  // HTLE_GT_Bld_MIB; производство — HTLE_ImportantMans, переработка — HTLE_ManinBuilding, пирамида — HTLE_GT_Bld_PyrMIB
  const out: Element[] = [helpArea({ x: at.x, y: at.y, w: MIB_W, h: MIB_H }, helpKey)];
  const pair = mibPairSlots(b, castes);
  out.push({ kind: 'image', x: at.x, y: at.y, img: PALACE_FILES.embk, mode: 'key' });
  out.push({ kind: 'image', x: at.x + 0xf, y: at.y + 0x16, img: PALACE_FILES.sz1, mode: 'key' }); // число: vslot1 (0xf, 0x16)
  const shown = castes.map((cs, j) => ({ cs, j })).filter(x => x.cs !== NONE);
  const slots = MIB_SLOTS[shown.length - 1] ?? [];
  shown.forEach(({ cs, j }, k) => {
    const sx = slots[k] ?? 0, icon = CASTE_ICONS[cs];
    if (icon) out.push({ kind: 'image', x: at.x + sx + 0xf, y: at.y + 0x16, img: icon, mode: 'key' }); // число: DAT_084c9000 + 0xf, y 0x16
    const assigned = b.assignedMen[cs] ?? 0, n = inside(cs);
    out.push({ kind: 'custom', files: () => [FONT], paint: (f, x, a) => {
      const font = x.res.font(FONT), s = gadgetText(n, assigned, pair[j]), w = textLength(font, '0') * MIB_DIGITS;
      putText(f, font, s, a.x + at.x + sx + 0x14 + w - (textLength(font, s) + GADGET_MARGIN), a.y + at.y + 0x56); // число: число (+0x14, 0x56)
    } });
    for (const [img, dy, msg] of [[PALACE_FILES.pg1, 0x54, 0xc6], [PALACE_FILES.pg2, 0x5e, 0xc7]] as const) // число: pg1 (+0x25, 0x54) 0xc6+2j, pg2 (+0x25, 0x5e) 0xc7+2j
      out.push({ kind: 'button', id: `mib-${msg + 2 * j}`, x: at.x + sx + 0x25, y: at.y + dy, img: img[0], pressedImg: img[1], msg: msg + 2 * j, repeat: 'bld', // число: кнопки (+0x25, …), сообщения через 2 (ctor); повтор — SetRepeatValues(5, 750, 40, 3000) ctor 0x80e0b00 (этап 38)
        command: x => ({ type: 'assignMen', tribe: x.tribe, province: x.province, building: b.index, caste: cs, add: msg === 0xc6 }), // число: 0xc6 — «добавить»: cVOBldMIB::Notify 0x80e1f70 — чётное сообщение (pg1, верхняя) ищет свободного → труба 0x1d (AssignMan), нечётное (pg2) — убрать ✅ кадры warn/governor (этап 31, кусок В)
        // этап 24, кусок В: +0x50 кнопок (конструктор cVOBldMIB 0x80e0b00): pg1 — HTLE_GT_Bld_SubType, pg2 — HTLE_GT_Bld_AddType 📖
        help: x => x.res.str(msg === 0xc6 ? 'HTLE_GT_Bld_SubType' : 'HTLE_GT_Bld_AddType') }); // число: 0xc6 — pg1
  });
  void c;
  return out;
}

/** Есть ли живой наместник племени в провинции (cBld_Bossbld::vslot64 0x828f710). */
export function hasGovernor(p: Province, tribe: number, men: Iterable<{ caste: number; tribe: number; cur: number[]; doing: number }>): boolean {
  for (const m of men) if (m.tribe === tribe && m.caste === GOVERNOR && (m.cur[0] ?? 0) > 0 && m.doing !== DYING && m.doing !== GHOST) return true;
  void p;
  return false;
}

export interface PalaceInfo { castes: number[]; inside: (caste: number) => number; governor: boolean; jewels: number | null; params: { governor: number; ecenter: number } }

/** Подпанель дворца (элементы относительно панели постройки). */
export function palaceElements(c: PanelCtx, b: Building, info: PalaceInfo): Element[] {
  const out: Element[] = [];
  const caste = b.school?.educatedCaste ?? NONE;
  const name = SCHOOL_CASTE_TEXT[caste];
  out.push({ kind: 'text', x: 10, y: 0x112, font: FONT, text: x => `${x.res.str('BLDTEXT_gNext')} ${name ? x.res.str(name) : ''}` }); // число: vslot1 (10, 0x112)
  out.push({ kind: 'text', x: 0x46, y: 0x12a, font: FONT, text: x => x.res.str('BLDTEXT_days_left') }); // число: (0x46, 0x12a)
  out.push({ kind: 'image', x: 0x12, y: 0x147, img: PALACE_FILES.emkeret, mode: 'key' }); // число: (0x12, 0x147)
  out.push(...mibElements(c, b, info.castes, { x: 0, y: 0x9b }, info.inside)); // число: cVOBldMIB (0, 0x9b)
  // этап 24, кусок В2 — cVOBldPalace 0x80ecb10: +0x50c портрет (0x14, 0x149) HTLE_GT_Bld_SchoolManPic, +0x760 число (0x12, 0x128)
  // HTLE_GT_Bld_DaysLeft, +0xdcc группа cVORadioB (0x44, 0x148) HTLE_GT_Bld_EduPullDown (кнопки шпион/торговец — её строка);
  // vslot6 0x80ed640: кнопка наместника +0x580 — sprintf(HTLE_GT_Bld_GovB_JewN, EGY_DB_GOVERNOR_ARA) (HTLE_GT_Bld_GovB тут же затёрт)
  const bg0 = CASTE_ICON_BG[0]!, kk1 = PALACE_FILES.kk1;
  out.push(helpArea(x => { const i = x.res.has(bg0) ? x.res.image(bg0) : { width: 0, height: 0 }; return { x: 0x14, y: 0x149, w: i.width, h: i.height }; }, 'HTLE_GT_Bld_SchoolManPic')); // число: (0x14, 0x149) — размер фона ❓
  out.push(helpArea(x => { const i = x.res.has(kk1) ? x.res.image(kk1) : { width: 0, height: 0 }; return { x: 0x12, y: 0x128, w: i.width, h: i.height }; }, 'HTLE_GT_Bld_DaysLeft')); // число: (0x12, 0x128)
  if (caste <= CASTE_MAX) out.push({ kind: 'custom', files: () => [CASTE_ICON_BG[caste % 3]!, CASTE_ICONS[caste]!].filter(Boolean), paint: (f: Frame, x, a) => { // число: % 3 — три фона 00bg1…3
    for (const img of [CASTE_ICON_BG[caste % 3], CASTE_ICONS[caste]]) if (img) { const i = x.res.image(img); blit(f, i, a.x + 0x14, a.y + 0x149, i.pal, 'key'); } // число: cVOBldManPic (0x14, 0x149)
  } });
  const jewels = info.jewels;
  const cmd = (type: 'buyGovernor' | 'upgradePalace') => (x: PanelCtx) => ({ type, tribe: x.tribe, province: x.province, building: b.index });
  if (!info.governor) out.push({ kind: 'button', id: 'bld-governor', x: 0x12, y: 0x1ab, img: PALACE_FILES.tini, pressedImg: PALACE_FILES.tiniB, msg: 0xdf, // число: (0x12, 0x1ab), 0xdf
    label: { font: FONT, text: x => x.res.str('BLDTEXT_gGovernor') }, disabled: () => jewels !== null && jewels < info.params.governor, command: cmd('buyGovernor'),
    help: x => (Number.isFinite(info.params.governor) ? x.res.str('HTLE_GT_Bld_GovB_JewN').replace('%d', String(info.params.governor)) : null) });
  if (!b.upgraded) out.push({ kind: 'button', id: 'bld-upgrade', x: 0x12, y: 0x1c7, img: PALACE_FILES.tini, pressedImg: PALACE_FILES.tiniB, msg: 0xe7, // число: (0x12, 0x1c7), 0xe7
    label: { font: FONT, text: x => x.res.str('BLDTEXT_gUpgrade') }, disabled: () => jewels !== null && jewels < info.params.ecenter, command: cmd('upgradePalace') });
  out.push({ kind: 'image', x: 0x12, y: 0x128, img: PALACE_FILES.kk1, mode: 'key' }); // число: cVOGadgetNumber (0x12, 0x128) — фон kk1.raw
  // число с фоном (cVOGadgetNumber::vslot1): справа с отступом 8, по вертикали (высота фона >> 1) − (10 >> 1); формат — gadgetText
  const kk = c.res.has(PALACE_FILES.kk1) ? c.res.image(PALACE_FILES.kk1) : { width: 0, height: 0 };
  out.push({ kind: 'value', name: 'bld.daysLeft', x: 0x12, y: 0x128 + (kk.height >> 1) - (GADGET_FONT_H >> 1), w: kk.width - GADGET_MARGIN, align: 'right', font: FONT, // число: cVOGadgetNumber (0x12, 0x128)
    format: v => (typeof v === 'number' ? gadgetText(v, 0) : v) }); // число: (0x12, 0x128)
  const spyW = c.res.has(PALACE_FILES.spy[0]) ? c.res.image(PALACE_FILES.spy[0]).width : 0; // cVORadioB: шаг = ширина первой кнопки (до загрузки — 0, только для списка файлов)
  ([[PALACE_FILES.spy, SPY, 0], [PALACE_FILES.trader, TRADER, spyW]] as const).forEach(([img, cs, dx]) => out.push({
    kind: 'button', id: `bld-edu-${cs}`, x: 0x44 + dx, y: 0x148, img: caste === cs ? img[1] : img[0], pressedImg: img[1], msg: 0xe0, // число: cVORadioB (0x44, 0x148), 0xe0
    command: x => ({ type: 'setEducation', tribe: x.tribe, province: x.province, building: b.index, caste: cs }), help: (x: PanelCtx) => x.res.str('HTLE_GT_Bld_EduPullDown'),
  }));
  return out;
}

export const PALACE_ALL_FILES: readonly string[] = [FONT, ...Object.values(PALACE_FILES).flat(), ...CASTE_ICONS.filter((x): x is string => !!x), ...CASTE_ICON_BG.filter((x): x is string => !!x)];
