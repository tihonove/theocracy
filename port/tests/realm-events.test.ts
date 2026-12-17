// Этап 68 (замечание 35): сообщения о событиях в провинциях на Realm — мерцание провинции, строка в полосе с кнопкой письма,
// окно Message History. Разбор — stages/68-realm-events/out/research.md. Кадры эталона — work/68-realm-events/ (снимаются
// stages/68-realm-events/src; нет — тесты кадров пропускаются).
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import {
  BAR_MSG, loadGame, msgCurrent, NO_CURRENT, readSave, realmMsgAge, realmMsgPost, realmMsgRead, realmMsgUnitGone, writeSave, type BarMsg,
  type GameState, newGame, saveGame, timerLocked, TIME_SCALE_MAX,
} from '../src/core/index.ts';
import { AppSession } from '../src/app/session.ts';
import { regionsOf, shellToRealm, type ShellHit } from '../src/app/shell.ts';
import { MSG_KINDS, MSG_LIFE, MsgInterval, msgEventOf, realmMsgOf, sprintf } from '../src/app/realm-msg.ts';
import { centerShift } from '../src/app/web-mode.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { LOCALE_SDB, type Frame } from '../src/view/index.ts';
import { msgHistRowAt, msgHistRows, MSGHIST_AT, wrapLines } from '../src/view/panels/realm/msghist.ts';
import { LETTER_AT } from '../src/view/realm/letter.ts';
import { realmWideFiles } from '../src/view/realm/wide.ts';
import { MESSAGES } from '../src/sound/table.gen.ts';
import { gameFile, workDir } from './lib/data.ts';
import { buildEnv } from '../src/lab/build-env.ts';
import { realmEventsLabFrame } from '../src/app/realm-events-lab.ts';
import { MSG_TEXT, REALM_EVENT_STATES } from '../states/built/realm-events.ts';
import { diffArea } from './lib/panel-frames.ts';

const W68 = join(workDir(), '68-realm-events');
const SAVE = join(W68, 'e68-save2/save/save00.tsg'); // сохранение эталона сразу после «Halls of Freedom: Starving» ✅
const HAS = existsSync(SAVE);
const PROV = 25; // число: Halls of Freedom — провинция игрока Prophecy
const KEY_L = 0x17, KEY_ESC = 1, KEY_RET = 0x48; // число: eKeyCode l, Escape, Return
const BAR = { x: 0, y: 576, w: 800, h: 24 }; // число: полоса Realm (0, 0x240), fopanel3.raw 800×24
const WIN = { x: 121, y: 91, w: 558, h: 418 }; // число: msghist.raw по центру ✅ h1
const png = (p: string) => { const b = readFileSync(join(W68, p)); return decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)); };

const prov = (o: Partial<BarMsg> & { p?: number } = {}): BarMsg => ({ type: BAR_MSG.prov, flag: 0, left: MSG_LIFE, history: 1, text: 'x', extra: [0, o.p ?? PROV, 0, 0, 1], ...o });
function bare(): GameState {
  const provinces = Array.from({ length: 30 }, () => ({ msgCount: 0 }));
  return { save: { game: { realm: { msgBar: { letterButton: 0, current: NO_CURRENT, newLetter: 0, lists: [[], []] }, provinces: { items: provinces } } } } } as unknown as GameState;
}
const r = (s: GameState) => s.save.game.realm;

