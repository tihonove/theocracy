// Этап 53, кусок 4: захват курсора (Pointer Lock) — логика без DOM (stages/53-wide-screen/out/design.md §7); main.ts только
// подключает события браузера и выполняет ответы ('request' — requestPointerLock, 'exit' — exitPointerLock).
// - Курсор игры под захватом — виртуальный: точка логического кадра W×600, движется на movementX/Y, делённые на масштаб k
//   страницы (дробь копится — медленное движение не теряется), прижата к активной области (провинция — весь кадр, экраны
//   800×600 — картинка по центру: курсор не уходит в заполнитель). Игре — точка ⌊x⌋, ⌊y⌋ через тот же AppSession.input.
// - «Режим захвата» (wanted) включает пользователь: кнопкой или входом в полный экран (тогда он и снимается выходом из полного
//   экрана). Захват потерян, режим включён — первый щелчок по canvas возвращает захват и игре не идёт (и его отпускание).
// - Escape: браузер по Esc снимает захват / полный экран и не всегда отдаёт странице keydown. Потеря не нашей просьбой, при
//   фокусе, без настоящего keydown Escape в окне LOCK.escWindowMs (до потери или после неё, пока окно не кончилось) — игре одно
//   нажатие Escape (lockPoll); вторая потеря в том же окне (захват + полный экран одним Esc) — то же нажатие. Потеря фокуса
//   (Alt+Tab) и своя просьба — без Escape. Время — параметром (мс), для тестов.
import { centerShift, LOCK, MODES } from './web-mode.ts';

const FRAME_H = MODES.web.frame.h;

/** Активная область курсора: x ∈ [x0, x1), y ∈ [0, h). */
export interface Area { x0: number; x1: number; h: number; /** Этап 102: полоса иконки полного экрана в углу кадра — на её высоте курсор ходит вправо до x1 кадра. */ corner?: { y0: number; x1: number } | null }
/** Что потеряно: захват курсора или полный экран. */
export type LossKind = 'lock' | 'fs';

export interface PointerLock {
  /** Режим захвата включён пользователем (кнопкой или полным экраном). */
  wanted: boolean;
  /** Режим включён входом в полный экран — выход из него режим снимает. */
  byFs: boolean;
  /** Захват есть (document.pointerLockElement — canvas). */
  locked: boolean;
  /** Виртуальный курсор (дробный) в логическом кадре. */
  x: number; y: number;
  /** Своя просьба снять захват / полный экран: ближайшая такая потеря — без Escape. */
  own: Record<LossKind, boolean>;
  /** Время последнего настоящего keydown Escape. */
  escAt: number | null;
  /** Время засчитанной потери (окно отсечки дубля). */
  lossAt: number | null;
  /** Ждёт окончания окна: Escape игре, если до конца окна не придёт настоящий keydown. */
  pending: boolean;
  /** Кнопки, чьё нажатие вернуло захват: отпускание игре не идёт. */
  swallow: Set<number>;
}

export const createPointerLock = (): PointerLock => ({
  wanted: false, byFs: false, locked: false, x: 0, y: 0, own: { lock: false, fs: false }, escAt: null, lossAt: null,
  pending: false, swallow: new Set(),
});

/** Активная область в кадре шириной w: провинция (слой province) — весь кадр; экраны 800×600 — картинка по центру
 *  [cx, w − cx) (заполнитель — нет). */
export function lockArea(w: number, province: boolean, corner?: Area['corner']): Area {
  const cx = province ? 0 : centerShift(w);
  return { x0: cx, x1: w - cx, h: FRAME_H, ...(corner ? { corner } : {}) };
}

/** Точка игры. */
export const lockPoint = (s: PointerLock): { x: number; y: number } => ({ x: Math.floor(s.x), y: Math.floor(s.y) });

/** Захват получен: курсор — с последней настоящей точки мыши (AppSession.rawPointer). */
export function lockAcquired(s: PointerLock, p: { x: number; y: number }): void {
  s.locked = true; s.x = p.x; s.y = p.y;
}

