// Анимация указателей cSprABitmap / cSprABitmapAdd по таймеру cIntuition (этап 16, В1; src/app/panels/cursors.ts):
// cIntuition::TimerProc 0x8d640 ← setitimer 0x21 мс (cLinuxTimer::SetTimer 0x92380); Process 0x82d2670 / 0x8c2f0 — общий на
// класс счётчик, кадр +1 при счётчике > 5; cSprite::Init 0x82d1a90 пустой — кадр при смене указателя не сбрасывается.
// Кадры эталона — panels-v1-frames.test.ts (cur-patrol, cur-patrol2, cur-hp-spell2).
import { describe, expect, it } from 'vitest';
import { pointerAnimFrame, pointerAnimIdle, pointerAnimTick, POINTER_TIMER_US } from '../src/app/panels/cursors.ts';

const T = POINTER_TIMER_US;

describe('анимация указателей по таймеру cIntuition 📖', () => {
  it('период таймера — 0x21 мс; кадр +1 на каждый 6-й тик (счётчик > 5), по кругу', () => {
    expect(T).toBe(33000); // число: 0x21 мс в мкс
    let a = pointerAnimIdle();
    a = pointerAnimTick(a, 'patrol', 5 * T);
    expect(pointerAnimFrame(a, 'patrol', 5)).toBe(0); // 5 тиков — ещё нет
    a = pointerAnimTick(a, 'patrol', T);
    expect(pointerAnimFrame(a, 'patrol', 5)).toBe(1); // 6-й тик
    a = pointerAnimTick(a, 'patrol', 24 * T);
    expect(pointerAnimFrame(a, 'patrol', 5)).toBe(0); // 30 тиков = 5 шагов: круг из 5 кадров
  });

  it('время копится между кадрами экрана: 2 × 20 мс = один тик', () => {
    let a = pointerAnimIdle();
    for (let i = 0; i < 6 * 2; i++) a = pointerAnimTick(a, 'spellcast', 20000); // число: 12 кадров по 20 мс = 240 мс → 7 тиков
    expect(a.count.add).toBe(1);
    expect(pointerAnimFrame(a, 'spellcast', 17)).toBe(1);
    expect(a.us).toBe(240000 - 7 * T);
  });

  it('у указателя без анимации таймера (cSprClick: move, lens) счётчики стоят; кадр patrol при смене не сбрасывается', () => {
    let a = pointerAnimTick(pointerAnimIdle(), 'patrol', 9 * T); // 1 шаг, счётчик 3
    expect(pointerAnimFrame(a, 'patrol', 5)).toBe(1);
    a = pointerAnimTick(a, 'move', 100 * T);
    expect(a.count).toEqual({ abm: 3, add: 0 });
    expect(pointerAnimFrame(a, 'patrol', 5)).toBe(1);
    // счётчик общий у класса cSprABitmap: no (1 кадр) двигает его, patrol продолжает с того же счётчика
    a = pointerAnimTick(a, 'no', 2 * T);
    expect(a.count.abm).toBe(5);
    a = pointerAnimTick(a, 'patrol', T);
    expect(pointerAnimFrame(a, 'patrol', 5)).toBe(2);
    expect(pointerAnimFrame(a, 'no', 1)).toBe(0);
    // у cSprABitmapAdd (spellcast) — свой счётчик
    expect(a.count.add).toBe(0);
    expect(pointerAnimFrame(undefined, 'spellcast', 17)).toBe(0);
    expect(pointerAnimFrame(a, 'spellcast', 0)).toBe(0);
  });
});
