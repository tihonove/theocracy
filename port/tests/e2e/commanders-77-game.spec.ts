// Этап 77, замечание человека 47 (stages/77-commanders-stuck/out/research-browser.md, research-oracle.md) — путь человека на
// /play.html, веб-режим, мышью: его сохранение save07 (work/human-saves, в git нет — без него тесты пропущены) → Load → слот 1 →
// Realm → правый щелчок по провинции 35 (под атакой: войско человека — 6 командиров Comm1 с отрядами и 17 одиночек — стоит
// комом у входа 1) → вход. Приказ «идти» в клетку (21, 203) — как в записях эталона (out/oracle/*.json, кадр — счётчик
// провинции с входа):
//   one   — щелчок по командиру 760 через ~4 с после входа, приказ на кадре 139: первый шаг 760 — кадр 145 (+6), без Guard;
//   early — приказ сразу (кадр 78), все 8 соседей 760 заняты своими: 760 ждёт своего зажатого лучника 1390 и шагает на кадре
//           192 (+114), без Guard, перезапрашивая путь (rs не 4: у командира с подчинёнными проверки «зажат» нет);
//   box   — рамка на всё войско (23 выделенных: 6 командиров + 17 одиночек), приказ на кадре 172: командиры шагают на
//           кадрах 183…191 (+11…+19).
// Кадр приказа — кадр, на котором manMove появился в журнале страницы (выборка rAF); с этого кадра симуляция идёт с приказом
// (то же, что ORDER сцены Node src/scene-35.ts). Шаг 760 в one зависит от кадра приказа ступенькой (командир ждёт отряд:
// шаги раз в 3–5 кадров), таблица ONE_STEP_AT — из Node (scene-35.ts one, ORDER = 133…149) и совпала с браузером во всех
// 8 проверенных точках (out/research-browser.md); при 139 — 145, как у эталона. Поэтому one проверяет кадр шага точно.
// До правки: rsState 4 вечно, через 20 кадров — Guard, стоит. Окна early и box — с запасом к эталону и порту.
// Покадровое состояние — выборка в странице на каждый вызов rAF (кадр провинции — не больше одного на вызов, helpers/wait.ts).
// Крючок theo — только чтение.
//   E2E_PORT=5301 npx playwright test -c playwright.c77.config.ts
import { existsSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { entered, ready, settled, untilFrame, untilFrames } from './helpers/wait.ts';
import { framePoint, realmPoint } from './helpers/realm.ts';

const SAVE07 = `${process.env.HOME}/workspace/theocracy/work/human-saves/save07.tsg`;
const PROV = 35, COMM = 760; // число: провинция под атакой в save07; командир (32 подчинённых)
const COMMS = [760, 647, 1044, 527, 1816, 331]; // число: 6 командиров войска у входа 1
const TARGET = { x: 21, y: 203 }; // число: клетка приказа записей эталона (out/oracle/*.json target)
const GUARD = 7, FAIL = 4; // число: mode Guard; rsState «отказ»
const WEB = { width: 1920, height: 1080 }; // число: окно веб-режима (этап 53)
const MAP_TOP = 23; // число: верх карты Realm (feedback-48-game)
// окна (кадров провинции от кадра приказа до первого шага): эталон / порт после правки → предел теста
const ONE_ORDER = 139; // число: приказ в one на кадре 139 (эталон); щелчок — за ~4 кадра (мышь и 250 мс)
/** Кадр приказа 760 → кадр его первого шага (Node, scene-35.ts one; эталон: 139 → 145). */
const ONE_STEP_AT: Readonly<Record<number, number>> = { // число: кадры
  133: 136, 134: 136, 135: 140, 136: 140, 137: 140, 138: 140, 139: 145, 140: 145, 141: 145, 142: 145,
  143: 148, 144: 148, 145: 148, 146: 148, 147: 152, 148: 152, 149: 152 };
const EARLY_STEP = 240; // число: early — эталон +114 (порт после звена 3 — так же)
const BOX_STEP = 60; // число: box — эталон +11…+19
const SINGLE_STEP = 120; // число: одиночка — эталон box до +73 (4426)
const FOLLOW = 120; // число: кадров после шага командира — отряд идёт (эталон one: 29 из 32 сразу в Follow и к своим местам)

const canvasW = (page: Page) => page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);
async function framePt(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!, w = await canvasW(page);
  return { x: b.x + (x + 0.5) * b.width / w, y: b.y + (y + 0.5) * b.height / 600 }; // число: высота кадра
}
async function clickPage(page: Page, p: { x: number; y: number }, button: 'left' | 'right' = 'left') {
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150); // число: мс
  await page.mouse.down({ button }); await page.waitForTimeout(100); // число: мс
  await page.mouse.up({ button }); await page.waitForTimeout(250); // число: мс
}
async function dragPage(page: Page, a: { x: number; y: number }, b: { x: number; y: number }) {
  await page.mouse.move(a.x, a.y); await page.waitForTimeout(150); // число: мс
  await page.mouse.down(); await page.waitForTimeout(100); // число: мс
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 }); await page.waitForTimeout(100); // число: мс
  await page.mouse.move(b.x, b.y, { steps: 4 }); await page.waitForTimeout(300); // число: мс
  await page.mouse.up(); await page.waitForTimeout(300); // число: мс
}
const clickPic = async (page: Page, x: number, y: number) => clickPage(page, await framePt(page, x + ((await canvasW(page)) - 800) / 2, y)); // число: картинка 800

