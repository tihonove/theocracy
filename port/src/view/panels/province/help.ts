// Подсказки под курсором на панелях провинции (этап 24, кусок В2): строка GetHelpText (+0x50 объекта = запись .sdb) и
// область объекта без своей картинки в порте. Что под курсором и когда строка в полосе — app/hover-help.ts.
import type { Rect } from '../../frame.ts';
import type { Element, PanelCtx } from '../panel.ts';

/** Строка подсказки по ключу english.sdb (нет записи — null). */
export const helpText = (key: string) => (c: PanelCtx): string | null => (c.res.sdb().entries.some(e => e.key === key) ? c.res.str(key) : null);

/** Область подсказки объекта: прямоугольник объекта (относительно панели) и ключ +0x50 (или функция ключа). */
export const helpArea = (rect: Rect | ((c: PanelCtx) => Rect), key: string | ((c: PanelCtx) => string | null), when?: (c: PanelCtx) => boolean): Element =>
  ({ kind: 'help', rect, text: typeof key === 'string' ? helpText(key) : c => { const k = key(c); return k ? helpText(k)(c) : null; }, ...(when ? { when } : {}) });

/** Объект cVOBldMIB — 0xa0×0x74 у всех конструкторов подпанелей (cVOBldProducer 0x80e4570, …School 0x80eb370 и др.). */
export const MIB_W = 0xa0, MIB_H = 0x74; // число: cVOBldMIB(…, {0, y, 0xa0, 0x74})
