// Геометрия карты провинции: шахматная изометрическая сетка клеток, проекция клетка ↔ мир ↔ экран, попадание.
// Источник — код вида theocracy.real (📖, адреса в комментариях), проекция сверена с кадром эталона ✅
// (tests/province-view.test.ts: земля кадра province-new совпадает по всей карте).
//
// Сетка (cMap::SetupMap 0x8077ad0, клетка 15 байт по адресу cMap+0x40040): H строк, в чётной W клеток, в нечётной W+1;
// индекс клетки (x, y) = W·y + x + (y >> 1) (FUN_08078330, FUN_08075620).
// Мир — пиксели ближнего вида (вид 0): клетка CELL_W×CELL_H (cMap +0x40064 = 0x60, +0x40068 = 0x3c — конструктор
// cMap 0x8078590). Прямоугольник клетки (x, y) в мире — FUN_081b0a10 (прямоугольник постройки при w = h = 1):
//   left = x·CELL_W − (y нечётная ? CELL_W/2 : 0), top = y·CELL_H/2 − CELL_H/2; центр ромба — (left + CELL_W/2, y·CELL_H/2).
// Тот же вид рисует землю (FUN_08075f40) и людей (FUN_08148720) обходом строк сверху вниз, клеток слева направо.
// Люди стоят на своей, в 3 раза более мелкой сетке «матрицы людей» (cManMatrix, cMap+0x40098; FUN_0814b2a0):
// клетка MAN_W×MAN_H = 0x20×0x14 (ближний вид), 6×4 (дальний); центр клетки (mx, my) — (mx·MAN_W − (my нечётная ? MAN_W/2 : 0)
// + MAN_W/2, my·MAN_H/2) (FUN_080991d0 — прямоугольник человека, FUN_08148720 — обход).
// Экран = мир − камера (cProvince+0x40dc0/+0x40dc4, поле Province.viewX/viewY сохранения) + левый верхний угол окна карты.

export const CELL_W = 0x60; // число: ширина клетки ближнего вида, cMap+0x40064 (конструктор cMap 0x8078590)
export const CELL_H = 0x3c; // число: высота клетки ближнего вида, cMap+0x40068 (там же)
export const MAN_W = 0x20; // число: клетка матрицы людей, ближний вид (FUN_0814b2a0: +0x40)
export const MAN_H = 0x14; // число: то же, +0x44
export const MAN_PER_CELL_X = 3; // число: людских клеток на клетку карты по x (FUN_08075620: x / 3)
export const MAN_ROWS_PER_PAIR = 6; // число: людских строк на две строки карты (FUN_08075620: (y / 6)·2)

export interface Pt { x: number; y: number }
export interface Rect { x: number; y: number; w: number; h: number }

/** Сетка клеток в размерах движка: W клеток в чётной строке, H строк. */
export interface Grid { w: number; h: number }

export const rowLen = (g: Grid, y: number): number => g.w + (y & 1);
export const inGrid = (g: Grid, x: number, y: number): boolean => x >= 0 && y >= 0 && y < g.h && x < rowLen(g, y);
export const cellIndex = (g: Grid, x: number, y: number): number => g.w * y + x + (y >> 1);

/** Левый верхний угол прямоугольника клетки (x, y) в мире (FUN_081b0a10 при w = h = 1). */
export function cellTopLeft(x: number, y: number, cw = CELL_W, ch = CELL_H): Pt {
  return { x: x * cw - (y & 1 ? cw >> 1 : 0), y: y * (ch >> 1) - (ch >> 1) };
}
/** Центр ромба клетки (x, y) в мире. */
export function cellCenter(x: number, y: number, cw = CELL_W, ch = CELL_H): Pt {
  const p = cellTopLeft(x, y, cw, ch);
  return { x: p.x + (cw >> 1), y: p.y + (ch >> 1) };
}