type M = { index: number; caste: number; x: number; y: number; cur: number[]; combat?: { rt: { mode: number }; mv: { rsState: number } } };
type L = { groups: { leader: M; members: M[] }[]; singles: M[] };
type Theo = { theo: { shell: { prov: { view: { x: number; y: number }; selectedMen: number[] } }; log: { type: string; command?: { type: string; men?: number[]; x?: number; y?: number } }[];
  game: { state: { screen: { frames: number }; save: { game: { realm: { crosses: { items: { fields: number[] }[] }; provinces: { items: { town: number; men: L[] }[] } } } } } } } };
/** Точка человека / клетки на кадре: центр клетки людей (32×20, нечётная строка — −16), окно карты с y = 30. */
const cellPt = (page: Page, c: { x: number; y: number }) => page.evaluate(c => {
  const v = (window as never as Theo).theo.shell.prov.view;
  return { x: c.x * 32 - (c.y & 1 ? 16 : 0) + 16 - v.x, y: c.y * 10 + 30 - v.y }; // число: клетка людей 32×20
}, c);
const manCell = (page: Page, i: number, prov = PROV) => page.evaluate(([prov, i]) => {
  const ls = (window as never as Theo).theo.game.state.save.game.realm.provinces.items[prov].men;
  const m = ls.flatMap(l => (l ? [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles] : [])).find(x => x.index === i)!;
  return { x: m.x, y: m.y };
}, [prov, i] as const);

/** Выборка на каждый вызов rAF: по кадру провинции — клетка, mode, rsState людей `ids` и клетки подчинённых командиров. */
const startTrace = (page: Page, ids: readonly number[], prov0 = PROV) => page.evaluate(([prov, ids]) => {
  type Row = { f: number; men: Record<number, [number, number, number, number]>; members: Record<number, [number, number][]>; ord: number[] };
  const w = window as never as Theo & { __c77: Row[] }, out: Row[] = []; w.__c77 = out;
  let n = w.theo.log.length;
  const tick = () => {
    const t = w.theo, f = t.game.state.screen.frames;
    if (!out.length || out[out.length - 1]!.f !== f) {
      const l = t.game.state.save.game.realm.provinces.items[prov].men[0];
      const all = new Map([...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles].map(m => [m.index, m]));
      const ord = t.log.slice(n).flatMap(x => x.type === 'command' && ['manMove', 'manAttack', 'manToBuilding'].includes(x.command!.type) ? x.command!.men ?? [] : []); n = t.log.length;
      const row: Row = { f, men: {}, members: {}, ord };
      for (const i of ids) { const m = all.get(i); if (m) row.men[i] = [m.x, m.y, m.combat?.rt.mode ?? -1, m.combat?.mv.rsState ?? -1]; }
      for (const g of l.groups) if (ids.includes(g.leader.index)) row.members[g.leader.index] = g.members.map(m => [m.x, m.y]);
      out.push(row);
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}, [prov0, ids] as const);
type Row = { f: number; men: Record<number, [number, number, number, number]>; members: Record<number, [number, number][]>; ord: number[] };
const trace = (page: Page): Promise<Row[]> => page.evaluate(() => (window as never as { __c77: Row[] }).__c77);
/** Кадр приказа: первый кадр выборки, на котором в журнале появился manMove (manAttack, manToBuilding) человеку `i` (−1 — нет). */
const orderFrame = (rows: Row[], i: number): number => rows.find(r => r.ord.includes(i))?.f ?? -1;
/** Первый кадр с `from`, на котором человек `i` не в клетке последнего кадра до `from`; −1 — не сдвинулся. */
function firstStep(rows: Row[], i: number, from: number): number {
  const r0 = [...rows].reverse().find(r => r.f < from && r.men[i]);
  if (!r0) return -1;
  const [x0, y0] = r0.men[i]!;
  return rows.find(r => r.f >= from && r.men[i] && (r.men[i]![0] !== x0 || r.men[i]![1] !== y0))?.f ?? -1;
}
/** Сколько подчинённых `leader` сменили клетку между кадрами a и b. */
function membersMoved(rows: Row[], leader: number, a: number, b: number): { moved: number; n: number } {
  const ra = rows.find(r => r.f >= a)!, rb = [...rows].reverse().find(r => r.f <= b)!;
  const ma = ra.members[leader] ?? [], mb = rb.members[leader] ?? [];
  return { moved: ma.filter((p, k) => mb[k] && (mb[k]![0] !== p[0] || mb[k]![1] !== p[1])).length, n: ma.length };
}

async function enter35(page: Page, errors: string[]) {
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.setViewportSize(WEB);
  await page.goto('/play.html?mute&web');
  await ready(page, 'menu');
  await page.locator('#open-tsg').setInputFiles(SAVE07);
  await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 20_000 });
  await clickPic(page, 43, 291); // Load
  await ready(page, 'load', 30_000);
  await clickPic(page, 400, 156); // слот 1
  await ready(page, 'realm', 60_000);
  await settled(page);
  const town = await page.evaluate(p => { const r = (window as never as Theo).theo.game.state.save.game.realm; return r.crosses.items[r.provinces.items[p].town].fields; }, PROV);
  await clickPage(page, await framePoint(page, await realmPoint(page, town[0]!, town[1]! + MAP_TOP)), 'right'); // город 35 — вход (под атакой)
  await ready(page, 'game', 120_000);
  await entered(page, PROV);
}
const logLen = (page: Page) => page.evaluate(() => (window as never as Theo).theo.log.length);
const sentSince = (page: Page, n: number) => page.evaluate(n => (window as never as Theo).theo.log.slice(n).filter(x => x.type === 'command').map(x => x.command!), n);

