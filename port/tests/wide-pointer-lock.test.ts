// Этап 53, кусок 4 (stages/53-wide-screen/out/design.md §7): захват курсора — логика без DOM (src/app/pointer-lock.ts).
// Виртуальный курсор (относительные движения / k, дробь копится, прижат к активной области), режим захвата (кнопка, полный
// экран), первый щелчок после потери, синтез Escape (не своя просьба + фокус + нет keydown в окне LOCK.escWindowMs; дубль
// отсечён; blur — без Escape). Курсор у края кадра в провинции — прокрутка через AppSession.input (как от обычной мыши).
import { describe, expect, it } from 'vitest';
import {
  createPointerLock, lockAcquired, lockArea, lockBlur, lockDown, lockEscape, lockFsEntered, lockFsExitRequested, lockLost, lockMove,
  lockPoint, lockPoll, lockRelease, lockResize, lockToggle, lockUp, type PointerLock,
} from '../src/app/pointer-lock.ts';
import { AppSession } from '../src/app/session.ts';
import { centerShift, LOCK } from '../src/app/web-mode.ts';
import { diskFiles } from '../src/platform/node/disk.ts';

const N = LOCK.escWindowMs;
const T = 10_000; // число: время потери (мс) — далеко от нуля
const PROV = lockArea(1066, true), CENTER = lockArea(1066, false); // число: W 1280×720
const locked = (p = { x: 100, y: 200 }): PointerLock => { const s = createPointerLock(); s.wanted = true; lockAcquired(s, p); return s; }; // число: точка
/** Сколько Escape получит игра, если опрашивать каждые 16 мс до t1. */
function escapes(s: PointerLock, t0: number, t1: number): number {
  let n = 0;
  for (let t = t0; t <= t1; t += 16) if (lockPoll(s, t)) n++; // число: кадр 60 Гц
  return n;
}

describe('виртуальный курсор', () => {
  it('активная область: провинция — весь кадр, экраны 800×600 — картинка по центру; число LOCK — 300 мс', () => {
    expect(PROV).toEqual({ x0: 0, x1: 1066, h: 600 }); // число: W, высота
    expect(CENTER).toEqual({ x0: 133, x1: 933, h: 600 }); // число: (1066 − 800)/2, + 800
    expect(lockArea(800, false)).toEqual({ x0: 0, x1: 800, h: 600 }); // число: кадр оригинала
    expect(N).toBe(300); // число: design.md §7
  });
  it('старт с настоящей точки; движение — movement / k (не ×k), по своим осям', () => {
    const s = locked();
    expect(lockPoint(s)).toEqual({ x: 100, y: 200 });
    expect(lockMove(s, 18, 0, 1.8, PROV)).toEqual({ x: 110, y: 200 }); // число: 18 / 1,8
    expect(lockMove(s, 0, -9, 1.8, PROV)).toEqual({ x: 110, y: 195 }); // число: −9 / 1,8
    expect(lockMove(s, 3, 6, 1.5, PROV)).toEqual({ x: 112, y: 199 }); // число: 3 / 1,5 и 6 / 1,5
  });
  it('дробь копится: десять движений по 1 пикс. при k 1,8 — 5 пикселей кадра (по x и по y)', () => {
    const s = locked();
    for (let i = 0; i < 10; i++) lockMove(s, 1, 1, 1.8, PROV); // число: 10 × 1/1,8 = 5,56
    expect(lockPoint(s)).toEqual({ x: 105, y: 205 }); // число: ⌊100 + 5,56⌋
    for (let i = 0; i < 10; i++) lockMove(s, -1, -1, 1.8, PROV); // число: обратно
    expect(lockPoint(s)).toEqual({ x: 100, y: 200 });
  });
  it('прижим со всех четырёх сторон (провинция — [0, W − 1] × [0, 599]); от края назад — сразу', () => {
    const s = locked();
    expect(lockMove(s, -5000, 0, 1, PROV)).toEqual({ x: 0, y: 200 }); // число: далеко влево
    expect(lockMove(s, 1, 0, 1, PROV)).toEqual({ x: 1, y: 200 }); // излишек за краем не копится
    expect(lockMove(s, 5000, 0, 1, PROV)).toEqual({ x: 1065, y: 200 }); // число: W − 1
    expect(lockMove(s, -1, 0, 1, PROV)).toEqual({ x: 1064, y: 200 });
    expect(lockMove(s, 0, -5000, 1, PROV)).toEqual({ x: 1064, y: 0 }); // число: верх
    expect(lockMove(s, 0, 5000, 1, PROV)).toEqual({ x: 1064, y: 599 }); // число: низ — 599
    expect(lockMove(s, 0, -1, 1, PROV)).toEqual({ x: 1064, y: 598 });
  });
  it('экран 800×600: курсор не уходит в заполнитель — [cx, cx + 799]', () => {
    const s = locked({ x: 500, y: 300 }); // число: точка
    expect(lockMove(s, -5000, 0, 1, CENTER).x).toBe(133); // число: cx
    expect(lockMove(s, 5000, 0, 1, CENTER).x).toBe(932); // число: cx + 799
    // по высоте — весь кадр [0, 599] (сдвиг центра — только по x)
    expect(lockMove(s, 0, -5000, 1, CENTER).y).toBe(0); // число: верх
    expect(lockMove(s, 0, 5000, 1, CENTER).y).toBe(599); // число: низ
  });
  it('смена ширины кадра: сдвиг на прибавку центра (дробь цела), прижат к [0, W − 1]', () => {
    const s = locked({ x: 500, y: 300 }); // число: точка
    lockMove(s, 1, 0, 2, PROV); // число: x 500,5
    lockResize(s, 178, 1422); // число: центр 1066 → 1422
    expect(s.x).toBe(678.5); // число: 500,5 + 178
    expect(s.y).toBe(300); // число: y не трогается
    lockResize(s, 2000, 1422); // число: далеко
    expect(s.x).toBe(1421); // число: W − 1
    lockResize(s, -5000, 1066); // число: далеко
    expect(s.x).toBe(0);
  });
});

