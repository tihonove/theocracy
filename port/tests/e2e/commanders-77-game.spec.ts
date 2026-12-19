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
const manCell = (page: Page, i: number) => page.evaluate(([prov, i]) => {
  const l = (window as never as Theo).theo.game.state.save.game.realm.provinces.items[prov].men[0];
  const m = [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles].find(x => x.index === i)!;
  return { x: m.x, y: m.y };
}, [PROV, i] as const);

/** Выборка на каждый вызов rAF: по кадру провинции — клетка, mode, rsState людей `ids` и клетки подчинённых командиров. */
const startTrace = (page: Page, ids: readonly number[]) => page.evaluate(([prov, ids]) => {
  type Row = { f: number; men: Record<number, [number, number, number, number]>; members: Record<number, [number, number][]>; ord: number[] };
  const w = window as never as Theo & { __c77: Row[] }, out: Row[] = []; w.__c77 = out;
  let n = w.theo.log.length;
  const tick = () => {
    const t = w.theo, f = t.game.state.screen.frames;
    if (!out.length || out[out.length - 1]!.f !== f) {
      const l = t.game.state.save.game.realm.provinces.items[prov].men[0];
      const all = new Map([...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles].map(m => [m.index, m]));
      const ord = t.log.slice(n).flatMap(x => x.type === 'command' && x.command!.type === 'manMove' ? x.command!.men ?? [] : []); n = t.log.length;
      const row: Row = { f, men: {}, members: {}, ord };
      for (const i of ids) { const m = all.get(i); if (m) row.men[i] = [m.x, m.y, m.combat?.rt.mode ?? -1, m.combat?.mv.rsState ?? -1]; }
      for (const g of l.groups) if (ids.includes(g.leader.index)) row.members[g.leader.index] = g.members.map(m => [m.x, m.y]);
      out.push(row);
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}, [PROV, ids] as const);
type Row = { f: number; men: Record<number, [number, number, number, number]>; members: Record<number, [number, number][]>; ord: number[] };
const trace = (page: Page): Promise<Row[]> => page.evaluate(() => (window as never as { __c77: Row[] }).__c77);
/** Кадр приказа: первый кадр выборки, на котором в журнале появился manMove человеку `i` (−1 — нет). */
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
async function clickMan(page: Page, i: number): Promise<boolean> {
  const p = await cellPt(page, await manCell(page, i));
  await clickPage(page, await framePt(page, p.x, p.y - 12)); // число: середина рамки над центром клетки
  await untilFrames(page, 2);
  const sel = await page.evaluate(() => (window as never as Theo).theo.shell.prov.selectedMen);
  return sel.length === 1 && sel[0] === i;
}
async function selectOne(page: Page, i: number) { expect(await clickMan(page, i), `выделен ${i}`).toBe(true); }
/** Одиночка-лучник (каста 24, стоит в Guard), которого щелчок выделяет одного; в коме щелчок может попасть в соседа. */
async function selectSingle(page: Page): Promise<number> {
  const ids = await page.evaluate(prov => (window as never as Theo).theo.game.state.save.game.realm.provinces.items[prov].men[0].singles
    .filter(m => m.caste === 24 && m.combat?.rt.mode === 7 && (m.cur[0] ?? 0) > 0).map(m => m.index), PROV); // число: каста лучника, mode Guard
  for (const i of ids) if (await clickMan(page, i)) return i;
  throw new Error('одиночку не выделить');
}
/** Правый щелчок в клетку TARGET; возврат — кадр приказа человеку `i` (по выборке rAF) и ушедшие команды. */
async function orderTarget(page: Page, i: number) {
  const n = await logLen(page), p = await cellPt(page, TARGET);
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
