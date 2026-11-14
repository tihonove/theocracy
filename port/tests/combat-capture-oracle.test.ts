// Критерий 9 этапа 8: сдача игрока и захват здания в порте против записи эталона capture/surrender (кусок В2,
// stages/8-combat/src/capture2.py; сценарии С26, С27 в stages/8-combat/out/scenarios.md). Как запись ставится в порт —
// шапка tests/lib/capture-oracle.ts. Проверяется:
//  - сдача игрока (cProvince::Do шаг 16, «Player surrenders.» — battle.ts surrenderFrame → Province_TransferTribe 0 → 1):
//    кадр (тот же, что начало боя), племя всех 20 зданий и раба, владелец провинции (остаётся 0), флаги боя по кадрам
//    (battleSituation, battleStatFrames, hostilesPresent) от появления врага до приказа;
//  - захват (FUN_0809c890 → FUN_081b0680, capture.ts captureBuilding): кадр смены племени дворца (69/70 кадров от приказа),
//    клетки обоих выделенных с кадрами каждой смены клетки, племена 20 зданий после захвата, захвативший — не внутри
//    (building 0), его mode/status; владелец провинции не меняется;
//  - люди трассы (раб, враг, разведчик, мечник; x, y, mode, status, doing, племя, HP) по кадрам — от первого кадра трассы до
//    захвата: первый кадр расхождения каждого печатается; до приказа — без расхождений.
// Свободные параметры (в трассе их нет) — направление двух выделенных (подбор 8 × 8, ищется полное совпадение клеток до
// захвата) и фаза стояния врага (подбор по первому расхождению врага до приказа) — шапка tests/lib/capture-oracle.ts.
import { describe, expect, it } from 'vitest';
import {
  battle, cdiff, cloneSim, frameOf, orderCmd, palaceTribe, prepare, step, surrenderRecords, tribes, traceCells, type CRec, type CSim,
} from './lib/capture-oracle.ts';

const recs = surrenderRecords();

/** Сверка по кадрам [от, до]: первое расхождение каждого человека трассы и флагов боя. */
function compare(sim: CSim, rec: CRec, until: number, dirs: Map<number, number> | null): { men: Record<string, string>; prov: string | null } {
  const men: Record<string, string> = {};
  let prov: string | null = null;
  const check = () => {
    const f = frameOf(sim), row = rec.byF.get(f), br = rec.bldF.get(f), b = battle(sim);
    if (row) for (const [id, t] of Object.entries(row.men)) {
      if (men[id]) continue;
      const m = sim.men.get(Number(id));
      const d = m ? cdiff(m, t) : ['нет'];
      if (d.length) men[id] = `${f}: ${d.join(',')}`;
    }
    if (br && b && !prov && (br.prov.battleSituation !== +b.situation || br.prov.battleStatFrames !== b.statFrames ||
      br.prov.hostilesPresent !== +b.hostiles || br.prov.owner !== sim.s.save.game.realm.provinces.items[25].owner)) prov = `${f}`; // число: провинция 25
  };
  while (frameOf(sim) < until) {
    if (frameOf(sim) === rec.order - 1) {
      if (dirs) for (const [id, d] of dirs) sim.men.get(id)!.dir = d;
      step(sim, [orderCmd(rec)]);
    } else step(sim);
    check();
  }
  return { men, prov };
}