/** Щелчок по человеку (середина рамки над центром клетки); возврат — выделен ли он один. */
async function clickMan(page: Page, i: number, prov = PROV): Promise<boolean> {
  const p = await cellPt(page, await manCell(page, i, prov));
  await clickPage(page, await framePt(page, p.x, p.y - 12)); // число: середина рамки над центром клетки
  await untilFrames(page, 2);
  const sel = await page.evaluate(() => (window as never as Theo).theo.shell.prov.selectedMen);
  return sel.length === 1 && sel[0] === i;
}
/** Человек может идти (приказ предыдущего захода): клетка под щелчком уходит между чтением и щелчком — повторяем (этап 87:
 *  под нагрузкой общего e2e щелчок по идущему 760 попадал в соседа). */
async function selectOne(page: Page, i: number, prov = PROV) {
  let ok = false;
  for (let k = 0; k < 8 && !ok; k++) ok = await clickMan(page, i, prov); // число: попыток щелчка по идущему
  expect(ok, `выделен ${i}`).toBe(true);
}
/** Одиночка-лучник (каста 24, стоит в Guard), которого щелчок выделяет одного; в коме щелчок может попасть в соседа. */
async function selectSingle(page: Page): Promise<number> {
  const ids = await page.evaluate(prov => (window as never as Theo).theo.game.state.save.game.realm.provinces.items[prov].men[0].singles
    .filter(m => m.caste === 24 && m.combat?.rt.mode === 7 && (m.cur[0] ?? 0) > 0).map(m => m.index), PROV); // число: каста лучника, mode Guard
  for (const i of ids) if (await clickMan(page, i)) return i;
  throw new Error('одиночку не выделить');
}
/** Правый щелчок в клетку `to` (TARGET); возврат — кадр приказа человеку `i` (по выборке rAF) и ушедшие команды. */
async function orderTarget(page: Page, i: number, to: { x: number; y: number } = TARGET) {
  const n = await logLen(page), p = await cellPt(page, to);
  await clickPage(page, await framePt(page, p.x, p.y - 4), 'right'); // число: чуть выше центра клетки — внутри неё
  await untilFrames(page, 2);
  const sent = await sentSince(page, n);
  return { sent, frame: orderFrame(await trace(page), i) };
}

test.describe('замечание 47 (веб-режим, save07, пр. 35): командиры у входа идут по приказу', () => {
  test.skip(!existsSync(SAVE07), 'нет сохранения человека');
  test.setTimeout(600_000);

  test('one: ~140 кадров после входа → щелчок по 760 → (21, 203): шаг ≤ 30 кадров, без Guard, отряд идёт', async ({ page }) => {
    const errors: string[] = [];
    await enter35(page, errors);
    await startTrace(page, [COMM]);
    await untilFrame(page, ONE_ORDER - 21); // число: щелчок по 760 — за ~20 кадров до приказа (эталон: 118 → 139)
    await selectOne(page, COMM);
    await untilFrame(page, ONE_ORDER - 4); // число: правый щелчок доходит до журнала за ~3 кадра
    const o = await orderTarget(page, COMM);
    expect(o.sent.map(c => [c.type, c.men, c.x, c.y])).toEqual([['manMove', [COMM], TARGET.x, TARGET.y]]);
    expect(o.frame, 'кадр приказа в выборке').toBeGreaterThan(0);
    const want = ONE_STEP_AT[o.frame];
    expect(want, `кадр приказа ${o.frame} — в таблице Node`).toBeDefined();
    await untilFrame(page, want! + FOLLOW);
    const rows = await trace(page);
    const step = firstStep(rows, COMM, o.frame);
    console.log(`[c77] one: приказ ${o.frame}, шаг 760 ${step} (Node ${want})`);
    expect(step, `первый шаг 760 (приказ на кадре ${o.frame})`).toBe(want);
    const after = rows.filter(r => r.f >= o.frame && r.men[COMM]);
    expect(after.filter(r => r.men[COMM]![2] === GUARD).map(r => r.f), 'в Guard').toEqual([]);
    const mm = membersMoved(rows, COMM, o.frame, step + FOLLOW);
    console.log(`[c77] one: подчинённых сдвинулось ${mm.moved} из ${mm.n}`);
    expect(mm.moved, `подчинённых сдвинулось из ${mm.n}`).toBeGreaterThan(mm.n / 2);
    await page.screenshot({ path: test.info().outputPath('one.png') });
    expect(errors).toEqual([]);
  });

  test('early: приказ сразу после входа (760 зажат своими): шаг ≤ 240 кадров, без Guard и отказа пути; одиночка идёт', async ({ page }) => {
    const errors: string[] = [];
    await enter35(page, errors);
    await startTrace(page, [COMM]);
    await untilFrames(page, 12); // число: кадр
    await selectOne(page, COMM);
    const o = await orderTarget(page, COMM);
    expect(o.sent.map(c => [c.type, c.men, c.x, c.y])).toEqual([['manMove', [COMM], TARGET.x, TARGET.y]]);
    expect(o.frame, 'кадр приказа в выборке').toBeGreaterThan(0);
    await page.waitForFunction(([i, f, lim]) => { const rs = (window as never as { __c77: Row[] }).__c77, r0 = rs.find(r => r.f >= f && r.men[i]);
      const last = rs[rs.length - 1]!; return last.f > f + lim || (!!r0 && (last.men[i]![0] !== r0.men[i]![0] || last.men[i]![1] !== r0.men[i]![1])); },
    [COMM, o.frame, EARLY_STEP] as const, { timeout: 480_000, polling: 100 }); // число: мс — страховка
    let rows = await trace(page);
    const step = firstStep(rows, COMM, o.frame);
    expect(step, `первый шаг 760 (приказ на кадре ${o.frame})`).toBeGreaterThan(0);
    console.log(`[c77] early: приказ ${o.frame}, шаг 760 ${step}`);
    expect(step - o.frame, 'кадров до шага (эталон 114)').toBeLessThanOrEqual(EARLY_STEP);
    const after = rows.filter(r => r.f > o.frame + 2 && r.f <= step && r.men[COMM]); // число: кадры запроса пути после приказа
    expect(after.filter(r => r.men[COMM]![2] === GUARD).map(r => r.f), 'в Guard').toEqual([]);
    expect(after.filter(r => r.men[COMM]![3] === FAIL).map(r => r.f), 'rsState 4 (отказ)').toEqual([]);
    // одиночка в ту же клетку идёт (одиночки в коме: в эталоне box — шаги +1…+17, 4426 — +73)
    const one = await selectSingle(page);
    await startTrace(page, [one]);
    const s = await orderTarget(page, one);
    expect(s.sent.map(c => [c.type, c.men])).toEqual([['manMove', [one]]]);
    await untilFrames(page, SINGLE_STEP);
    rows = await trace(page);
    console.log(`[c77] early: одиночка ${one}, приказ ${s.frame}, шаг ${firstStep(rows, one, s.frame)}`);
    expect(firstStep(rows, one, s.frame), `одиночка ${one} шагнул`).toBeGreaterThan(0);
    await page.screenshot({ path: test.info().outputPath('early.png') });
    expect(errors).toEqual([]);
  });

  test('box: рамка на всё войско → (21, 203): все 6 командиров шагают ≤ 60 кадров', async ({ page }) => {
    const errors: string[] = [];
    await enter35(page, errors);
    await startTrace(page, COMMS);
    await untilFrame(page, 145); // число: рамка в box — на кадре 145
    const W = await canvasW(page);
    await dragPage(page, await framePt(page, 55, 155), await framePt(page, Math.min(W - 330, 555), 433)); // число: рамка вокруг войска у входа 1 (камера входа)
    await untilFrames(page, 2);
    const sel = await page.evaluate(() => (window as never as Theo).theo.shell.prov.selectedMen);
    expect(sel.length, 'выделено (эталон 23)').toBe(23); // число: 6 командиров + 17 одиночек
    for (const i of COMMS) expect(sel).toContain(i);
    const o = await orderTarget(page, COMM);
    expect(o.sent.length).toBeGreaterThan(0);
    await untilFrame(page, o.frame + BOX_STEP + 2); // число: кадра запаса
    const rows = await trace(page);
    const steps = Object.fromEntries(COMMS.map(i => [i, firstStep(rows, i, o.frame)]));
    console.log(`[c77] box: приказ ${o.frame}, шаги ${JSON.stringify(steps)}`);
    for (const i of COMMS) {
      expect(steps[i], `командир ${i} шагнул`).toBeGreaterThan(0);
      expect(steps[i]! - o.frame, `командир ${i}: кадров до шага`).toBeLessThanOrEqual(BOX_STEP);
    }
    await page.screenshot({ path: test.info().outputPath('box.png') });
    expect(errors).toEqual([]);
  });
});

