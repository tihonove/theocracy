// Этап 102, замечание 74: иконка полного экрана на странице игры — логика без DOM (src/app/fs-icon.ts): место в углу кадра (не
// выше и не шире свободного угла — под ней нет кнопок игры), подпись с работающими клавишами ru/en, рисунок, нажатие под захватом
// курсора, полоса курсора у иконки (pointer-lock.ts Area.corner). Идёт без файлов игры (CI-набор). Сама кнопка — e2e launcher-102.
import { describe, expect, it } from 'vitest';
import { FS_ICON, fsIconCorner, fsIconLabel, fsIconLive, fsIconPlace, fsIconRelease, fsIconSvg, onFsIcon, type FsIconBox, type FsIconPress } from '../src/app/fs-icon.ts';
import { createPointerLock, lockAcquired, lockArea, lockMove } from '../src/app/pointer-lock.ts';
import { frameFit } from '../src/app/web-mode.ts';
import { BATTLE_BUTTON, BOTTOM_AT } from '../src/view/province/panel.ts';
import { MAN_BUTTONS } from '../src/view/panels/province/man.ts';

/** Кадр веб-режима в окне vw × vh (обёртка — всё окно). */
const web = (vw: number, vh: number): FsIconBox & { w0: number } => { const f = frameFit(vw, vh); return { x: f.left, y: f.top, w: f.cssW, h: f.cssH, gameH: vh, h0: f.h, w0: f.w }; };
const classic: FsIconBox = { x: 0, y: 0, w: 800, h: 600, gameH: 600, h0: 600 };

describe('место', () => {
  it('в углу кадра, вплотную; на широких экранах и в классике — внутри свободного угла 32×32 пикселя кадра', () => {
    for (const [b, w0] of [[classic, 800], ...[[1440, 900], [1920, 1080], [2560, 1080], [1280, 720], [1024, 768], [800, 600], [3840, 2160], [1080, 1920]].map(([w, h]) => { const b = web(w!, h!); return [b, b.w0] as const; })] as [FsIconBox, number][]) {
      const p = fsIconPlace(b), c = fsIconCorner(b, p, w0)!;
      expect(p.over).toBe(true);
      expect(p.left + p.size).toBeCloseTo(b.x + b.w);
      expect(p.top + p.size).toBeCloseTo(b.y + b.h);
      expect(p.size).toBeLessThanOrEqual(FS_ICON.size);
      expect(c.y0, JSON.stringify(b)).toBeGreaterThanOrEqual(600 - FS_ICON.free - 1e-6);
      expect(c.x0).toBeGreaterThanOrEqual(w0 - FS_ICON.free - 1e-6);
    }
  });
  it('под свободным углом нет кнопок игры: приказы людей — выше, кнопка боя — левее', () => {
    for (const b of Object.values(MAN_BUTTONS)) expect(b.y + 29).toBeLessThanOrEqual(600 - FS_ICON.free); // высота кнопки приказа — 29
    expect(BATTLE_BUTTON.x + 40).toBeLessThan(800 - FS_ICON.free);
    expect(BOTTOM_AT.y).toBe(576);
  });
  it('телефон стоймя (кадр мелкий, под ним поле) — под кадром, у правого края; кадр не закрыт', () => {
    const b = web(390, 844), p = fsIconPlace(b);
    expect(p).toEqual({ left: 390 - 32, top: b.y + b.h + FS_ICON.gap, size: 32, over: false });
    expect(fsIconCorner(b, p, 800)).toBeNull();
    expect(onFsIcon(null, { x: 799, y: 599 })).toBe(false);
  });
  it('телефон лёжа (кадр мелкий, поля снизу нет) — на кадре, не мельче 20 пикс.', () => {
    expect(fsIconPlace(web(667, 375))).toMatchObject({ size: 20, over: true });
    expect(fsIconPlace(web(500, 250))).toMatchObject({ size: 20, over: true });
  });
  it('кадра не видно (размер 0) — угла нет', () => {
    const b = { ...classic, w: 0, h: 0 };
    expect(fsIconCorner(b, fsIconPlace(b), 800)).toBeNull();
  });
});

