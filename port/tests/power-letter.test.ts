// Этап 90: письмо державы о войне (FUN_08162390; разбор — stages/90-power-letter/out/research.md). Ядро: письмо прерывает сутки и
// запирает время, остаток — после закрытия; сессия: окно поверх Realm в классике (кадр 800) и в веб-режиме (1422), закрывают
// Return и OK мышью, прочее — нет; показ окна состояние партии не меняет. Против эталона — power-letter-oracle.test.ts.
import { describe, expect, it } from 'vitest';
import { AppSession, slotPath } from '../src/app/session.ts';
import { centerShift } from '../src/app/web-mode.ts';
import { realmPanelStack } from '../src/app/panels/realm.ts';
import { loadGame, resolveModules, saveGame, stepInPlace, type Command, type GameEvent, type GameState, type ModuleSet } from '../src/core/index.ts';
import { keyCodeOf, qualifierOf } from '../src/input/index.ts';
import { buildEnv } from '../src/lab/build-env.ts';
import { initEntry } from '../src/lab/catalog.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { LETTER_AT, letterKey } from '../src/view/panels/index.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { selap } from './lib/realm.ts';

const WEB_W = 1422; // число: ширина веб-кадра (tests/escape-89.test.ts)
const YAXUNA = 2, IZTAHUACAN = 4, TEOTITLAN = 5; // число: державы
const PAUSE = { x: 279, y: 13 }, OK = { x: LETTER_AT.x + 181 + 27, y: LETTER_AT.y + 225 + 12 }, MAP = { x: 760, y: 300 }; // число: кнопка Pause; OK (181, 225) 55×25; карта
const TICK_US = 40_000; // число: кадр хозяина
const files = diskFiles();
const memo = new Map<string, Promise<Uint8Array>>();
const saved = (id: string) => memo.get(id) ?? memo.set(id, (async () =>
  saveGame(await BUILT_STATES.find(b => b.id === id)!.build(await initEntry.load({ files, work: async () => null, human: () => null }), await buildEnv(files))))()).get(id)!;

describe('ядро: письмо прерывает сутки', () => {
  const env = buildEnv(files);
  const mods = () => resolveModules(PLAY_MODULES.replace(/sound=\w+/, 'sound=stub'), REGISTRY) as ModuleSet;
  const start = async (id: string) => { const s = loadGame(await saved(id)); s.timer.locks = 0; return s; };
  const day = (s: GameState, m: ModuleSet, w: never, dtUs = s.save.game.realm.msPerDay * 1000) => stepInPlace(s, { dtUs, commands: [] }, m, selap(), w); // число: мс → мкс
  const letters = (ev: GameEvent[]) => ev.filter(e => e.type === 'diplomacyLetter').map(e => [e.tribe, e.code, e.before]);
  const world = async () => (await env).world as never;

  it('сутки остановлены на письме: дата прежняя, время заперто; следующий такт (dt 0) их досчитывает, замок остаётся', async () => {
    const s = await start('letter-war'), m = mods(), w = await world(), d = s.save.game.realm.day;
    const ev = day(s, m, w);
    expect(letters(ev)).toEqual([[YAXUNA, 6, 3]]); // число: код войны, нейтралитет
    expect([s.save.game.realm.day, s.timer.locks, ev.some(e => e.type === 'days')]).toEqual([d, 1, false]);
    const rest = day(s, m, w, 0);
    expect(rest.filter(e => e.type === 'days')).toEqual([{ type: 'days', count: 1, day: d + 1 }]);
    expect([s.save.game.realm.day, s.timer.locks, s.dayRest]).toEqual([d + 1, 1, undefined]);
    day(s, m, w); day(s, m, w);
    expect(s.save.game.realm.day, 'до кнопки Pause время стоит').toBe(d + 1);
    stepInPlace(s, { dtUs: 0, commands: [{ type: 'resume' }] }, m, selap(), w);
    day(s, m, w);
    expect(s.save.game.realm.day).toBe(d + 2);
  });

  it('несколько писем одних суток — по такту на письмо, по номеру державы; замок у каждого, resume снимает все', async () => {
    const s = await start('letter-queue'), m = mods(), w = await world(), d = s.save.game.realm.day;
    const got: unknown[] = [letters(day(s, m, w))];
    while (s.dayRest?.letter) { expect(s.save.game.realm.day).toBe(d); got.push(letters(day(s, m, w, 0))); }
    expect(got).toEqual([[[YAXUNA, 6, 3]], [[IZTAHUACAN, 6, 3]], [[TEOTITLAN, 6, 3]], []]);
    expect([s.save.game.realm.day, s.timer.locks]).toEqual([d + 1, 3]); // число: три письма
    stepInPlace(s, { dtUs: 0, commands: [{ type: 'resume' }] }, m, selap(), w);
    expect(s.timer.locks).toBe(0);
  });

  it('10 суток одного кадра: письмо первых суток не отменяет остальные девять (набор fast)', async () => {
    const s = await start('letter-war'), m = mods(), w = await world(), d = s.save.game.realm.day;
    day(s, m, w, s.save.game.realm.msPerDay * 1000 * 10); // число: 10 суток — предел кадра (daysForFrame)
    expect([s.save.game.realm.day, s.dayRest?.n]).toEqual([d, 10]);
    day(s, m, w, 0);
    expect(s.save.game.realm.day).toBe(d + 10);
  });

  it('вход в провинцию посреди суток (миссия, этап 88): письмо — сразу после выхода, на Realm', async () => {
    const s = await start('letter-war'), m = mods(), w = await world(), d = s.save.game.realm.day;
    s.screen = { kind: 'province', province: 25, accUs: 0, frames: 1 } as GameState['screen']; // число: провинция игрока
    s.dayRest = { n: 1, passed: 0 }; // вход из missions.day этих суток
    expect(letters(stepInPlace(s, { dtUs: TICK_US, commands: [] }, m, selap(), w)), 'в провинции письма нет').toEqual([]);
    const ev = stepInPlace(s, { dtUs: 0, commands: [{ type: 'leaveProvince' }] }, m, selap(), w);
    expect([letters(ev), s.screen.kind, s.save.game.realm.day]).toEqual([[[YAXUNA, 6, 3]], 'realm', d]);
    day(s, m, w, 0);
    expect(s.save.game.realm.day).toBe(d + 1);
  });

  it('конец партии тех же суток — после закрытия письма', async () => {
    const s = await start('letter-war'), m0 = mods(), w = await world();
    const m = { ...m0, missions: { ...m0.missions, check: () => 'lost' as const } } as ModuleSet;
    expect(day(s, m, w).some(e => e.type === 'outcome')).toBe(false);
    expect(s.flow).toBe('playing');
    const rest = day(s, m, w, 0).map(e => e.type);
    expect(rest.indexOf('outcome')).toBeGreaterThan(rest.indexOf('days'));
  });
});

