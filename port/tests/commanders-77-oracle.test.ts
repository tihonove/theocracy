// Этап 77, замечание 47: «командиры застряли при атаке». Сцены против записей эталона (stages/77-commanders-stuck/src/oracle77.py;
// дайджест — stages/77-commanders-stuck/out/oracle/<прогон>.json, выжимка для теста — tests/data/commanders-77.json: отряд
// командира 760 по кадрам, строка — когда сменились клетка, mode или status). Сохранение человека save07.tsg (work/human-saves,
// не в git): вход в 35 (атака), на кадре эталона приказ «идти» в (21, 203) — командиру 760 (one, early) или рамкой 23 людям (box).
// Сверка: после входа отряд стоит как у эталона (клетки совпадают кадр в кадр до разлада толпы); командир не уходит в охрану,
// шагает почти в тот же кадр, что эталон, и доходит. Расхождения — stages/77-commanders-stuck/out/research.md.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadGame, menOf, PROVINCE_FRAME_US, stepInPlace, type GameState, type Man } from '../src/core/index.ts';
import { liveOf, MODE } from '../src/combat/live.ts';
import { workDir } from './lib/data.ts';
import { selap } from './lib/economy.ts';
import { playMods, playWorld } from './playthrough/lib/play.ts';

type Row = [number, number, number, number, number]; // кадр, x, y, mode, status
interface Run { orderFrame: number; lastFrame: number; target: [number, number]; sel: number[] | null; squad: Record<string, Row[]> }
const REC = JSON.parse(readFileSync(new URL('./data/commanders-77.json', import.meta.url), 'utf8')) as Record<'one' | 'early' | 'box', Run>;
const SAVE = join(workDir(), 'human-saves/save07.tsg');
const PROV = 35, COMM = 760; // число: провинция атаки и командир сохранения человека (research-oracle.md)

async function scene(run: Run, until: number) {
  const s: GameState = loadGame(new Uint8Array(readFileSync(SAVE)));
  const world = await playWorld(s, [PROV]);
  const mods = playMods();
  const step = (commands: object[] = [], dt = PROVINCE_FRAME_US) => stepInPlace(s, { dtUs: dt, commands: commands as never }, mods, selap(), world);
  step([{ type: 'enterProvince', province: PROV }], 0);
  const frames = () => (s.screen as { frames: number }).frames;
  const men = menOf(s.save.game.realm.provinces.items[PROV].men[0]!);
  const c = men.find(m => m.index === COMM)!;
  const squad: Man[] = [c, ...s.save.game.realm.provinces.items[PROV].men[0]!.groups.find(g => g.leader === c)!.members];
  const trace: { f: number; at: Map<number, [number, number, number, number]> }[] = [];
  while (frames() < until) {
    if (frames() === run.orderFrame - 1) {
      const sel = run.sel ?? [COMM];
      step([{ type: 'manSelect', tribe: 0, province: PROV, men: sel }, { type: 'manMove', tribe: 0, province: PROV, men: sel, x: run.target[0], y: run.target[1] }], 0);
    }
    step();
    trace.push({ f: frames(), at: new Map(squad.map(m => [m.index, [m.x, m.y, liveOf(m).rt.mode, liveOf(m).rt.status]])) });
  }
  return { c, squad, trace };
}
const rowAt = (rows: Row[], f: number): Row | null => { let r: Row | null = null; for (const x of rows) { if (x[0] <= f) r = x; else break; } return r; };
/** Первый кадр, где клетка разошлась с эталоном у кого-то из отряда. */
function firstCellDiff(run: Run, trace: Awaited<ReturnType<typeof scene>>['trace']): number {
  for (const { f, at } of trace) for (const [i, p] of at) { const o = rowAt(run.squad[String(i)] ?? [], f); if (o && (o[1] !== p[0] || o[2] !== p[1])) return f; }
  return Infinity;
}
const firstStep = (rows: { f: number; x: number; y: number }[]) => rows.find(r => r.x !== rows[0].x || r.y !== rows[0].y)?.f ?? Infinity;

