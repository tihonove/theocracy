// Этап 72 (замечание 42, скорость; stages/72-perf/STAGE.md, критерий 5): стражи алгоритмической сложности, не зависящие от
// скорости машины — счётчики операций на кадр провинции на состояниях perf72-crowd-* (бой) и perf72-calm-* (спокойно, носильщики)
// (states/built/perf-72.ts).
// Было (stages/72-perf/out/research.md §4): словарь людей провинции строился на каждого работника каждой постройки (≈ 160–430
// построений × все люди за кадр). Стало — один на кадр зданий и по одному на приход носильщика к своей постройке.
import { describe, expect, it } from 'vitest';
import { parseAddress } from '../src/lab/address.ts';
import { openSession, type Session } from '../src/lab/session.ts';
import { PLAY_MODULES } from '../src/registry.ts';
import { menMapCounters } from '../src/economy/index.ts';
import { occupancyCounters, tdGraphCounters } from '../src/combat/index.ts';
import { terrainCounters } from '../src/app/terrain.ts';
import { PERF72_CALM_STATES, PERF72_PROVINCE, PERF72_STATES } from '../states/built/perf-72.ts';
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
    // спокойная провинция: при враге (тревога, этап 73) новых носильщиков нет — словарь не нужен вовсе
    for (const b of PERF72_CALM_STATES) {
      r.push(await perFrame(b.id, () => menMapCounters().builds));
      ins.push((await perFrame(b.id, () => menMapCounters().inserts)).mean);
    }
    for (const x of r) {
      expect(x.mean).toBeGreaterThanOrEqual(1); // число: кадр зданий строит словарь — страж не пустой
      expect(x.mean).toBeLessThan(3); // число: один на кадр зданий + приходы (было ≈ 160 — по работнику)
      expect(x.max).toBeLessThan(12); // число: запас на приходы носильщиков в одном кадре
    }
    // вставок на кадр ≈ люди × построения: при удвоении людей — не больше чем в 2,5 раза (линейно, с запасом)
    for (let i = 1; i < ins.length; i++) expect(ins[i] / ins[i - 1]).toBeLessThan(2.5); // число: запас линейности
    expect(ins.at(-1)! / r.at(-1)!.people).toBeLessThan(3); // число: вставок на человека за кадр — константа
  }, 600_000);
  it('кадр зданий спрашивает тревогу (шов battleOps — пересчёт занятости) не больше раза за кадр, а не на каждую постройку', async () => {
    for (const b of [...PERF72_STATES, ...PERF72_CALM_STATES]) {
      const r = await perFrame(b.id, () => menMapCounters().alarms);
      expect(r.max, b.id).toBeLessThanOrEqual(1); // число: один раз на кадр зданий (было — на каждую неснесённую постройку)
      expect(r.mean, b.id).toBeGreaterThan(0); // число: спрашивает — страж не пустой
    }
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

// ------------------------------------------------------------------ сутки Realm
import { buildingScanCounters, recountCounters } from '../src/economy/index.ts';
import { createRunner, menOf, resolveModules } from '../src/core/index.ts';
import { loadParams } from '../src/lab/session.ts';
import { labWorld } from '../src/lab/world.ts';
import { PLAY_MODULES as PLAY, REGISTRY } from '../src/registry.ts';

const DAYS = 5; // число: суток замера (своё)
/** Состояние perf72, наместник куплен и включён (команды экономики), DAYS суток Realm: счётчики за сутки. */
async function realmDays(id: string): Promise<{ people: number; visitsPerRecount: number; scansPerDay: number }> {
  const state = await cat.find(e => e.id === `built/${id}`)!.load(src);
  const world = labWorld(src.files, state); await world.ready;
  const r = createRunner(state, resolveModules(PLAY, REGISTRY), await loadParams(src), undefined, world);
  const p = state.save.game.realm.provinces.items[PERF72_PROVINCE];
  const boss = p.buildings.find(b => b.type === 38)!; // число: Bossbld (BUILDING_TYPES)
  r.send({ type: 'buyGovernor', tribe: 0, province: PERF72_PROVINCE, building: boss.index });
  r.send({ type: 'governor', tribe: 0, province: PERF72_PROVINCE, on: true });
  r.send({ type: 'resume' }); r.stepBy(0);
  expect(p.governorOn, id).toBeTruthy();
  const a = recountCounters(), b = buildingScanCounters();
  for (let d = 0; d < DAYS; d++) r.stepBy(state.save.game.realm.msPerDay * 1000); // число: мкс в мс
  const a2 = recountCounters(), b2 = buildingScanCounters();
  return { people: menOf(p.men[0]).length, visitsPerRecount: (a2.menVisits - a.menVisits) / (a2.calls - a.calls), scansPerDay: (b2.scans - b.scans) / DAYS };
}

describe('этап 72: стражи сложности суток Realm (счётчики, не время)', () => {
  it('пересчёт запасов обходит людей один раз (не на каждый ресурс); наместник ищет постройки словарём, не перебором на человека', async () => {
    for (const x of PERF72_STATES) {
      const r = await realmDays(x.id);
      expect(r.visitsPerRecount, x.id).toBeLessThanOrEqual(r.people); // число: один обход владельца (было 6 — по ресурсу)
      expect(r.scansPerDay / r.people, x.id).toBeLessThan(0.5); // число: перебор списка построек — не на каждого человека
    }
  }, 600_000);
});
