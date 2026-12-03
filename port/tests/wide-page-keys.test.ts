// Этап 53, кусок 3 (stages/53-wide-screen/out/design.md §6): клавиши страницы — Alt+Enter переключает полный экран и игре не
// идёт (ни нажатие, ни его отпускание); остальные нажатия — игре, как раньше (src/app/page-keys.ts; DOM-обвязка — main.ts, e2e
// wide-fullscreen.spec.ts).
import { describe, expect, it } from 'vitest';
import { createPageKeys, pageKeyDown, pageKeysBlur, pageKeyUp, type PageKeyEvent } from '../src/app/page-keys.ts';

const ev = (key: string, code: string, m: Partial<PageKeyEvent> = {}): PageKeyEvent =>
  ({ key, code, altKey: false, ctrlKey: false, shiftKey: false, metaKey: false, ...m });
const altEnter = (m: Partial<PageKeyEvent> = {}) => ev('Enter', 'Enter', { altKey: true, ...m });

describe('Alt+Enter — полный экран, игре не идёт', () => {
  it('нажатие — команда страницы; отпускание Enter (Alt уже отпущен) забрано один раз', () => {
    const s = createPageKeys();
    expect(pageKeyDown(s, altEnter())).toBe('fullscreen');
    expect(pageKeyUp(s, { code: 'Enter' })).toBe(true);
    expect(pageKeyUp(s, { code: 'Enter' })).toBe(false); // следующее отпускание — игре
    expect(pageKeyDown(s, altEnter())).toBe('fullscreen'); // второй раз — снова переключить (выход)
  });
  it('Enter цифрового блока — то же; отпускание — по своему коду', () => {
    const s = createPageKeys();
    expect(pageKeyDown(s, ev('Enter', 'NumpadEnter', { altKey: true }))).toBe('fullscreen');
    expect(pageKeyUp(s, { code: 'Enter' })).toBe(false);
    expect(pageKeyUp(s, { code: 'NumpadEnter' })).toBe(true);
  });
  it('удержание: автоповтор забран без переключения; Alt+Enter-автоповтор без нажатия — тоже без переключения', () => {
    const s = createPageKeys();
    expect(pageKeyDown(s, altEnter())).toBe('fullscreen');
    expect(pageKeyDown(s, altEnter({ repeat: true }))).toBe('swallow');
    expect(pageKeyDown(s, ev('Enter', 'Enter', { repeat: true }))).toBe('swallow'); // Alt отпущен, Enter держится — всё ещё не игре
    expect(pageKeyUp(s, { code: 'Enter' })).toBe(true);
    const t = createPageKeys(); // Enter держали для игры, потом нажали Alt — повтор не переключает, но и игре уже не идёт
    expect(pageKeyDown(t, altEnter({ repeat: true }))).toBe('swallow');
    expect(pageKeyUp(t, { code: 'Enter' })).toBe(true);
  });
  it('потеря фокуса — забранные клавиши забыты (отпускание потом — игре)', () => {
    const s = createPageKeys();
    pageKeyDown(s, altEnter());
    pageKeysBlur(s);
    expect(pageKeyUp(s, { code: 'Enter' })).toBe(false);
  });
});

describe('остальное — игре, как раньше', () => {
  it('Enter без Alt, Alt+другая клавиша, Alt+Enter с Ctrl / Shift / Meta', () => {
    const s = createPageKeys();
    expect(pageKeyDown(s, ev('Enter', 'Enter'))).toBeNull();
    expect(pageKeyUp(s, { code: 'Enter' })).toBe(false);
    expect(pageKeyDown(s, ev('i', 'KeyI', { altKey: true }))).toBeNull();
    expect(pageKeyDown(s, ev('Alt', 'AltLeft', { altKey: true }))).toBeNull();
    expect(pageKeyDown(s, altEnter({ ctrlKey: true }))).toBeNull();
    expect(pageKeyDown(s, altEnter({ shiftKey: true }))).toBeNull();
    expect(pageKeyDown(s, altEnter({ metaKey: true }))).toBeNull();
    expect(pageKeyUp(s, { code: 'Enter' })).toBe(false);
    expect(pageKeyUp(s, { code: 'AltLeft' })).toBe(false);
    expect(pageKeyUp(s, { code: 'KeyI' })).toBe(false);
  });
});
