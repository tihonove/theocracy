// Кластеры людей игрока (cBattleAI, состояния 1–6) против эталона (этап 17, кусок В1): записи боя с ГСЧ-шимом
// (work/17-ai-tactics/battle/B1–B3: trace.jsonl — люди по кадрам; out/records/rnd-battle.json — вызовы ГСЧ по кадрам и
// местам, состояние автомата по кадрам). На каждом кадре порт берёт людей снимка, ведёт свои кластеры теми же состояниями и
// сравнивает число вызовов ГСЧ в cEnemyGroup::Add (FUN_0805d8d0) с записью (notes-battleai.md §4.1). Без work/ — пропуск.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RNG_A, RNG_C, type Man, type Province } from '../src/core/index.ts';
import { collectEnemies, commit, grow, newClusters, reseed, track, type BattleAi } from '../src/ai/tactics/index.ts';
import { repoRoot } from '../src/platform/node/gamedir.ts';
import { workDir } from './lib/data.ts';

type Run = [number, number, number, ...(string | null)[]];
const recPath = join(repoRoot, 'stages/17-ai-tactics/out/records/rnd-battle.json');
const REC = existsSync(recPath) ? JSON.parse(readFileSync(recPath, 'utf8')) as Record<string, { runs: Run[]; frames: number[][] }> : null;
const tracePath = (b: string) => join(workDir(), '17-ai-tactics/battle', b, 'trace.jsonl');
/** Кадров сравнения: вся запись B1–B3 (1067 / 1072 / 631). Прежнее расхождение B3 в кадре 536 (состояние 3) — порядок людей
 *  игрока в тесте (по номеру, а не по спискам провинции): с порядком ORDER сходится ✅ — scenarios.md. */
const LIMITS: Record<string, number> = { B1: 1100, B2: 1100, B3: 1100 }; // число: кадры
const PLAYER = 0; // число: игрок — племя 0

/** Прообраз состояния LCG: x = A·p + C (mod 2³²) → p (A нечётно). */
const INV_A = (() => { const M = 1n << 32n, a = BigInt(RNG_A); let x = 1n; for (let i = 0; i < 6; i++) x = (x * (2n - a * x)) % M; return ((x % M) + M) % M; })(); // число: 6 шагов Ньютона для 2³²
const pre = (v: number): number => Number(((((BigInt(v) - BigInt(RNG_C)) % (1n << 32n)) + (1n << 32n)) * INV_A) % (1n << 32n)); // число: модуль 2³²
interface TM { hp: number; x: number; y: number; building: number; doing: number; tribe: number }
/** Порядок списков игрока: B1–B3 — тот же вход в 31 из e0-attack-31, что enter-31 этапа 11 (province.json: отряды, одиночки). */
const ORDER: number[] = (() => {
  try {
    const l = (JSON.parse(readFileSync(join(workDir(), '11-ai/scenarios/enter-31-escape/province.json'), 'utf8')) as { lists: Record<string, { groups: number[][]; singles: number[] }> }[])[0].lists['0'];
    return [...l.groups.flat(), ...l.singles];
  } catch { return []; }
})();
function provinceOf(men: Record<string, TM>): Province {
  const list = { groups: [], singles: [] as Man[] };
  const ids = Object.keys(men).map(Number).sort((a, b) => (ORDER.indexOf(a) + 1 || 1e9) - (ORDER.indexOf(b) + 1 || 1e9)); // число: не в списке — в конец
  for (const [i, m] of ids.map(k => [k, men[String(k)]] as const)) if (m.tribe === PLAYER) list.singles.push({ index: +i, cur: [m.hp, 0, 0, 0], x: m.x < 0 ? 0xffff : m.x, y: m.y < 0 ? 0xffff : m.y, building: m.building, doing: m.doing, tribe: m.tribe } as unknown as Man); // число: 0xffff — без места
  return { men: [list], buildings: [] } as unknown as Province;
}

describe.each(['B1', 'B2', 'B3'].filter(b => REC?.[b] && existsSync(tracePath(b))))('%s: кластеры людей игрока по кадрам', b => {
  it(`вызовы ГСЧ cEnemyGroup::Add по кадрам 1…${LIMITS[b]} — как у эталона`, () => {
    const rec = REC![b];
    const addsAt = new Map<number, number>();
    for (const r of rec.runs) if ((r[3] as string).startsWith('FUN_0805d8d0')) addsAt.set(r[0], (addsAt.get(r[0]) ?? 0) + r[2]);
    const stateAfter = new Map(rec.frames.map(f => [f[0], f[3]])); // число: [кадр, count, x, состояние после кадра]
    const ai: BattleAi = { province: 0, aiTribe: 1, player: PLAYER, fresh: true, defender: true, entry: [0, 0], state: 1, nextGroupId: 1, forms: [], groups: [], enemies: [], old: [], clusters: [] };
    // ГСЧ — значения эталона в местах cEnemyGroup::Add по порядку (rnd.jsonl): от них зависит порядок членов и выбор seed
    const vals: number[] = [];
    const jl = join(workDir(), '17-ai-tactics/battle', b, 'rnd.jsonl');
    if (existsSync(jl)) for (const l of readFileSync(jl, 'utf8').split('\n')) if (l.includes('FUN_0805d8d0')) vals.push((JSON.parse(l) as { x: number }).x);
    let vi = 0;
    let just: number | null = null; // rngNext: чтение (для шага) → запись → чтение (значение)
    const rng = {
      count: 0,
      get x() { if (just !== null) { const v = just; just = null; return v; } return pre(vals[vi] ?? 1); },
      set x(v: number) { just = v; vi++; },
    };
    const got: number[][] = [], want: number[][] = [];
    let state = 1, prevF = 0;
    for (const line of readFileSync(tracePath(b), 'utf8').split('\n')) {
      if (!line) continue;
      const fr = JSON.parse(line) as { f: number; men: Record<string, TM> };
      if (fr.f === 0 || fr.f > LIMITS[b]) continue;
      const target = stateAfter.get(fr.f);
      if (target === undefined) continue;
      // кадры между снимками (снимок мог пропустить кадр): исполнить все состояния до «после кадра f» на людях снимка f
      const p = provinceOf(fr.men);
      const idx = new Map(p.men[0].singles.map(m => [m.index, m]));
      const man = (i: number) => idx.get(i) ?? null;
      const c0 = rng.count, ran: number[] = [];
      for (let guard = 0; state !== target && guard < 13; guard++) { // число: не больше цикла
        ran.push(state);
        if (state === 1) collectEnemies(ai, p);
        else if (state === 2) reseed(ai, man, rng); // число: состояние 2
        else if (state === 3) track(ai, man, p, rng); // число: состояние 3
        else if (state === 4) commit(ai); // число: состояние 4
        else if (state === 5) { for (const c of ai.clusters) if (c.id) grow(ai, c, man, p, rng); } // число: состояние 5
        else if (state === 6) newClusters(ai, man, p, rng); // число: состояние 6
        state = state % 13 + 1; // число: 13 состояний
      }
      let w = 0;
      for (const [f, n] of addsAt) if (f > prevF && f <= fr.f) w += n;
      prevF = fr.f;
      const n = rng.count - c0;
      if (n || w) { got.push([fr.f, n]); want.push([fr.f, w]); }
    }
    expect(got.length).toBeGreaterThan(0);
    expect(got).toEqual(want);
  });
});