describe('очередь сообщений Realm в ядре (core/msgbar.ts)', () => {
  it('появление: cProvMsg — в конец, текущее — последнее, счётчик провинции +1; cMsg счётчик не трогает', () => {
    const s = bare();
    realmMsgPost(s, prov());
    realmMsgPost(s, { ...prov(), type: BAR_MSG.msg, extra: [] });
    expect(r(s).msgBar.lists[0]).toHaveLength(2);
    expect(msgCurrent(r(s))).toBe(1);
    expect(r(s).provinces.items[PROV]!.msgCount).toBe(1);
  });
  it('срок: 6000 часов полосы (600 кадров по 10); истёк — удалён, счётчик −1, текущее сдвинуто; кнопка письма гаснет', () => {
    const s = bare();
    realmMsgPost(s, prov());
    for (let i = 0; i < 600; i++) realmMsgAge(s, 10); // число: 600 Process по +10
    expect(r(s).msgBar.lists[0]).toHaveLength(1); // остаток 0 — ещё жив (удаляется при остатке < 0)
    expect(r(s).msgBar.letterButton).toBe(1);
    realmMsgAge(s, 10);
    expect(r(s).msgBar.lists[0]).toHaveLength(0);
    expect(r(s).provinces.items[PROV]!.msgCount).toBe(0);
    expect(r(s).msgBar.letterButton).toBe(0);
    expect(r(s).msgBar.current).toBe(NO_CURRENT);
  });
  it('прочтение: выход из провинции метит её cProvMsg, следующий Process удаляет; чужие провинции — нет', () => {
    const s = bare();
    realmMsgPost(s, prov());
    realmMsgPost(s, prov({ p: 3 }));
    realmMsgRead(s, PROV);
    realmMsgAge(s, 10);
    expect(r(s).msgBar.lists[0].map(m => m.extra[1])).toEqual([3]);
    expect(r(s).provinces.items[PROV]!.msgCount).toBe(0);
    expect(r(s).provinces.items[3]!.msgCount).toBe(1);
  });
  it('cUnitMsg: отряда нет — удаляется', () => {
    const s = bare();
    realmMsgPost(s, { ...prov(), type: BAR_MSG.unit, extra: [0, 7] });
    realmMsgUnitGone(s, 7);
    realmMsgAge(s, 10);
    expect(r(s).msgBar.lists[0]).toHaveLength(0);
  });
});

describe('интервал между сообщениями одного номера (DAT_0859b900 +4)', () => {
  it('60 с: второе раньше — нет; через 60 с — есть; другой номер — независимо; интервал 0 — всегда', () => {
    const k = Object.keys(MESSAGES).map(Number).find(n => MESSAGES[n]!.interval === 60)!;
    const z = Object.keys(MESSAGES).map(Number).find(n => MESSAGES[n]!.interval === 0)!;
    const iv = new MsgInterval();
    expect(iv.pass(k, 0)).toBe(true);
    expect(iv.pass(k, 59_999_999)).toBe(false);
    expect(iv.pass(z, 1)).toBe(true);
    expect(iv.pass(z, 2)).toBe(true);
    expect(iv.pass(k, 60_000_000)).toBe(true);
  });
});

describe('текст сообщения (english.sdb)', () => {
  it('sprintf по порядку; таблица кодов — все строки message_* есть в english.sdb', async () => {
    expect(sprintf('%s: %s: x %d', ['a', 'b', 3])).toBe('a: b: x 3');
    const app = await AppSession.open(diskFiles());
    await app.res.load([LOCALE_SDB]);
    for (const k of Object.values(MSG_KINDS)) expect(() => app.res.str(k.key), k.key).not.toThrow();
  });
  it.skipIf(!HAS)('по событию: «Halls of Freedom: Unemployed workers», нападение, здание; отряд чужого племени — нет', async () => {
    const app = await AppSession.open(diskFiles());
    await app.res.load([LOCALE_SDB]);
    const s = { save: readSave(new Uint8Array(readFileSync(SAVE))) } as unknown as GameState;
    const of = (e: object) => realmMsgOf(msgEventOf(e as never)!, s, app.res);
    expect(of({ type: 'economyMessage', province: PROV, code: 5 })!.text).toBe('Halls of Freedom: Unemployed workers'); // ✅ m03
    const atk = of({ type: 'realmMessage', province: PROV, code: 0, tribe: 2 })!;
    expect(atk.text).toMatch(/^Halls of Freedom: Under attack by the .+ tribe$/);
    expect(atk.extra[4]).toBe(4); // число: режим входа 4 (атака)
    const b = s.save.game.realm.provinces.items[PROV]!.buildings[0]!;
    const built = of({ type: 'economyMessage', province: PROV, code: 2, building: b.index })!;
    expect(built.text).toMatch(/^A .+ has built in the Halls of Freedom$/);
    expect(built.extra.slice(2)).toEqual([b.x >>> 0, b.y >>> 0, 2]);
    const foe = s.save.game.realm.realmUnits.items.findIndex(u => u && u.fields[4] !== s.save.game.playerTribe);
    if (foe >= 0) expect(of({ type: 'realmMessage', code: 0xd, unit: foe })).toBeNull();
    expect(of({ type: 'realmMessage', code: 0x33 })!.text).toBe('Warinig!! : fura uzenet : 51');
  });
});