describe.skipIf(!recs.length)('capture/surrender против эталона (критерий 9): сдача игрока, захват дворца', () => {
  it.each(recs.map(r => [`rep${r.meta.rep}`, r] as const))('%s: сдача игрока — кадр, здания, раб, владелец, флаги боя', async (_n, rec) => {
    const { start } = await prepare(rec);
    const sim = cloneSim(start);
    while (frameOf(sim) < rec.surrender - 1) step(sim);
    const p = sim.s.save.game.realm.provinces.items[25]; // число: провинция 25
    expect(palaceTribe(sim)).toBe(0);
    const slave = rec.meta.slave.map(i => sim.men.get(i)!).find(m => m.caste === 25)!; // число: раб
    expect(slave.tribe).toBe(0);
    step(sim);
    // ✅ кадр начала боя = кадр сдачи; все 20 зданий и раб — племени 1; владелец 0
    expect(frameOf(sim)).toBe(rec.surrender);
    expect(sim.events).toContainEqual(expect.objectContaining({ type: 'battleBegin', province: 25 }));
    expect(sim.events).toContainEqual(expect.objectContaining({ type: 'surrender', province: 25, from: 0, to: 1 }));
    expect(tribes(sim)).toEqual(rec.meta.tribesAfterSurrender);
    expect(rec.bldF.get(rec.surrender)!.tribe).toEqual(rec.meta.tribesAfterSurrender);
    expect([slave.tribe, slave.caste, p.owner]).toEqual([1, 25, 0]); // число: раб, владелец 0 ✅
    // флаги боя по кадрам до приказа: 50 → −1 за кадр без людей игрока, разведчик — счёт стоит (16)
    const r = compare(sim, rec, rec.order - 1, null);
    console.log(`rep${rec.meta.rep}: сдача в кадре ${rec.surrender} (порт — тот же); до приказа (${rec.order}) расхождений: люди ${JSON.stringify(r.men)}, флаги ${r.prov ?? 'нет'}`);
    expect(r).toEqual({ men: {}, prov: null });
    expect(battle(sim)!.statFrames).toBe(rec.bldF.get(rec.order - 1)?.prov.battleStatFrames ?? 16); // число: ✅ счёт встал на 16
  }, 120_000);

  it.each(recs.map(r => [`rep${r.meta.rep}`, r] as const))('%s: захват дворца — кадр от приказа, клетки, племена, владелец', async (_n, rec) => {
    const { dirs, exact, run, phase, phaseExact } = await prepare(rec);
    const sim = run.sim, p = sim.s.save.game.realm.provinces.items[25]; // число: провинция 25
    const who = rec.sel.find(id => { const t = rec.byF.get(rec.capture)!.men[String(id)]; return t.x === sim.men.get(id)!.x && t.y === sim.men.get(id)!.y && run.cells[id].at(-1)![0] <= rec.capture; });
    console.log(`rep${rec.meta.rep}: приказ ${rec.order}, захват эталона ${rec.capture} (+${rec.capture - rec.order}), порта ${run.capture} (+${run.capture! - rec.order}); ` +
      `направления ${JSON.stringify(dirs)} (полное совпадение при ${JSON.stringify(exact)}), фаза врага ${phase} (${JSON.stringify(phaseExact)}); клетки:\n` +
      rec.sel.map(id => `  ${id} эталон ${JSON.stringify(traceCells(rec, id, rec.capture))}\n  ${id} порт   ${JSON.stringify(run.cells[id])}`).join('\n'));
    expect(exact.length).toBeGreaterThan(0);
    expect(run.capture).toBe(rec.capture);
    for (const id of rec.sel) expect(run.cells[id]).toEqual(traceCells(rec, id, rec.capture));
    expect(tribes(sim)).toEqual(rec.meta.tribesAfterCapture);
    expect(p.owner).toBe(0);
    expect(sim.events).toContainEqual({ type: 'buildingOwner', province: 25, building: 477, from: 1, to: 0 }); // число: дворец
    expect(sim.events.some(e => e.type === 'provinceOwner')).toBe(false);
    // захвативший — снаружи; mode/status в кадр захвата — как у эталона (мечник — Guard 7/13, разведчик — Rest 6/13)
    const t = rec.byF.get(rec.capture)!.men[String(who)];
    expect(who).toBeDefined();
    expect(cdiff(sim.men.get(who!)!, t, ['x', 'y', 'mode', 'status', 'building'])).toEqual([]);
  }, 300_000);

  it.each(recs.map(r => [`rep${r.meta.rep}`, r] as const))('%s: люди трассы по кадрам — от первого кадра до захвата', async (_n, rec) => {
    const { start, dirMap, foeDir, foeFirst } = await prepare(rec);
    const r = compare(cloneSim(start), rec, rec.capture, dirMap);
    const all = compare(cloneSim(start), rec, rec.trace.at(-1)!.f, dirMap);
    console.log(`rep${rec.meta.rep}: до захвата (${rec.capture}) расхождений: люди ${JSON.stringify(r.men)}, флаги ${r.prov ?? 'нет'}; ` +
      `направление врага ${foeDir} (первое расхождение врага по направлениям 0…7: ${JSON.stringify(foeFirst)}); ` +
      `до конца записи (${rec.trace.at(-1)!.f}): ${JSON.stringify(all.men)}, флаги ${all.prov ?? 'нет'}`);
    expect(r).toEqual({ men: {}, prov: null });
  }, 300_000);
});