// ------------------------------------------------------------------ заход 2: строи F9–F12, повышенный командир, по врагу, по зданию
// (stages/77-commanders-stuck/out/research.md «Перебор: тревога, палатка, строи, по врагу — в браузере»). Кадр приказа — из журнала
// (выборка rAF: manMove / manAttack / manToBuilding человеку), шаг — первая смена клетки после него; окна — с запасом к Node
// (src/probe-77b.ts: шаг через 5…8 кадров, у 760 в коме save07 — до +164).
const STEP_ANY = 240; // число: кадров до первого шага — «идёт, а не стоит вечно» (как EARLY_STEP)
const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original'; // модули игры (как feedback-35b-game)
const HOME = 25; // число: своя провинция Prophecy
const C77 = 1612; // число: командир состояний c77-* (states/built/commanders-77.ts C77_LEADER)
type Cmd = { type: string; men?: number[]; man?: number; formation?: number; target?: number; building?: number; order?: string };
const gridOf = (page: Page, i: number, prov: number) => page.evaluate(([prov, i]) => {
  const l = (window as never as Theo).theo.game.state.save.game.realm.provinces.items[prov].men[0];
  const m = [...l.groups.map(g => g.leader), ...l.singles].find(x => x.index === i && (x.cur[0] ?? 0) > 0) as never as { unk1bc: number } | undefined;
  return m?.unk1bc ?? -1;
}, [prov, i] as const);
/** Ждать первого шага `i` после кадра приказа `from` (не больше `lim` кадров); выборка — startTrace. */
async function waitStep(page: Page, i: number, from: number, lim = STEP_ANY): Promise<Row[]> {
  await page.waitForFunction(([i, f, lim]) => { const rs = (window as never as { __c77: Row[] }).__c77, r0 = [...rs].reverse().find(r => r.f < f && r.men[i]);
    const last = rs[rs.length - 1]!; return last.f > f + lim || (!!r0 && !!last.men[i] && (last.men[i]![0] !== r0.men[i]![0] || last.men[i]![1] !== r0.men[i]![1])); },
  [i, from, lim] as const, { timeout: 480_000, polling: 100 }); // число: мс — страховка
  return trace(page);
}
/** После приказа на кадре `o` до шага `step`: ни Guard, ни отказа пути у `i` (кадры запроса пути после приказа — +2). */
function noStall(rows: Row[], i: number, o: number, step: number) {
  const after = rows.filter(r => r.f > o + 2 && r.f < step && r.men[i]); // число: кадры запроса пути после приказа
  expect(after.filter(r => r.men[i]![2] === GUARD).map(r => r.f), `${i}: в Guard до шага`).toEqual([]);
  expect(after.filter(r => r.men[i]![3] === FAIL).map(r => r.f), `${i}: rsState 4 до шага`).toEqual([]);
}
/** Камера (стрелками, как человек) так, чтобы клетка `c` оказалась в середине окна карты; у края карты камера встаёт —
 *  тогда достаточно, что клетка в окне карты. */