/**
 * Клетка шахматной сетки, в ромб которой попадает точка мира (обратное к cellCenter): строка-кандидат по y, затем
 * выбор между соседями по расстоянию в метрике ромба |dx|/(cw/2) + |dy|/(ch/2). Своё решение (❓ функцию попадания
 * оригинала не разбирали; проверяется тестом как обратная к проекции): границы ромбов — те же диагонали.
 */
export function cellAt(wx: number, wy: number, cw = CELL_W, ch = CELL_H): Pt {
  const hw = cw >> 1, hh = ch >> 1;
  const r0 = Math.floor(wy / hh);
  let best: Pt = { x: 0, y: 0 }, bd = Infinity;
  for (const y of [r0, r0 + 1]) {
    const off = y & 1 ? -hw : 0;
    const x = Math.floor((wx - off) / cw);
    for (const xx of [x - 1, x, x + 1]) {
      const c = cellCenter(xx, y, cw, ch);
      const d = Math.abs(wx - c.x) * hh + Math.abs(wy - c.y) * hw;
      if (d < bd) { bd = d; best = { x: xx, y }; }
    }
  }
  return best;
}

/** Клетка карты под клеткой матрицы людей (FUN_08075620 / FUN_08099a30: таблица поправок 0x865a420 строится при
 *  запуске — здесь та же клетка находится геометрией: ромб карты, содержащий центр людской клетки) 📖❓. */
export function manCellToMapCell(mx: number, my: number): Pt {
  const c = cellCenter(mx, my, MAN_W, MAN_H);
  return cellAt(c.x, c.y);
}

/**
 * Обход клеток окна, как в FUN_08075f40 / FUN_08148720: строки сверху вниз, в строке клетки слева направо; для каждой
 * клетки, чей прямоугольник задевает окно (с запасом `extraBelow` пикселей вниз — у людей 3·MAN_H), — левый верхний
 * угол её прямоугольника на экране. Оригинал находит первую и последнюю клетку разбором угловых точек по полуклеткам
 * (с запасом: строка −2, клетка −1); здесь границы считаются по проекции cellTopLeft — порядок и места те же ✅
 * (кадры провинции при разных положениях камеры).
 */
export function walkCells(view: Pt, win: Rect, cw: number, ch: number, visit: (x: number, y: number, sx: number, sy: number) => void, extraBelow = 0): void {
  const hw = cw >> 1, hh = ch >> 1;
  const r0 = Math.floor(view.y / hh) - 1, r1 = Math.floor((view.y + win.h + extraBelow) / hh) + 1;
  for (let r = r0; r <= r1; r++) {
    const off = r & 1 ? hw : 0;
    const c0 = Math.floor((view.x + off) / cw) - 1, c1 = Math.floor((view.x + win.w + off) / cw) + 1;
    for (let c = c0; c <= c1; c++) {
      const t = cellTopLeft(c, r, cw, ch);
      const sx = win.x + t.x - view.x, sy = win.y + t.y - view.y;
      if (sx + cw <= win.x || sx >= win.x + win.w || sy + ch <= win.y || sy >= win.y + win.h + extraBelow) continue;
      visit(c, r, sx, sy);
    }
  }
}

/** Масштаб вида провинции: ближний (вид 0) и дальний (вид 1). Клетки — cMap+0x40064…+0x40070 (конструктор cMap
 *  0x8078590: 0x60, 0x3c, 0x12, 0xc); клетка людей — cManMatrix +0x40/+0x44 и +0x48/+0x4c (FUN_0814b2a0). */
export interface Scale {
  id: 'near' | 'far';
  cw: number; ch: number;
  mw: number; mh: number;
}
export const NEAR: Scale = { id: 'near', cw: CELL_W, ch: CELL_H, mw: MAN_W, mh: MAN_H };
export const FAR: Scale = { id: 'far', cw: 0x12, ch: 0xc, mw: 6, mh: 4 }; // число: клетки дальнего вида (cMap 0x8078590, FUN_0814b2a0)
