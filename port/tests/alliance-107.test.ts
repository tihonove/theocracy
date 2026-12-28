// Этап 107, замечание 76 (stages/107-alliance-random/out/research.md): союзник отдаёт провинции и объявляет войну; тот же ввод
// после загрузки — тот же ход, переход с медленной скорости на быструю — другой (Realm_AdvanceTime 0x81f97e0: до 10 суток одним
// кадром). Страница без браузера (AppSession, шаг времени страницы app/realm-pace.ts, 60 Гц): слот → Load → клавиши и ползунок.
//   Сверки с оригиналом идут на его правилах и в веб-режиме (play: rule = false — app.mode без rules); правило веб-режима
//   cedingAllyKeepsPeace (вариант А, research.md §5) — отдельными тестами, с настоящими настройками режима (rule = true).
//   built/ally-annex* — без файлов человека; save09.tsg человека против записей эталона tests/data/alliance-107.json — если есть.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { AppSession, slotPath } from '../src/app/session.ts';
import { ANY_TRIBE, isMissionLocked, neighbours } from '../src/ai/index.ts';
import { loadGame, rngNext, saveGame, type GameEvent, type GameState, type Realm } from '../src/core/index.ts';
import { keyCodeOf, qualifierOf } from '../src/input/index.ts';
import { buildEnv } from '../src/lab/build-env.ts';
import { initEntry } from '../src/lab/catalog.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import { allyAnnex } from '../src/realm/daily.ts';
import { realmCtx } from '../src/realm/index.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { SLIDER } from '../src/view/index.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { ctxOf, selap, start } from './lib/realm.ts';

type Run = { order: number[]; war: { day: number; rng: number } | null; /** правка save09: [провинция, владелец] */ owner?: [number, number] };
const REC = (JSON.parse(readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), 'data/alliance-107.json'), 'utf8')) as { runs: Record<string, Run> }).runs;
const HUMAN = `${process.env.HOME}/workspace/theocracy/work/human-saves/save09.tsg`;
const HAS = existsSync(HUMAN);
const ALLY = 4, ENEMY = 5, SPAIN = 6, NEUTRAL = 7; // число: Iztahuacan («красные»), Teotitlan, испанцы, нейтралы
const HZ60 = 16_667, MS = 1000; // число: кадр монитора 60 Гц, мкс; мкс в мс
const WEB_W = 1422; // число: ширина веб-кадра (tests/power-letter.test.ts)
const Y = SLIDER.y + 15; // число: середина высоты дорожки

const files = diskFiles(), memo = new Map<string, Promise<Uint8Array>>();
const built = (id: string) => memo.get(id) ?? memo.set(id, (async () =>
  saveGame(await BUILT_STATES.find(b => b.id === id)!.build(await initEntry.load({ files, work: async () => null, human: () => null }), await buildEnv(files))))()).get(id)!;

/** Действия игрока: клавиша; сутки от загрузки и ещё мс; ползунок за шаги кадров; справка на мс; пауза-кнопка. */
type Act = { key: string } | { day: number; ms?: number } | { drag: number; steps: number } | { help: number } | { pause: true };
interface Result extends Run { days: string[]; multi: string[]; events: GameEvent[]; state: GameState; busyWar: boolean }

/** Есть ли у союзника (кроме самого игрока) сосед-враг, испанцы или нейтралы (провинции под замком миссий не в счёт) — «занят» (0x8052ae0). */
function busy(s: GameState): boolean {
  const g = s.save.game, p = g.realm.provinces.items, nb = neighbours(g.realm);
  return p.some((q, i) => q.owner === ALLY && nb[i]!.some(n => { const o = p[n]!.owner;
    return o !== ALLY && o !== g.playerTribe && !isMissionLocked(s, n, ANY_TRIBE) && (o === SPAIN || o === NEUTRAL || g.tribes[ALLY]!.relation[o] === 1); })); // число: война
}

