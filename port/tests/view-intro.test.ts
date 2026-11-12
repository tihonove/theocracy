// Заставка Prophecy: cVOMissionInfo 0x82110e0 / vslot1 0x8211990 / Notify 0x8211ca0, cScrollTextVO 0x81f4090 /
// vslot1 0x81f4b80 / vslot2 0x81f4ea0, FUN_081f4ac0 (повтор), FUN_081f4af0 (пауза), cTextFile::ReadLine 0x55070 (libmvos).
// Кадры — эталон (stages/6-shell/src/frames.py, набор intro). Свиток едет по настоящему времени, поэтому его положение
// в кадре эталона ищется перебором (scroll от старта до конца); всё остальное — попиксельно.
import { describe, expect, it } from 'vitest';
import {
  compareRgba, createFrame, INTRO_BUTTONS, renderShell, SCROLL_RECT, scrollLines, scrollPause, scrollPeriodUs, scrollReplay,
  scrollStart, scrollTick, type ShellView,
} from '../src/view/index.ts';
import { oracleFrame, shellRes } from './lib/shell-frames.ts';

const ui = (o: Partial<ShellView>): ShellView =>
  ({ screen: 'intro', pointer: { x: 60, y: 261 }, cursor: { frame: 0, phase: 0 }, pressed: null, scroll: scrollStart(), game: null, ...o });

describe('заставка: раскладка и свиток по коду', () => {
  it('кнопки Back / Ok / Pause / Replay — прямоугольники и горячие клавиши cVOMissionInfo 0x82110e0, шрифт play.mft', async () => {
    const { lay } = await shellRes();
    expect(lay.intro.buttons.map(b => [b.id, b.text, b.rect.x, b.rect.y, b.rect.w, b.rect.h, b.hotkey])).toEqual([
      ['back', 'Back', 350, 515, 76, 45, 1], ['ok', 'Ok', 426, 515, 76, 45, 72], ['pause', 'Pause', 500, 515, 76, 45, 54],
      ['replay', 'Replay', 580, 515, 84, 45, 81],
    ]);
    expect(INTRO_BUTTONS.length).toBe(4);
    expect(SCROLL_RECT).toEqual({ x: 405, y: 104, w: 280, h: 356 });
  });

  it('строки свитка: CountLines+1 раз ReadLine(60) — 59 символов, 60-й теряется, \\r выбрасывается, за концом ""', () => {
    const enc = (s: string) => new TextEncoder().encode(s);
    expect(scrollLines(enc('ab\r\ncd\n'))).toEqual(['ab', 'cd', '', '']);
    expect(scrollLines(enc('ab\ncd'))).toEqual(['ab', 'cd']);
    const long = 'x'.repeat(59) + 'Y' + 'zz\n';
    expect(scrollLines(enc(long))).toEqual(['x'.repeat(59), 'zz', '']);
  });

  it('картинка свитка: ширина окна, H = 5n + 30 + (n+1)·L + 356 (L — высота «g» small_1pix.mft); предел = H − 356', async () => {
    const { res, lay } = await shellRes();
    const lines = scrollLines(res.text('data/mission/text/english/misi000s.txt'));
    const n = lines.length - 1, L = res.font('data/fonts/small_1pix.mft').mft.glyphs[0x67]!.height;
    expect(lines[1]).toBe('Welcome to Central America, the land of ');
    expect(lay.intro.text.width).toBe(280);
    expect(lay.intro.text.height).toBe(5 * n + 30 + (n + 1) * L + 356);
    expect(lay.intro.scrollEnd).toBe(lay.intro.text.height - 356);
  });

  it('ход свитка: 1e6/INFO_SCROLL_PIXEL_PER_SEC мкс на пиксель, остаток переносится; пауза; повтор; стоп в конце', () => {
    const per = scrollPeriodUs(15); // selap.txt [Mission] INFO_SCROLL_PIXEL_PER_SEC=15
    expect(per).toBe(66666);
    let s = scrollStart();
    expect(s).toEqual({ scroll: 20 - 356, running: true, accUs: 0 });
    s = scrollTick(s, per * 2 + 10, per, 1000);
    expect(s).toEqual({ scroll: -334, running: true, accUs: 10 });
    s = scrollTick(s, per - 10, per, 1000);
    expect(s.scroll).toBe(-333);
    s = scrollTick(scrollPause(s), per * 5, per, 1000);
    expect(s).toMatchObject({ scroll: -333, running: false });
    s = scrollReplay(s);
    expect(s).toMatchObject({ scroll: -336, running: true });
    const end = scrollTick({ scroll: 998, running: true, accUs: 0 }, per * 5, per, 1000);
    expect(end).toMatchObject({ scroll: 1000, running: false });
  });
});