describe('щелчки: без захвата — как раньше; первый щелчок после потери возвращает захват и игре не идёт', () => {
  it('режим выключен — нажатие и отпускание как без захвата', () => {
    const s = createPointerLock();
    expect(lockDown(s, 0)).toBe('plain');
    expect(lockUp(s, 0)).toBe('plain');
  });
  it('под захватом — в точке курсора', () => {
    const s = locked();
    expect(lockDown(s, 2)).toBe('virtual');
    expect(lockUp(s, 2)).toBe('virtual');
  });
  it('режим включён, захвата нет: нажатие — вернуть захват; его отпускание (уже под захватом) забрано; дальше — игре', () => {
    const s = createPointerLock();
    expect(lockToggle(s)).toBe('request');
    expect(lockDown(s, 0)).toBe('relock');
    lockAcquired(s, { x: 10, y: 10 }); // число: точка
    expect(lockUp(s, 1)).toBe('virtual'); // другая кнопка — не забрана
    expect(lockUp(s, 0)).toBe('swallow');
    expect(lockUp(s, 0)).toBe('virtual');
    expect(lockDown(s, 0)).toBe('virtual');
    expect(lockDown(createPointerLock(), 0)).toBe('plain'); // и снова без режима — без забора
  });
  it('захват не вернулся (браузер отказал) — отпускание всё равно забрано, следующий щелчок — снова вернуть', () => {
    const s = createPointerLock();
    lockToggle(s);
    expect(lockDown(s, 0)).toBe('relock');
    expect(lockUp(s, 0)).toBe('swallow');
    expect(lockDown(s, 0)).toBe('relock');
  });
});

