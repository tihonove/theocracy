// Наместник: раздача работ Governor_Run 0x80ba970 и части cJobHandler — stages/4-balance/out/balance/governor-jobs.md
// (код: readable/_other/080b0000-080bffff.c 0x80b8830…0x80ba970). Числа — следствия кода (📖), в эталоне не сверены
// (что сверить — assumptions.md, «Наместник»).
import { describe, expect, it } from 'vitest';
import { addDays, type GameState, type Province } from '../src/core/index.ts';
import {
  assignWorkers, C, calcJobQuotas, countFreeMen, governorDisable, governorEnable, governorRun, isBuildingForJob, isFreeWorker,
  jobWorker, JOB_BUILD, JOB_REST, newBuilding, normalizeJobs, provincesPass, R, recount, setJobKeepSum, setJobWeight,
  slavesNeededOf, updateEnabled,
} from '../src/economy/index.ts';
import { consoleMan, ctxOf, first, hall, hallIndex, selap, start, typeId } from './lib/economy.ts';

const P = selap();
const job = (p: Province, t: number) => p.jobs.find(j => j.type === t)!;
const slavesOf = (p: Province, name: string) => p.buildings.filter(b => b.type === typeId(name)).map(b => b.assignedMen[C.Slave]);
/** Провинция игрока новой партии с наместником (человек касты 7 — подмостки консоли «man 7 0 1») и включённым +0x1c. */
function withGovernor(): { s: GameState; p: Province } {
  const s = start(), p = hall(s);
  consoleMan(s, p, 'Governor').workBuilding = undefined;
  p.governorOn = 1;
  return { s, p };
}

describe('cJob: мастер, ресурс, здание работы (governor-jobs.md «Данные»)', () => {
  it('cJob::GetWorker 0x80b88a0: [15,15,19,20,20,20,14], стройка — 8, rest — 0x2a', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8].map(jobWorker))
      .toEqual([C.Farmer, C.Farmer, C.Woodc, C.Miner, C.Miner, C.Miner, C.Kezmuves, C.Builder, C.none]);
  });
  it('cJob::IsBuildingForJob 0x80b8900: ресурс совпадает; стройка — только строящееся; снесённое и шахта без запаса — нет', () => {
    const s = start(), p = hall(s), farm = first(p, 'Farm1'), q = first(p, 'Quarry');
    expect([isBuildingForJob(R.corn, farm), isBuildingForJob(R.meat, farm), isBuildingForJob(JOB_BUILD, farm)]).toEqual([true, false, false]);
    expect(isBuildingForJob(JOB_REST, farm)).toBe(false);
    expect(isBuildingForJob(R.stone, q)).toBe(true);
    q.deposit = 0;
    expect(isBuildingForJob(R.stone, q)).toBe(false);
    const site = newBuilding(s, typeId('Hut'), 0, 1, 1, P)!;
    expect([isBuildingForJob(JOB_BUILD, site), isBuildingForJob(R.wood, site)]).toEqual([true, false]);
    farm.unkB9 = 1;
    expect(isBuildingForJob(R.corn, farm)).toBe(false);
  });
});

