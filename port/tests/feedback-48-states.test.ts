// Этап 48, замечание 25: состояния груза лам (states/built/feedback-48.ts) в каталоге и лаборатории, и цепочка оригинала на них
// (stages/48-feedback-10/out/research-25.md): вход отряда — груз на ламах; стройка с лам в Realm; лама в складе сдаёт груз;
// выход лагерем — груз одной ламы.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { type GameState, type Man, type Province } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES } from '../src/registry.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession } from '../src/lab/session.ts';
import { storeGet, unitTribe } from '../src/realm/index.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { FB48_CARGO, FB48_LAMA, FB48_LAMA_FRAMES, FB48_STATES, FB48_STORE } from '../states/built/feedback-48.ts';
import { runDays, selapParams } from './lib/economy-oracle.ts';

const HOME = 25; // число: Halls of Freedom
const LAMA = 28, DRIVER = 30; // число: касты
const WOOD = 2; // число: ресурс дерево
const P = selapParams();
const src: StateSource = {
  files: diskFiles(), async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const load = (id: string): Promise<GameState> => cat.find(e => e.id === `built/${id}`)!.load(src);
const prov = (s: GameState): Province => s.save.game.realm.provinces.items[HOME];
const caravan = (s: GameState): Man[] => prov(s).men[0].groups.filter(g => g.leader.caste === DRIVER).flatMap(g => [g.leader, ...g.members]);
const sum = (a: readonly number[]) => a.reduce((x, y) => x + y, 0);
const total = FB48_CARGO.reduce((a, x) => a + x, 0);
const units = (s: GameState) => s.save.game.realm.realmUnits.items.filter(u => unitTribe(u) === 0);

describe('замечание 25: состояния груза лам (этап 48)', () => {
  it('в каталоге — шесть, все открываются в лаборатории (вид play, вход в 25)', async () => {
    expect(FB48_STATES.length).toBe(6); // число: состояний этапа
    for (const b of FB48_STATES) expect(BUILT_STATES).toContain(b);
    for (const b of FB48_STATES) {
      const s = await openSession(cat, src, parseAddress(`view=play&state=built/${b.id}&modules=${PLAY_MODULES}&cmd=enterProvince:province=${HOME}&t=1`));
      expect(s.state.screen.kind).toBe('province');
    }
  }, 600_000);

  it('fb48-unit-cargo: склад отряда [40, 30, 60, 50] в городе 25', async () => {
    const s = await load('fb48-unit-cargo');
    expect(FB48_CARGO.map((_, r) => storeGet(units(s)[0]!, r))).toEqual(FB48_CARGO);
  });

  for (const id of ['fb48-enter-store', 'fb48-enter-nostore']) {
    it(`${id}: груз на ламах — весь, по LAMA_LOAD; погонщик и первая лама пустые (FUN_0812d9e0) ✅`, async () => {
      const s = await load(id);
      expect(units(s)).toEqual([]);
      const men = caravan(s), cargo = men.map(m => sum(m.cargo));
      // сутки после входа люди едят с лам (Province_SubResource) — груза не больше склада отряда, у каждой гружёной не больше LAMA_LOAD
      expect(sum(cargo)).toBeLessThanOrEqual(total);
      expect(sum(cargo)).toBeGreaterThan(total - men.length);
      expect(men[0]!.caste).toBe(DRIVER);
      expect(cargo[0]).toBe(0);
      expect(cargo[1]).toBe(0);
      expect(cargo.slice(2).every(x => x > 0 && x <= P.LAMA_LOAD)).toBe(true);
      expect(men.filter(m => m.caste === LAMA).every(m => m.unkB1 === (sum(m.cargo) ? 1 : 0))).toBe(true);
    });
  }

  it('fb48-build-cargo: в Realm стройка берёт дерево с лам (Province_SubResource — сначала люди) ✅ nostore', async () => {
    const s = await load('fb48-build-cargo');
    const hut = () => prov(s).buildings.find(b => b.underConstruction)!;
    const wood = () => sum(caravan(s).map(m => m.cargo[WOOD]));
    const w0 = wood(), n0 = hut().needLeft[WOOD];
    runDays(s, s.save.game.realm.day + 5); // число: суток
    expect(wood()).toBeLessThan(w0);
    expect(hut().needLeft[WOOD]).toBeLessThan(n0);
  });

  it('fb48-lama-store: вход, лама приказом в склад 468 — дошла, сдала весь груз, запас склада вырос на него (cMan_Lama::vslot52) ✅ store', async () => {
    const s0 = await load('fb48-lama-store');
    const l0 = caravan(s0).find(m => m.index === FB48_LAMA)!, c0 = l0.cargo.slice();
    expect(caravan(s0).filter(m => m.caste === LAMA).find(m => sum(m.cargo))).toBe(l0); // первая гружёная
    const st0 = prov(s0).buildings.find(b => b.index === FB48_STORE)!.stock.slice();
    const ses = await openSession(cat, src, parseAddress(`view=play&state=built/fb48-lama-store&modules=${PLAY_MODULES}&cmd=enterProvince:province=${HOME}` +
      `&cmd=1@manToBuilding:tribe=0,province=${HOME},men=${FB48_LAMA}.,building=${FB48_STORE}&t=${FB48_LAMA_FRAMES}`));
    const l = caravan(ses.state).find(m => m.index === FB48_LAMA)!;
    expect(l.cargo).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect(l.unkB1).toBe(0);
    expect(prov(ses.state).buildings.find(b => b.index === FB48_STORE)!.stock.slice(0, 4)).toEqual(st0.slice(0, 4).map((x, r) => x + c0[r]!));
  }, 120_000);

  it('fb48-leave-rest: выход лагерем — в складе отряда груз одной ламы (LAMA_LOAD), прочее пропало ✅ nostore', async () => {
    const s = await load('fb48-leave-rest');
    const u = units(s);
    expect(u.length).toBe(1);
    expect(sum(Array.from({ length: 7 }, (_, r) => storeGet(u[0]!, r)))).toBe(P.LAMA_LOAD);
  });
});