async function showCell(page: Page, c: () => Promise<{ x: number; y: number }>) {
  const W = await canvasW(page), box = { x: [200, W - 420], y: [150, 420] } as const; // число: середина окна карты (панель справа)
  const view = () => page.evaluate(() => ({ ...(window as never as Theo).theo.shell.prov.view }));
  for (let round = 0; round < 3; round++) { // число: попыток (камера едет плавно, может проскочить)
    let done = true;
    for (const axis of ['x', 'y'] as const) {
      const p = await cellPt(page, await c()), [lo, hi] = box[axis];
      if (p[axis] >= lo && p[axis] <= hi) continue;
      done = false;
      const k = axis === 'x' ? (p.x < lo ? 'ArrowLeft' : 'ArrowRight') : (p.y < lo ? 'ArrowUp' : 'ArrowDown');
      await page.keyboard.down(k);
      let last = (await view())[axis], still = 0;
      for (let t = 0; t < 600; t++) { // число: опросов по 30 мс — до 18 с
        const q = (await cellPt(page, await c()))[axis];
        if (q >= lo + 40 && q <= hi - 40) break; // число: запас от краёв
        const v = (await view())[axis];
        still = v === last ? still + 1 : 0; last = v;
        if (still > 30) break; // число: опросов — камера у края карты
        await page.waitForTimeout(30); // число: мс
      }
      await page.keyboard.up(k);
      await page.waitForTimeout(300); // число: мс — докат камеры
    }
    if (done) return;
  }
  const p = await cellPt(page, await c());
  expect(p.x > 20 && p.x < W - 200 && p.y > 60 && p.y < 560, `клетка в окне карты: ${JSON.stringify(p)}`).toBe(true); // число: окно карты без панели
}
/** Проходимая клетка для «идти»: клетка своего человека не из отряда `leader` (он там стоит) в 8…40 клетках, ближе к 15. */
const walkTarget = (page: Page, leader: number, prov: number) => page.evaluate(([prov, i]) => {
  const l = (window as never as Theo).theo.game.state.save.game.realm.provinces.items[prov].men[0];
  const all = [...l.groups.flatMap(x => [x.leader, ...x.members]), ...l.singles], c = all.find(x => x.index === i)!;
  const team = new Set((l.groups.find(x => x.leader.index === i)?.members ?? []).map(m => m.index));
  const d = (o: M) => Math.hypot(o.x - c.x, (o.y - c.y) / 2); // число: y людей — шаг 2
  const t = all.filter(o => o.index !== i && !team.has(o.index) && o.x !== 0xffff
    && !(o as never as { building: number }).building && d(o) >= 8 && d(o) <= 40).sort((a, b) => Math.abs(d(a) - 15) - Math.abs(d(b) - 15))[0]; // число: клеток
  return t ? { x: t.x, y: t.y } : { x: c.x, y: c.y - 16 }; // число: клеток вверх
}, [prov, leader] as const);
/** Состояние каталога → .tsg (лаборатория, «сохранить») → /play.html?web → Load → слот 1 → Realm → правый щелчок по городу prov. */
async function enterBuilt(page: Page, errors: string[], id: string, prov = HOME) {
  await page.goto(`/?view=play&state=built/${id}&modules=${ALL}`);
  await expect(page.locator('#status')).toContainText(`открыто: built/${id}`, { timeout: 120_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  const file = test.info().outputPath(`${id}.tsg`);
  await dl.saveAs(file);
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.setViewportSize(WEB);
  await page.goto('/play.html?mute&web');
  await ready(page, 'menu');
  await page.locator('#open-tsg').setInputFiles(file);
  await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 20_000 });
  await clickPic(page, 43, 291); // Load
  await ready(page, 'load', 30_000);
  await clickPic(page, 400, 156); // слот 1
  await ready(page, 'realm', 60_000);
  await settled(page);
  const town = await page.evaluate(p => { const r = (window as never as Theo).theo.game.state.save.game.realm; return r.crosses.items[r.provinces.items[p].town].fields; }, prov);
  await clickPage(page, await framePoint(page, await realmPoint(page, town[0]!, town[1]! + MAP_TOP)), 'right');
  await ready(page, 'game', 120_000);
  await entered(page, prov);
}
const foesOn = (page: Page, prov: number) => page.evaluate(prov => (window as never as Theo).theo.game.state.save.game.realm.provinces.items[prov].men
  .flatMap((l, t) => (l && t !== 0 && t !== 9 ? [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles] : [])) // число: племя игрока, предметы
  .filter(m => (m.cur[0] ?? 0) > 0 && m.x !== 0xffff).map(m => ({ index: m.index, x: m.x, y: m.y, mode: m.combat?.rt.mode ?? -1 })), prov);

