// События ввода в координатах экрана игры (800×600): мышь и клавиши (у мыши — модификаторы, как cIntuition +0xb0:
// Shift 1 — добавить к выделению). Браузер их не знает — переводит приложение
// (src/app/main.ts) через canvasPoint и keyCodeOf.

export type InputEvent =
  | { kind: 'move'; x: number; y: number }
  /** lctrl — левый Ctrl нажат (матрица клавиш cIntuition +0x75: правый щелчок по карте — приказ без «forced», FUN_081e0510);
   *  нет поля — по квалификатору Ctrl (сторон не различает). Этап 69. */
  /** lshift — левый Shift нажат (+0x73: правый щелчок «идти» без рекурсии, FUN_081e0510; этап 69); нет поля — по квалификатору. */
  | { kind: 'down'; x: number; y: number; button: number; qualifier?: number; lctrl?: boolean; lshift?: boolean }
  | { kind: 'up'; x: number; y: number; button: number; qualifier?: number }
  /** rshift — «правый Shift нажат, левый нет» (матрица клавиш cIntuition +0x74 ≠ 0, +0x73 = 0; Alt + i FUN_081e1aa0 case 0x14);
   *  квалификатор Shift сторон не различает. Нет поля — правый не нажат. */
  | { kind: 'key'; code: number; qualifier: number; rshift?: boolean }
  /** Клавиша отпущена — для клавиш, которые держат (стрелки прокрутки: матрица клавиш cIntuition +0x3c + eKeyCode). */
  | { kind: 'keyup'; code: number };

export interface Box { left: number; top: number; width: number; height: number }

/** Точка окна браузера → точка экрана игры (canvas растянут: масштаб по размеру box), в пределах экрана. */
export function canvasPoint(clientX: number, clientY: number, box: Box, w: number, h: number): { x: number; y: number } {
  const x = Math.floor((clientX - box.left) * w / Math.max(1, box.width));
  const y = Math.floor((clientY - box.top) * h / Math.max(1, box.height));
  return { x: Math.min(w - 1, Math.max(0, x)), y: Math.min(h - 1, Math.max(0, y)) };
}
