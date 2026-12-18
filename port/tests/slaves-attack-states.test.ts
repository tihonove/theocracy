// Этап 73, замечание 44: состояния каталога (states/built/slaves-attack.ts) открываются в лаборатории (вид play, вход в 25) и
// показывают поведение рабов при тревоге (hostilesPresent — модуль боя; носильщики — economy/work.ts).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { menOf, type GameState, type Man } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES } from '../src/registry.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession } from '../src/lab/session.ts';
import { provLive } from '../src/combat/index.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { SA73_STATES } from '../states/built/slaves-attack.ts';

const HOME = 25, SLAVE = 25, FARM = 474; // число: провинция, каста раба, ферма Farm1 новой партии
const src: StateSource = {
  files: diskFiles(), async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const open = async (id: string, t: number): Promise<GameState> =>
  (await openSession(cat, src, parseAddress(`view=play&state=built/${id}&modules=${PLAY_MODULES}&cmd=enterProvince:province=${HOME}&t=${t}`))).state;
const prov = (s: GameState) => s.save.game.realm.provinces.items[HOME];
const slaves = (s: GameState): Man[] => menOf(prov(s).men[0]).filter(m => m.caste === SLAVE);
const hostiles = (s: GameState) => !!provLive(prov(s)).battle?.hostiles;
const carrying = (s: GameState) => slaves(s).filter(m => m.work?.cmd).length;
const site = (s: GameState) => prov(s).buildings.find(b => b.underConstruction)!.index;

describe('замечание 44: состояния каталога этапа 73', () => {
  it('не меньше 10 состояний, все в каталоге', () => {
    expect(SA73_STATES.length).toBeGreaterThanOrEqual(10); // число: критерий 4
    for (const b of SA73_STATES) expect(BUILT_STATES).toContain(b);
  });

  it('мир (sa73-peace), мёртвый чужой (sa73-dead-foe), сдавшийся при входе (sa73-one-sword): тревоги нет — носят', async () => {
    for (const id of ['sa73-peace', 'sa73-dead-foe', 'sa73-one-sword']) {
      const s = await open(id, 40); // число: кадров (< 51 — у сдавшегося бой кончается через 50 кадров, выход в Realm)
      expect(s.screen.kind).toBe('province');
      expect(hostiles(s), id).toBe(false);
      expect(carrying(s), id).toBeGreaterThan(0);
    }
  }, 300_000);

  it('враг вошёл (мечники у края и у склада, испанцы рядом и вдали, 16 на стройке): тревога, никто не носит', async () => {
    for (const id of ['sa73-swords-edge', 'sa73-swords-store', 'sa73-spain-far', 'sa73-spain', 'sa73-site-16']) {
      const s = await open(id, 8); // число: кадров — флаг при входе, ворота логики ≤ 4 кадров
      expect(hostiles(s), id).toBe(true);
      expect(carrying(s), id).toBe(0);
      expect(slaves(s).filter(m => m.unkB1).length, `${id}: картинка груза`).toBe(0);
    }
  }, 300_000);

  it('испанцы вдали (sa73-spain-far), 60 кадров: тревога держится, носильщики стройки идут к ней или внутри', async () => {
    const s = await open('sa73-spain-far', 60); // число: кадров
    expect(hostiles(s)).toBe(true);
    const own = slaves(s).filter(m => m.workBuilding === site(s));
    expect(own.length).toBe(8); // число: «+» ×8
    for (const m of own) {
      const g = m.work?.goal;
      expect(m.building === site(s) || (!!g && 'building' in g && g.building === site(s)), `${m.index}`).toBe(true);
    }
  }, 300_000);

  it('рабы без работы (sa73-free-slaves): стоят, в здания не прячутся', async () => {
    const s0 = await open('sa73-free-slaves', 1), s = await open('sa73-free-slaves', 120); // число: кадров
    expect(hostiles(s)).toBe(true);
    expect(slaves(s).filter(m => m.building).length).toBe(0);
    const at = new Map(slaves(s0).map(m => [m.index, `${m.x},${m.y}`]));
    expect(slaves(s).filter(m => at.get(m.index) !== `${m.x},${m.y}`).map(m => m.index)).toEqual([]);
  }, 300_000);

  it('рабы внутри фермы при тревоге остаются (sa73-farm-inside); ферма захвачена — выходят, своего племени (sa73-farm-captured)', async () => {
    const a = await open('sa73-farm-inside', 60); // число: кадров
    const inA = slaves(a).filter(m => m.workBuilding === FARM);
    expect(inA.length).toBeGreaterThan(0);
    expect(inA.every(m => m.building === FARM)).toBe(true);
    const b0 = await open('sa73-farm-captured', 0), b = await open('sa73-farm-captured', 3); // число: кадров
    const was = menOf(prov(b0).men[0]).filter(m => m.caste === SLAVE && m.building === FARM).map(m => m.index);
    expect(was.length).toBe(inA.length);
    const now = menOf(prov(b).men[0]).filter(m => was.includes(m.index));
    expect(now.length).toBe(was.length); // своего племени
    expect(now.filter(m => m.building === FARM).map(m => m.index)).toEqual([]); // вышли
    expect(prov(b).buildings.find(x => x.index === FARM)!.tribe).toBe(1); // число: племя захватчика
  }, 300_000);
});
