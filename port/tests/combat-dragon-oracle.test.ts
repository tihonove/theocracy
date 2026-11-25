// Дракон М6 против записей эталона (этап 23, критерий 3): stages/23-mechanics/out/records/dragon-*.json
// (stages/23-mechanics/src/dragon/dragon_oracle.py). Способ и допуски — tests/lib/dragon-oracle.ts; итоги и объяснение
// расхождений — stages/23-mechanics/out/scenarios.md, раздел «Дракон».
import { describe, expect, it } from 'vitest';
import { checkRecord, dragonRecords, type Report } from './lib/dragon-oracle.ts';
import { provRes } from './lib/province-frames.ts';
import { provinceTerrain } from '../src/app/terrain.ts';
import { screenFiles, screenFromState } from '../src/view/province/index.ts';
import { tilePx } from '../src/combat/index.ts';
import { start } from './lib/economy.ts';

const PROV: Record<string, number> = { 'console-25': 25, 'm6-enter': 43, 'm6-ring': 43 }; // число: провинции сценариев

async function mapSize(prov: number): Promise<{ W: number; H: number }> {
  const s = start(), { res } = await provRes();
  await res.load(screenFiles(screenFromState(s, prov).province));
  const t = provinceTerrain(res, s.save.game.realm.provinces.items[prov]);
  return { W: t.w, H: t.h };
}
const RECS = dragonRecords();
const reports = new Map<string, Report>();
async function report(id: string): Promise<Report> {
  if (!reports.has(id)) { const r = RECS.find(x => x.id === id)!; const { W, H } = await mapSize(PROV[id]); reports.set(id, checkRecord(r, W, H)); }
  return reports.get(id)!;
}
const bad = (rep: Report) => rep.steps.filter(s => s.diff.length);

describe.skipIf(!RECS.length)('дракон против эталона', () => {
  it.each(RECS.map(r => [r.id] as const))('%s: каждый шаг дракона, шара и взрыва из состояния эталона = следующему кадру эталона', async id => {
    const rep = await report(id);
    expect(rep.compared.dragon).toBeGreaterThan(100); // число: кадров с драконом
    expect(bad(rep).slice(0, 5)).toEqual([]);
  });
  it.each(RECS.map(r => [r.id] as const))('%s: Rnd дракона — найдено место в потоке ГСЧ кадра (направление, сдвиг, задержка)', async id => {
    const rep = await report(id);
    expect(rep.draws.length).toBeGreaterThan(0);
    expect(rep.draws.filter(d => d.k === null)).toEqual([]);
  });
  it.each(RECS.map(r => [r.id] as const))('%s: выбор цели FUN_08176cd0 по людям эталона = печать «Found … TD(x,y)»', async id => {
    const rep = await report(id);
    expect(rep.decisions.length).toBeGreaterThan(0);
    for (const d of rep.decisions) if (d.logTD) expect({ f: d.f, td: d.td, total: d.total }).toEqual({ f: d.f, td: d.logTD, total: d.logTotal });
  });
  it.each(RECS.map(r => [r.id] as const))('%s: гибель от взрыва — те же люди (радиус 11 клеток)', async id => {
    const rep = await report(id);
    for (const b of rep.burns) expect({ f: b.f, dead: b.oracle }).toEqual({ f: b.f, dead: b.port });
  });
  it.skipIf(!RECS.some(r => r.id === 'm6-enter'))('m6-enter: Start ставит дракона в клетку карты (35,35) = пиксель (3360, 1040)', async () => {
    const r = RECS.find(x => x.id === 'm6-enter')!;
    const first = r.frames.find(f => f.ufos.some(u => u.kind === 'dragon'))!;
    const d = first.ufos.find(u => u.kind === 'dragon')!;
    expect(d.state === 5 ? [d.x, d.y] : [d.showX === undefined ? 0 : 0, 0]).toEqual(d.state === 5 ? tilePx(35, 35) : [0, 0]); // число: клетка Start
  });
});
