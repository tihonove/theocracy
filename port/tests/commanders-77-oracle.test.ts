// Этап 77, замечание 47: «командиры застряли при атаке». Сцены против записей эталона (stages/77-commanders-stuck/src/oracle77.py;
// дайджест — stages/77-commanders-stuck/out/oracle/<прогон>.json, выжимки для теста — tests/data/commanders-77.json: отряд
// командира 760 по кадрам, строка — когда сменились клетка, mode или status; tests/data/commanders-77-cells.json — клетки всех
// 176 людей игрока по кадрам и кадр исполнения приказа, пишет stages/77-commanders-stuck/src/digest77.py). Сохранение человека
// save07.tsg (work/human-saves, не в git): вход в 35 (атака), на кадре эталона приказ «идти» в (21, 203) — командиру 760 (one,
// early) или рамкой 23 людям (box: групповой приказ — каждому своя клетка, как ввод app/combat-orders.ts, FUN_081c0fb0).
// Сверка: клетки всех людей игрока — кадр в кадр до конца записи (с точностью до «снято посреди такта» — ниже); командир не
// уходит в охрану, шагает в тот же кадр, что эталон, и доходит. Разбор — stages/77-commanders-stuck/out/research.md.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadGame, menOf, PROVINCE_FRAME_US, stepInPlace, type GameState, type Man } from '../src/core/index.ts';
import { fightOf, liveOf, MODE, provLive } from '../src/combat/live.ts';
import { groupTargets } from '../src/app/combat-orders.ts';
import { workDir } from './lib/data.ts';
import { selap } from './lib/economy.ts';
import { playMods, playWorld } from './playthrough/lib/play.ts';

type Row = [number, number, number, number, number]; // кадр, x, y, mode, status
type Cell = [number, number, number]; // кадр, x, y
interface Run { orderFrame: number; lastFrame: number; target: [number, number]; sel: number[] | null; squad: Record<string, Row[]> }
interface Cells { orderExec: number; lastFrame: number; frames: number[]; target: [number, number]; sel: number[] | null; cells: Record<string, Cell[]> }
type RunName = 'one' | 'early' | 'box' | 'ord144'; // ord144 — как one, приказ исполнен на кадре 144 (не 139): таблица «кадр приказа → шаг»
const REC = JSON.parse(readFileSync(new URL('./data/commanders-77.json', import.meta.url), 'utf8')) as Record<RunName, Run>;
const CELLS = JSON.parse(readFileSync(new URL('./data/commanders-77-cells.json', import.meta.url), 'utf8')) as Record<RunName, Cells>;
const SAVE = join(workDir(), 'human-saves/save07.tsg');
const PROV = 35, COMM = 760; // число: провинция атаки и командир сохранения человека (research-oracle.md)

async function scene(name: RunName | Pick<Cells, 'orderExec' | 'sel' | 'target'>, until: number, onFrame?: (s: GameState) => void) {
  const run = typeof name === 'string' ? CELLS[name] : name;
  const s: GameState = loadGame(new Uint8Array(readFileSync(SAVE)));
  const world = await playWorld(s, [PROV]);
  const mods = playMods();
  const step = (commands: object[] = [], dt = PROVINCE_FRAME_US) => stepInPlace(s, { dtUs: dt, commands: commands as never }, mods, selap(), world);
  step([{ type: 'enterProvince', province: PROV }], 0);
  const frames = () => (s.screen as { frames: number }).frames;
  const own = menOf(s.save.game.realm.provinces.items[PROV].men[0]!);
  const c = own.find(m => m.index === COMM)!;
  const squad: Man[] = [c, ...s.save.game.realm.provinces.items[PROV].men[0]!.groups.find(g => g.leader === c)!.members];
  const trace: { f: number; at: Map<number, [number, number, number, number]> }[] = [];
  const cells = new Map<number, Map<number, string>>();
  while (frames() < until) {
    if (frames() === run.orderExec - 1) { // приказ исполняется в кадре orderExec (MoveTo у 760: +0x17f = 20)
      const sel = run.sel ?? [COMM];
      const ms = sel.map(i => own.find(m => m.index === i)!);
      const t = ms.length > 1 ? groupTargets(ms, { x: run.target[0], y: run.target[1] }) : new Map([[COMM, { x: run.target[0], y: run.target[1] }]]);
      step([{ type: 'manSelect', tribe: 0, province: PROV, men: sel },
        ...ms.map(m => ({ type: 'manMove', tribe: 0, province: PROV, men: [m.index], x: t.get(m.index)!.x, y: t.get(m.index)!.y }))], 0);
    }
    step();
    trace.push({ f: frames(), at: new Map(squad.map(m => [m.index, [m.x, m.y, liveOf(m).rt.mode, liveOf(m).rt.status]])) });
    cells.set(frames(), new Map(own.map(m => [m.index, `${m.x},${m.y}`])));
    onFrame?.(s);
  }
  return { c, squad, trace, cells };
}
const rowAt = <T extends number[]>(rows: T[], f: number): T | null => { let r: T | null = null; for (const x of rows) { if (x[0] <= f) r = x; else break; } return r; };
/** Клетки всех людей игрока против эталона по кадрам. Фоновый поток эталона снимает кадр посреди такта: у части людей в строке
 *  кадра f — клетка кадра f ± 1 (research.md, «Снято посреди такта»). Поэтому «совпало» — клетка порта в f, иначе в f − 1 или
 *  f + 1 («сдвиг»); «разошлось» — ни там, ни там. */
