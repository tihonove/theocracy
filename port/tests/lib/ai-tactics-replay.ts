// Повтор cBattleAI::Process по записи эталона с ГСЧ-шимом (этап 17): вызовы ГСЧ (rnd.jsonl), ГСЧ, отдающий значения эталона,
// и проход по снимкам trace.jsonl — люди порта получают поля снимка (клетка, HP, опыт, действие, здание), автомат порта
// исполняет те же состояния (по кадрам записи) со значениями ГСЧ эталона в местах Process. Общий для ai-tactics-process-oracle
// (B1–B3, ИИ защищается) и ai-tactics-attack-oracle (K1, ИИ нападает).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { RNG_A, RNG_C, type GameState, type RngState, type SimContext } from '../../src/core/index.ts';
import { battleProcess, byIndex } from '../../src/ai/tactics/index.ts';
import { flat } from './realm-oracle.ts';

export interface Call { seq: number; count: number; x: number; pf: number; at: string[] }
export const fn = (a: string) => a.replace(/\+0x[0-9a-f]+$/, '');
/** Вызовы RandomServer по порядку (`upTo` — только кадры провинции ≤ upTo). */
export function calls(dir: string, upTo = Infinity): Call[] {
  const out: Call[] = [];
  for (const l of readFileSync(join(dir, 'rnd.jsonl'), 'utf8').split('\n')) {
    if (!l.includes('"obj":"S"')) continue;
    const c = JSON.parse(l) as Call;
    if (c.pf > upTo) break;
    out.push(c);
  }
  return out;
}
/** Состояние ГСЧ перед первым вызовом кадра 0, у которого в цепочке есть `name`. */
export function before(cs: Call[], name: string | string[]): RngState | null {
  const names = typeof name === 'string' ? [name] : name;
  const i = cs.findIndex(c => c.pf === 0 && c.at.some(a => names.includes(fn(a))));
  if (i < 0) return null;
  return i > 0 ? { count: cs[i - 1].count, x: cs[i - 1].x >>> 0 } : { count: 0, x: 0x2a }; // число: зерно RandomServer
}
const INV_A = (() => { const M = 1n << 32n, a = BigInt(RNG_A); let x = 1n; for (let i = 0; i < 6; i++) x = (x * (2n - a * x)) % M; return ((x % M) + M) % M; })(); // число: 6 шагов Ньютона, 2³²
const pre = (v: number): number => Number(((((BigInt(v) - BigInt(RNG_C)) % (1n << 32n)) + (1n << 32n)) * INV_A) % (1n << 32n)); // число: 2³²
/** ГСЧ, отдающий значения эталона по очереди. */
export function replay(vals: number[]): RngState & { used: () => number } {
  let i = 0, just: number | null = null;
  return {
    count: 0,
    get x() { if (just !== null) { const v = just; just = null; return v; } return pre(vals[i] ?? 1); },
    set x(v: number) { just = v; i++; },
    used: () => i,
  };
}

/** Места Process: сам автомат и (глубже 6 звеньев цепочки) Refresh/PromoteMan — повышение в бою. */
export const PROC = ['FUN_08060960', 'FUN_08056ef0', 'FUN_081bf050'];
const SEEN = 0x50000; // число: биты tribeMask 16 «жив», 18 «виден»
const NO_POS = 0xffff; // число: без места (в записи −1)
const STATES = 13; // число: последнее состояние цикла
interface TM { hp: number; xp: number; x: number; y: number; building: number; doing: number; tribe: number; caste: number }

/** got/exp — [кадр снимка, вызовов] по снимкам; cycles — [кадр, порт, эталон] нарастающим итогом на чистых границах цикла
 *  (снимок с состоянием 1 сразу за снимком предыдущего кадра с состоянием 13): у записи K1 снимок иногда «рвётся» (состояние
 *  читается не в том кадре, что ГСЧ) — тогда сравнение по циклам. */