describe('веса (cJobHandler)', () => {
  it('UpdateEnabled 0x80b9510 + Normalize 0x80b8d20: нет зданий — выключено и вес 0; незапертые — до 10000 − Σзапертых', () => {
    const p = hall(start());
    updateEnabled(p);
    expect(p.jobs.map(j => j.unk10)).toEqual([1, 1, 1, 1, 0, 0, 0, 0, 1]); // золота, нефрита, ювелирки и стройки нет
    job(p, R.wood).flag = true; job(p, R.wood).value = 4000;
    normalizeJobs(p);
    // 10000 − 4000 = 6000 на четыре незапертые по 2000 (Σ 8000): 2000·6000/8000 = 1500
    expect(p.jobs.map(j => j.value)).toEqual([1500, 1500, 4000, 1500, 0, 0, 0, 0, 1500]);
  });
  it('Normalize: Σ незапертых 0 — делитель = число работ (веса остаются 0)', () => {
    const p = hall(start());
    for (const j of p.jobs) j.value = 0;
    normalizeJobs(p);
    expect(p.jobs.every(j => j.value === 0)).toBe(true);
  });
  it('SetJobKeepSum 0x80b8e50 (ползунок): кукуруза 40 % — остальные четыре включённые по 1500; запертый — не двигается', () => {
    const p = hall(start());
    expect(setJobKeepSum(p, R.corn, 4000)).toBe(true);
    expect(p.jobs.map(j => j.value)).toEqual([4000, 1500, 1500, 1500, 0, 0, 0, 0, 1500]);
    job(p, R.meat).flag = true;
    expect(setJobKeepSum(p, R.meat, 100)).toBe(false);
    expect(setJobKeepSum(p, R.gold, 100)).toBe(true); // выключенная работа сама двигается (в сумму не входит) 📖
    expect(setJobKeepSum(p, R.corn, 10001)).toBe(false);
  });
  it('SetJobKeepSum: больше 10000 вместе с запертыми — вес урезается; у остальных Σ = 0 — по 1', () => {
    const p = hall(start());
    for (const j of p.jobs) j.value = 0;
    job(p, R.wood).flag = true; job(p, R.wood).value = 8000;
    setJobKeepSum(p, R.corn, 5000);
    expect([job(p, R.corn).value, job(p, R.meat).value, job(p, R.stone).value, job(p, JOB_REST).value]).toEqual([2000, 1, 1, 1]);
  });
  it('незапертых включённых меньше 2 — ползунок не двигается', () => {
    const p = hall(start());
    for (const j of p.jobs) if (j.type !== R.corn) j.flag = true;
    expect(setJobKeepSum(p, R.corn, 100)).toBe(false);
  });
});

describe('квоты (cJobHandler::CalcJobQuotas 0x80b9590)', () => {
  it('3 раба, кукуруза/мясо/rest = 20/40/40 % — 1/1/1 (governor-jobs.md «проверить» п. 3)', () => {
    const p = hall(start());
    for (const j of p.jobs) j.value = 0;
    job(p, R.corn).value = 2000; job(p, R.meat).value = 4000; job(p, JOB_REST).value = 4000;
    const free = new Array<number>(C.none).fill(0); free[C.Slave] = 3;
    calcJobQuotas(p, free);
    expect([job(p, R.corn).unk18, job(p, R.meat).unk18, job(p, JOB_REST).unk18]).toEqual([1, 1, 1]);
  });
  it('3 земледельца, кукуруза 20 %, мясо 40 % — 1 и 2 (п. 2): остаток — наименьшему M/идеал', () => {
    const p = hall(start());
    for (const j of p.jobs) j.value = 0;
    job(p, R.corn).value = 2000; job(p, R.meat).value = 4000;
    const free = new Array<number>(C.none).fill(0); free[C.Farmer] = 3;
    calcJobQuotas(p, free);
    expect([job(p, R.corn).unk14, job(p, R.meat).unk14]).toEqual([1, 2]);
  });
  it('63 раба на пять работ по 20 %: 12 каждой, остаток 3 — первым (дефициты равны): 13/13/13/12/12', () => {
    const p = hall(start());
    const free = new Array<number>(C.none).fill(0); free[C.Slave] = 63;
    calcJobQuotas(p, free);
    expect([0, 1, 2, 3, JOB_REST].map(t => job(p, t).unk18)).toEqual([13, 13, 13, 12, 12]);
  });
  it('нет работ касты (Σw = 0) — цели 0', () => {
    const p = hall(start());
    const free = new Array<number>(C.none).fill(0); free[C.Kezmuves] = 2;
    calcJobQuotas(p, free);
    expect(job(p, R.jewel).unk14).toBe(0);
  });
});