function compareCells(run: Cells, cells: Map<number, Map<number, string>>, last = Infinity) {
  let same = 0, shifted = 0;
  const bad: string[] = [], shiftFrames = new Set<number>();
  for (const [i, rows] of Object.entries(run.cells)) {
    for (const f of run.frames.filter(f => f <= last)) { // только снятые кадры: поток пропускает кадры (между строками бывает 2–3 кадра)
      if (f < rows[0][0]) continue;
      const o = rowAt(rows, f)!, want = `${o[1]},${o[2]}`;
      if (cells.get(f)?.get(Number(i)) === want) { same++; continue; }
      if (cells.get(f - 1)?.get(Number(i)) === want || cells.get(f + 1)?.get(Number(i)) === want) { shifted++; shiftFrames.add(f); continue; }
      bad.push(`#${i}@${f}: порт ${cells.get(f)?.get(Number(i))}, эталон ${want}`);
    }
  }
  return { same, shifted, shiftFrames: shiftFrames.size, bad };
}
const firstStep = (rows: { f: number; x: number; y: number }[]) => rows.find(r => r.x !== rows[0].x || r.y !== rows[0].y)?.f ?? Infinity;
const ORACLE_STEP: Record<RunName, number> = { one: 145, early: 192, box: 186, ord144: 148 }; // число: первый шаг 760 у эталона (дайджест squad)
/** До какого кадра клетки сверяются кадр в кадр (нет — до конца записи). ord144 сверялся до 323: с кадра 324 расходились 17 людей —
 *  у порта на кадре 310 очередь путей не обслужилась (осмотр шага 18 cProvince::Do съел квоту 40000: охрана в лесу от входа
 *  смотрела радиусом 24, а не 9 — +0xe8 «в лесу» ставил только шаг, не cProvince::Appear 0x81d1a80). Починено (этап 77,
 *  combat/enter.ts appearForest; запись эталона at137-1: цены шага 18 по кадрам = порту) — до конца записи. */
const CELLS_UNTIL: Partial<Record<RunName, number>> = {};