describe('подпись: только работающие клавиши', () => {
  it('веб: Alt+Enter; выход — ещё Esc (в Chrome — удержанием); классика: Alt+Enter уходит игре — его нет', () => {
    const L = (lang: 'ru' | 'en', fs: boolean, mode: 'web' | 'classic', escHeld = true) => fsIconLabel(lang, { fs, mode, escHeld });
    expect(L('ru', false, 'web')).toBe('На весь экран (Alt+Enter)');
    expect(L('ru', true, 'web')).toBe('Выйти из полного экрана (Alt+Enter или удерживать Esc)');
    expect(L('ru', true, 'web', false)).toBe('Выйти из полного экрана (Alt+Enter или Esc)');
    expect(L('ru', false, 'classic')).toBe('На весь экран');
    expect(L('ru', true, 'classic')).toBe('Выйти из полного экрана (удерживать Esc)');
    expect(L('en', false, 'web')).toBe('Full screen (Alt+Enter)');
    expect(L('en', true, 'web')).toBe('Exit full screen (Alt+Enter or hold Esc)');
    expect(L('en', true, 'classic', false)).toBe('Exit full screen (Esc)');
  });
  it('рисунки входа и выхода разные, для чтеца экрана скрыты', () => {
    expect(fsIconSvg(true)).not.toBe(fsIconSvg(false));
    for (const s of [fsIconSvg(true), fsIconSvg(false)]) expect(s).toMatch(/^<svg [^>]*aria-hidden="true".*<\/svg>$/);
  });
});

describe('нажатие', () => {
  it('под захватом: нажали и отпустили на иконке — переключить; увели — ничего; чужое отпускание — игре', () => {
    const s: FsIconPress = new Map();
    expect(fsIconRelease(s, 0, true)).toBeNull(); // нажатие было на кадре (рамка выделения доведена до угла)
    s.set(0, 'lock');
    expect(fsIconRelease(s, 0, true)).toBe('toggle');
    expect(fsIconRelease(s, 0, true)).toBeNull();
    s.set(0, 'lock');
    expect(fsIconRelease(s, 0, false)).toBe('swallow');
  });
  it('мышью страницы: переключает click самой кнопки, отпускание игре не идёт', () => {
    const s: FsIconPress = new Map([[0, 'page'], [2, 'page']]);
    expect(fsIconRelease(s, 0, true)).toBe('swallow');
    expect(fsIconRelease(s, 2, false)).toBe('swallow');
  });
});

describe('слой роликов закрыл кадр', () => {
  const b = web(1920, 1080), c = fsIconCorner(b, fsIconPlace(b), b.w0)!, spot = { x: c.x1 - 1, y: 599 };
  it('иконки под ним нет: точка угла не на ней, нажатое до ролика отпускание не переключает; слой снят — снова на месте', () => {
    expect(onFsIcon(fsIconLive(c, false), spot)).toBe(true);
    expect(onFsIcon(fsIconLive(c, true), spot)).toBe(false);
    const s: FsIconPress = new Map([[0, 'lock']]);
    expect(fsIconRelease(s, 0, onFsIcon(fsIconLive(c, true), spot))).toBe('swallow');
  });
  it('курсор под захватом за картинку 800×600 к невидимой иконке не ходит', () => {
    const s = createPointerLock();
    lockAcquired(s, { x: 500, y: 300 });
    expect(lockMove(s, 5000, 5000, 1, lockArea(1066, false, fsIconLive(c, true)))).toEqual({ x: 932, y: 599 });
  });
});

describe('курсор под захватом доходит до иконки', () => {
  const b = web(1920, 1080), c = fsIconCorner(b, fsIconPlace(b), b.w0)!;
  it('экран 800×600 посередине широкого кадра: в картинке — как прежде, на высоте иконки — до угла; вверх — снова в картинку', () => {
    const a = lockArea(1066, false, c), s = createPointerLock();
    lockAcquired(s, { x: 500, y: 300 });
    expect(lockMove(s, 5000, 0, 1, a)).toEqual({ x: 932, y: 300 });
    expect(lockMove(s, 0, 5000, 1, a)).toEqual({ x: 932, y: 599 });
    expect(onFsIcon(c, { x: 932, y: 599 })).toBe(false);
    expect(onFsIcon(c, lockMove(s, 5000, 0, 1, a))).toBe(true);
    expect(lockMove(s, 0, -200, 1, a)).toEqual({ x: 932, y: 399 });
  });
  it('провинция: курсор и так ходит по всему кадру; без иконки область прежняя', () => {
    expect(lockArea(1066, false, null)).toEqual({ x0: 133, x1: 933, h: 600 });
    const s = createPointerLock();
    lockAcquired(s, { x: 500, y: 300 });
    expect(lockMove(s, 5000, 5000, 1, lockArea(1066, true, c))).toEqual({ x: 1065, y: 599 });
  });
});