async function play(bytes: Uint8Array, acts: Act[], days: number, web = true, rule = false): Promise<Result> {
  const saves = memoryStore();
  await saves.putMany([[slotPath(0), bytes]]);
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, saves, undefined, { mode: web ? 'web' : 'classic', paceClock: () => 0 });
  if (!rule) app.mode = { ...app.mode, rules: {} };
  if (web) app.resize(WEB_W);
  const key = (k: string, shift = false) => app.input({ kind: 'key', code: keyCodeOf(k), qualifier: qualifierOf({ shiftKey: shift }) });
  await app.loadAtStart(0); await app.settled(); await app.settled(); // второй раз — файлы, поставленные в очередь самой загрузкой (tribe%d.dsc: без них ИИ молчит)
  for (let i = 0; i < 5; i++) app.tick(HZ60);
  const st = app.game!.state, g = st.save.game, d0 = g.realm.day;
  expect(st.rng.main).toEqual({ count: 0, x: 0x2a }); // зерно Load Game 0x8144a0a
  const r: Result = { order: [], war: null, days: [], multi: [], events: [], state: st, busyWar: false };
  let from = app.log.length, last = 'm';
  const tick = (us = HZ60) => {
    app.tick(us);
    for (const e of app.log.slice(from) as GameEvent[]) {
      r.events.push(e);
      if (e.type === 'provinceOwner' && e.from === ALLY && e.to === 0) { r.order.push(e.province); r.days.push(`${g.realm.day - d0}:${e.province}`); }
      if (e.type === 'days' && e.count > 1) r.multi.push(`${g.realm.day - d0 - e.count}×${e.count}`);
      if (e.type === 'diplomacyLetter' && e.tribe === ALLY && !r.war) { r.war = { day: g.realm.day - d0, rng: st.rng.main.count }; r.busyWar = busy(st); }
    }
    from = app.log.length;
  };
  // точка картинки Realm 800 → точка кадра: левая часть полосы на месте, когда широкий Realm собран, иначе — по центру
  const at = (x: number, y = Y) => ({ x: x + (app.pointerFullWidth() ? 0 : (app.frameWidth() - 800) / 2), y });
  const mouse = (kind: 'move' | 'down' | 'up', p: { x: number; y: number }) => { app.input(kind === 'move' ? { kind, ...p } : { kind, ...p, button: 0 }); };
  const knob = () => { const t = app.res.image(SLIDER.img).width - app.res.image(SLIDER.knob).width; const v = app.realmView()!.scale;
    return { t, x: SLIDER.x + Math.floor(((Math.floor(((v - 1) * 0xffff) / 99) & 0xffff) * t) / 0xffff) }; }; // число: FUN_081ae4d0 (1…100)
  const day = () => g.realm.day - d0;
  const wait = async (ok: () => boolean) => { // письмо или окно миссии держит время — закрыть и снова пустить
    for (let i = 0; i < 60 * 300 && !ok(); i++) {
      tick(); await app.settled();
      if (st.timer.locks && !ok()) { key('Enter'); tick(0); await app.settled(); key(last); tick(0); }
    }
    expect(ok()).toBe(true);
  };
  for (const a of acts) {
    if ('key' in a) { last = a.key; key(a.key); }
    else if ('pause' in a) { const l = st.timer.locks > 0; for (const k of ['move', 'down', 'up'] as const) { mouse(k, at(279, 13)); tick(); } expect(st.timer.locks > 0).toBe(!l); } // число: кнопка Pause
    else if ('day' in a) { await wait(() => day() >= a.day); for (let t = 0; t < (a.ms ?? 0) * MS; t += HZ60) tick(); }
    else if ('help' in a) { key('F1', true); await app.settled(); expect(app.help).toBeTruthy(); for (let t = 0; t < a.help * MS; t += HZ60) tick(); key('Escape'); expect(app.help).toBeNull(); }
    else {
      const k = knob(), x0 = k.x + 8, x1 = SLIDER.x + Math.ceil(((a.drag - 1) * k.t) / 99) + 8; // число: точка взятия 8, шкала 1…100
      mouse('move', at(x0)); mouse('down', at(x0));
      for (let i = 1; i <= a.steps; i++) { mouse('move', at(x0 + Math.trunc(((x1 - x0) * i) / a.steps))); tick(); }
      mouse('up', at(x1)); last = 'm';
      expect(g.realm.msPerDay).toBe(Math.floor(1000 / a.drag)); // число: мс_на_сутки = 1000 / шкала
    }
  }
  await wait(() => day() >= days || !g.realm.provinces.items.some(p => p.owner === ALLY) || r.war !== null);
  return r;
}
const slim = (r: Run) => ({ order: r.order, war: r.war });
const full = (r: Result) => ({ ...slim(r), days: r.days, state: JSON.stringify(r.state) });