describe.skipIf(!HAS)('сохранение (.tsg): очередь и счётчик', () => {
  it('e68-save2 читается (cProvMsg «Starving», остаток 4990, счётчик 1) и пишется байт в байт', () => {
    const b = new Uint8Array(readFileSync(SAVE)), d = readSave(b);
    const q = d.game.realm.msgBar;
    expect(q.letterButton).toBe(1);
    expect(q.current).toBe(0);
    expect(q.lists[0]).toEqual([{ type: 1, flag: 0, left: 4990, history: 1, text: 'Halls of Freedom: Starving', extra: [0, PROV, 0, 0, 1] }]);
    expect(d.game.realm.provinces.items[PROV]!.msgCount).toBe(1);
    expect(Buffer.from(writeSave(d)).equals(Buffer.from(b))).toBe(true);
  });
  it('очередь после Process пишется и читается обратно', () => {
    const d = readSave(new Uint8Array(readFileSync(SAVE)));
    const s = { save: d } as unknown as GameState;
    realmMsgPost(s, prov({ text: 'A Lumberyard has built in the Halls of Freedom', extra: [0, PROV, 12, 34, 2] }));
    realmMsgAge(s, 30);
    const back = readSave(writeSave(d));
    expect(back.game.realm.msgBar).toEqual(d.game.realm.msgBar);
    expect(back.game.realm.provinces.items[PROV]!.msgCount).toBe(2);
  });
});

/** Сессия на Realm из сохранения эталона (сообщение в очереди). */
async function session(): Promise<AppSession> {
  const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY);
  await app.res.load([LOCALE_SDB]);
  app.startGame(new Uint8Array(readFileSync(SAVE))); await app.settled();
  app.shell = shellToRealm(app.shell, app.frames);
  app.tick(0); await app.settled(); app.tick(0);
  return app;
}
const key = (a: AppSession, code: number) => { a.input({ kind: 'key', code, qualifier: 0 }); a.tick(0); a.input({ kind: 'keyup', code }); a.tick(0); };
async function click(a: AppSession, p: { x: number; y: number }): Promise<void> {
  a.input({ kind: 'move', ...p }); a.tick(0);
  a.input({ kind: 'down', ...p, button: 0 }); a.tick(0);
  a.input({ kind: 'up', ...p, button: 0 }); a.tick(0); await a.settled(); a.tick(0);
}
const msgs = (a: AppSession) => a.game!.state.save.game.realm.msgBar.lists[0]!;

