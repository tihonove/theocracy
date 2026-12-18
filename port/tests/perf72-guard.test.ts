// Этап 72 (замечание 42, скорость; stages/72-perf/STAGE.md, критерий 5): стражи алгоритмической сложности, не зависящие от
// скорости машины — счётчики операций на кадр провинции на состояниях perf72-crowd-500/1000/2000 (states/built/perf-72.ts).
// Было (stages/72-perf/out/research.md §4): словарь людей провинции строился на каждого работника каждой постройки (≈ 160–430
// построений × все люди за кадр). Стало — один на кадр зданий и по одному на приход носильщика к своей постройке.
import { describe, expect, it } from 'vitest';
import { parseAddress } from '../src/lab/address.ts';
import { openSession, type Session } from '../src/lab/session.ts';
import { PLAY_MODULES } from '../src/registry.ts';
import { menMapCounters } from '../src/economy/index.ts';
import { occupancyCounters, tdGraphCounters } from '../src/combat/index.ts';
import { terrainCounters } from '../src/app/terrain.ts';
import { PERF72_PROVINCE, PERF72_STATES } from '../states/built/perf-72.ts';
import { cat, src } from './lib/perf72.ts';

const FRAME_US = 83_333; // число: кадр провинции
const FRAMES = 40; // число: кадров замера (своё)
const open = (id: string): Promise<Session> =>
  openSession(cat, src, parseAddress(`view=play&state=built/${id}&modules=${PLAY_MODULES}&cmd=enterProvince:province=${PERF72_PROVINCE}&t=1`));

/** Счётчики за FRAMES кадров: на кадр — среднее и наибольшее. */
async function perFrame(id: string, read: () => number): Promise<{ mean: number; max: number; people: number }> {
  const s = await open(id);
  const people = s.state.save.game.realm.provinces.items[PERF72_PROVINCE].men.reduce((a, l) => a + l.singles.length + l.groups.reduce((b, g) => b + 1 + g.members.length, 0), 0);
  const per: number[] = [];
  for (let k = 0; k < FRAMES; k++) { const a = read(); s.runner.stepBy(FRAME_US); per.push(read() - a); }
  return { mean: per.reduce((a, x) => a + x, 0) / FRAMES, max: Math.max(...per), people };
}

describe('этап 72: стражи сложности кадра провинции (счётчики, не время)', () => {
  it('экономика: словарь людей — не больше нескольких построений на кадр (не на каждого работника), вставок — линейно по людям', async () => {
    const r: { mean: number; max: number; people: number }[] = [];
    const ins: number[] = [];
    for (const b of PERF72_STATES) {
      r.push(await perFrame(b.id, () => menMapCounters().builds));
      ins.push((await perFrame(b.id, () => menMapCounters().inserts)).mean);
    }
    for (const x of r) {
      expect(x.mean).toBeLessThan(3); // число: один на кадр зданий + приходы (было ≈ 160 — по работнику)
      expect(x.max).toBeLessThan(12); // число: запас на приходы носильщиков в одном кадре
    }
    // вставок на кадр ≈ люди × построения: при удвоении людей — не больше чем в 2,5 раза (линейно, с запасом)
    for (let i = 1; i < ins.length; i++) expect(ins[i] / ins[i - 1]).toBeLessThan(2.5); // число: запас линейности
    expect(ins.at(-1)! / r.at(-1)!.people).toBeLessThan(3); // число: вставок на человека за кадр — константа
  }, 600_000);
  it('бой: занятость сетки пересчитывается на каждый шаг, но словарь людей (manByIndex) строится заново реже раза за кадр', async () => {
    for (const b of PERF72_STATES) {
      const refreshes = await perFrame(b.id, () => occupancyCounters().refreshes);
      const rebuilds = await perFrame(b.id, () => occupancyCounters().rebuilds);
      expect(refreshes.mean, b.id).toBeGreaterThan(1); // число: шагов по пути за кадр много — иначе страж ничего не проверяет
      expect(rebuilds.mean, b.id).toBeLessThan(1); // число: заново — только когда списки людей или словарь поменялись (было = refreshes)
    }
  }, 600_000);
  it('местность кадра и граф карты для поиска пути — из кэша по содержимому: построений меньше одного на кадр', async () => {
    for (const b of PERF72_STATES) {
      const tb = await perFrame(b.id, () => terrainCounters().builds), th = await perFrame(b.id, () => terrainCounters().hits);
      expect(th.mean, b.id).toBeGreaterThanOrEqual(1); // число: шов местности зовётся каждый кадр
      expect(tb.mean, b.id).toBeLessThan(0.5); // число: заново — только при смене карты или построек (было = каждый вызов)
      const gb = await perFrame(b.id, () => tdGraphCounters().builds), gh = await perFrame(b.id, () => tdGraphCounters().hits);
      expect(gb.mean, b.id).toBeLessThan(0.5); // число: граф TD заново — только при смене карты (было — на каждый поиск пути)
      expect(gh.mean + gb.mean, b.id).toBeGreaterThan(0); // число: поиски пути есть
    }
  }, 600_000);
});
