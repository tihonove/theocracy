// Ввод: клавиши → eKeyCode (KeyTableConvert, libmvos_keyboard_x.so.0.9 .data 0x22a0), модификаторы
// (cIntuition::SetQualifierState 0x8d590), точка canvas → экран, кнопки (cVOAButton::Process 0x472f0).
import { describe, expect, it } from 'vitest';
import { buttonsFrame, buttonsIdle, buttonsInput, canvasPoint, hitTest, keyCodeOf, keysymOf, KEY_TABLE, pressedOf, qualifierOf, type Region } from '../src/input/index.ts';

describe('клавиши', () => {
  it('таблица KeyTableConvert: 100 кодов; горячие клавиши заставки и меню', () => {
    expect(KEY_TABLE.length).toBe(100);
    // cVOMissionInfo: Ok 0x48, Back 1, Pause 0x36, Replay 0x51; меню: Help 0x13
    expect([keyCodeOf('Enter'), keyCodeOf('Escape'), keyCodeOf('Backspace'), keyCodeOf(' '), keyCodeOf('h'), keyCodeOf('H')]).toEqual([0x48, 1, 0x36, 0x51, 0x13, 0x13]);
    expect([keyCodeOf('1'), keyCodeOf('0'), keyCodeOf('a'), keyCodeOf('F1'), keyCodeOf('ArrowLeft'), keyCodeOf('Pause')]).toEqual([2, 11, 12, 38, 53, 99]);
    expect([keyCodeOf('Shift', 'ShiftLeft'), keyCodeOf('Alt', 'AltRight'), keyCodeOf('Dead'), keyCodeOf('€')]).toEqual([55, 60, 0, 0]);
    expect(keysymOf('Unidentified')).toBe(0);
  });
  it('модификаторы: Shift 1, Alt 2, Ctrl 4, Meta 8', () => {
    expect(qualifierOf({})).toBe(0);
    expect(qualifierOf({ shiftKey: true, altKey: true, ctrlKey: true, metaKey: true })).toBe(15);
  });
  it('точка окна → экран 800×600 (масштаб canvas), в пределах экрана', () => {
    expect(canvasPoint(110, 60, { left: 10, top: 10, width: 400, height: 300 }, 800, 600)).toEqual({ x: 200, y: 100 });
    expect(canvasPoint(-5, 9999, { left: 0, top: 0, width: 800, height: 600 }, 800, 600)).toEqual({ x: 0, y: 599 });
  });
});

describe('кнопки cVOAButton::Process', () => {
  const R: Region[] = [{ id: 'a', rect: { x: 0, y: 0, w: 10, h: 10 }, hotkey: 5 }, { id: 'b', rect: { x: 20, y: 0, w: 10, h: 10 }, hotkey: 6, hotkeyQualifier: 1 }];
  const at = (x: number, y: number) => ({ x, y });
  it('попадание', () => { expect([hitTest(R, 5, 5), hitTest(R, 25, 9), hitTest(R, 15, 5)]).toEqual(['a', 'b', null]); });

  it('клик: фокус (раз в кадр) → нажатие → отпускание над той же кнопкой = сработала', () => {
    let s = buttonsFrame(buttonsIdle(), 5, 5, R);
    expect(buttonsFrame(s, 5, 5, R)).toBe(s);
    s = buttonsInput(s, { kind: 'down', ...at(5, 5), button: 0 }, R).state;
    expect(pressedOf(s)).toBe('a');
    const r = buttonsInput(s, { kind: 'up', ...at(5, 5), button: 0 }, R);
    expect(r.fired).toEqual(['a']);
    expect(pressedOf(r.state)).toBeNull();
  });
  it('ушли с нажатой — отпущена; вернулись — снова нажата; отпустили вне — ничего', () => {
    let s = buttonsInput(buttonsFrame(buttonsIdle(), 5, 5, R), { kind: 'down', ...at(5, 5), button: 0 }, R).state;
    s = buttonsFrame(buttonsInput(s, { kind: 'move', ...at(50, 50) }, R).state, 50, 50, R);
    expect(pressedOf(s)).toBeNull();
    expect(pressedOf(buttonsFrame(s, 5, 5, R))).toBe('a');
    expect(buttonsInput(s, { kind: 'up', ...at(50, 50), button: 0 }, R).fired).toEqual([]);
  });
  it('нажатие в том же кадре, что перемещение, достаётся прежней кнопке фокуса; правая кнопка не нажимает', () => {
    let s = buttonsFrame(buttonsIdle(), 25, 5, R); // фокус b
    s = buttonsInput(s, { kind: 'down', ...at(5, 5), button: 0 }, R).state;
    expect(pressedOf(s)).toBe('b');
    s = buttonsFrame(s, 5, 5, R);
    expect(pressedOf(s)).toBeNull();
    expect(buttonsInput(s, { kind: 'up', ...at(5, 5), button: 0 }, R).fired).toEqual([]);
    const r = buttonsInput(buttonsFrame(buttonsIdle(), 5, 5, R), { kind: 'down', ...at(5, 5), button: 2 }, R);
    expect(pressedOf(r.state)).toBeNull();
    expect(buttonsInput(r.state, { kind: 'up', ...at(5, 5), button: 2 }, R).fired).toEqual([]);
  });
  it('горячая клавиша: код и модификатор совпали — сработала сразу', () => {
    const s = buttonsIdle();
    expect(buttonsInput(s, { kind: 'key', code: 5, qualifier: 0 }, R).fired).toEqual(['a']);
    expect(buttonsInput(s, { kind: 'key', code: 6, qualifier: 0 }, R).fired).toEqual([]);
    expect(buttonsInput(s, { kind: 'key', code: 6, qualifier: 1 }, R).fired).toEqual(['b']);
    expect(buttonsInput(s, { kind: 'key', code: 0, qualifier: 0 }, [{ id: 'z', rect: R[0].rect }]).fired).toEqual([]);
  });
});