describe('режим захвата: кнопка и полный экран', () => {
  it('кнопка: включить — просить захват; выключить под захватом — снять своей просьбой (без Escape); без захвата — ничего', () => {
    const s = createPointerLock();
    expect(lockToggle(s)).toBe('request');
    expect(s.wanted).toBe(true);
    expect(lockToggle(s)).toBeNull();
    expect(s.wanted).toBe(false);
    lockToggle(s); lockAcquired(s, { x: 0, y: 0 });
    expect(lockToggle(s)).toBe('exit');
    expect(s.wanted).toBe(false);
    lockLost(s, 'lock', T, true);
    expect(s.locked).toBe(false);
    expect(escapes(s, T, T + 1000)).toBe(0); // число: секунда
    lockLost(s, 'lock', T + 2000, true); // своя просьба израсходована: следующая потеря — уже не своя
    expect(escapes(s, T + 2000, T + 3000)).toBe(1); // число: секунда
  });
  it('полный экран включает режим (просить захват), выход из него — снимает (и захват — своей просьбой)', () => {
    const s = createPointerLock();
    expect(lockFsEntered(s)).toBe(true);
    expect([s.wanted, s.byFs]).toEqual([true, true]);
    lockAcquired(s, { x: 0, y: 0 });
    expect(lockFsEntered(s)).toBe(false); // захват уже есть
    lockFsExitRequested(s);
    expect(lockLost(s, 'fs', T, true)).toBe('exit');
    expect([s.wanted, s.byFs]).toEqual([false, false]);
    lockLost(s, 'lock', T + 5, true);
    expect(escapes(s, T, T + 1000)).toBe(0); // число: секунда — обе потери свои
  });
  it('режим, включённый кнопкой, выход из полного экрана не снимает; полный экран без захвата — ничего снимать', () => {
    const s = createPointerLock();
    lockToggle(s);
    expect(lockFsEntered(s)).toBe(true);
    expect(s.byFs).toBe(false);
    lockFsExitRequested(s);
    expect(lockLost(s, 'fs', T, true)).toBeNull();
    expect(s.wanted).toBe(true);
    const t = createPointerLock();
    lockFsEntered(t); // захват так и не дали
    lockFsExitRequested(t);
    expect(lockLost(t, 'fs', T, true)).toBeNull();
    expect(t.wanted).toBe(false);
    expect(t.own.lock).toBe(false); // захвата не было — своей просьбы его снять тоже
  });
  it('режим полного экрана выключен кнопкой и включён снова — уже режим кнопки: выход из полного экрана его не снимает', () => {
    const s = createPointerLock();
    lockFsEntered(s);
    lockToggle(s);
    expect([s.wanted, s.byFs]).toEqual([false, false]);
    lockToggle(s);
    lockFsExitRequested(s);
    lockLost(s, 'fs', T, true);
    expect(s.wanted).toBe(true);
  });
  it('потеря полного экрана не снимает флаг захвата; потеря захвата — снимает', () => {
    const s = locked();
    lockLost(s, 'fs', T, false);
    expect(s.locked).toBe(true);
    lockLost(s, 'lock', T, false);
    expect(s.locked).toBe(false);
  });
});

describe('Escape браузера: ровно одно нажатие Escape игре', () => {
  it('потеря не своя, фокус есть, keydown нет — один Escape, после окна (граница: N — ещё нет, N + 1 — есть)', () => {
    const s = locked();
    lockLost(s, 'lock', T, true);
    expect(lockPoll(s, T + N)).toBe(false);
    expect(lockPoll(s, T + N + 1)).toBe(true);
    expect(lockPoll(s, T + N + 2)).toBe(false);
    expect(escapes(s, T, T + 5000)).toBe(0); // число: 5 с
  });
  it('потеря в первые мс страницы (время от 0, ни keydown, ни прошлых потерь) — тоже Escape', () => {
    const s = locked();
    lockLost(s, 'lock', 100, true); // число: мс от загрузки
    expect(escapes(s, 100, 1000)).toBe(1); // число: мс
  });
  it('без фокуса (Alt+Tab) — без Escape; blur после потери — тоже', () => {
    const s = locked();
    lockLost(s, 'lock', T, false);
    expect(escapes(s, T, T + 1000)).toBe(0); // число: секунда
    const t = locked();
    lockLost(t, 'lock', T, true);
    lockBlur(t);
    expect(escapes(t, T, T + 1000)).toBe(0); // число: секунда
  });
  it('своя просьба — без Escape', () => {
    const s = locked();
    expect(lockToggle(s)).toBe('exit');
    lockLost(s, 'lock', T, true);
    expect(escapes(s, T, T + 1000)).toBe(0); // число: секунда
    const t = createPointerLock();
    lockFsExitRequested(t);
    lockLost(t, 'fs', T, true);
    expect(escapes(t, T, T + 1000)).toBe(0); // число: секунда
  });
  it('настоящий keydown Escape до потери — без синтеза (граница: N назад — да, N + 1 — синтез)', () => {
    const s = locked();
    lockEscape(s, T - N);
    lockLost(s, 'lock', T, true);
    expect(escapes(s, T, T + 1000)).toBe(0); // число: секунда
    const t = locked();
    lockEscape(t, T - N - 1);
    lockLost(t, 'lock', T, true);
    expect(escapes(t, T, T + 1000)).toBe(1); // число: секунда
  });
  it('настоящий keydown Escape после потери, в окне — без синтеза (он сам идёт игре)', () => {
    const s = locked();
    lockLost(s, 'lock', T, true);
    expect(lockPoll(s, T + 100)).toBe(false); // число: кадры
    lockEscape(s, T + N);
    expect(escapes(s, T + N, T + 2000)).toBe(0); // число: 2 с
  });
  it('дубль: захват и полный экран одним Esc — один Escape; следующая потеря позже окна — свой Escape', () => {
    const s = createPointerLock();
    lockFsEntered(s); lockAcquired(s, { x: 0, y: 0 });
    lockLost(s, 'lock', T, true);
    expect(lockLost(s, 'fs', T + N, true)).toBeNull(); // захват уже снят браузером — снимать нечего
    expect(escapes(s, T, T + 1000)).toBe(1); // число: секунда
    const u = locked(); // вторая потеря окно не продлевает: Escape — по окну первой
    lockLost(u, 'lock', T, true);
    lockLost(u, 'fs', T + 200, true); // число: мс
    expect(lockPoll(u, T + N + 1)).toBe(true);
    const t = locked();
    lockLost(t, 'lock', T, true);
    expect(escapes(t, T, T + N + 16)).toBe(1); // число: кадр после окна
    lockLost(t, 'fs', T + N + 1, true);
    expect(escapes(t, T + N + 1, T + 2000)).toBe(1); // число: 2 с
  });
  it('полный экран снят Esc раньше захвата: захват снимаем своей просьбой, Escape — один (от полного экрана)', () => {
    const s = createPointerLock();
    lockFsEntered(s); lockAcquired(s, { x: 0, y: 0 });
    expect(lockLost(s, 'fs', T, true)).toBe('exit');
    lockLost(s, 'lock', T + 2000, true); // число: даже позже окна — своя
    expect(escapes(s, T, T + 3000)).toBe(1); // число: 3 с
  });
});

