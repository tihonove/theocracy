// Подпанель школы и казармы cVOBldSchool (конструктор 0x80eb370, vslot6 0x80ec5f0, vslot1 0x80ec000, vslot2 0x80ec3c0,
// Notify 0x80ec3f0) — «обучение» критерия 7: постройки с vtable+0xac (School*) или +0xb0 (Barrack*), FUN_080f9120. 📖
//   vslot1: «BLDTEXT_gNext <имя касты>» (SCHOOL_CASTE_TEXT[educatedCaste], sprintf "%s %s") PutText small_black.mft
//     в (0xd, 0x112); BLDTEXT_days_left в (0x46, 0x12c); рамка newc/4all/emkeret.raw (AMask) в (0x39, 0x14c).
//   дети (конструктор): cVOBldMIB (0, 0x9b) — люди в постройке (касты [—, —, раб], FUN_080e16f0); cVOBldManPic (0x3c, 0x14f)
//     — портрет обучаемой касты (vtable+0xd8); cVOGadgetNumber (0xf, 0x128; фон kk1.raw) — дни до выпуска (School_DaysLeft —
//     правило, место 'bld.daysLeft'). cVOGadgetNumber (0x62, 0x1a0) и cVOGadgetValueLine создаются, но в дерево не входят.
//   vslot6: радио cVORadioB (0x28, 0x1a2; 3 в ряд, шаг — размер первой кнопки) — только у School3 (тип 0x18): favago (0x13),
//     banyasz (0x14), farmer (0xf), kezmu (0xe), epito (8); у Barracka1 (тип 0x1e): kardos (0x1a), dardas (1), nyilas (6).
//     Нажата кнопка обучаемой касты (FUN_080f9120) — только у School3: ветка типа 0x1e в FUN_080f9120 (0x80f96df…0x80f9a17)
//     жмёт кнопку из списка радио School3 (+0x3d54), а не своего (+0x3dd4) — у казармы нажатой нет ✅ кадры (ошибка оригинала). У казарм (vtable+0xb0) лучник (nyilas, третья кнопка) недоступен, если в
//     провинции нет готового Blacksmith (FUN_081ecad0(провинция, 5, 1) — тип 5, не стройка, не снос).
//   Notify 0xe0: обучать касту кнопки → vtable+0xdc (SetEducatedType) — команда setEducation. База: tkhg и dem (WORK_RULE).
import type { Building } from '../../../core/index.ts';
import type { Element, PanelCtx } from '../panel.ts';
import { baseButtons, FONT, gadget, helpArea, helpText, KK1, label, manPic, menByIndex, prov, WORK_RULE } from './bld-common.ts';
import { mibCastes, mibElements, PALACE_FILES } from './palace.ts';
import { BLD_CLASSES, SCHOOL_CASTE_TEXT } from './tables.gen.ts';

const NONE = 0x2a; // число: каста '*' — нет
const SCHOOL3 = 0x18, BARRACKA1 = 0x1e, BLACKSMITH = 5; // число: типы построек (FUN_080f9120 / cVOBldSchool::vslot6; FUN_081ecad0(…, 5, …))
const R = 'data/panel/bldstat/school/radios/';
/** Радио по типу: [картинка, нажатая, каста] — Notify 0xe0 (порядок кнопок = индекс сообщения). */
export const SCHOOL_RADIOS: Readonly<Record<number, readonly (readonly [string, string, number])[]>> = {
  [SCHOOL3]: [[`${R}favago0.raw`, `${R}favago1.raw`, 0x13], [`${R}banyasz0.raw`, `${R}banyasz1.raw`, 0x14], [`${R}farmer0.raw`, `${R}farmer1.raw`, 0xf], // число: Notify 0xe0, тип 0x18: 0→0x13, 1→0x14, 2→0xf
    [`${R}kezmu0.raw`, `${R}kezmu1.raw`, 0xe], [`${R}epito0.raw`, `${R}epito1.raw`, 8]], // число: 3→0xe, 4→8
  [BARRACKA1]: [[`${R}kardos0.raw`, `${R}kardos1.raw`, 0x1a], [`${R}dardas0.raw`, `${R}dardas1.raw`, 1], [`${R}nyilas0.raw`, `${R}nyilas1.raw`, 6]], // число: тип 0x1e: 0→0x1a, 1→1, 2→6
};
const RADIO = { x: 0x28, y: 0x1a2, perRow: 3, msg: 0xe0 }; // число: cVORadioB (0x28, 0x1a2), 3 в ряд, сообщение 0xe0
/** Строки кнопок касты (FUN_080fbb70: +0x50 кнопок группы cVORadioB = HTLE_GT_Bld_SelectManPic1…8; лучник без
 *  оружейной — _SelectManPic6_Not); группа — HTLE_Choosethetypeyouwanttotrainhere (vslot6 0x80ec5f0): 3 в ряд × строк по числу кнопок (✅ память: School3 — 3×2, казарма — 3×1). */