describe('случай → текст письма', () => {
  it('код 6 — по отношению до объявления; прочие коды и отношения — окна нет', () => {
    const k = (code: number, before: number) => letterKey({ tribe: YAXUNA, code, before });
    expect([5, 4, 3, 2].map(r => k(6, r))).toEqual(['allied', 'friendly', 'neutral', 'hostile'].map(r => `diplomacy_declarewar_request_${r}_2`)); // число: отношения
    expect([0, 1, 2, 3, 4, 5, 7, 8].map(c => k(c, 3)).concat(k(6, 0), k(6, 1))).toEqual(new Array(10).fill(null)); // число: недостижимые коды; незнакомы, война
  });
});

interface Run { app: AppSession; cx: number }
async function open(web: boolean, id = 'letter-war'): Promise<Run> {
  const saves = memoryStore();
  await saves.putMany([[slotPath(0), await saved(id)]]);
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, saves, undefined, { mode: web ? 'web' : 'classic' });
  if (web) app.resize(WEB_W);
  const r = { app, cx: centerShift(app.frameWidth()) };
  await load(r);
  return r;
}
async function load(r: Run) {
  tap(r, { x: 43, y: 291 }); await r.app.settled(); // число: Load
  tap(r, { x: 400, y: 156 }); await r.app.settled(); r.app.tick(0); // число: слот 1
  expect(r.app.shell.screen).toBe('realm');
}
const tap = (r: Run, p: { x: number; y: number }, button = 0, shift = r.cx) => {
  const q = { x: p.x + shift, y: p.y };
  r.app.input({ kind: 'move', ...q }); r.app.tick(0); r.app.input({ kind: 'down', ...q, button }); r.app.tick(0); r.app.input({ kind: 'up', ...q, button }); r.app.tick(0);
};
function press(r: Run, key: string, code: string) {
  const c = keyCodeOf(key, code);
  r.app.input({ kind: 'key', code: c, qualifier: qualifierOf({}) }); r.app.tick(TICK_US);
  r.app.input({ kind: 'keyup', code: c }); r.app.tick(TICK_US);
}
const run = (r: Run, n: number) => { for (let i = 0; i < n; i++) r.app.tick(TICK_US); };
const letter = (r: Run) => r.app.shell.realmPanels?.letter?.tribe ?? null;
const g = (r: Run) => r.app.game!.state;
/** Пустить время кнопкой Pause и дождаться письма (не дольше 400 кадров). */
function toLetter(r: Run) {
  tap(r, PAUSE);
  expect(g(r).timer.locks, 'время пущено').toBe(0);
  for (let i = 0; i < 400 && letter(r) === null && !r.app.missionWins.info; i++) r.app.tick(TICK_US);
}

