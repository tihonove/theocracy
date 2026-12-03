// Этап 51, кусок Я (критерий 15): сцена эталона stages/51-verify-tails-2/src/ya_oracle.py (формат этапа 27:
// work/51-verify-tails-2/ya/spells/<сцена>/{start.tsg, rnd.jsonl, trace.jsonl, meta.json}; манифест out/manifest-part-ya.sha256) —
// стенд этапа 27 (magic-exact.ts) в провинции 26 (meta.prov) и шаг move (выделить хозяина ягуаров, F2, правый щелчок → manMove).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { workDir } from './data.ts';
import { loadScene, type MCast, type MRow, type MScene } from './magic-exact.ts';

export const ya51Dir = (name: string): string => join(workDir(), '51-verify-tails-2/ya/spells', name);
export const hasYa51 = (name: string): boolean => ['start.tsg', 'rnd.jsonl', 'trace.jsonl', 'meta.json'].every(f => existsSync(join(ya51Dir(name), f)));

/** Сцены куска Я. */
export const YA51 = ['ya-m2'] as const;

interface Step { kind: string; f: number; man?: number; tries?: { accepted?: boolean; frameKey?: number[] }[]; [k: string]: unknown }
export interface YaScene extends MScene { steps: Step[] }

const code = (u?: string) => (u ? parseInt(u.slice(0, 2), 16) : 0); // число: младший байт кода userCmd
const u16 = (u: string, o: number) => parseInt(u.slice(2 * o + 2, 2 * o + 4) + u.slice(2 * o, 2 * o + 2), 16); // число: u16 LE
const MOVE = 1; // число: userCmd 1 — идти (FUN_080a85d0)

/** Приказы «идти» (как t51.ts movesOf): снимок, где у человека userCmd 1 (ждёт) или сменилась цель-точка (исполнен). */
function movesOf(trace: MRow[], steps: Step[], prov: number): MCast[] {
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
    out.push({ kind: 'cast', frame: hi, lo, hi, cmd: { type: 'manMove', tribe: 0, province: prov, men: [Number(s.man)], x: u16(u, 8), y: u16(u, 10), flag: true } });
  }
  return out;
}

export function loadYa51(name: string): YaScene {
  const dir = ya51Dir(name);
  const sc = loadScene(name, {}, dir) as YaScene;
  const meta = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8')) as { steps: Step[] };
  sc.steps = meta.steps;
  // выделение стенда этапа 27 — команда провинции 25; здесь провинция сцены
  for (const c of sc.casts) if (c.cmd.type === 'manSelect') c.cmd = { ...c.cmd, province: sc.prov };
  sc.casts = [...sc.casts, ...movesOf(sc.trace, sc.steps, sc.prov)].sort((a, b) => a.lo - b.lo);
  return sc;
}

/** Ягуары в отряде хозяина ягуаров (каста 2 с leader ≠ 0) и хозяева (каста 29) по снимку эталона. */
export const JAGUAR = 2, MOJAGUAR = 29; // число: касты cMan_Jaguar, cMan_MoJaguar
