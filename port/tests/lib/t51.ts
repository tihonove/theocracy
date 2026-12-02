// Этап 51, кусок Т: сцены эталона stages/51-verify-tails-2/src/t_oracle.py (формат этапа 27: work/51-verify-tails-2/t/spells/
// <сцена>/{start.tsg, rnd.jsonl, trace.jsonl, meta.json}; манифест out/manifest-part-t.sha256) — стенд этапа 27 (magic-exact.ts)
// плюс свои поля трассы: постройки провинции по кадрам (+0x11 видимых клеток следа, +0x15 засвечена, +0x16 поставлена) и
// счётчики глаз клеток окна сцены; шаги move (выделить жреца, F2, правый щелчок по клетке → manMove) и hover (курсор на человека).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { countFog, FOG_BUILDING_VISION, fogCell, manToCell, menOf, stepInPlace, PROVINCE_FRAME_US, type GameState, type Man, type Province } from '../../src/core/index.ts';
import { FOOTPRINTS } from '../../src/economy/index.ts';
import { workDir } from './data.ts';
import { ctxOf } from './economy.ts';
import { applySpawn } from '../../src/lab/magic-exact.ts';
import { selapParams } from './economy-oracle.ts';
import { loadScene, type MCast, type MRow, type MScene } from './magic-exact.ts';
import { portEnter, portFrame, portFrameNo, type PortSim } from './rng-battles.ts';

export const t51Dir = (name: string): string => join(workDir(), '51-verify-tails-2/t/spells', name);
export const hasT51 = (name: string): boolean => ['start.tsg', 'rnd.jsonl', 'trace.jsonl', 'meta.json'].every(f => existsSync(join(t51Dir(name), f)));

/** Снимок кадра эталона с полями куска Т. */
export interface TRow extends MRow {
  /** Постройки текущей провинции: номер → [+0x11, +0x15, +0x16]. */
  blds?: Record<string, [number, number, number]>;
  /** Счётчики глаз клеток окна сцены (строки y0…y1, столбцы x0…x1 — meta win). */
  cells?: number[][];
}
interface Step { kind: string; f: number; man?: number; tries?: { accepted?: boolean; frameKey?: number[] }[]; [k: string]: unknown }
export interface TScene extends MScene { trace: TRow[]; steps: Step[]; win: [number, number, number, number] | null }

const code = (u?: string) => (u ? parseInt(u.slice(0, 2), 16) : 0); // число: младший байт кода userCmd
const u16 = (u: string, o: number) => parseInt(u.slice(2 * o + 2, 2 * o + 4) + u.slice(2 * o, 2 * o + 2), 16); // число: u16 LE
const MOVE = 1; // число: userCmd 1 — идти (FUN_080a85d0)

/** Приказы «идти» (как v41-magic.ts movesOf): снимок, где у человека userCmd 1 (ждёт) или сменилась цель-точка (исполнен). */
function movesOf(trace: MRow[], steps: Step[]): MCast[] {
  const out: MCast[] = [];
  for (const s of steps.filter(x => x.kind === 'move')) {
    const tr = s.tries?.filter(t => t.accepted).at(-1), pr = String(s.man);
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
    out.push({ kind: 'cast', frame: hi, lo, hi, cmd: { type: 'manMove', tribe: 0, province: 25, men: [Number(s.man)], x: u16(u, 8), y: u16(u, 10), flag: true } });
  }
  return out;
}

export function loadT51(name: string, buttons: Record<number, number> = {}): TScene {
  const dir = t51Dir(name);
  const sc = loadScene(name, buttons, dir) as TScene;
  const meta = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8')) as { steps: Step[] };
  sc.steps = meta.steps;
  sc.casts = [...sc.casts, ...movesOf(sc.trace, meta.steps)].sort((a, b) => a.lo - b.lo);
  sc.win = null;
  return sc;
}

/** Порт: вход и кадры с приказами сцены до кадра `last`; `each` — после снимка кадра f (до приказов между f и f + 1). */
export async function runT51(sc: TScene, each: (p: PortSim, f: number, r: TRow | undefined) => void, last = sc.trace.at(-1)!.f - 1): Promise<PortSim> {
  const p = await portEnter({ dir: sc.dir, prov: sc.prov, calls: sc.calls, trace: [], start: sc.start });
  const byF = new Map(sc.trace.map(r => [r.f, r]));
  for (;;) {
    const f = portFrameNo(p.s);
    if (f < 0 || f > last) break;
    each(p, f, byF.get(f));
    if (f === last) break;
    for (const sp of sc.spawns) if (sp.frame === f) applySpawn(p.s, sc.prov, sp, ctxOf(p.s, selapParams())); // консоль — после тела кадра
    const cmds = sc.casts.filter(c => c.frame === f).map(c => c.cmd);
    if (cmds.length) p.events.push(...stepInPlace(p.s, { dtUs: PROVINCE_FRAME_US, commands: cmds }, p.mods, selapParams(), p.world));
    else portFrame(p);
  }
  return p;
}

/** Туман с нуля (сумма кругов по местам — как вид до этапа 51) по состоянию порта: засветка построек. */
export function freshLit(p: PortSim, prov: number): Uint8Array {
  const s = p.s, pr = s.save.game.realm.provinces.items[prov], t = p.world.terrain(prov, s.edgeFramed ?? true)!;
  const grid = { w: t.w, h: t.h }, P = selapParams();
  const radius = (m: Man) => { let r = Math.min(m.visionBase, 20); const c = manToCell(m.x, m.y); // число: CAP_VISION (Man_UpdateVision)
    if (t.flags[fogCell(grid, c.x, c.y)] === 3) r = Math.max(1, Math.trunc((r * P.VRADIUS_PERCENT_IN_FOREST) / 100)); return r; }; // число: лес, проценты
  return countFog({ province: pr, grid, tribes: s.save.game.tribes, playerTribe: s.save.game.playerTribe, mask: b => FOOTPRINTS[b.type].mask,
    buildingVision: FOG_BUILDING_VISION, radius, eyes: pr.magic?.fog }).litBuilding;
}

export const provOf = (s: GameState, prov: number): Province => s.save.game.realm.provinces.items[prov];
export const manOf = (s: GameState, prov: number, i: number): Man | undefined => {
  for (const l of provOf(s, prov).men) for (const m of menOf(l)) if (m.index === i) return m;
  return undefined;
};

/** Кадр приказа «идти» внутри окна [lo, hi] (снимки эталона идут не каждый кадр): тот, при котором клетки жреца порта = эталону
 *  во всех снимках (меньше всего расхождений). Как fitCasts этапа 27. */
export async function fitMoves(sc: TScene): Promise<void> {
  for (const c of sc.casts.filter(x => x.cmd.type === 'manMove' && x.lo < x.hi)) {
    let best = c.hi, bestBad = Infinity;
    for (let f = c.hi; f >= c.lo; f--) {
      c.frame = f;
      let bad = 0;
      await runT51(sc, (p, _f, r) => {
        const pm = manOf(p.s, sc.prov, sc.priest), om = r?.men[String(sc.priest)];
        if (pm && om && (pm.x !== om.x || pm.y !== om.y)) bad++;
      });
      if (bad < bestBad) { best = f; bestBad = bad; }
      if (!bad) break;
    }
    c.frame = best;
  }
}
