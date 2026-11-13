// Подпанели остальных классов постройки (этап 14, кусок А4): Hosp, Pyramid, HWeap, Weap, Animal, Super (особые), Scroll,
// Monsta, Men (Tent). Пока — только кнопки базы по правилу cVOBldSuper::vslot6 0x80e41e0 ❓ (содержимое подпанелей не
// сделано — out/assumptions.md).
import type { Building } from '../../../core/index.ts';
import type { Element, PanelCtx } from '../panel.ts';
import { baseButtons, SUPER_RULE } from './bld-common.ts';

export function otherElements(kind: string, c: PanelCtx, b: Building): Element[] {
  void kind;
  return baseButtons(c, b, SUPER_RULE);
}

export const OTHER_FILES: readonly string[] = [];