describe('заставка против кадров эталона', () => {
  /** Положения свитка, при которых кадр порта совпал с кадром эталона на все 480000 пикселей. */
  async function matches(name: string, o: Partial<ShellView>): Promise<number[]> {
    const { res, lay } = await shellRes();
    const ref = oracleFrame('intro', name), out: number[] = [];
    for (let s = scrollStart().scroll; s <= lay.intro.scrollEnd; s++) {
      const f = createFrame();
      renderShell(f, res, lay, ui({ ...o, scroll: { scroll: s, running: true, accUs: 0 } }));
      if (compareRgba(f, ref).matched === 480000) out.push(s);
      else if (out.length) break;
    }
    return out;
  }

  it('кнопки и фон вне окна свитка совпадают всегда; окно свитка — при найденном положении (все кадры набора)', async () => {
    const at = { pointer: { x: 538, y: 537 } };
    const found = {
      prophecy: await matches('prophecy', {}), 'intro-0': await matches('intro-0', {}), 'intro-3s': await matches('intro-3s', {}),
      'intro-8s': await matches('intro-8s', {}), 'paused-a': await matches('paused-a', at), 'paused-b': await matches('paused-b', at),
      'ok-left': await matches('ok-left', { pointer: { x: 760, y: 100 }, cursor: { frame: 4, phase: 0 } }),
      replay: await matches('replay', { pointer: { x: 622, y: 537 } }),
    };
    for (const [k, v] of Object.entries(found)) expect(v.length, k).toBeGreaterThan(0);
    // сразу после клика текст ещё под окном (scroll у старта), через 3 и 8 с — выше; скорость ≈ 15 пикс/с:
    // между intro-3s и intro-8s прошло 5 с (+ время ввода сценария) — 75…85 пикселей
    const d = found['intro-8s'][0] - found['intro-3s'][0];
    expect(d).toBeGreaterThanOrEqual(75);
    expect(d).toBeLessThanOrEqual(85);
    // пауза: два кадра с промежутком 2 с — одно и то же положение; Ok нажата и отпущена вне — пауза держится
    expect(found['paused-b']).toEqual(found['paused-a']);
    expect(found['ok-left']).toEqual(found['paused-a']);
    // повтор: снова у старта
    expect(found.replay[0]).toBeLessThan(found['intro-3s'][0]);
  }, 300_000);

  it('ok-pressed: нажатие в том же кадре, что и перемещение, не нажимает Ok (фокус — раз в кадр) — 100 %', async () => {
    const { res, lay } = await shellRes();
    const paused = (await (async () => {
      const ref = oracleFrame('intro', 'paused-a');
      for (let s = -336; s < 1105; s++) {
        const f = createFrame();
        renderShell(f, res, lay, ui({ pointer: { x: 538, y: 537 }, scroll: { scroll: s, running: false, accUs: 0 } }));
        if (compareRgba(f, ref).matched === 480000) return s;
      }
      return NaN;
    })());
    const f = createFrame();
    renderShell(f, res, lay, ui({ pointer: { x: 464, y: 537 }, cursor: { frame: 4, phase: 0 }, scroll: { scroll: paused, running: false, accUs: 0 } }));
    expect(compareRgba(f, oracleFrame('intro', 'ok-pressed')).matched).toBe(480000);
  }, 120_000);

  it('Back → меню (курсор там, где кликнули) — 100 %', async () => {
    const { res, lay } = await shellRes();
    const f = createFrame();
    renderShell(f, res, lay, ui({ screen: 'menu', pointer: { x: 388, y: 537 } }));
    expect(compareRgba(f, oracleFrame('intro', 'back-menu')).matched).toBe(480000);
  });
});
