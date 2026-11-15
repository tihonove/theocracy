// Этап 17, кусок Б′: трасса ГСЧ эталона с адресами возврата (rndshim, stages/17-ai-tactics/out/notes-rnd-shim.md) —
// счёт вызовов RandomServer при входе игрока в провинцию ИИ и при выходе (Е1 этапа 10) по срезам
// stages/17-ai-tactics/out/records/rnd-e1.json и rnd-battle.json (в git; без эталона).
// Серия среза: [кадр провинции, count первого вызова, число вызовов, место вызова (функция+смещение), вызывающий, …].
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { repoRoot } from '../src/platform/node/gamedir.ts';

type Run = [number, number, number, ...(string | null)[]];
const rec = <T>(name: string): T | null => {
  const p = join(repoRoot, `stages/17-ai-tactics/out/records/${name}.json`);
  return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) as T : null;
};
const E1 = rec<Record<string, { enter: Run[]; exit: Run[]; meta: Record<string, { rng: [number, number] } | string[]> }>>('rnd-e1');
const BT = rec<Record<string, { army: number | null; runs: Run[]; first: { men: Record<string, number[]> } }>>('rnd-battle');

const fn = (s: string | null | undefined): string => (s ?? '').replace(/\+0x[0-9a-f]+$/, '');
/** Вызовов в кадре 0 (вход до первого кадра), у которых место вызова — `at0`, а цепочка содержит `via` (если задано). */
const count = (runs: Run[], at0: string, via?: string): number =>
  runs.filter(r => r[0] === 0 && fn(r[3] as string) === at0 && (!via || r.slice(4).some(a => fn(a as string) === via))).reduce((s, r) => s + r[2], 0);

describe.skipIf(!BT)('вход в провинцию ИИ: ГСЧ по вызывающим (записи battle/B1–B3, notes-battleai.md §3, §10)', () => {
  it.each(Object.entries(BT ?? {}))('%s: Init = 1 на человека ИИ + 1 на «прочего» + 2 на команду + 2 на повышение', (_b, r) => {
    // конструкторы людей в кадре 0 (2 Rnd каждый): армия — cMan_<класс бойца/шпиона>, класс cWorker — рабочие, рабы и жрецы
    const ctor = (re: RegExp) => r.runs.filter(x => x[0] === 0 && fn(x[3] as string) === 'cMan::ctorNew' && re.test(fn(x[4] as string))).reduce((s, x) => s + x[2], 0);
    const spawned = ctor(/^cMan_\w+::cMan_/), workers = ctor(/^cWorker::cWorker$/);
    const insert = count(r.runs, 'FUN_08054840'); // InsertRandom (CollectOwn)
    const sort = count(r.runs, 'FUN_08062ae0'); // SortPriests
    const place = count(r.runs, 'FUN_0805a9e0'); // Place: место + таймер
    const promote = count(r.runs, 'cMan::ctorNew', 'cFormationLeader::cFormationLeader'); // PromoteMan → конструктор Comm1
    const others = Object.values(r.first.men).filter(m => m[0] === 1 && [0, 21, 22, 23, 24, 31].includes(m[1])).length; // число: жрецы, шпион
    // ✅ каждый человек ИИ (из армии и рабочие PlaceWorkers) — 1 вставка; конструктор человека — 2 Rnd
    expect(insert).toBe((spawned + workers) / 2);
    expect(sort).toBe(others);
    expect(place % 2).toBe(0);
    expect(promote).toBe(place); // на команду: место 1 + таймер 1; командира нет → повышение 2
    console.log(`${_b}: армия ${r.army ?? 158}, людей ИИ ${insert}, «прочих» ${sort}, команд ${place / 2}, повышений ${promote / 2}; Init = ${insert + sort + place + promote}`);
  });
  it.each(Object.entries(BT ?? {}))('%s: подготовка карты 31 — анимации 19, птицы 159 (вид + фаза + 2 места, у видов 2 и 5 ещё 1), места выхода 970; радар 102704; панель 2', (b, r) => {
    const anims = count(r.runs, 'FUN_0814d600'), leave = count(r.runs, 'FUN_081b0410');
    const kind = count(r.runs, 'cProvince::vslot1'), place = count(r.runs, 'FUN_081762e0'), bird = count(r.runs, 'cBird::cBird');
    expect([anims, kind, place, leave]).toEqual([19, 159, 318, 970]); // число: notes-enter-rng.md (31: ⌊97·164/100⌋ = 159 птиц)
    expect(bird).toBeGreaterThanOrEqual(159); // число: фаза — у каждой птицы
    expect(bird).toBeLessThanOrEqual(2 * 159); // число: + 1 у вида 2 или 5 (зависит от значений ГСЧ)
    if (b === 'B3') expect(anims + kind + place + bird + leave).toBe(1682); // число: тот же ГСЧ, что enter-31 этапа 11 (армия 158)
    expect(count(r.runs, 'FUN_08124330')).toBe(102704); // число: радар cRealRadarVO (вид!) — 8 на клетку типа 2/3/6
    expect(count(r.runs, 'cVOManInfo::cVOManInfo')).toBe(2); // число: «2 до SpawnArmy» — две панели cVOManInfo (⌊3·Rnd⌋)
  });
});

describe.skipIf(!E1)('Е1 этапа 10: «+4» при выходе — предметы погибшего героя (cMitemObj)', () => {
  it.each(Object.entries(E1 ?? {}))('%s: 4 вызова cMan::ctorNew ← cMitemObj ← cProvince::vslot52 внутри Province_BattleTurn', (_h, r) => {
    const items = r.exit.filter(x => fn(x[4] as string) === 'cMitemObj::cMitemObj');
    expect(items.reduce((s, x) => s + x[2], 0)).toBe(4); // число: 2 предмета героя №768 × 2 Rnd конструктора (направление, сытость)
    expect(items.every(x => x.slice(3).some(a => fn(a as string) === 'cMan::ctorNew'))).toBe(true);
    // до и после — вызовы хода автобоя (Province_BattleTurn): предметы падают посреди хода, при гибели носителя
    const i = r.exit.indexOf(items[0]);
    expect([fn(r.exit[i - 1][3] as string), fn(r.exit[i + items.length][3] as string)]).toEqual(['Province_BattleTurn', 'Province_BattleTurn']);
  });
  it.each(Object.entries(E1 ?? {}))('%s: «2 до SpawnArmy» — две cVOManInfo (боковая панель провинции), затем ArmyToMen', (_h, r) => {
    expect(r.enter.slice(0, 2).map(x => fn(x[3] as string))).toEqual(['cVOManInfo::cVOManInfo', 'cVOManInfo::cVOManInfo']);
    expect(r.enter[0][1]).toBe(1); // число: первый вызов после Load (ГСЧ сброшен в 0x2a)
    expect(fn(r.enter[2][3] as string)).toBe('cEmpireAI::ArmyToMen');
  });
});