describe('через сессию: курсор захвата у края кадра прокручивает провинцию', () => {
  it('W 1066: от середины вправо до упора — точка W − 1, камера едет; на экране 800×600 точка игры — в картинке', async () => {
    const W = 1066, DT = 16667; // число: W, кадр 60 Гц
    const app = await AppSession.open(diskFiles(), {}, {}, undefined, undefined, { mode: 'web' });
    app.resize(W);
    const cx = centerShift(W);
    const s = createPointerLock(); s.wanted = true;
    app.input({ kind: 'move', x: cx + 400, y: 300 }); // число: середина
    lockAcquired(s, app.rawPointer()!);
    const mv = (dx: number, dy: number) => app.input({ kind: 'move', ...lockMove(s, dx, dy, 1, lockArea(app.frameWidth(), app.layoutOf() === 'province')) }); // число: k 1 (деление — в тестах выше)
    // меню: влево до упора — край картинки (не заполнитель), щелчок там ничего не делает, как в классике
    mv(-5000, 0); // число: далеко
    expect(app.rawPointer()).toEqual({ x: cx, y: 300 }); // число: y
    expect(app.shell.pointer).toEqual({ x: 0, y: 300 }); // число: y
    // Prophecy в точке курсора (кнопка картинки — та же точка, что в классике, + cx)
    const b = app.lay.menu.buttons.find(r => r.id === 'single')!.rect, px = cx + b.x + (b.w >> 1), py = b.y + (b.h >> 1);
    mv(px - s.x, py - s.y); app.tick(0);
    expect(lockPoint(s)).toEqual({ x: px, y: py });
    app.input({ kind: 'down', ...lockPoint(s), button: 0 }); app.tick(0);
    app.input({ kind: 'up', ...lockPoint(s), button: 0 }); app.tick(0);
    expect(app.shell.screen).toBe('intro');
    app.input({ kind: 'key', code: 0x48, qualifier: 0 }); await app.settled(); app.tick(0); // число: Enter — Ok заставки
    expect(app.layoutOf()).toBe('province');
    mv(W / 2 - s.x, 300 - s.y); // число: середина кадра
    for (let i = 0; i < 10; i++) app.tick(DT); // число: кадры
    const x0 = app.shell.prov!.view.x;
    mv(5000, 0); // число: до упора вправо
    expect(app.shell.pointer).toEqual({ x: W - 1, y: 300 }); // число: y
    for (let i = 0; i < 20; i++) app.tick(DT); // число: кадры
    expect(app.shell.prov!.view.x).toBeGreaterThan(x0);
  }, 60_000);
});

