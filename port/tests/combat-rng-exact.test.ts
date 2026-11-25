// Этап 26, критерии 1 и 3: бой против эталона кадр в кадр — ГСЧ RandomServer (count после каждого кадра), люди (клетка,
// направление, режим, статус, действие, HP, ST, опыт, племя, каста) и сервер шага 18 (цены DAT_0865aa84/88, очередь
// осмотра). Записи — stages/26-battle-exact/src/rng_oracle.py (rndshim этапа 17 + люди по кадрам):
// work/26-battle-exact/rng/<бой>/{start.tsg, rnd.jsonl, trace.jsonl} (манифест out/manifest-rng.sha256), срез ГСЧ
// по кадрам — out/records/rng-battles.json (в git). Бой идёт сам с Load: вход (ИИ ставит армию, боевой ИИ) → кадры.
// Ожидания — кадр первого расхождения не раньше записанного (храповик: кадр растёт с каждым исправлением; причины
// оставшихся расхождений — stages/26-battle-exact/out/notes-rng.md).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { repoRoot } from '../src/platform/node/gamedir.ts';
import { exactRun, hasRng, loadBattle, rngDirs } from './lib/rng-battles.ts';

/** Бой → провинция и кадры, до которых порт совпадает с эталоном (ГСЧ, люди, сервер шага 18), — прогон 2026-11-25. */
const EXPECT: Record<string, { prov: number; rng: number; men: number; srv: number }> = {
  c2: { prov: 32, rng: 1328, men: 1276, srv: 1243 }, // число: кадры (бой 1433 кадра, сдача врага)
  B1: { prov: 31, rng: 547, men: 525, srv: 525 }, // число: кадры (1066)
  B2: { prov: 31, rng: 958, men: 708, srv: 1070 }, // число: кадры (1071)
  B3: { prov: 31, rng: 629, men: 395, srv: 10 }, // число: кадры (630; ГСЧ — до конца записи)
};

const SLICE = join(repoRoot, 'stages/26-battle-exact/out/records/rng-battles.json');
const slice = existsSync(SLICE) ? JSON.parse(readFileSync(SLICE, 'utf8')) as Record<string, { prov: number; frames: [number, number][]; enter: [number, number, string, string][] }> : null;

describe.skipIf(!slice)('срез эталона (в git): ГСЧ входа по вызывающим — те же шаги, что делает порт', () => {
  it.each(Object.entries(slice ?? {}))('%s: панель 2, SpawnArmy, анимации, птицы, места выхода, [PlaceWorkers], Init, радар — по порядку', (_b, r) => {
    const fn = (s: string) => s;
    const order = r.enter.map(e => fn(e[2])).filter((x, i, a) => a.indexOf(x) === i);
    const at = (name: string) => order.indexOf(name);
    expect(at('cVOManInfo::cVOManInfo')).toBe(0);
    expect(at('FUN_0814d600')).toBeGreaterThan(at('cEmpireAI::ArmyToMen'));
    expect(at('FUN_081b0410')).toBeGreaterThan(at('FUN_0814d600'));
    expect(at('FUN_08124330')).toBeGreaterThan(at('FUN_081b0410'));
    expect(r.enter.at(-1)![2]).toBe('FUN_081d7770'); // контрольная сумма кадра 1 — последняя в кадре 0
  });
});

const recs = Object.entries(EXPECT).filter(([b]) => hasRng(rngDirs()[b]));
describe.skipIf(!recs.length)('бой против записи эталона кадр в кадр (вход с Load, без подстановок)', () => {
  it.each(recs)('%s', async (b, exp) => {
    const r = await exactRun(loadBattle(rngDirs()[b], exp.prov));
    console.log(`${b}: ГСЧ входа порт/эталон ${r.enterPort}/${r.enterOracle}; кадр в кадр (конец сверки ${r.last}) — ГСЧ до ${r.rng - 1}, люди до ${r.men - 1}, сервер до ${r.srv - 1}; ${r.why.join('; ')}`);
    expect(r.enterPort).toBe(r.enterOracle); // ГСЧ входа: панель, подготовка карты, радар — как у эталона
    expect(r.rng).toBeGreaterThan(exp.rng);
    expect(r.men).toBeGreaterThan(exp.men);
    expect(r.srv).toBeGreaterThan(exp.srv);
  }, 900_000);
});