test.describe('замечание 47, заход 2: строи F9–F12 (save07, пр. 35)', () => {
  test.skip(!existsSync(SAVE07), 'нет сохранения человека');
  test.setTimeout(900_000);

  test('760 выделен → F9…F12 (строй 0…3) → правый щелчок: шаг ≤ 240 кадров, без Guard и отказа пути; отряд идёт', async ({ page }) => {
    const errors: string[] = [];
    await enter35(page, errors);
    await startTrace(page, [COMM]);
    await untilFrame(page, ONE_ORDER - 21); // число: как one
    const to = [TARGET, { x: 14, y: 167 }]; // число: клетки (research-browser.md: (21,203), (14,167))
    for (const [k, key] of ['F9', 'F10', 'F11', 'F12'].entries()) {
      if (k) await startTrace(page, [COMM]); // кадр приказа — первый manMove 760 в новой выборке
      await selectOne(page, COMM);
      const n = await logLen(page);
      await page.keyboard.press(key);
      await expect.poll(() => gridOf(page, COMM, PROV), key).toBe(k);
      expect((await sentSince(page, n) as Cmd[]).filter(c => c.type === 'formation').map(c => [c.man, c.formation]), key).toEqual([[COMM, k]]);
      const t = to[k % 2]!;
      const o = await orderTarget(page, COMM, t);
      expect(o.sent.map(c => [c.type, c.men, c.x, c.y]), key).toEqual([['manMove', [COMM], t.x, t.y]]);
      expect(o.frame, `${key}: кадр приказа`).toBeGreaterThan(0);
      const rows = await waitStep(page, COMM, o.frame);
      const step = firstStep(rows, COMM, o.frame);
      console.log(`[c77] ${key}: строй ${k}, приказ ${o.frame}, шаг 760 ${step}`);
      expect(step, `${key}: шагнул`).toBeGreaterThan(0);
      expect(step - o.frame, `${key}: кадров до шага`).toBeLessThanOrEqual(STEP_ANY);
      noStall(rows, COMM, o.frame, step);
      await untilFrame(page, step + 60); // число: кадров — отряд трогается (эталон one: сразу в Follow)
      const mm = membersMoved(await trace(page), COMM, o.frame, step + 60); // число: то же
      console.log(`[c77] ${key}: подчинённых сдвинулось ${mm.moved} из ${mm.n}`);
      expect(mm.moved, `${key}: подчинённых сдвинулось из ${mm.n}`).toBeGreaterThan(0);
      await page.waitForFunction(([i, t]) => { const rs = (window as never as { __c77: Row[] }).__c77, r = rs[rs.length - 1]!.men[i]; // дойти (или 300 кадров)
        return !!r && Math.abs(r[0] - t.x) <= 2 && Math.abs(r[1] - t.y) <= 4; }, [COMM, t] as const, { timeout: 60_000, polling: 200 }).catch(() => undefined); // число: клетки; мс
    }
    await page.screenshot({ path: test.info().outputPath('forms.png') });
    expect(errors).toEqual([]);
  });
});