const SELECT_MAN_PIC: Readonly<Record<number, string>> = { 0x13: 'HTLE_GT_Bld_SelectManPic1', 0x14: 'HTLE_GT_Bld_SelectManPic2', 0xf: 'HTLE_GT_Bld_SelectManPic3', // число: касты
  0xe: 'HTLE_GT_Bld_SelectManPic4', 8: 'HTLE_GT_Bld_SelectManPic5', 6: 'HTLE_GT_Bld_SelectManPic6', 0x1a: 'HTLE_GT_Bld_SelectManPic7', 1: 'HTLE_GT_Bld_SelectManPic8' }; // число: касты
const ARCHER_CASTE = 6; // число: каста лучника
const ARCHER_SLOT = 2; // число: третья кнопка радио казармы (FUN_080f9120: this + 0x3dd4, шаг 2)

export const isSchool = (b: Building): boolean => { const k = BLD_CLASSES[b.type]; return !!k?.school || !!k?.barrack; };

/** Есть ли в провинции готовый Blacksmith (IsThereBuilding FUN_081ecad0(провинция, 5, 1): любое племя, не стройка, не снос). */
export const hasBlacksmith = (c: PanelCtx): boolean => !!prov(c)?.buildings.some(x => x.type === BLACKSMITH && !x.underConstruction && !x.unkB9);

export function schoolElements(c: PanelCtx, b: Building): Element[] {
  const p = prov(c);
  if (!p) return [];
  const out: Element[] = [];
  const caste = b.school?.educatedCaste ?? NONE;
  const name = SCHOOL_CASTE_TEXT[caste];
  // vslot1 (сама подпанель — раньше детей)
  out.push({ kind: 'text', x: 0xd, y: 0x112, font: FONT, text: x => `${x.res.str('BLDTEXT_gNext')} ${name ? x.res.str(name) : ''}` }); // число: vslot1 (0xd, 0x112)
  out.push(label('BLDTEXT_days_left', 0x46, 0x12c)); // число: vslot1 (0x46, 300)
  out.push({ kind: 'image', x: 0x39, y: 0x14c, img: PALACE_FILES.emkeret, mode: 'key' }); // число: vslot1 (0x39, 0x14c)
  // дети
  const men = menByIndex(p);
  out.push(...mibElements(c, b, mibCastes(p, b, men), { x: 0, y: 0x9b }, cs => b.workers.filter(i => men.get(i)?.caste === cs).length)); // число: cVOBldMIB (0, 0x9b)
  // этап 24, кусок В2 — cVOBldSchool 0x80eb370: +0x460 MIB, +0x50c портрет HTLE_SchoolManPic, +0x580 (0xf, 0x128) HTLE_DaysLeft;
  // vslot6 0x80ec5f0: группы переключателей cVORadioB +0xec0 / +0xf40 — HTLE_Choosethetypeyouwanttotrainhere (кнопки — без своей)
  out.push(...manPic(0x3c, 0x14f, caste, 'HTLE_SchoolManPic')); // число: cVOBldManPic (0x3c, 0x14f)
  out.push(...gadget({ x: 0xf, y: 0x128, bg: KK1, value: 'bld.daysLeft', help: 'HTLE_DaysLeft' })); // число: cVOGadgetNumber (0xf, 0x128)
  const radios = SCHOOL_RADIOS[b.type];
  if (radios) {
    const first = radios[0]![0];
    const barrack = !!BLD_CLASSES[b.type]?.barrack;
    const disabledArcher = barrack && !hasBlacksmith(c);
    out.push(helpArea(x => { const i0 = x.res.has(first) ? x.res.image(first) : { width: 0, height: 0 };
      return { x: RADIO.x, y: RADIO.y, w: i0.width * RADIO.perRow, h: i0.height * Math.ceil(radios.length / RADIO.perRow) }; }, 'HTLE_Choosethetypeyouwanttotrainhere'));
    radios.forEach(([img, img1, cs], i) => {
      const w = c.res.has(first) ? c.res.image(first).width : 0, h = c.res.has(first) ? c.res.image(first).height : 0; // cVORadioB: шаг — размер первой кнопки
      out.push({ kind: 'button', id: `bld-edu-${cs}`, x: RADIO.x + (i % RADIO.perRow) * w, y: RADIO.y + Math.floor(i / RADIO.perRow) * h,
        img: caste === cs && !barrack ? img1 : img, pressedImg: img1, msg: RADIO.msg, // казарма: нажатой нет ✅ кадры a4-s6/a4-s3 — FUN_080f9120 жмёт кнопку из списка School3 (+0x3d54), не своего (+0x3dd4)
        disabled: i === ARCHER_SLOT && disabledArcher ? () => true : undefined, help: helpText(cs === ARCHER_CASTE && disabledArcher ? 'HTLE_GT_Bld_SelectManPic6_Not' : SELECT_MAN_PIC[cs] ?? 'HTLE_Choosethetypeyouwanttotrainhere'),
        command: x => ({ type: 'setEducation', tribe: x.tribe, province: x.province, building: b.index, caste: cs }) });
    });
  }
  out.push(...baseButtons(c, b, WORK_RULE));
  return out;
}

export const SCHOOL_FILES: readonly string[] = [PALACE_FILES.emkeret, KK1, FONT, ...Object.values(SCHOOL_RADIOS).flatMap(r => r.flatMap(([a, b]) => [a, b]))];