describe.skipIf(!HAS)('оболочка: поток сообщений, окно Message History', () => {
  it('очередь стареет по кадрам Realm (10 за кадр), мерцание держится, пока сообщение живо; провинция гаснет вместе со строкой', { timeout: 60_000 }, async () => {
    const a = await session();
    const left0 = msgs(a)[0]!.left;
    expect(a.realmView()!.provinces[PROV]!.highlight).toBeTruthy();
    for (let i = 0; i < 5; i++) a.tick(16_667);
    expect(msgs(a)[0]!.left).toBe(left0 - 50); // число: 5 кадров × 10
    for (let i = 0; i < 600 && msgs(a).length; i++) { a.game!.state.save.game.realm.msgBar.lists[0] = msgs(a).filter(m => m.text.endsWith('Starving')); a.tick(16_667); }
    expect(msgs(a)).toHaveLength(0);
    expect(a.game!.state.save.game.realm.provinces.items[PROV]!.msgCount).toBe(0);
    expect(a.realmView()!.provinces[PROV]!.highlight).toBeFalsy();
  });

  it('l открывает (время заперто, очередь не стареет), закрывают l, Escape, Return и OK; без сообщений с флагом кнопки нет', { timeout: 60_000 }, async () => {
    const a = await session();
    const rp = () => a.shell.realmPanels;
    const locked0 = timerLocked(a.game!.state.timer);
    for (const close of [KEY_L, KEY_ESC, KEY_RET]) {
      key(a, KEY_L);
      expect(rp()?.msgHist, 'открыто').toBe(true);
      const left = msgs(a)[0]!.left;
      a.tick(16_667); a.tick(16_667);
      expect(msgs(a)[0]!.left, 'под окном полоса стоит').toBe(left);
      expect(timerLocked(a.game!.state.timer), 'время заперто').toBe(true);
      key(a, close);
      expect(timerLocked(a.game!.state.timer), 'отперто').toBe(locked0);
      expect(rp()?.msgHist, `закрыто клавишей ${close}`).toBeFalsy();
    }
    key(a, KEY_L);
    await click(a, { x: WIN.x + 0xfd + 20, y: WIN.y + 0x183 + 10 }); // число: середина кнопки OK (g1.raw)
    expect(rp()?.msgHist).toBeFalsy();
    await click(a, { x: LETTER_AT.x + 10, y: LETTER_AT.y + 8 }); // число: середина кнопки письма
    expect(rp()?.msgHist, 'кнопка письма').toBe(true);
    key(a, KEY_ESC);
    a.game!.state.save.game.realm.msgBar.lists[0] = [];
    a.tick(0); a.tick(0);
    expect(a.game!.state.save.game.realm.msgBar.letterButton).toBe(0);
    key(a, KEY_L);
    expect(rp()?.msgHist ?? false, 'кнопки нет — l не открывает').toBe(false);
  });

  it('щелчок по строке о своей провинции — вход в неё; при выходе её сообщения прочитаны', { timeout: 60_000 }, async () => {
    const a = await session();
    key(a, KEY_L);
    const row = msgHistRows(a.res, msgs(a))[0]!;
    await click(a, { x: WIN.x + 100, y: WIN.y + row.top! + 2 });
    expect(a.shell.realmPanels?.msgHist ?? false).toBe(false);
    expect(a.shell.screen).toBe('game');
    expect(a.shell.province).toBe(PROV);
    await a.settled(); a.tick(16_667); await a.settled();
    expect(a.game!.state.screen.kind).toBe('province');
    expect(msgs(a).some(m => m.extra[1] === PROV), 'пока в провинции — висит').toBe(true);
    for (let i = 0; i < 3 && a.shell.screen !== 'realm'; i++) { key(a, KEY_ESC); await a.settled(); a.tick(16_667); await a.settled(); }
    expect(a.shell.screen).toBe('realm');
    for (let i = 0; i < 3; i++) { a.tick(16_667); await a.settled(); }
    expect(msgs(a).some(m => m.extra[1] === PROV), 'выход — прочитано, удалено').toBe(false);
    expect(a.game!.state.save.game.realm.provinces.items[PROV]!.msgCount).toBe(0);
  });

  it('раскладка списка: строки сообщений с флагом по порядку, мимо строк — ничего', async () => {
    const a = await session();
    const m = [prov({ text: 'one' }), { ...prov({ text: 'skip' }), history: 0 }, prov({ text: 'two' })];
    const rows = msgHistRows(a.res, m);
    expect(rows.map(x => x.index)).toEqual([0, 2]);
    expect(rows[0]!.top).toBe(0x32); // число: окно + 0x32
    expect(rows[1]!.top).toBeGreaterThan(rows[0]!.bottom!);
    expect(msgHistRowAt(a.res, m, MSGHIST_AT.x + 60, MSGHIST_AT.y + rows[1]!.top! + 1)).toBe(2);
    expect(msgHistRowAt(a.res, m, MSGHIST_AT.x + 60, MSGHIST_AT.y + 300)).toBeNull();
    const font = a.res.font('data/fonts/small_red.mft');
    const long = Array.from({ length: 40 }, (_, i) => `word${i}`).join(' ');
    const lines = wrapLines(font, long, 458); // число: w − 100
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.map(l => l.text).join('')).toBe(long);
    expect(lines[1]!.text.startsWith(' ')).toBe(true); // причуда FUN_082d41a0: следующая строка — с пробела разрыва
    expect(wrapLines(font, 'x'.repeat(200), 458).length).toBeGreaterThan(1); // без пробела — не зацикливается
  });
});