for (const web of [false, true]) {
  describe(`окно письма (${web ? 'веб-режим' : 'классика'})`, () => {
    it('закрывает только Return; прочие клавиши, щелчки мимо и время ничего не меняют', async () => {
      const r = await open(web), d = g(r).save.game.realm.day;
      toLetter(r);
      expect([letter(r), realmPanelStack(r.app.shell.realmPanels!).map(p => p.panel.id)]).toEqual([YAXUNA, ['power-letter']]);
      const before = JSON.stringify(g(r)), bytes = saveGame(g(r));
      for (const [k, c] of [['Escape', 'Escape'], [' ', 'Space'], ['Backspace', 'Backspace'], ['Tab', 'Tab'], ['d', 'KeyD'], ['l', 'KeyL'], ['i', 'KeyI'], ['p', 'KeyP'], ['o', 'KeyO'], ['h', 'KeyH'], ['F1', 'F1'], ['F8', 'F8']]) {
        press(r, k!, c!);
        expect(letter(r), `${k} не закрывает`).toBe(YAXUNA);
      }
      tap(r, MAP); tap(r, { x: 421, y: 352 }, 2); tap(r, PAUSE); run(r, 100); // число: город 25, правая кнопка; 4 с
      expect([letter(r), r.app.shell.screen, realmPanelStack(r.app.shell.realmPanels!).length]).toEqual([YAXUNA, 'realm', 1]);
      expect(JSON.stringify(g(r)), 'партия под окном стоит').toBe(before);
      expect(saveGame(g(r))).toEqual(bytes);
      press(r, 'Enter', 'Enter');
      expect([letter(r), g(r).save.game.realm.day, g(r).timer.locks]).toEqual([null, d + 1, 1]);
      run(r, 100);
      expect(g(r).save.game.realm.day, 'после письма — пауза').toBe(d + 1);
      tap(r, PAUSE);
      expect(g(r).timer.locks).toBe(0);
    }, 120_000);

    it('OK мышью — на отпускании; отпустил мимо — остаётся', async () => {
      const r = await open(web);
      toLetter(r);
      const at = { x: OK.x + r.cx, y: OK.y }, off = { x: MAP.x, y: MAP.y };
      r.app.input({ kind: 'move', ...at }); r.app.input({ kind: 'down', ...at, button: 0 }); run(r, 3);
      expect(letter(r)).toBe(YAXUNA);
      r.app.input({ kind: 'move', ...off }); r.app.input({ kind: 'up', ...off, button: 0 }); run(r, 3);
      expect(letter(r)).toBe(YAXUNA);
      tap(r, OK);
      expect(letter(r)).toBeNull();
    }, 120_000);

    it('три письма одних суток: окно миссии, затем по одному; дата под ними прежняя', async () => {
      const r = await open(web, 'letter-queue'), d = g(r).save.game.realm.day, seen: (number | string | null)[] = [];
      toLetter(r); await r.app.settled(); run(r, 1); // окно миссии грузит картинку
      for (let i = 0; i < 5; i++) { // число: миссия, три письма, ничего
        seen.push(r.app.missionWins.info ? 'mission' : letter(r));
        if (i < 4) { expect(g(r).save.game.realm.day).toBe(d); press(r, 'Enter', 'Enter'); await r.app.settled(); run(r, 2); }
      }
      expect(seen).toEqual(['mission', YAXUNA, IZTAHUACAN, TEOTITLAN, null]);
      expect(g(r).save.game.realm.day).toBe(d + 1);
    }, 120_000);

    it('состояние после окна = прогону ядра без окна (сохранение байт в байт)', async () => {
      const r = await open(web), m = resolveModules(PLAY_MODULES.replace(/sound=\w+/, 'sound=stub'), REGISTRY);
      const world = (r.app as unknown as { world(s: GameState): never }).world(g(r)); // мир партии — как у её Runner
      tap(r, PAUSE);
      // такты и команды сессии — на копию ядра без окна; командам, кроме сообщений полосы (этап 68), взяться неоткуда
      const copy = structuredClone(g(r)), rn = r.app.game!.runner, send = rn.send.bind(rn), stepBy = rn.stepBy.bind(rn);
      let q: Command[] = [];
      const sent: string[] = [];
      let ticks = 0;
      rn.send = c => { q.push(structuredClone(c)); sent.push(c.type); return send(c); };
      rn.stepBy = dtUs => { stepInPlace(copy, { dtUs: dtUs ?? 0, commands: q }, m, selap(), world); q = []; ticks++; return stepBy(dtUs); };
      for (let i = 0; i < 400 && letter(r) === null; i++) r.app.tick(TICK_US);
      const n = ticks;
      run(r, 50); // 2 с под окном
      expect(ticks, 'под окном тактов ядра нет').toBe(n);
      press(r, 'Enter', 'Enter'); run(r, 5);
      expect(sent.filter(c => !c.startsWith('realmMsg'))).toEqual([]);
      expect(saveGame(g(r))).toEqual(saveGame(copy));
    }, 120_000);

    it('новая загрузка при открытом письме недоступна, а письмо прошлой партии в новую не переходит', async () => {
      const r = await open(web);
      toLetter(r);
      tap(r, { x: 120, y: 13 }); // число: кнопка Save верхней полосы
      expect([r.app.shell.screen, letter(r)]).toEqual(['realm', YAXUNA]);
      (r.app as unknown as { toMenu(): void }).toMenu();
      await load(r); run(r, 5);
      expect([letter(r), g(r).dayRest]).toEqual([null, undefined]);
    }, 120_000);
  });
}