test.describe('замечание 47, заход 2: собранные состояния (веб-режим, без сохранений человека)', () => {
  test.setTimeout(600_000);

  test('повышенный командир (сеток строя нет): F10 → строй 1 с первого нажатия; приказ — идёт', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.setViewportSize(WEB);
    await page.goto('/play.html?mute&web');
    await ready(page, 'menu');
    await clickPic(page, 60, 261); // Prophecy
    await ready(page, 'intro', 30_000);
    await clickPic(page, 464, 537); // Ok → провинция 25
    await ready(page, 'game', 90_000);
    await entered(page, HOME);
    if (!(await page.evaluate(() => (window as never as { theo: { shell: { prov: { panel: boolean } } } }).theo.shell.prov.panel))) await page.keyboard.press('Space');
    await expect.poll(() => page.evaluate(() => { const c = (window as never as { theo: { shell: { prov: { panel: boolean; slide?: number } } } }).theo.shell.prov; return c.panel && !c.slide; })).toBe(true);
    const W = await canvasW(page);
    const a = await page.evaluate(([home, w]) => { // лучник-одиночка в середине окна карты (как promote-46-game)
      const t = (window as never as Theo).theo, v = t.shell.prov.view, l = t.game.state.save.game.realm.provinces.items[home].men[0];
      return l.singles.filter(m => m.caste === 6 && (m as never as { building: number }).building === 0 && (m.cur[0] ?? 0) > 0) // число: каста лучника
        .map(m => ({ index: m.index, sx: m.x * 32 - (m.y & 1 ? 16 : 0) + 16 - v.x, sy: m.y * 10 + 30 - v.y - 10 })) // число: клетка 32×20; рамка выше центра
        .find(p => p.sx > 150 && p.sx < w - 250 && p.sy > 150 && p.sy < 450) ?? null; // число: подальше от краёв и панели
    }, [HOME, W] as const);
    expect(a, 'лучник в окне карты').not.toBeNull();
    await clickPage(page, await framePt(page, a!.sx, a!.sy));
    await expect.poll(() => page.evaluate(() => (window as never as Theo).theo.shell.prov.selectedMen)).toEqual([a!.index]);
    const PROMOTE = { x: 0x280 + 0x17 + 8, y: 0x1e + 0x89 + 0x85 + 6 + 8 }; // число: кнопка «повысить» (как promote-46-game)
    await clickPage(page, await framePt(page, PROMOTE.x + (W - 800), PROMOTE.y)); // число: боковая панель у правого края
    const promoted = () => page.evaluate(([h, i]) => { const l = (window as never as Theo).theo.game.state.save.game.realm.provinces.items[h].men[0];
      const m = [...l.groups.map(g => g.leader), ...l.singles].find(x => x.index === i && (x.cur[0] ?? 0) > 0);
      return m ? { caste: m.caste, grids: (m as never as { grids: unknown }).grids ?? null } : null; }, [HOME, a!.index] as const);
    await expect.poll(async () => (await promoted())?.caste, { timeout: 30_000 }).toBe(10); // число: Comm1
    expect((await promoted())!.grids, 'сеток строя ещё нет').toBeNull();
    const n = await logLen(page);
    await page.keyboard.press('F10');
    await expect.poll(() => gridOf(page, a!.index, HOME), 'F10 — строй 1 (до правки этапа 77 — 0)').toBe(1);
    expect((await sentSince(page, n) as Cmd[]).filter(c => c.type === 'formation').map(c => [c.man, c.formation])).toEqual([[a!.index, 1]]);
    await startTrace(page, [a!.index], HOME);
    const to = await walkTarget(page, a!.index, HOME);
    await showCell(page, async () => to);
    const o = await orderTarget(page, a!.index, to);
    expect(o.sent.map(x => [x.type, x.men])).toEqual([['manMove', [a!.index]]]);
    const rows = await waitStep(page, a!.index, o.frame);
    const step = firstStep(rows, a!.index, o.frame);
    console.log(`[c77] повышенный ${a!.index}: F10 → строй 1, приказ ${o.frame}, шаг ${step}`);
    expect(step).toBeGreaterThan(0);
    expect(step - o.frame).toBeLessThanOrEqual(STEP_ANY);
    noStall(rows, a!.index, o.frame, step);
    await page.screenshot({ path: test.info().outputPath('promoted-f10.png') });
    expect(errors).toEqual([]);
  });

  test('по врагу при тревоге (built/c77-alarm): 1612 у точки входа → камера к врагу → правый щелчок по врагу → manAttack, шаг ≤ 240 кадров', async ({ page }) => {
    const errors: string[] = [];
    await enterBuilt(page, errors, 'c77-alarm');
    await startTrace(page, [C77], HOME);
    await untilFrames(page, 3); // число: кадра
    expect(await page.evaluate(h => !!((window as never as Theo).theo.game.state.save.game.realm.provinces.items[h] as never as { combat?: { battle?: { hostiles: boolean } } }).combat?.battle?.hostiles, HOME),
      'тревога (hostilesPresent)').toBe(true);
    expect((await foesOn(page, HOME)).length, 'враги в 25').toBeGreaterThan(0);
    await showCell(page, () => manCell(page, C77, HOME));
    await selectOne(page, C77, HOME);
    let sent: Cmd[] = [], frame = -1, foe = -1;
    for (let k = 0; k < 4 && !sent.some(c => c.type === 'manAttack'); k++) { // число: попыток (враг идёт, щелчок может попасть мимо)
      const fs = (await foesOn(page, HOME)).sort((a, b) => Number(b.mode === GUARD) - Number(a.mode === GUARD));
      foe = fs[0]!.index;
      await showCell(page, () => manCell(page, foe, HOME));
      const n = await logLen(page), p = await cellPt(page, await manCell(page, foe, HOME));
      await clickPage(page, await framePt(page, p.x, p.y - 12), 'right'); // число: середина рамки над центром клетки
      await untilFrames(page, 2);
      sent = await sentSince(page, n) as Cmd[];
      frame = orderFrame(await trace(page), C77);
      console.log(`[c77] по врагу #${foe}: ${JSON.stringify(sent)}`);
      if (!sent.some(c => c.type === 'manAttack')) await selectOne(page, C77, HOME).catch(() => undefined);
    }
    const atk = sent.find(c => c.type === 'manAttack');
    expect(atk, 'правый щелчок по врагу — «атаковать»').toBeDefined();
    expect(atk!.men).toEqual([C77]);
    expect(frame, 'кадр приказа').toBeGreaterThan(0);
    const rows = await waitStep(page, C77, frame);
    const step = firstStep(rows, C77, frame);
    console.log(`[c77] по врагу: приказ ${frame}, шаг 1612 ${step}`);
    expect(step, '1612 шагнул').toBeGreaterThan(0);
    expect(step - frame).toBeLessThanOrEqual(STEP_ANY);
    expect(rows.filter(r => r.f > frame + 2 && r.f < step && r.men[C77]?.[3] === FAIL).map(r => r.f), 'rsState 4 до шага').toEqual([]); // число: кадры запроса
    await page.screenshot({ path: test.info().outputPath('attack.png') });
    expect(errors).toEqual([]);
  });

  test('по зданию (built/c77-entry): 1612 из точки входа → правый щелчок по постройке → manToBuilding, шаг ≤ 240 кадров', async ({ page }) => {
    const errors: string[] = [];
    await enterBuilt(page, errors, 'c77-entry');
    await startTrace(page, [C77], HOME);
    await untilFrames(page, 3); // число: кадра
    await showCell(page, () => manCell(page, C77, HOME));
    await selectOne(page, C77, HOME);
    const c = await manCell(page, C77, HOME);
    const b = await page.evaluate(([h, x, y]) => { // ближайшая постройка (не палатка/камень); клетка людей угла следа — (3X + (~Y & 1), 3Y)
      const p = (window as never as Theo).theo.game.state.save.game.realm.provinces.items[h] as never as { buildings: { index: number; x: number; y: number; w: number; h: number }[] };
      return p.buildings.filter(b => b.w > 1 && b.h > 1).map(b => ({ index: b.index, x: b.x * 3 + (~b.y & 1), y: b.y * 3 })) // число: клетка карты = 3 клетки людей
        .sort((a, q) => Math.hypot(a.x - x, (a.y - y) / 2) - Math.hypot(q.x - x, (q.y - y) / 2))[0]!; // число: y людей — шаг 2
    }, [HOME, c.x, c.y] as const);
    let sent: Cmd[] = [];
    for (const [dx, dy] of [[0, 3], [0, 0], [1, 6], [-1, 6], [2, 3], [0, 9]] as const) { // число: клетки людей внутри следа (ромб клеток карты)
      const at = { x: b.x + dx, y: b.y + dy };
      await showCell(page, async () => at);
      const n = await logLen(page), p = await cellPt(page, at);
      await clickPage(page, await framePt(page, p.x, p.y), 'right');
      await untilFrames(page, 2);
      sent = await sentSince(page, n) as Cmd[];
      console.log(`[c77] по зданию ${b.index} (${at.x},${at.y}): ${JSON.stringify(sent)}`);
      if (sent.some(x => x.type === 'manToBuilding')) break;
      await showCell(page, () => manCell(page, C77, HOME));
      await selectOne(page, C77, HOME);
      await startTrace(page, [C77], HOME); // кадр приказа — по последнему приказу
    }
    const go = sent.find(x => x.type === 'manToBuilding');
    expect(go, 'правый щелчок по постройке — «в здание»').toBeDefined();
    expect(go!.men).toEqual([C77]);
    const frame = orderFrame(await trace(page), C77);
    expect(frame).toBeGreaterThan(0);
    const rows = await waitStep(page, C77, frame);
    const step = firstStep(rows, C77, frame);
    console.log(`[c77] по зданию: приказ ${frame}, шаг 1612 ${step}`);
    expect(step, '1612 шагнул').toBeGreaterThan(0);
    expect(step - frame).toBeLessThanOrEqual(STEP_ANY);
    noStall(rows, C77, frame, step);
    await page.screenshot({ path: test.info().outputPath('building.png') });
    expect(errors).toEqual([]);
  });

  test('палатка (built/c77-tent, классика): отряд → правый по 25 → Tent → Pause — вошёл палаткой; вход в 25 → 1612 у палатки → «идти»: шаг ≤ 240 кадров', async ({ page }) => {
    const errors: string[] = [];
    await page.goto(`/?view=play&state=built/c77-tent&modules=${ALL}`);
    await expect(page.locator('#status')).toContainText('открыто: built/c77-tent', { timeout: 120_000 });
    const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
    const file = test.info().outputPath('c77-tent.tsg');
    await dl.saveAs(file);
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto('/play.html?mute&classic');
    await ready(page, 'menu');
    await page.locator('#open-tsg').setInputFiles(file);
    await expect(page.locator('#open-status')).toContainText('слот 1', { timeout: 20_000 });
    await clickPic(page, 43, 291); // Load
    await ready(page, 'load', 30_000);
    await clickPic(page, 400, 156); // слот 1
    await ready(page, 'realm', 60_000);
    await settled(page);
    const ownUnits = () => page.evaluate(() => (window as never as { theo: { game: { state: { save: { game: { realm: { realmUnits: { items: { fields: number[] }[] } } } } } } } }).theo
      .game.state.save.game.realm.realmUnits.items.filter(u => u.fields[4] === 0).length); // число: поле племени отряда
    expect(await ownUnits()).toBe(1);
    const u = await page.evaluate(() => (window as never as { theo: { game: { state: { save: { game: { realm: { realmUnits: { items: { fields: number[] }[] } } } } } } } }).theo
      .game.state.save.game.realm.realmUnits.items.find(u => u.fields[4] === 0)!.fields); // число: поле племени отряда
    await clickPic(page, u[10]!, u[11]! + MAP_TOP - 3); // число: точка отряда (как feedback-35b-game), чуть выше
    await expect.poll(() => page.evaluate(() => (window as never as { theo: { shell: { realmPanels?: { sel?: unknown[] } } } }).theo.shell.realmPanels?.sel?.length)).toBe(1);
    const town = await page.evaluate(p => { const r = (window as never as Theo).theo.game.state.save.game.realm; return r.crosses.items[r.provinces.items[p].town].fields; }, HOME);
    await clickPage(page, await framePt(page, town[0]!, town[1]! + MAP_TOP), 'right');
    await expect.poll(() => page.evaluate(() => (window as never as { theo: { shell: { realmPanels?: { unitCmd?: { enabled: { tent: boolean } } } } } }).theo.shell.realmPanels?.unitCmd?.enabled.tent)).toBe(true);
    await clickPage(page, await framePt(page, 285, 165)); // число: кнопка Tent окна команды отряду (feedback-35b-game TENT_BTN)
    await clickPage(page, await framePt(page, 277, 13)); // число: Pause — время пошло
    await expect.poll(ownUnits, { timeout: 30_000, intervals: [100] }).toBe(0);
    await clickPage(page, await framePt(page, 277, 13)); // число: Pause
    await clickPage(page, await framePt(page, town[0]!, town[1]! + MAP_TOP), 'right'); // вход в 25
    await ready(page, 'game', 120_000);
    await entered(page, HOME);
    const tent = await page.evaluate(h => { const b = ((window as never as Theo).theo.game.state.save.game.realm.provinces.items[h] as never as { buildings: { type: number; x: number; y: number; menInside: number }[] }).buildings.find(b => b.type === 52)!; // число: Tent
      return [b.x, b.y, b.menInside]; }, HOME);
    expect(tent.slice(0, 2), 'палатка у центра').not.toEqual([0, 0]);
    expect(tent[2], 'все вышли').toBe(0);
    await startTrace(page, [C77], HOME);
    await showCell(page, () => manCell(page, C77, HOME));
    await selectOne(page, C77, HOME);
    const to = await walkTarget(page, C77, HOME);
    await showCell(page, async () => to);
    const o = await orderTarget(page, C77, to);
    expect(o.sent.map(x => [x.type, x.men])).toEqual([['manMove', [C77]]]);
    const rows = await waitStep(page, C77, o.frame);
    const step = firstStep(rows, C77, o.frame);
    console.log(`[c77] палатка: палатка ${JSON.stringify(tent)}, приказ ${o.frame}, шаг 1612 ${step}`);
    expect(step, '1612 шагнул').toBeGreaterThan(0);
    expect(step - o.frame).toBeLessThanOrEqual(STEP_ANY);
    noStall(rows, C77, o.frame, step);
    await page.screenshot({ path: test.info().outputPath('tent.png') });
    expect(errors).toEqual([]);
  });
});