describe.skipIf(!HAS)('живой путь: событие такта → очередь (без ручного realmMsgPost)', () => {
  it('новая партия из init.dat, время пущено: экономика сама даёт сообщения — текст english.sdb, счётчик, кнопка письма, мерцание', { timeout: 120_000 }, async () => {
    // миссии — заглушка: окно брифинга первой миссии держит партию (свой цикл), к сообщениям оно не относится
    const app = await AppSession.open(diskFiles(), 'economy=original,combat=original,magic=original,realm=original', REGISTRY);
    await app.res.load([LOCALE_SDB]);
    app.startGame(saveGame(newGame(gameFile('data/campaign/init.dat')))); await app.settled(); // как startProphecy (core/newgame.ts)
    app.shell = shellToRealm(app.shell, app.frames);
    app.tick(0); await app.settled(); app.tick(0);
    const st = () => app.game!.state;
    expect(st().save.game.realm.msgBar.lists[0], 'в начале очередь пуста').toHaveLength(0);
    app.game!.runner.send({ type: 'timeScale', value: TIME_SCALE_MAX });
    app.game!.runner.send({ type: 'resume' });
    const player = st().save.game.playerTribe;
    let seen: BarMsg | undefined, count = 0, button = 0, lit = false;
    for (let i = 0; i < 6000 && !seen; i++) { // число: кадров Realm (~100 с) — с запасом до первого сообщения провинции игрока
      app.tick(16_667);
      const r = st().save.game.realm;
      seen = r.msgBar.lists[0]!.find(m => m.type === BAR_MSG.prov && r.provinces.items[m.extra[1]!]!.owner === player);
      if (seen) { count = r.provinces.items[seen.extra[1]!]!.msgCount; button = r.msgBar.letterButton; lit = !!app.realmView()!.provinces[seen.extra[1]!]!.highlight; }
    }
    expect(seen, 'сообщение о провинции игрока пришло само').toBeDefined();
    // первое сообщение у эталона — то же: «Halls of Freedom: Unemployed workers» ✅ (research.md §2, журнал e68-realm)
    expect(seen!.extra[1]).toBe(PROV);
    expect(seen!.text).toBe(sprintf(app.res.str(MSG_KINDS[5]!.key), [app.res.str(`provincename_${PROV}`)])); // число: код 5 — message_manrest
    expect(seen!.text).toBe('Halls of Freedom: Unemployed workers');
    expect(seen!.history).toBe(1);
    expect(count, 'счётчик провинции > 0').toBeGreaterThan(0);
    expect(button, 'кнопка письма').toBe(1);
    expect(lit, 'провинция мерцает').toBe(true);
  });
});