export interface ReplayResult { window: number; stop: string; got: number[][]; exp: number[][]; cycles: number[][]; frames: number[] }
/** Process по снимкам записи: число вызовов ГСЧ из Process между снимками — порт и эталон, пока состав живых людей ИИ тот же. */
export function replayProcess(s: GameState, province: number, ctx: SimContext, cs: Call[], dir: string, aiTribe: number): ReplayResult {
  const p = s.save.game.realm.provinces.items[province];
  const proc = cs.filter(c => c.pf > 0 && c.at.some(a => PROC.includes(fn(a))));
  const want = new Map<number, number>();
  for (const c of proc) want.set(c.pf, (want.get(c.pf) ?? 0) + 1);
  const rng = replay(proc.map(c => c.x));
  const pctx: SimContext = { ...ctx, rng };
  const aiAlive0 = new Set(flat(p.men[aiTribe]).filter(m => m.cur[0] > 0).map(m => m.index));
  let lastF = -1;
  let window = 0, prevF = 0, stop = 'конец записи', prevState = -1, sumGot = 0, sumExp = 0;
  const got: number[][] = [], exp: number[][] = [], cycles: number[][] = [], frames: number[] = [];
  for (const l of readFileSync(join(dir, 'trace.jsonl'), 'utf8').split('\n')) {
    if (!l) continue;
    const fr = JSON.parse(l) as { f: number; ai: [number, number, number] | null; men: Record<string, TM>; blds?: Record<string, [number, ...unknown[]]> };
    if (fr.f === 0) { lastF = 0; continue; }
    const idx = byIndex(p);
    // стоп: у эталона живой человек ИИ, которого у порта нет (новый номер) — дальше составы расходятся
    const aiNow = Object.entries(fr.men).filter(([, m]) => m.tribe === aiTribe && m.hp > 0).map(([i]) => +i);
    if (aiNow.some(i => !idx.get(i) || !aiAlive0.has(i))) { stop = `кадр ${fr.f}: новый человек ИИ`; break; }
    for (const [i, m] of Object.entries(fr.men)) {
      const x = idx.get(+i);
      if (!x) continue;
      if (x.caste !== m.caste) continue; // прежний объект повышенного (номера обменены) — не трогать
      x.x = m.x < 0 ? NO_POS : m.x; x.y = m.y < 0 ? NO_POS : m.y; x.cur[0] = m.hp; x.xp = m.xp; x.doing = m.doing; x.building = m.building;
      // биты tribeMask «жив» и «виден» (осмотр жрецов): кадров боя тест не крутит — живой из записи считается видимым ❓
      x.unk1a0 = m.hp > 0 ? x.unk1a0 | SEEN : x.unk1a0 & ~SEEN;
      if (x.combat?.ft) x.combat.ft.visible = m.hp > 0;
    }
    for (const [i, b] of Object.entries(fr.blds ?? {})) { const x = p.buildings.find(q => q.index === +i); if (x) x.tribe = b[0]; } // племя здания (захват)
    s.screen = { kind: 'province', province, accUs: 0, frames: fr.f }; // кадр провинции (таймеры жрецов)
    const target = fr.ai?.[1];
    if (!s.battleAi || target === undefined) break;
    const c0 = rng.used();
    for (let guard = 0; s.battleAi.state !== target && guard < 13; guard++) battleProcess(s, province, pctx); // число: не больше цикла
    const caste = Object.entries(fr.men).find(([i, m]) => m.tribe === aiTribe && m.hp > 0 && idx.get(+i)!.caste !== m.caste);
    if (caste) { stop = `кадр ${fr.f}: каста №${caste[0]} — эталон ${caste[1].caste}, порт ${idx.get(+caste[0])!.caste}`; break; }
    let w = 0;
    for (const [f, n] of want) if (f > prevF && f <= fr.f) w += n;
    prevF = fr.f;
    window = fr.f;
    const n = rng.used() - c0;
    if (n || w) { got.push([fr.f, n]); exp.push([fr.f, w]); }
    if (target === 1 && prevState === STATES && fr.f === lastF + 1) cycles.push([fr.f, sumGot, sumExp]); // итог до этого кадра
    sumGot += n; sumExp += w; prevState = target; lastF = fr.f; frames.push(fr.f);
  }
  return { window, stop, got, exp, cycles, frames };
}