describe('built/ally-annex: союзник отдаёт провинции, граница с врагом одна', () => {
  it('тот же ввод дважды — тот же ход до байта; 50 и 100 — один исход', async () => {
    const b = await built('ally-annex');
    const a = await play(b, [{ key: 'm' }], 45), c = await play(b, [{ key: 'm' }], 45);
    expect(full(a)).toEqual(full(c));
    expect(a.multi).toEqual([]);
    expect(slim(await play(b, [{ key: 'n' }], 45))).toEqual(slim(a));
    expect(a.order.at(-1)).toBe(14); // число: 14 (граница с врагом) ушла последней — войны нет
    expect(a.war).toBeNull();
  }, 120_000);
  for (const [name, change] of [['клавиша m', [{ key: 'm' }]], ['ползунок рывком', [{ drag: 100, steps: 1 }]]] as [string, Act[]][]) {
    it(`1 → 100 на сутках 3 (${name}): 10 суток одним кадром, другой порядок, 14 ушла раньше — война; сосед-нейтрал — войны нет`, async () => {
      const acts: Act[] = [{ key: 'b' }, { day: 3, ms: 600 }, ...change];
      const w = await play(await built('ally-annex'), acts, 45), base = await play(await built('ally-annex'), [{ key: 'm' }], 45);
      expect(w.multi).toEqual(['3×10']);
      expect(w.order).not.toEqual(base.order.slice(0, w.order.length));
      expect(w.order.at(-1)).toBe(14);
      expect(w.war).not.toBeNull();
      expect(w.busyWar).toBe(false); // в миг войны у союзника нет соседа-врага, испанцев и нейтралов
      const n = await play(await built('ally-annex-neutral'), acts, 45);
      expect(n.order.slice(0, w.order.length)).toEqual(w.order); // те же передачи, 14 — на том же месте
      expect(n.war).toBeNull();
      expect(n.order).toHaveLength(5); // число: все провинции Iztahuacan
    }, 120_000);
  }
  it('война — только после потери последней границы с врагом: до неё сосед-враг есть на каждых сутках', async () => {
    const r = await play(await built('ally-annex'), [{ key: 'b' }, { day: 3, ms: 600 }, { key: 'm' }], 45);
    const lost = +r.days.find(d => d.endsWith(':14'))!.split(':')[0]!;
    expect(r.war!.day).toBeGreaterThanOrEqual(lost);
    expect(r.war!.day - lost).toBeLessThan(5); // число: дипломатия — раз в 5 суток (EmpireAI_Process 0x8050550)
  }, 120_000);
  it('справка (Shift+F1) на Realm таймер не запирает (FUN_08131400): после неё — накопленные сутки одним кадром, ≤ 10', async () => {
    const b = await built('ally-annex');
    const long = await play(b, [{ key: 'm' }, { day: 3 }, { help: 2000 }], 45), short = await play(b, [{ key: 'b' }, { day: 3 }, { help: 2100 }], 5);
    expect(long.multi).toEqual([expect.stringMatching(/^[345]×10$/)]); // число: на шкале 100 кадр монитора — до 2 суток
    expect(short.multi).toEqual(['3×2']); // число: шкала 1, 2,1 с — двое суток
    const paused = await play(b, [{ key: 'm' }, { day: 3 }, { pause: true }, { help: 2000 }, { key: 'm' }], 45);
    expect(paused.multi).toEqual([]); // время стояло — копить нечего
  }, 120_000);
});

