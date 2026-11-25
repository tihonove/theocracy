// Молния против эталона (этап 23, критерий 3): бои «копейщик с Spears of Lightning» (stages/23-mechanics/src/lightning/
// lightning_oracle.py). Способ — tests/lib/lightning-oracle.ts; итоги и объяснение расхождений — stages/23-mechanics/out/
// scenarios.md, раздел «Молния».
import { describe, expect, it } from 'vitest';
import { checkSlice, lightningRecords, lightningSlices, replay, type BattleReport } from './lib/lightning-oracle.ts';

const SLICES = lightningSlices();
describe.skipIf(!SLICES.length)('молния против эталона: объект (срезы out/records)', () => {
  it.each(SLICES.map(s => [s.id, s] as const))('%s: каждая молния эталона → шаг vslot2 0x820e260 = следующий кадр; новые — в клетке цели, перед копьём', (_id, sl) => {
    const r = checkSlice(sl);
    console.log(`${sl.id}: шагов молний ${r.steps}, новых ${r.born} (печать «MI_SOF:Special Hit» ×${sl.specialHits}), перед копьём ${r.beforeSpear}`);
    expect(sl.missing).toBe(0); // кадры записи без пропусков
    expect(r.steps).toBeGreaterThan(10); // число: шагов молний в записи
    expect(r.stepDiffs).toEqual([]);
    expect(r.bornDiffs).toEqual([]);
    expect(r.born).toBe(sl.specialHits); // каждая печать vslot4 = одна молния в ufoList
    expect(r.born).toBeGreaterThan(0);
  });
});

const RECS = lightningRecords();
const reports = new Map<string, BattleReport>();
describe.skipIf(!RECS.length)('молния против эталона: бой кадр в кадр (трассы work/23-mechanics/lightning)', () => {
  it.each(RECS.map(r => [`${r.meta.battle}/rep${r.meta.rep}`, r] as const))('%s: молнии в ufoList (кадр, точка, порядок среди копий) = эталону, пока люди совпадают', async (key, rec) => {
    const r = reports.get(key) ?? await replay(rec);
    reports.set(key, r);
    console.log(`${key}: кадры ${rec.meta.frameOrder}…${r.last}; люди — ${r.first === r.last ? 'кадр в кадр до конца' : `первое расхождение ${r.first} (${r.firstWho})`}; ` +
      `молнии — ${r.lightFirst === r.last ? 'совпали' : `расхождение ${r.lightFirst}: ${r.lightWho}`} (кадров с молнией ${r.lightFrames}); новых порт/эталон ${r.portBorn}/${r.oracleBorn}`);
    expect(r.lightFirst).toBe(r.last);
    expect(r.lightFrames).toBeGreaterThan(0);
  }, 900_000);
});
