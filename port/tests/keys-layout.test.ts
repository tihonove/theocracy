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
import { click, key, newGame, OWN_PROVINCE_AT } from './lib/port-saves.ts';
import { readFileSync } from 'node:fs';
import { slotPath } from '../src/app/session.ts';
import { saveGame } from '../src/core/index.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession } from '../src/lab/session.ts';
import { playLabFrame } from '../src/app/playthrough-lab.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { keysGroups, KEYS34_STATES } from '../states/built/keys-34.ts';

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
    key(app, keyCodeOf('!', 'Digit1'), CTRL_SHIFT); // запомнить (команда manSetStore — трубой, в начале кадра провинции: этап 50, п. 12)
    await app.settled(); app.tick(83_334); // число: кадр провинции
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

describe('состояние built/fb34-keys (каталог, лаборатория) → Load → 25: русская раскладка', () => {
  const src: StateSource = {
    files: diskFiles(), async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
  };
  const cat = buildCatalog(readOracleDescs());
  it('в каталоге; лаборатория view=play (модули игры, вход в 25) открывается', async () => {
    for (const b of KEYS34_STATES) expect(BUILT_STATES).toContain(b);
    const s = await openSession(cat, src, parseAddress(`view=play&state=built/fb34-keys&modules=${PLAY_MODULES}&cmd=enterProvince:province=25&t=2`));
    const f = await playLabFrame(s.files, s.state);
    expect(f.px.reduce((a, v) => a + (v ? 1 : 0), 0)).toBeGreaterThan(800 * 300); // число: кадр в основном не чёрный
  }, 120_000);
  it('1 — бойцы, 2 — рабы без работы, 1 + Alt+Shift+2 («@») — вместе, 9 — никого, Alt+а — бойцы, ш — Province Info', async () => {
    const st = await cat.find(e => e.id === 'built/fb34-keys')!.load(src);
    const { g1, g2 } = keysGroups(st);
    expect([g1.length, g2.length > 0]).toEqual([SOLDIERS, true]);
    const saves = memoryStore();
    await saves.putMany([[slotPath(0), saveGame(st)]]);
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY, saves);
    const b = app.lay.menu.buttons.find(x => x.id === 'load')!.rect;
    click(app, { x: b.x + 5, y: b.y + 5 }); await app.settled(); // число: внутри кнопки
    click(app, { x: app.lay.saveLoad.slots[0].x + 5, y: app.lay.saveLoad.slots[0].y + 5 }); await app.settled(); app.tick(0); // число: внутри слота
    expect(app.shell.screen).toBe('realm');
    click(app, OWN_PROVINCE_AT, 2); await app.settled(); app.tick(0); // число: правая кнопка — вход в 25
    expect(app.shell).toMatchObject({ screen: 'game', province: 25 }); // число: Halls of Freedom
    const sel = () => [...app.shell.prov!.selectedMen].sort((x, y) => x - y);
    const sorted = (a: number[]) => [...a].sort((x, y) => x - y);
    key(app, keyCodeOf('1', 'Digit1'));
    expect(sel()).toEqual(sorted(g1));
    key(app, keyCodeOf('2', 'Digit2'));
    expect(sel()).toEqual(sorted(g2));
    key(app, keyCodeOf('1', 'Digit1'));
    key(app, keyCodeOf('@', 'Digit2'), qualifierOf({ altKey: true, shiftKey: true }));
    expect(sel()).toEqual(sorted([...g1, ...g2]));
    key(app, keyCodeOf('9', 'Digit9'));
    expect(sel()).toEqual([]);
    key(app, keyCodeOf('а', 'KeyF'), ALT);
    expect(sel()).toEqual(sorted(g1));
    key(app, keyCodeOf('ш', 'KeyI'));
    expect(app.shell.prov!.panels!.info).toBe(true);
  }, 120_000);
});