/** Относительное движение мыши (movementX/Y — пикс. страницы) при масштабе k → новая точка игры. */
export function lockMove(s: PointerLock, dx: number, dy: number, k: number, a: Area): { x: number; y: number } {
  s.y = Math.min(a.h - 1, Math.max(0, s.y + dy / k));
  const x1 = a.corner && s.y >= a.corner.y0 ? Math.max(a.x1, a.corner.x1) : a.x1;
  s.x = Math.min(x1 - 1, Math.max(a.x0, s.x + dx / k));
  return lockPoint(s);
}

/** Смена ширины кадра (resize): как сырая точка сессии — сдвиг на прибавку центра d, прижат к [0, w − 1]. */
export function lockResize(s: PointerLock, d: number, w: number): void {
  s.x = Math.min(w - 1, Math.max(0, s.x + d));
}

/** Нажатие кнопки мыши: 'virtual' — игре в точке курсора; 'relock' — вернуть захват, игре не идёт; 'plain' — как без захвата. */
export function lockDown(s: PointerLock, button: number): 'virtual' | 'relock' | 'plain' {
  if (s.locked) return 'virtual';
  if (!s.wanted) return 'plain';
  s.swallow.add(button);
  return 'relock';
}

/** Отпускание: 'swallow' — нажатие вернуло захват, игре не идёт; иначе как у нажатия. */
export function lockUp(s: PointerLock, button: number): 'virtual' | 'swallow' | 'plain' {
  if (s.swallow.delete(button)) return 'swallow';
  return s.locked ? 'virtual' : 'plain';
}

/** Снять захват своей просьбой (если он есть). */
function exitLock(s: PointerLock): 'exit' | null {
  if (!s.locked) return null;
  s.own.lock = true;
  return 'exit';
}

/** Кнопка «захват курсора»: включить режим (и попросить захват) или выключить (и снять захват). */
export function lockToggle(s: PointerLock): 'request' | 'exit' | null {
  if (!s.wanted) { s.wanted = true; return 'request'; }
  s.wanted = false; s.byFs = false;
  return exitLock(s);
}

/** Снять захват по своей просьбе страницы (замечание 64: полоса ошибки сохранения — мышь нужна для её кнопок). Режим захвата
 *  не меняется: вернуть — щелчок по кадру; потеря — своя, Escape игре не синтезируется. 'exit' — вызвать document.exitPointerLock. */
export function lockRelease(s: PointerLock): 'exit' | null { return exitLock(s); }

/** Вошли в полный экран: режим захвата включается им (если не включён кнопкой). true — просить захват. */
export function lockFsEntered(s: PointerLock): boolean {
  if (!s.wanted) { s.wanted = true; s.byFs = true; }
  return !s.locked;
}

/** Своя просьба выйти из полного экрана (Alt+Enter, кнопка): эта потеря — без Escape. */
export function lockFsExitRequested(s: PointerLock): void { s.own.fs = true; }

/** Потерян захват или полный экран (pointerlockchange / fullscreenchange). Выход из полного экрана снимает режим, включённый
 *  им ('exit' — снять захват). Не своя просьба, фокус, нет keydown Escape в окне, не дубль — ждать окна (lockPoll). */
export function lockLost(s: PointerLock, kind: LossKind, now: number, focused: boolean): 'exit' | null {
  let r: 'exit' | null = null;
  if (kind === 'lock') s.locked = false;
  else if (s.byFs) { s.wanted = false; s.byFs = false; r = exitLock(s); }
  if (s.own[kind]) { s.own[kind] = false; return r; }
  if (focused && !within(s.escAt, now) && !within(s.lossAt, now)) { s.lossAt = now; s.pending = true; }
  return r;
}

const within = (t: number | null, now: number): boolean => t !== null && now - t <= LOCK.escWindowMs;

/** Настоящий keydown Escape (он сам идёт игре): потеря в окне — без синтеза. */
export function lockEscape(s: PointerLock, now: number): void { s.escAt = now; s.pending = false; }

/** Окно потеряло фокус (blur, вкладка скрыта): ждущий Escape отменён. */
export function lockBlur(s: PointerLock): void { s.pending = false; }

/** Каждый кадр: true — окно кончилось без настоящего keydown: игре одно нажатие Escape (key + keyup). */
export function lockPoll(s: PointerLock, now: number): boolean {
  if (!s.pending || now - s.lossAt! <= LOCK.escWindowMs) return false;
  s.pending = false;
  return true;
}