// Заход 2 (валидатор, V53-9): все ветки lockLost таблицей — что потеряно (захват / полный экран) × кто включил режим (полный
// экран / кнопка) × причина (своя просьба / Esc браузера без keydown / blur — нет фокуса / настоящий keydown Escape в окне).
// Ожидания — design.md §7: потеря захвата режим не трогает никогда (следующий щелчок по canvas — вернуть захват, игре не идёт);
// потеря полного экрана снимает режим, только если его включил полный экран (и захват — своей просьбой, 'exit').
describe('lockLost: таблица ветвей (что × кто включил × причина)', () => {
  type Cause = 'own' | 'esc' | 'blur' | 'keydown';
  const kinds = ['lock', 'fs'] as const, bys = ['fs', 'button'] as const, causes: Cause[] = ['own', 'esc', 'blur', 'keydown'];
  for (const kind of kinds) for (const by of bys) for (const cause of causes) {
    it(`${kind === 'lock' ? 'захват' : 'полный экран'} потерян; режим — ${by === 'fs' ? 'от полного экрана' : 'от кнопки'}; ${cause}`, () => {
      const s = createPointerLock();
      if (by === 'fs') lockFsEntered(s); else { lockToggle(s); lockFsEntered(s); }
      lockAcquired(s, { x: 300, y: 200 }); // число: точка
      if (cause === 'own') { if (kind === 'fs') lockFsExitRequested(s); else s.own.lock = true; }
      if (cause === 'keydown') lockEscape(s, T - 10); // число: мс до потери
      const r = lockLost(s, kind, T, cause !== 'blur');
      const dropsMode = kind === 'fs' && by === 'fs';
      // режим и флаги
      expect(s.wanted).toBe(!dropsMode);
      expect(s.byFs).toBe(!dropsMode && by === 'fs');
      expect(r).toBe(dropsMode ? 'exit' : null);
      expect(s.locked).toBe(kind === 'fs'); // полный экран захват не снимает (его снимает 'exit' → потом своя потеря 'lock')
      expect(s.own.lock).toBe(dropsMode); // своя просьба снять захват — только от выхода из полного экрана
      // захват ещё держится (полный экран снят раньше, 'exit' не исполнен) — щелчок под захватом в точке курсора, даже если режим снят
      if (s.locked) { expect(lockDown(s, 1)).toBe('virtual'); expect(lockUp(s, 1)).toBe('virtual'); }
      // Escape игре: только Esc браузера (не своя, фокус, keydown нет)
      expect(escapes(s, T, T + 1000)).toBe(cause === 'esc' ? 1 : 0); // число: секунда
      // следующий щелчок по canvas: режим остался — вернуть захват (игре не идёт); снят — игре как без захвата
      if (kind === 'fs' && !dropsMode) lockLost(s, 'lock', T + 2000, false); // число: захват ушёл позже (без фокуса — без Escape)
      if (dropsMode) lockLost(s, 'lock', T + 2000, true); // своя потеря захвата — без Escape
      expect(escapes(s, T + 2000, T + 3000)).toBe(0); // число: секунда
      expect(lockDown(s, 0)).toBe(dropsMode ? 'plain' : 'relock');
      expect(lockUp(s, 0)).toBe(dropsMode ? 'plain' : 'swallow');
    });
  }
});

describe('замечание 64 (этап 102): полоса ошибки сохранения снимает захват своей просьбой (lockRelease)', () => {
  it('под захватом → exit; потеря своя — Escape игре не идёт; режим остался — щелчок по кадру возвращает захват', () => {
    const s = locked();
    s.byFs = true; // захват от полного экрана
    expect(lockRelease(s)).toBe('exit');
    lockLost(s, 'lock', T, true);
    expect(escapes(s, T, T + 1000)).toBe(0); // число: секунда
    expect([s.wanted, s.byFs, s.locked]).toEqual([true, true, false]);
    expect(lockDown(s, 0)).toBe('relock');
    expect(lockUp(s, 0)).toBe('swallow');
  });
  it('без захвата — ничего', () => {
    expect(lockRelease(createPointerLock())).toBeNull();
  });
});