describe.skipIf(!existsSync(join(W68, 'e68-hist/h1.png')) || !HAS)('кадры против эталона (классика)', () => {
  it('полоса Realm: строка small_red в x 200 и кнопка письма (170, 579) — 100 % m01…m07', { timeout: 60_000 }, async () => {
    const a = await session();
    msgs(a)[0]!.text = 'Halls of Freedom: Unemployed workers';
    const f = a.render();
    for (const n of ['m01', 'm03', 'm05', 'm07']) expect(diffArea(f, png(`e68-realm/${n}.png`), BAR).residual, n).toBe(0);
  });

  it('мерцание: провинция 25 синеет по пульсу — каждый кадр m00…m08 сходится при какой-то фазе', { timeout: 120_000 }, async () => {
    const a = await session();
    const area = { x: 400, y: 335, w: 80, h: 50 }; // число: Halls of Freedom на карте (без караванов и курсора)
    const refs = ['m00', 'm01', 'm02', 'm04', 'm06', 'm08'].map(n => [n, png(`e68-realm/${n}.png`)] as const);
    const left = new Set(refs.map(x => x[0]));
    for (let k = 0; k < 200 && left.size; k++) {
      msgs(a)[0]!.left = MSG_LIFE;
      a.tick(5_000); // число: 5 мс — шаг фазы
      const f = a.render();
      for (const [n, ref] of refs) if (left.has(n) && diffArea(f, ref, area).residual === 0) left.delete(n);
    }
    expect([...left]).toEqual([]);
  });

  it('окно Message History: 100 % h1 (фон, заголовок, строка, OK); h3 — без курсора', { timeout: 60_000 }, async () => {
    const a = await session();
    msgs(a)[0]!.text = 'Halls of Freedom: Unemployed workers';
    a.input({ kind: 'move', x: 760, y: 300 }); a.tick(0);
    key(a, KEY_L);
    let f = a.render();
    expect(diffArea(f, png('e68-hist/h1.png'), WIN).residual).toBe(0);
    expect(diffArea(f, png('e68-hist/h1.png'), BAR, [{ x: 160, y: 576, w: 50, h: 24 }]).residual).toBe(0); // курсор эталона над кнопкой
    msgs(a)[0]!.text = 'Halls of Freedom: Starving';
    a.tick(0); f = a.render();
    expect(diffArea(f, png('e68-hist/h3.png'), WIN, [{ x: 590, y: 190, w: 40, h: 40 }]).residual).toBe(0); // курсор эталона
  });
});

// ---------------------------------------------------------------------------------------------------------------------------
type Pt = { x: number; y: number };
const hit = (a: AppSession): ShellHit => (a as unknown as { hit(): ShellHit }).hit();
const mid = (q: { x: number; y: number; w: number; h: number }): Pt => ({ x: q.x + (q.w >> 1), y: q.y + (q.h >> 1) });
const region = (f: Frame, x0: number, x1: number, y0: number, y1: number): string => { const o: number[] = []; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) o.push(f.px[y * f.width + x]!); return o.join(','); };

describe('веб-режим, широкий Realm: полоса — от левого края, окно — по центру', () => {
  for (const W of [1066, 1422]) { // число: W окон 1920×1080 и 2560×1080
    it(`W ${W}`, { timeout: 120_000 }, async () => {
      const a = await AppSession.open(diskFiles(), {}, {}, undefined, undefined, { mode: 'web' });
      a.resize(W);
      a.realmFill = 'wide';
      const cx = centerShift(W), pic = (p: Pt): Pt => ({ x: p.x + cx, y: p.y });
      await click(a, pic(mid(a.lay.menu.buttons.find(b => b.id === 'single')!.rect)));
      await click(a, pic(mid(regionsOf(a.shell, a.lay, hit(a)).find(q => q.id === 'ok')!.rect)));
      for (let i = 0; i < 4 && a.shell.screen !== 'realm'; i++) key(a, KEY_ESC);
      await a.settled();
      expect(a.shell.screen).toBe('realm');
      await a.res.load([...realmWideFiles(), LOCALE_SDB]);
      await a.realmReady();
      a.input({ kind: 'move', x: cx + 760, y: 300 }); a.tick(0);
      a.game!.runner.send({ type: 'realmMsgPost', msg: prov({ text: 'Halls of Freedom: Unemployed workers' }) });
      a.tick(0); a.tick(0);
      const snap = (v: 'wide' | 'black'): Frame => { a.realmFill = v; const f = a.render(); return { width: f.width, height: f.height, px: f.px.slice() }; };
      let w = snap('wide'), b = snap('black');
      a.realmFill = 'wide';
      expect(region(w, 0, 630, 576, 600), 'полоса: текст и кнопка у левого края').toBe(region(b, cx, cx + 630, 576, 600)); // число: столбец разреза полосы 0x280 − запас
      await click(a, { x: LETTER_AT.x + 10, y: LETTER_AT.y + 8 }); // кнопка письма — в левой части полосы, на месте
      expect(a.shell.realmPanels?.msgHist).toBe(true);
      a.input({ kind: 'move', x: cx + 760, y: 300 }); a.tick(0);
      w = snap('wide'); b = snap('black'); a.realmFill = 'wide';
      expect(region(w, cx + WIN.x, cx + WIN.x + WIN.w, WIN.y, WIN.y + WIN.h), 'окно по центру').toBe(region(b, cx + WIN.x, cx + WIN.x + WIN.w, WIN.y, WIN.y + WIN.h));
      const row = msgHistRows(a.res, msgs(a)).find(q => q.top !== null)!;
      await click(a, { x: cx + WIN.x + 100, y: WIN.y + row.top! + 2 });
      expect(a.shell.screen).toBe('game');
    });
  }
});