describe('вариант А: веб-режим (правило cedingAllyKeepsPeace) — built/ally-annex', () => {
  const acts: Act[] = [{ key: 'b' }, { day: 3, ms: 600 }, { key: 'm' }];
  it('тот же .tsg и ввод: классика — война, веб — все пять перешли и войны нет; до войны ход один; дважды — один ход; в .tsg правила нет', async () => {
    const b = await built('ally-annex');
    const classic = await play(b, acts, 45, false, true), web = await play(b, acts, 45, true, true);
    expect(classic.war).not.toBeNull(); // настройки классики — как у оригинала
    expect(slim(classic)).toEqual(slim(await play(b, acts, 45)));
    expect(web.war).toBeNull();
    expect(web.order.slice(0, classic.order.length)).toEqual(classic.order);
    expect([...web.order].sort()).toEqual([14, 17, 20, 21, 34]); // число: все провинции Iztahuacan состояния
    expect(web.state.save.game.tribes[ALLY]!.relation[0]).toBe(5); // число: союз цел
    expect(full(await play(b, acts, 45, true, true))).toEqual(full(web));
    expect(JSON.stringify(loadGame(saveGame(web.state)))).not.toContain('cedingAlly');
    expect(JSON.stringify(web.state)).not.toContain('cedingAlly');
  }, 120_000);
});

describe('правила на файлах игры', () => {
  it('загрузка сохранения: ГСЧ = {0, 0x2a} независимо от прежней партии; состояния ГСЧ в .tsg нет', async () => {
    const s = loadGame(await built('ally-annex')), before = saveGame(s);
    for (let i = 0; i < 777; i++) rngNext(s.rng.main); // число: партия потратила числа
    const after = saveGame(s);
    expect(Buffer.from(after).equals(Buffer.from(before))).toBe(true);
    expect(loadGame(after).rng.main).toEqual({ count: 0, x: 0x2a });
  });
  it('передача (Realm_DailyTick 0x81f94a0): ⌊1 + Rnd·P⌋-я провинция по номерам — разные зёрна дают каждую; до 3650 суток и не кратно 7 — ничего', () => {
    const p = selap(), T = Math.ceil((365 * p.ALLIED_JOIN_YEARS) / 7) * 7; // число: год, неделя
    const one = (age: number, burn: number) => {
      const s = start(), g = s.save.game, own = (r: Realm) => r.provinces.items.flatMap((q, i) => (q.owner === ALLY ? [i] : []));
      for (const [a, b] of [[0, ALLY], [ALLY, 0]] as const) { g.tribes[a]!.relation[b] = 5; g.tribes[a]!.modification[b] = g.realm.day - age; } // число: союз
      for (let i = 0; i < burn; i++) rngNext(s.rng.main);
      const was = own(g.realm), c0 = s.rng.main.count;
      allyAnnex(realmCtx(s, ctxOf(s)), p);
      const now = own(g.realm);
      return { was, gone: was.filter(i => !now.includes(i)), rnd: s.rng.main.count - c0 };
    };
    const got = Array.from({ length: 40 }, (_, k) => one(T, k)); // число: разных мест последовательности
    expect(got.every(x => x.gone.length === 1)).toBe(true);
    expect([...new Set(got.map(x => x.gone[0]!))].sort((a, b) => a - b)).toEqual(got[0]!.was);
    for (const age of [T - 7, T + 1, T + 6]) expect(one(age, 0)).toMatchObject({ gone: [], rnd: 0 });
    expect(one(T + 7, 0).gone).toHaveLength(1);
  });
});