describe.skipIf(!existsSync(SAVE))('замечание 47: командир с отрядом при атаке — против эталона (save07 → 35)', () => {
  it('one: после входа отряд стоит как у эталона; приказ 760 — тот же кадр шага (±2), без охраны, доходит до цели', async () => {
    const run = REC.one;
    const { c, trace } = await scene(run, 1000); // число: кадров — порт доходит к ~900 (research.md)
    // вход: люди точки входа стоят (doing 0) — подчинённые сразу в Rest 0x10/0xf, как у эталона; клетки — кадр в кадр
    expect(firstCellDiff(run, trace)).toBeGreaterThanOrEqual(45); // число: до разлада толпы (кадр 48 — research.md)
    const st5 = [...trace.find(t => t.f === 5)!.at.values()].filter(p => p[2] === MODE.rest && p[3] === 0xd).length;
    const o5 = Object.values(run.squad).filter(r => { const o = rowAt(r, 5); return o && o[3] === MODE.rest && o[4] === 0xd; }).length;
    expect(st5).toBe(o5); // число: 0xd — Rest «на месте»; у эталона 1 (сам не в строю)
    // приказ: 760 до первого шага — mode/status кадр в кадр; шаг — не позже эталона на 2 кадра
    const o760 = run.squad[String(COMM)];
    for (const t of trace.filter(t => t.f >= o760[0][0] && t.f <= 144)) { // число: кадр перед шагом эталона (145)
      const p = t.at.get(COMM)!, o = rowAt(o760, t.f)!;
      expect([t.f, ...p]).toEqual([t.f, o[1], o[2], o[3], o[4]]);
    }
    const p760 = trace.map(t => ({ f: t.f, x: t.at.get(COMM)![0], y: t.at.get(COMM)![1] }));
    const oStep = firstStep(o760.map(r => ({ f: r[0], x: r[1], y: r[2] })));
    expect(firstStep(p760) - oStep).toBeLessThanOrEqual(2); // число: кадров
    // ни кадра в охране (Guard 7) между приказом и приходом; дошёл в клетку цели
    const arrive = trace.find(t => t.f > run.orderFrame && t.at.get(COMM)![0] === run.target[0] && t.at.get(COMM)![1] === run.target[1])?.f ?? Infinity;
    expect(arrive).toBeLessThan(1000);
    expect(trace.filter(t => t.f >= run.orderFrame && t.f < arrive && t.at.get(COMM)![2] === MODE.guard).map(t => t.f)).toEqual([]);
    expect([c.x, c.y]).toEqual(run.target);
  }, 120_000);

  it('early: приказ раньше (кадр 78) — без охраны, доходит', async () => {
    const run = REC.early;
    const { trace } = await scene(run, 1000);
    expect(firstCellDiff(run, trace)).toBeGreaterThanOrEqual(45); // число: как в one — до приказа одна и та же сцена
    const arrive = trace.find(t => t.f > run.orderFrame && t.at.get(COMM)![0] === run.target[0] && t.at.get(COMM)![1] === run.target[1])?.f ?? Infinity;
    expect(arrive).toBeLessThan(1000);
    expect(trace.filter(t => t.f >= run.orderFrame && t.f < arrive && t.at.get(COMM)![2] === MODE.guard).map(t => t.f)).toEqual([]);
  }, 120_000);

  it('box: рамкой 23 людям — 760 идёт без охраны и подходит к цели', async () => {
    const run = REC.box;
    const { trace } = await scene(run, 900);
    const near = trace.find(t => t.f > run.orderFrame && Math.abs(t.at.get(COMM)![0] - run.target[0]) <= 2 && Math.abs(t.at.get(COMM)![1] - run.target[1]) <= 4)?.f ?? Infinity;
    expect(near).toBeLessThan(900); // число: клетки — толпа из 23 у цели, сама клетка может быть занята
    expect(trace.filter(t => t.f >= run.orderFrame && t.f < near && t.at.get(COMM)![2] === MODE.guard).map(t => t.f)).toEqual([]);
  }, 120_000);
});
