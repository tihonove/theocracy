// Этап 34, замечания человека 4, 5, 8: клавиши провинции «не работают» в браузере человека (stages/34-feedback-4/out/feedback.md).
//   (а) KeyboardEvent → eKeyCode по месту клавиши (code), не по символу (key): русская раскладка («ш» = i), Option на macOS
//       («ƒ» = f), Shift + цифра («!» = 1) — до этапа 34 keysym не находился в KeyTableConvert, клавиша молчала;
//   (б) цифра без Alt/Ctrl — Clear выделения и набор (FUN_081e2330: cProvince::vslot18 → «труба» 0xf; FUN_081d0e20) — не было.
// Цепочка — код страницы игры (AppSession; события — как их шлёт main.ts: keyCodeOf(e.key, e.code), qualifierOf(e)).
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { keyCodeOf, keysymOf, qualifierOf } from '../src/input/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { key, newGame } from './lib/port-saves.ts';

describe('KeyboardEvent → eKeyCode: буквы и цифры — по code', () => {
  it('русская раскладка, Option (macOS), Shift + цифра — та же клавиша, что у английской', () => {
    const pairs: [string, string, string][] = [['ш', 'KeyI', 'i'], ['а', 'KeyF', 'f'], ['г', 'KeyU', 'u'], ['ƒ', 'KeyF', 'f'], ['F', 'KeyF', 'f'],
      ['!', 'Digit1', '1'], ['@', 'Digit2', '2'], [')', 'Digit0', '0'], ['ц', 'KeyW', 'w'], ['з', 'KeyP', 'p'], ['щ', 'KeyO', 'o'], ['в', 'KeyD', 'd']];
    for (const [k, c, en] of pairs) expect(keyCodeOf(k, c), `${k} ${c}`).toBe(keyCodeOf(en));
    expect(keysymOf('ш', 'KeyI')).toBe('i'.charCodeAt(0));
  });
  it('прочие — как прежде: по key (стрелки, F-клавиши, Enter, пробел, цифры цифрового блока, знаки), модификаторы — по code', () => {
    expect([keyCodeOf('ArrowLeft', 'ArrowLeft'), keyCodeOf('F2', 'F2'), keyCodeOf('Enter', 'Enter'), keyCodeOf(' ', 'Space')]).toEqual([53, 39, 0x48, 0x51]);
    expect(keyCodeOf('1', 'Numpad1')).toBe(2); // число: eKeyCode «1» (NumLock — key)
    expect(keyCodeOf('\\', 'Backslash')).toBe(0x4c); // число: eKeyCode обратной косой черты
    expect([keyCodeOf('Alt', 'AltLeft'), keyCodeOf('Control', 'ControlLeft'), keyCodeOf('Shift', 'ShiftRight')]).toEqual([0x3b, 0x39, 0x38]);
    expect(keyCodeOf('h')).toBe(0x13); // без code — по key (тесты, старые вызовы)
    expect(keyCodeOf('Dead', 'Quote')).toBe(0);
  });
});

const ALT = qualifierOf({ altKey: true }), CTRL_SHIFT = qualifierOf({ ctrlKey: true, shiftKey: true });
const SOLDIERS = 42; // число: Swordsman 12 + Spearman 18 + Archer 12 — одиночки 25 на старте Prophecy (init.dat)

describe('страница игры (AppSession): провинция 25 новой партии, русская раскладка', () => {
  it('ш — Province Info; Alt+а — бойцы; Ctrl+Shift+1 («!») — группа 1; 9 — никого (Clear + пустой набор); 1 — ровно группа 1', async () => {
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY, memoryStore());
    await newGame(app);
    expect(app.shell.screen).toBe('game');
    const sel = () => app.shell.prov!.selectedMen.length;
    key(app, keyCodeOf('ш', 'KeyI'));
    expect(app.shell.prov!.panels!.info).toBe(true);
    key(app, keyCodeOf('Escape', 'Escape'));
    expect(app.shell.prov!.panels!.info).toBe(false);
    expect(app.shell.screen).toBe('game');
    key(app, keyCodeOf('а', 'KeyF'), ALT);
    expect(sel()).toBe(SOLDIERS);
    key(app, keyCodeOf('!', 'Digit1'), CTRL_SHIFT); // запомнить (команда manSetStore — на следующем такте)
    await app.settled(); app.tick(0);
    key(app, keyCodeOf('г', 'KeyU'), ALT); // + рабы без работы
    expect(sel()).toBeGreaterThan(SOLDIERS);
    key(app, keyCodeOf('9', 'Digit9'));
    expect(sel()).toBe(0);
    key(app, keyCodeOf('1', 'Digit1'));
    expect(sel()).toBe(SOLDIERS);
    key(app, keyCodeOf('ш', 'KeyI'));
    expect(app.shell.prov!.panels!.info).toBe(true);
  }, 120_000);
});
