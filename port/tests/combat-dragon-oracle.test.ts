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

const PROV: Record<string, number> = { 'console-25': 25, 'm6-enter': 43, 'm6-ring': 43, 'm6-kill': 43 }; // число: провинции сценариев

async function mapSize(prov: number): Promise<{ W: number; H: number }> {
  const s = start(), { res } = await provRes();
  await res.load(screenFiles(screenFromState(s, prov).province));
  const t = provinceTerrain(res, s.save.game.realm.provinces.items[prov]);
  return { W: t.w, H: t.h };
}
const RECS = dragonRecords();
const reports = new Map<string, Report>();
async function report(id: string): Promise<Report> {
  if (!reports.has(id)) { const r = RECS.find(x => x.id === id)!; const { W, H } = await mapSize(PROV[id]); reports.set(id, checkRecord(r, W, H, PROV[id] === 43 ? { x: 35, y: 35 } : undefined)); } // число: М6 — дракон в (35,35)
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
  it.skipIf(!RECS.some(r => r.id === 'm6-enter'))('m6-enter: Start ставит дракона в клетку карты (35,35) — первый кадр от newDragon(35,35) сошёлся', async () => {
    const rep = await report('m6-enter');
    expect(rep.steps[0]).toMatchObject({ note: 'появление', diff: [] });
    expect(tilePx(35, 35)).toEqual([3360, 1040]); // число: клетка Start → пиксель
  });
  it.skipIf(!RECS.some(r => r.id === 'm6-kill'))('m6-kill: кольцо внесено → Check велит умереть у пещеры (52,63; 3) → следующая проверка — успех; die 26 кадров, удаление', async () => {
    const r = RECS.find(x => x.id === 'm6-kill')!;
    const rep = await report('m6-kill');
    const fr = (f: number) => r.frames.find(x => x.f === f)!;
    const req = r.frames.find(x => x.ufos.some(u => u.kind === 'dragon' && u.dieReq))!;
    const d = req.ufos.find(u => u.kind === 'dragon')!;
    expect([d.dieX, d.dieY, d.dieDir]).toEqual([52, 63, 3]); // число: пещера 777 (53,63) − 1 по x, направление 3
    expect(req.m6).toMatchObject({ ring: 1, ringOut: 0, complete: 0 }); // кадр входа: флаг кольца и +0x44 := 0 — в одной проверке
    expect(fr(req.f + 1).m6).toMatchObject({ complete: 1 }); // успех — на следующей проверке
    expect(rep.dieAt).toEqual({ f: req.f + 1, x: tilePx(52, 63)[0], y: tilePx(52, 63)[1], dir: 3 }); // число: клетка смерти
    const last = Math.max(...r.frames.filter(x => x.ufos.some(u => u.kind === 'dragon')).map(x => x.f));
    expect(last - req.f).toBe(25); // число: die_down — 26 кадров: последний кадр с драконом — 25-й после приказа
    expect(r.frames.find(x => x.f === last + 1)?.ufos.some(u => u.kind === 'dragon')).toBe(false);
  });
});