describe.skipIf(!HAS)('save09.tsg человека: исходы = записи эталона', () => {
  const save = HAS ? new Uint8Array(readFileSync(HUMAN)) : new Uint8Array();
  const DAYS = 60; // число: суток — все семь провинций переданы к 52-м
  const sw = (d: number): Act[] => [{ key: 'b' }, { day: d, ms: 600 }, { key: 'm' }]; // число: --switch b:D:0.6
  const CASES: [string, Act[]][] = [
    ['r1', [{ key: 'm' }]], ['r6', [{ key: 'n' }]], ['drag22', [{ pause: true }, { drag: 100, steps: 18 }]],
    ['sw3', sw(3)], ['sw8', sw(8)], ['sw12', sw(12)], ['sw15a', sw(15)],
    ['flick15', [{ key: 'b' }, { day: 15, ms: 600 }, { drag: 100, steps: 1 }]],
    ['drag8', [{ key: 'b' }, { day: 8, ms: 600 }, { drag: 100, steps: 18 }]],
    ['pause8', [{ key: 'b' }, { day: 8, ms: 600 }, { pause: true }, { drag: 100, steps: 18 }, { pause: true }]],
  ];
  it('эталон сам себе равен: пять прогонов на 100, две смены на сутках 15', () => {
    for (const n of ['r2', 'r3', 'r4', 'r5', 'wait1', 'mouse1', 'slow12']) expect(REC[n], n).toMatchObject(slim(REC.r1!));
    expect(REC.sw15b).toMatchObject(slim(REC.sw15a!));
  });
  for (const web of [true, false]) for (const [name, acts] of CASES) {
    it(`${web ? 'веб' : 'классика'} ${name}: порядок передач, сутки войны, расход ГСЧ`, async () => {
      const r = await play(save, acts, DAYS, web), want = REC[name]!;
      expect(r.order).toEqual(want.order);
      expect(r.war?.day ?? null).toBe(want.war?.day ?? null);
      if (want.war && r.war) expect(Math.abs(r.war.rng - want.war.rng)).toBeLessThanOrEqual(1); // число: снимок памяти эталона — до или после последнего числа суток
      if (r.war) expect(r.busyWar).toBe(false);
    }, 120_000);
  }
  for (const web of [true, false]) it(`${web ? 'веб' : 'классика'} help100: справка на сутках 22 — 10 суток одним кадром, 21 и 20 перешли в нём; порядок и война — как в записи`, async () => {
    const r = await play(save, [{ key: 'm' }, { day: 22 }, { help: 3000 }], DAYS, web), want = REC.help100!; // число: запись — открыта на сутках 22, стояла 3,4 с
    expect(r.multi).toEqual([expect.stringMatching(/^2[23]×10$/)]);
    const at = (p: number) => r.days.find(d => d.endsWith(`:${p}`))!.split(':')[0];
    expect(at(21)).toBe(at(20)); // число: провинции, перешедшие в одном кадре
    expect(r.order.slice().sort()).toEqual(want.order.slice().sort()); // внутри кадра список событий порта — по номерам или по суткам
    expect(r.war?.day).toBe(want.war!.day);
  }, 120_000);
  // Обратный случай: провинция 20 правкой сохранения у нейтралов (ctrl-neutral) или Teotitlan (ctrl-enemy) — «занят» и после потери 14.
  for (const name of ['ctrl-neutral', 'ctrl-enemy']) for (const web of [true, false]) {
    it(`${web ? 'веб' : 'классика'} ${name}: порядок передач эталона, войны нет`, async () => {
      const want = REC[name]!, s = loadGame(save), [p, owner] = want.owner!;
      s.save.game.realm.provinces.items[p]!.owner = owner;
      const r = await play(saveGame(s), [{ key: 'm' }], DAYS, web);
      expect(r.order).toEqual(want.order);
      expect(r.order.indexOf(14)).toBeLessThan(r.order.length - 1); // число: 14 — граница с врагом, ушла не последней
      expect(r.war).toBeNull();
      expect(want.war).toBeNull();
    }, 120_000);
  }
  for (const name of ['r1', 'r6', 'sw3', 'sw8', 'sw12', 'sw15a']) {
    it(`вариант А, веб ${name}: до войны эталона ход тот же, перешли все семь, войны нет`, async () => {
      const r = await play(save, CASES.find(c => c[0] === name)![1], DAYS, true, true), want = REC[name]!;
      expect(r.war).toBeNull();
      expect(r.order.slice(0, want.order.length)).toEqual(want.order);
      expect([...r.order].sort()).toEqual([14, 17, 20, 21, 30, 34, 38]); // число: все провинции Iztahuacan save09
    }, 120_000);
  }
});
