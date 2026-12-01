// Этап 41, кусок В: сцены эталона stages/41-verify-tails/src/v_oracle.py (формат этапа 27: work/41-verify-tails/v/spells/<сцена>/
// {start.tsg, rnd.jsonl, trace.jsonl, meta.json}, манифест out/manifest-part-v.sha256) — стенд этапа 27 (magic-exact.ts) плюс
// свои шаги: move (щелчок по жрецу и правый щелчок по клетке → manMove; клетка — из userCmd +0xa0/+0xa2) и poke (hp жреца := 0
// записью в память — после тела кадра, кадр из окна сверкой, как приказы).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { GameState } from '../../src/core/index.ts';
import { workDir } from './data.ts';
import { END, fitCasts, loadScene, magicRun, portMen, type MCast, type MRow, type MScene } from './magic-exact.ts';

export const v41Dir = (name: string): string => join(workDir(), '41-verify-tails/v/spells', name);
export const hasV41 = (name: string): boolean => ['start.tsg', 'rnd.jsonl', 'trace.jsonl', 'meta.json'].every(f => existsSync(join(v41Dir(name), f)));

/** Сцены куска В: номер заклинания сцены (0 — заклинания нет: проверяется только кадр в кадр) и кнопки приказов → номер. */
export const V41: Record<string, { no: number; buttons: Record<number, number>;
  /** Снимки трассы, снятые посреди кадра (догонка без сна): у всех ягуаров кадр анимации прыгает на 2 к следующему снимку —
   *  снимок с меткой f показывает состояние после кадра f − 1. Не сверяются. */
  skip?: number[] }> = {
  'v41-jag-follow': { no: 24, buttons: { 5: 24 } },
  'v41-jag-wild': { no: 24, buttons: { 5: 24 } },
  'v41-jag-far': { no: 24, buttons: { 5: 24 } },
  'v41-jag-dark': { no: 24, buttons: { 5: 24 }, skip: [1731] }, // 1731: кадр анимации 1 → 3 к 1732 у всех 9 ягуаров
  'v41-squad-sun4': { no: 4, buttons: { 3: 4 } },
  'v41-ai-priest': { no: 1, buttons: {} },
  'v41-neutral-sun5': { no: 5, buttons: { 4: 5 } },
  'v41-twice-nature2': { no: 20, buttons: { 1: 20 } },
  'v41-twice-moon2': { no: 8, buttons: { 1: 8 } },
  'v41-panel': { no: 0, buttons: {} },
};

interface Step { kind: string; f: number; man?: number; tries?: { accepted?: boolean; frameKey?: number[] }[]; frameBefore?: number }
const code = (u?: string) => (u ? parseInt(u.slice(0, 2), 16) : 0); // число: младший байт кода userCmd
const u16 = (u: string, o: number) => parseInt(u.slice(2 * o + 2, 2 * o + 4) + u.slice(2 * o, 2 * o + 2), 16); // число: u16 LE
const MOVE = 1; // число: userCmd 1 — идти (FUN_080a85d0)

/** Приказы «идти» жрецу: снимок, где у жреца userCmd 1 (ждёт) или цель-точка сменилась (исполнен) — окно, как castsOf. */
function movesOf(trace: MRow[], priest: number, steps: Step[]): MCast[] {
  const out: MCast[] = [], pr = String(priest);
  for (const s of steps.filter(x => x.kind === 'move')) {
    const tr = s.tries?.filter(t => t.accepted).at(-1);
    if (!tr) continue;
    const key = tr.frameKey?.[0] ?? s.f;
    let i = -1, pending = false;
    for (let k = 1; k < trace.length; k++) {
      if (trace[k].f <= key) continue;
      const a = trace[k - 1].men[pr] as MRow['men'][string] & { destX?: number; destY?: number }, b = trace[k].men[pr] as typeof a;
      if (!a || !b) continue;
      if (code(b.userCmd) === MOVE && b.userCmd !== a.userCmd) { i = k; pending = true; break; }
      if (b.destX !== a.destX || b.destY !== a.destY) { i = k; break; }
    }
    if (i < 0) throw new Error(`не найден кадр приказа «идти» (шаг @${s.f})`);
    const u = trace[i].men[pr].userCmd;
    const hi = trace[i].f - (pending ? 0 : 1), lo = Math.min(hi, trace[i - 1].f);
    out.push({ kind: 'cast', frame: hi, lo, hi, cmd: { type: 'manMove', tribe: 0, province: 25, men: [priest], x: u16(u, 8), y: u16(u, 10), flag: true } });
  }
  return out;
}

/** hp жреца := 0: окно — кадры между последним снимком с hp > 0 и первым с hp ≤ 0. */
function pokesOf(trace: MRow[], priest: number, steps: Step[]): { lo: number; hi: number }[] {
  const out: { lo: number; hi: number }[] = [], pr = String(priest);
  for (const s of steps.filter(x => x.kind === 'poke')) {
    const k = trace.findIndex((r, j) => j > 0 && r.f >= (s.frameBefore ?? s.f) && r.men[pr] && r.men[pr].hp <= 0);
    if (k < 0) throw new Error(`hp жреца не стал 0 (шаг @${s.f})`);
    out.push({ lo: trace[k - 1].f, hi: trace[k].f });
  }
  return out;
}

const killPriest = (priest: number) => (s: GameState) => { const m = portMen(s, 25).get(priest); if (m) m.cur[0] = 0; };

export interface V41Scene extends MScene { pokeWin: { lo: number; hi: number }[] }

export function loadV41(name: string): V41Scene {
  const dir = v41Dir(name);
  const sc = loadScene(name, V41[name].buttons, dir);
  const skip = new Set(V41[name].skip ?? []);
  sc.trace = sc.trace.filter(r => !skip.has(r.f));
  const meta = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8')) as { priest: number; steps: Step[] };
  sc.casts = [...sc.casts, ...movesOf(sc.trace, meta.priest, meta.steps)].sort((a, b) => a.lo - b.lo);
  const pokeWin = pokesOf(sc.trace, meta.priest, meta.steps);
  return { ...sc, pokes: pokeWin.map(w => ({ frame: w.hi, apply: killPriest(meta.priest) })), pokeWin };
}

/** Кадры ввода из окон сверкой: приказы и выделение (fitCasts этапа 27, «идти» — тем же списком), затем записи hp. */
export async function fitV41(sc: V41Scene): Promise<string[]> {
  const notes = await fitCasts(sc);
  for (const [k, w] of sc.pokeWin.entries()) {
    const pk = sc.pokes![k];
    let pick: [number, boolean] = [w.hi, true];
    out: for (let f = w.lo; f <= w.hi; f++) for (const early of [false, true]) {
      pk.frame = f; pk.early = early;
      const r = await magicRun({ ...sc, pokes: sc.pokes!.slice(0, k + 1) }, w.hi + 6); // число: 5 кадров после снимка
      if (r.rng === END && r.men === END && r.spells === END && r.srv === END) { pick = [f, early]; break out; }
    }
    [pk.frame, pk.early] = pick;
    notes.push(`hp := 0 ${k + 1}: окно ${w.lo}…${w.hi}, после тела ${pick[0]} ${pick[1] ? 'до' : 'после'} снимка`);
  }
  return notes;
}