// ---------------------------------------------------------------------------------------------------------------------------
describe('каталог (states/built/realm-events.ts) и вид лаборатории realm-events', () => {
  it('MSG_TEXT = english.sdb; ≥10 состояний собираются; тексты без ключей-заглушек; виды разные', { timeout: 120_000 }, async () => {
    const files = diskFiles(), env = await buildEnv(files);
    const app = await AppSession.open(files);
    await app.res.load([LOCALE_SDB]);
    for (const [k, v] of Object.entries(MSG_TEXT)) expect(app.res.str(k), k).toBe(v);
    expect(REALM_EVENT_STATES.length).toBeGreaterThanOrEqual(10);
    const types = new Set<number>();
    for (const st of REALM_EVENT_STATES) {
      const s = st.build(loadGame(gameFile('data/campaign/init.dat')), env);
      const q = s.save.game.realm.msgBar.lists[0]!;
      expect(q.length, st.id).toBeGreaterThan(0);
      expect(s.save.game.realm.msgBar.letterButton, `${st.id}: кнопка письма — есть сообщение с флагом`).toBe(q.some(m => m.history) ? 1 : 0);
      for (const m of q) { expect(m.text, st.id).not.toMatch(/message_|provincename_|TribeName_|building_/); types.add(m.type); }
      expect(Buffer.from(writeSave(readSave(writeSave(s.save)))).equals(Buffer.from(writeSave(s.save))), `${st.id}: кодец кругом`).toBe(true);
    }
    expect([...types].sort()).toEqual([BAR_MSG.msg, BAR_MSG.prov, BAR_MSG.unit]);
  });

  it('кадры вида: мерцание и строка; ticks — истекло; hist=1 — окно; re-debug — без кнопки письма', { timeout: 120_000 }, async () => {
    const files = diskFiles(), env = await buildEnv(files);
    const st = (id: string) => REALM_EVENT_STATES.find(x => x.id === id)!.build(loadGame(gameFile('data/campaign/init.dat')), env);
    const s = st('re-starving');
    const px = (f: Frame, q: { x: number; y: number; w: number; h: number }) => region(f, q.x, q.x + q.w, q.y, q.y + q.h);
    const lit = await realmEventsLabFrame(files, s, { us: 100_000 }); // число: 0,1 с — пульс ярок (PULSE.blue)
    const gone = await realmEventsLabFrame(files, s, { us: 100_000, ticks: 601 }); // число: 601 Process — срок 6000 истёк
    expect(gone.s.save.game.realm.msgBar.lists[0]).toHaveLength(0);
    expect(s.save.game.realm.msgBar.lists[0]).toHaveLength(1); // состояние адреса не меняется
    expect(px(lit.f, { x: 400, y: 335, w: 80, h: 50 })).not.toBe(px(gone.f, { x: 400, y: 335, w: 80, h: 50 })); // число: провинция 25
    expect(px(lit.f, BAR)).not.toBe(px(gone.f, BAR));
    const hist = await realmEventsLabFrame(files, s, { hist: true });
    expect(px(hist.f, WIN)).not.toBe(px(lit.f, WIN));
    const dbg = await realmEventsLabFrame(files, st('re-debug'));
    expect(dbg.s.save.game.realm.msgBar.letterButton).toBe(0);
    const letter = { x: LETTER_AT.x, y: LETTER_AT.y, w: 5, h: 17 }; // число: левые 5 столбцов gomb.raw (25×17) — текст без кнопки с x 175
    expect(px(dbg.f, letter)).toBe(px(gone.f, letter));
    expect(px(lit.f, { ...letter, w: 25 })).not.toBe(px(gone.f, { ...letter, w: 25 })); // число: gomb.raw 25×17
  });
});