describe('Governor_Run 0x80ba970', () => {
  it('выключен (+0x1c = 0) или владелец ≥ 11 — ничего', () => {
    const s = start(), p = hall(s), i = hallIndex(s);
    const before = JSON.stringify(p);
    governorRun(s, i, ctxOf(s));
    expect(JSON.stringify(p)).toBe(before);
    p.governorOn = 1; p.owner = 11;
    governorRun(s, i, ctxOf(s));
    expect(p.jobs[0].unk18).toBe(0);
  });
  it('новая партия, 63 свободных раба, веса по 20 %: фермы 3/2/3/2/3, лесопилки так же, ранчо 4 и хижины 5/4, каменоломня 12', () => {
    const { s, p } = withGovernor();
    expect(countFreeMen(p)[C.Slave]).toBe(63);
    governorRun(s, hallIndex(s), ctxOf(s));
    // кукуруза: 13 рабов на 5 ферм (мест 8, вес 65527 у всех): по 1, затем накопитель 13/5 − 1 → 2,1,2,1,2
    expect(slavesOf(p, 'Farm1')).toEqual([3, 2, 3, 2, 3]);
    expect(slavesOf(p, 'Hut')).toEqual([3, 2, 3, 2, 3]);
    // мясо: ранчо (4 места — вес больше) первым; 13·65531/196587 − 1 = 3,33 → 3; хижины 4,33 → 4 (5), затем 4
    expect([...slavesOf(p, 'Ranch'), ...slavesOf(p, 'Boathouse')]).toEqual([4, 5, 4]);
    expect(slavesOf(p, 'Quarry')).toEqual([12]);
    expect(p.jobs.map(j => j.unk18)).toEqual([13, 13, 13, 12, 0, 0, 0, 0, 12]);
    expect(countFreeMen(p)[C.Slave]).toBe(12); // работа 8 «rest»
  });
  it('«скучающие» в закрытой провинции: выходят из здания и теряют место (+0xfc = 0, x = y = −1)', () => {
    const { s, p } = withGovernor();
    const idle = p.men[0].singles.filter(m => m.caste === C.Slave);
    const store = first(p, 'Store1');
    idle[62].building = store.index; store.workers.push(idle[62].index); store.menInside++;
    governorRun(s, hallIndex(s), ctxOf(s));
    const rest = idle.filter(m => !m.workBuilding);
    expect(rest.length).toBe(12);
    expect(rest.every(m => m.x === 0xffff && m.y === 0xffff && m.voidPosReason === 0 && m.unk100 === 0)).toBe(true);
    expect([idle[62].building, store.workers.includes(idle[62].index), store.menInside]).toEqual([0, false, 0]);
  });
  it('мастера: 3 земледельца при кукурузе 20 % и мясе 40 % — 1 на ферму, 2 на ранчо/хижины; жрецы и солдаты — не трогаются', () => {
    const { s, p } = withGovernor();
    for (let i = 0; i < 3; i++) consoleMan(s, p, 'Farmer');
    const priest = consoleMan(s, p, 'JudasPriest');
    expect(isFreeWorker(p, priest, false)).toBe(false);
    for (const j of p.jobs) j.value = 0;
    job(p, R.corn).value = 2000; job(p, R.meat).value = 4000; job(p, JOB_REST).value = 4000;
    governorRun(s, hallIndex(s), ctxOf(s));
    const farmers = p.men[0].singles.filter(m => m.caste === C.Farmer);
    const at = (name: string) => farmers.filter(m => p.buildings.find(b => b.index === m.workBuilding)?.type === typeId(name)).length;
    expect([at('Farm1'), at('Ranch') + at('Boathouse')]).toEqual([1, 2]);
    expect(priest.workBuilding).toBe(0);
  });
  it('снимает всех: раб на стройке и мастер — сняты и розданы заново по весам', () => {
    const { s, p } = withGovernor();
    assignWorkers(p, first(p, 'Hut'), C.Slave, 8, P);
    governorRun(s, hallIndex(s), ctxOf(s));
    expect(slavesOf(p, 'Hut')).toEqual([3, 2, 3, 2, 3]);
  });
  it('без Education Centre квоты обучения обнуляются; рабы школ и казарм остаются', () => {
    const { s, p } = withGovernor();
    p.eduQuota[C.Swordsman] = 3;
    const barrack = first(p, 'Barrack1');
    assignWorkers(p, barrack, C.Slave, 2, P);
    governorRun(s, hallIndex(s), ctxOf(s));
    expect(p.eduQuota[C.Swordsman]).toBe(0);
    expect(barrack.assignedMen[C.Slave]).toBe(2);
  });
  it('Education Centre: квота мечников 1 — в пустую казарму один раб; лишние рабы школы сняты; квота касты без школы — 0', () => {
    const { s, p } = withGovernor();
    first(p, 'Bossbld').upgraded = 1;
    const barrack = first(p, 'Barrack1');
    barrack.school!.educatedCaste = C.Swordsman;
    p.eduQuota[C.Swordsman] = 1; p.eduQuota[C.Miner] = 5;
    governorRun(s, hallIndex(s), ctxOf(s));
    expect(barrack.assignedMen[C.Slave]).toBe(1);
    expect(p.eduQuota[C.Miner]).toBe(0);
    assignWorkers(p, barrack, C.Slave, 3, P);
    governorRun(s, hallIndex(s), ctxOf(s));
    expect(barrack.assignedMen[C.Slave]).toBe(1); // снимали по одному, пока не остался 1 в пределах квоты
  });
  it('School_SlavesNeeded 0x81b9420: пирамида — count = min(count, рабов) пишется в здание', () => {
    const s = start(), p = hall(s);
    const pyr = newBuilding(s, typeId('Pyramc1'), 0, 1, 1, P)!;
    pyr.school!.educateCount = 5; pyr.assignedMen[C.Slave] = 2;
    expect(slavesNeededOf(pyr)).toBe(2);
    expect(pyr.school!.educateCount).toBe(2);
    expect(slavesNeededOf(first(p, 'Barrack1'))).toBe(0);
  });
  it('Governor_Enable 0x80ba300: веса = раскладка рабов (на работе — его работе, свободный — rest), +0x1c = 1; Disable — замки сняты', () => {
    const { s, p } = withGovernor();
    p.governorOn = 0;
    assignWorkers(p, first(p, 'Hut'), C.Slave, 3, P);
    job(p, R.corn).flag = true;
    governorEnable(s, hallIndex(s), ctxOf(s));
    expect(p.governorOn).toBe(1);
    // до нормировки: дерево 3, rest 60, остальные 0; кукуруза заперта (вес 0) — незапертые до 10000: 3·10000/63 = 476
    expect([job(p, R.wood).value, job(p, JOB_REST).value]).toEqual([476, 9523]);
    governorDisable(p);
    expect([p.governorOn, p.jobs.some(j => j.flag)]).toEqual([0, false]);
  });
  it('стройка: строители и рабы на фундамент (работа 7)', () => {
    const { s, p } = withGovernor();
    const site = newBuilding(s, typeId('Hut'), 0, 1, 1, P)!;
    p.buildings.push(site);
    consoleMan(s, p, 'Builder');
    setJobWeight(p, JOB_BUILD, 2000);
    governorRun(s, hallIndex(s), ctxOf(s));
    expect(site.assignedMen[C.Builder]).toBe(1);
    expect(site.assignedMen[C.Slave]).toBeGreaterThan(0);
  });
  it('сценарий: 10 суток с наместником — каждые сутки та же раскладка, лесопилки и фермы работают', () => {
    const { s, p } = withGovernor();
    const ctx = ctxOf(s);
    const wood0 = recount(s.save.game, p, P).total[R.wood];
    const layouts: string[] = [];
    for (let d = 0; d < 10; d++) {
      s.save.game.realm.day = addDays(s.save.game.realm.day, 1);
      provincesPass(s, ctx);
      layouts.push(JSON.stringify(p.buildings.map(b => b.assignedMen[C.Slave])));
    }
    expect(new Set(layouts).size).toBe(1);
    expect(slavesOf(p, 'Hut')).toEqual([3, 2, 3, 2, 3]);
    expect(recount(s.save.game, p, P).total[R.wood]).toBeGreaterThan(wood0 - 1);
  });
});
