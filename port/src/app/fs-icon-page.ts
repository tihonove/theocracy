// Этап 102, замечание 74: иконка полного экрана — кнопка страницы в обёртке кадра (#game: видна и в полном экране). Только DOM;
// место, рисунок, подпись — fs-icon.ts, вид — play.css #fs-icon, проверка — tests/e2e/launcher-102-game.spec.ts.
import type { Lang } from './launcher/i18n.ts';
import type { ModeId } from './web-mode.ts';
import { fsIconCorner, fsIconLabel, fsIconLive, fsIconPlace, fsIconRelease, fsIconSvg, onFsIcon, type FsIconPress } from './fs-icon.ts';

export interface FsIcon {
  /** Место по кадру (после раскладки) и вид по состоянию полного экрана. */
  place(): void;
  sync(): void;
  /** Угол в логическом кадре — докуда пускать курсор под захватом. */
  corner(): { x0: number; y0: number; x1: number } | null;
  /** Курсор игры под захватом (null — захвата нет): подсветка. */
  hover(p: { x: number; y: number } | null): void;
  /** Нажатие под захватом: true — на иконке, игре не идёт. */
  down(button: number, p: { x: number; y: number }): boolean;
  /** Отпускание (любое): true — игре не идёт. p — курсор под захватом или null. */
  up(button: number, p: { x: number; y: number } | null): boolean;
}

export function bootFsIcon(game: HTMLElement, screen: HTMLCanvasElement, o: { lang: Lang; mode: ModeId; toggle: () => void; /** Кадр закрыт слоем роликов: иконки нет (вид — play.css). */ covered: () => boolean }): FsIcon {
  const b = document.createElement('button'), pic = document.createElement('span'), tip = document.createElement('span');
  const press: FsIconPress = new Map();
  let corner: ReturnType<FsIcon['corner']> = null;
  const live = () => fsIconLive(corner, o.covered());
  b.type = 'button'; b.id = 'fs-icon'; b.lang = o.lang;
  b.hidden = !document.fullscreenEnabled; // полного экрана в браузере нет (iPhone) — нет и иконки
  pic.className = 'fs-icon-pic';
  tip.className = 'fs-icon-tip'; tip.setAttribute('aria-hidden', 'true'); // своя подсказка: title под захватом курсора браузер не показывает
  b.append(pic, tip);
  game.append(b);
  b.addEventListener('mousedown', e => { e.preventDefault(); press.set(e.button, 'page'); }); // фокус не берёт; отпускание — не игре
  b.addEventListener('click', () => { b.blur(); o.toggle(); }); // blur: Enter и пробел — игре
  // Enter и пробел в фокусе — кнопке, не игре (окно иначе отдаёт их игре и отменяет щелчок); Alt+Enter — странице, как всегда
  for (const k of ['keydown', 'keyup'] as const) b.addEventListener(k, e => { if ((e.key === 'Enter' || e.key === ' ') && !e.altKey) e.stopPropagation(); });
  const sync = () => {
    const fs = !!document.fullscreenElement, escHeld = !!(navigator as unknown as { keyboard?: { lock?: unknown } }).keyboard?.lock;
    const label = fsIconLabel(o.lang, { fs, mode: o.mode, escHeld });
    b.dataset.fs = fs ? 'exit' : 'enter';
    b.setAttribute('aria-label', label);
    tip.textContent = label;
    pic.innerHTML = fsIconSvg(fs);
  };
  sync();
  return {
    sync,
    place() {
      const s = screen.getBoundingClientRect(), g = game.getBoundingClientRect();
      const box = { x: s.left - g.left, y: s.top - g.top, w: s.width, h: s.height, gameH: g.height, h0: screen.height }, p = fsIconPlace(box);
      Object.assign(b.style, { left: `${p.left}px`, top: `${p.top}px`, width: `${p.size}px`, height: `${p.size}px` });
      corner = b.hidden ? null : fsIconCorner(box, p, screen.width);
    },
    corner: live,
    hover(p) { b.classList.toggle('is-locked', p !== null); b.classList.toggle('is-hot', p !== null && onFsIcon(live(), p)); },
    down(button, p) {
      if (button !== 0 || !onFsIcon(live(), p)) return false;
      press.set(button, 'lock');
      return true;
    },
    up(button, p) {
      const r = fsIconRelease(press, button, p !== null && onFsIcon(live(), p));
      if (r === 'toggle') o.toggle();
      return r !== null;
    },
  };
}