describe.skipIf(!existsSync(SAVE))('замечание 47: командир с отрядом при атаке — против эталона (save07 → 35)', () => {
  for (const name of ['one', 'early', 'box', 'ord144'] as const) {
    it(`${name}: клетки всех 176 людей игрока — кадр в кадр до конца записи; первый шаг 760 — в кадр эталона`, async () => {
      const run = CELLS[name];
      const { trace, cells } = await scene(name, run.lastFrame + 1);
      const r = compareCells(run, cells, CELLS_UNTIL[name]);
      expect(r.bad.slice(0, 10)).toEqual([]);
      // «сдвиг» — редкие кадры, снятые посреди такта: доля клеток < 0,2 %, кадров ≤ 20 (число: one 13, early и box — research.md)
      expect(r.shifted / (r.same + r.shifted)).toBeLessThan(0.002);
      expect(r.shiftFrames).toBeLessThanOrEqual(20);
      const p760 = trace.map(t => ({ f: t.f, x: t.at.get(COMM)![0], y: t.at.get(COMM)![1] }));
      expect(firstStep(p760)).toBe(ORACLE_STEP[name]);
      const oStep = firstStep(REC[name].squad[String(COMM)].map(o => ({ f: o[0], x: o[1], y: o[2] })));
      expect(oStep).toBe(ORACLE_STEP[name]);
    }, 120_000);
  }

  // Шаг 18 cProvince::Do: кто первым (осмотр/пути) и квота 40000 — по ценам прошлого кадра; цена осмотра охраны — от радиуса
  // (3·обзор, в лесу обзор ·40 %). Охрана, стоящая в лесу от входа, у порта смотрела радиусом 24 вместо 9: +0xe8 «в лесу» ставил
  // только шаг, не cProvince::Appear 0x81d1a80 (cProvince.c 23994) — сумма осмотра на кадре 310 ord144 перевалила за 40000, очередь
  // путей пропустила кадр, и с 324 разошлись 17 людей. Запись at137-1 (oracle77.py, поля rsp/lsp — DAT_0865aa84/88, очередь и
  // запросы осмотра): цены по кадрам = порту (combat/enter.ts appearForest).
  it('at137-1: цены шага 18 (осмотр DAT_0865aa88, пути DAT_0865aa84) по кадрам = эталону; охрана в лесу смотрит радиусом 9', async () => {
    const R = JSON.parse(readFileSync(new URL('./data/commanders-77-step18.json', import.meta.url), 'utf8')) as
      { orderExec: number; target: [number, number]; lastFrame: number; steps: [number, number, number][]; radius48: Record<string, number> };
    const port = new Map<number, [number, number]>();
    const radius: Record<string, number> = {};
    await scene({ orderExec: R.orderExec, sel: null, target: R.target }, R.lastFrame, st => {
      const p = st.save.game.realm.provinces.items[PROV], f = (st.screen as { frames: number }).frames, pc = provLive(p);
      port.set(f, [pc.lookSpent ?? 0, pc.routeSpent ?? 0]);
      if (f === 48) for (const m of menOf(p.men[0]!)) if (String(m.index) in R.radius48) radius[String(m.index)] = fightOf(m).look.radius; // число: кадр записи радиусов
    });
    expect(radius).toEqual(R.radius48);
    const bad: string[] = [];
    let midTick = 0;
    for (const [f, look, route] of R.steps) {
      const v = port.get(f);
      if (!v || (v[0] === look && v[1] === route)) continue;
      const prev = port.get(f - 1); // снято посреди такта (до шага 18): у эталона — цены прошлого кадра
      if (prev && prev[0] === look && prev[1] === route) { midTick++; continue; }
      bad.push(`${f}: порт ${v}, эталон ${look},${route}`);
    }
    expect(bad).toEqual([]);
    expect(midTick).toBeLessThanOrEqual(2); // число: кадры 10 и 157 записи
  }, 120_000);

  it('one: 760 до шага — mode/status кадр в кадр; без охраны доходит до цели', async () => {
    const run = REC.one;
    const { c, trace } = await scene('one', 1000); // число: кадров — порт доходит раньше 1000
    const st5 = [...trace.find(t => t.f === 5)!.at.values()].filter(p => p[2] === MODE.rest && p[3] === 0xd).length;
    const o5 = Object.values(run.squad).filter(r => { const o = rowAt(r, 5); return o && o[3] === MODE.rest && o[4] === 0xd; }).length;
    expect(st5).toBe(o5); // число: 0xd — Rest «на месте»; у эталона 1 (сам не в строю)
    const o760 = run.squad[String(COMM)];
    for (const t of trace.filter(t => t.f >= o760[0][0] && t.f <= 144)) { // число: кадр перед шагом эталона (145)
      const p = t.at.get(COMM)!, o = rowAt(o760, t.f)!;
      expect([t.f, ...p]).toEqual([t.f, o[1], o[2], o[3], o[4]]);
    }
    const arrive = trace.find(t => t.f > run.orderFrame && t.at.get(COMM)![0] === run.target[0] && t.at.get(COMM)![1] === run.target[1])?.f ?? Infinity;
    expect(arrive).toBeLessThan(1000);
    expect(trace.filter(t => t.f >= run.orderFrame && t.f < arrive && t.at.get(COMM)![2] === MODE.guard).map(t => t.f)).toEqual([]);
    expect([c.x, c.y]).toEqual(run.target);
  }, 120_000);

  it('early: приказ раньше (кадр 78) — без охраны, доходит', async () => {
    const run = REC.early;
    const { trace } = await scene('early', 1000);
    const arrive = trace.find(t => t.f > run.orderFrame && t.at.get(COMM)![0] === run.target[0] && t.at.get(COMM)![1] === run.target[1])?.f ?? Infinity;
    expect(arrive).toBeLessThan(1000);
    expect(trace.filter(t => t.f >= run.orderFrame && t.f < arrive && t.at.get(COMM)![2] === MODE.guard).map(t => t.f)).toEqual([]);
  }, 120_000);

  it('box: рамкой 23 людям — 760 идёт без охраны к своей клетке группового приказа', async () => {
    const run = REC.box;
    const { trace } = await scene('box', 900);
    const goal = [21, 199]; // число: клетка 760 в групповом приказе — у эталона и порта (research-oracle.md, «рамкой»)
    const near = trace.find(t => t.f > run.orderFrame && Math.abs(t.at.get(COMM)![0] - goal[0]) <= 2 && Math.abs(t.at.get(COMM)![1] - goal[1]) <= 4)?.f ?? Infinity;
    expect(near).toBeLessThan(900); // число: клетки — толпа из 23 у цели, сама клетка может быть занята
    expect(trace.filter(t => t.f >= run.orderFrame && t.f < near && t.at.get(COMM)![2] === MODE.guard).map(t => t.f)).toEqual([]);
  }, 120_000);
});
