// Выбор подпанелей выделенной постройки — cVOBldPanel FUN_080f9120 (при выделении) / FUN_080fa550 (обновление), 📖.
// Подпанели — дети cVOBldPanel (0, 0, 0xa0×0x21c); несколько могут стоять вместе (например, cVOBldSuper особой постройки и
// cVOBldMonsta), каждая со своей базой FUN_080e3ab0. Порядок проверок FUN_080f9120:
//   панель людей cVOBldMen (+0x7658) открыта — только она (FUN_080f6200; bld-men.ts, этап 16 — building.ts);
//   снос (+0xb9) — FUN_080fa880 убирает все подпанели;
//   стройка (+0xb8) — только cVOBldConstr;
//   иначе: Producer (vtable+0x7c шахта / +0x80 поле / +0x9c хижина), Processor (+0xa4), Store (+0xa8), School (+0xac /
//   +0xb0), Palace (тип 0x26), Hosp (+0xb4), Pyramid (+0xb8), HWeap (+0xc0), Weap (+0xc4), Animal (+0xa0), Super (+0xc8),
//   Scroll (тип 0x2e), Monsta (тип 0x2d), Men (тип 0x34 — Tent; FUN_080f6200).
import type { Building } from '../../../core/index.ts';
import type { Element, PanelCtx } from '../panel.ts';
import { COMMON_FILES, menByIndex, prov, WORK_RULE, baseButtons } from './bld-common.ts';
import { CONSTR_FILES, constrElements } from './bld-constr.ts';
import { isSchool, SCHOOL_FILES, schoolElements } from './bld-school.ts';
import { isProducer, processorElements, producerElements, storeElements, WORK_FILES } from './bld-work.ts';
import { OTHER_FILES, otherElements } from './bld-other.ts';
import { BLD_MEN_ALL_FILES, bldMenElements } from './bld-men.ts';
import { BOSSBLD, hasGovernor, mibCastes, palaceElements } from './palace.ts';
import { BLD_CLASSES } from './tables.gen.ts';

/** Подпанель дворца (palace.ts) с данными провинции. */
function palace(c: PanelCtx, b: Building): Element[] {
  const p = prov(c);
  if (!p) return [];
  const men = menByIndex(p);
  const castes = mibCastes(p, b, men);
  const inside = (cs: number) => b.workers.filter(i => men.get(i)?.caste === cs).length;
  const jv = c.values['province.jewels']?.(c);
  return [...palaceElements(c, b, { castes, inside, governor: hasGovernor(p, b.tribe, men.values()), jewels: typeof jv === 'number' ? jv : null,
    params: { governor: c.params?.EGY_DB_GOVERNOR_ARA ?? Infinity, ecenter: c.params?.JEWEL_TO_ECENTER ?? Infinity } }),
  ...baseButtons(c, b, WORK_RULE)]; // cVOBldPalace::vslot6 0x80ed640 — tkhg и dem как у базы
}

/** Имена подпанелей, которые FUN_080f9120 показывает у постройки (для тестов и документа). */
export function subPanelsOf(b: Building): string[] {
  if (b.unkB9) return [];
  if (b.underConstruction) return ['constr'];
  const k = BLD_CLASSES[b.type];
  if (!k) return [];
  const out: string[] = [];
  if (isProducer(b)) out.push('producer');
  if (k.processor) out.push('processor');
  if (k.store) out.push('store');
  if (isSchool(b)) out.push('school');
  if (b.type === BOSSBLD) out.push('palace');
  if (k.hosp) out.push('hosp');
  if (k.pyramid) out.push('pyramid');
  if (k.hweap) out.push('hweap');
  if (k.weap) out.push('weap');
  if (k.animal) out.push('animal');
  if (k.super) out.push('super');
  if (b.type === SCROLL) out.push('scroll');
  if (b.type === MONSTA) out.push('monsta');
  if (b.type === TENT) out.push('men');
  return out;
}
const SCROLL = 0x2e, MONSTA = 0x2d, TENT = 0x34; // число: типы построек (FUN_080f9120: vtable+0x14 == 0x2e / 0x2d / 0x34)

export function subPanelElements(c: PanelCtx, b: Building): Element[] {
  const out: Element[] = [];
  for (const s of subPanelsOf(b)) {
    switch (s) {
      case 'constr': out.push(...constrElements(c, b)); break;
      case 'producer': out.push(...producerElements(c, b)); break;
      case 'processor': out.push(...processorElements(c, b)); break;
      case 'store': out.push(...storeElements(c, b)); break;
      case 'school': out.push(...schoolElements(c, b)); break;
      case 'palace': out.push(...palace(c, b)); break;
      case 'men': out.push(...bldMenElements(c, b, c.ui.bldMenPage ?? 0)); break; // палатка: cVOBldMen сама (FUN_080f9120)
      default: out.push(...otherElements(s, c, b));
    }
  }
  return out;
}

export const BLD_SUB_FILES: readonly string[] = [...new Set([...COMMON_FILES, ...CONSTR_FILES, ...SCHOOL_FILES, ...WORK_FILES, ...OTHER_FILES, ...BLD_MEN_ALL_FILES])];

/** Имя типа постройки (для тестов и отчётов). */
import { BUILDING_TYPES as BT } from '../../../core/index.ts';
export const BUILDING_TYPES_OF = (t: number): string => BT[t] ?? String(t);
