// Этап 42 (доводка): Man_PlaceOnMap 0x8095860 при входе — шов BattleOps.placeOnMap (combat/patrol.ts placeOnMapEnter) 📖
// cMan.c 839–1151 (readable этапа 4): живому — ветка патруля (2 Rnd, место FUN_08151160 расстановки, ST := K34), затем
// Man_GoToWork (cMan.c 7697): патруль — FUN_0809c5e0, FUN_08153f70(…, 1) (сброс from/to), mode 8, status 0xd, счётчик 0x1e;
// иначе FUN_080a0400 «надо охранять» (боец и prov vslot43 — флаг входа FUN_081d7e40(this, 1)) → охрана FUN_080aa450 (mode 7,
// guard := клетка), нет — отдых FUN_080aa400 (mode 6).
import { describe, expect, it } from 'vitest';
import { menOf, paramsFromSelap, resolveModules, rngInit, SELAP_PATH, type EnterCells, type ModuleSet, type GameState, type Man, type ProvinceTerrain, type SimContext } from '../src/core/index.ts';
import { battleOps, isMelee, liveOf, MODE, provLive, STATUS } from '../src/combat/index.ts';
import { provinceTerrain } from '../src/app/terrain.ts';
import { screenFiles, screenFromState } from '../src/view/province/index.ts';
import { loadSave, provRes } from './lib/province-frames.ts';
import { gameFile } from './lib/data.ts';
import { hasScene, replayScene } from './lib/late.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';

const HOME = 25; // число: Halls of Freedom (s3-built)
const params = paramsFromSelap(gameFile(SELAP_PATH));
async function setup(): Promise<{ s: GameState; t: ProvinceTerrain }> {
  const s = loadSave('5-core/saves/s3-built/X.tsg');
  const { res } = await provRes();
  await res.load(screenFiles(screenFromState(s, HOME).province));
  return { s, t: provinceTerrain(res, s.save.game.realm.provinces.items[HOME]) };
}
const ctxOf = (t: ProvinceTerrain): SimContext => ({ params, rng: rngInit(), terrain: () => t, emit: () => {} } as unknown as SimContext);
/** Одиночка-боец ближнего боя без патруля (не в строю — FUN_080a0400 его не отсекает). */
const fighter = (s: GameState): Man => menOf(s.save.game.realm.provinces.items[HOME].men[s.save.game.playerTribe])
  .find(m => m.cur[0] > 0 && m.building === 0 && !m.patrol[0] && isMelee(m)
    && s.save.game.realm.provinces.items[HOME].men[m.tribe].singles.includes(m))!;

describe('b42: Man_PlaceOnMap при входе — Man_GoToWork по флагу входа (B7)', () => {
  const none: EnterCells = { inMen: () => true, free: () => true, search: () => null };
  it('флаг входа 1 — боец встаёт в охрану (mode 7, guard = своя клетка); 0 — отдых (mode 6)', async () => {
    for (const hostiles of [true, false]) {
      const { s, t } = await setup();
      const m = fighter(s);
      expect(m).toBeDefined();
      const ops = battleOps(s, HOME, ctxOf(t))!;
      expect(ops.placeOnMap!(m, none, hostiles)).toBeNull(); // не патрульный — место не меняется
      const lv = liveOf(m);
      expect(provLive(s.save.game.realm.provinces.items[HOME]).battle!.hostiles).toBe(hostiles); // prov vslot43 для FUN_080a0400
      if (hostiles) expect([lv.rt.mode, lv.rt.status, lv.mv.guardX, lv.mv.guardY]).toEqual([MODE.guard, STATUS.stand, m.x, m.y]);
      else expect([lv.rt.mode, lv.rt.status]).toEqual([MODE.rest, STATUS.stand]);
    }
  });
});

describe('b42: Man_PlaceOnMap при входе — ветка патруля (B8, B9)', () => {
  it('патрульный: место — из расстановки (FUN_08151160), ST := K34, mode 8 / 0xd / счётчик 30, rsFrom/rsTo сброшены (FUN_08153f70(…, 1))', async () => {
    const { s, t } = await setup();
    const m = fighter(s);
    const from = { x: m.x, y: m.y };
    const i32 = (v: number) => [v & 0xff, (v >> 8) & 0xff, 0, 0]; // число: i32 LE (клетки < 65536)
    m.patrol = [1, 0, ...i32(from.x), ...i32(from.y), ...i32(from.x + 9), ...i32(from.y + 6)]; // число: флаг, индекс, A, B (+0x189)
    const ctx = ctxOf(t);
    const ops = battleOps(s, HOME, ctx)!;
    const asked: [number, number][] = [];
    const to = { x: from.x + 3, y: from.y }; // число: соседняя клетка — ответ расстановки
    const cells: EnterCells = { inMen: () => true, free: () => true, search: (x, y) => { asked.push([x, y]); return to; } };
    const n0 = ctx.rng.count;
    const f = ops.placeOnMap!(m, cells, true);
    const lv = liveOf(m);
    expect(ctx.rng.count - n0).toBe(2); // число: ⌊2·Rnd⌋ и k = ⌊Rnd·(len − 1)⌋
    expect(asked.length).toBe(1);
    expect(f).toEqual(to);
    expect([m.x, m.y]).toEqual([from.x, from.y]); // место ставит расстановка (placemen put), не шов
    expect(m.cur[1]).toBe(Math.trunc((m.max[1] * params.MIN_WALK_STAMINA_PERCENT) / 100)); // число: K34, проценты
    expect([lv.rt.mode, lv.rt.status, lv.mv.findRouteCounter]).toEqual([MODE.patrol, STATUS.stand, 30]); // число: 0x1e (cMan.c 7724)
    expect([lv.mv.rsFromX, lv.mv.rsFromY, lv.mv.rsToX, lv.mv.rsToY]).toEqual([-1, -1, -1, -1]); // число: FUN_08153f70(…, 1)
  });
});

// Ядро (core/step.ts): шов placeOnMap зовётся при входе и без шва экономики (takeWorker) — например, в лаборатории с заглушкой
// экономики. До этапа 42 хуки расстановки собирались только при takeWorker.
describe.skipIf(!hasScene('m11'))('b42: вход — Man_PlaceOnMap и при заглушке экономики (core/step.ts)', () => {
  it('m11 с заглушкой экономики: 29 патрульных после входа — mode 8, причина места 3, ST — K34 входа', { timeout: 600_000 }, async () => {
    const full = resolveModules(PLAY_MODULES, REGISTRY);
    const mods = { ...full, economy: resolveModules({}).economy } as ModuleSet;
    const got: string[] = [];
    const STOP = new Error('вход сверен');
    // ST := K34 при входе, затем отдых кадра 1 (такт входа исполняет кадр 1): K34 ≤ ST ≤ K34 + REST_STAMINA (как P1 этапа 17 ✅ 9600 → 9647)
    const st = (m: Man) => { const d = m.cur[1] - Math.trunc((m.max[1] * params.MIN_WALK_STAMINA_PERCENT) / 100); return d >= 0 && d <= params.REST_STAMINA ? 'K34' : `ST${m.cur[1]}`; }; // число: проценты
    await replayScene('m11', { mods, onEnter: (s, prov) => {
      for (const l of s.save.game.realm.provinces.items[prov].men) for (const m of l ? menOf(l) : []) {
        if (m.patrol[0] && m.cur[0] > 0) got.push(`${m.combat ? liveOf(m).rt.mode : -1}:${m.voidPosReason}:${st(m)}`);
      }
      throw STOP; // дальше сцена не нужна
    } }).catch(e => { if (e !== STOP) throw e; });
    expect(got.length).toBe(29); // число: ✅ 29 патрульных m11
    expect([...new Set(got)]).toEqual(['8:3:K34']); // число: mode 8, причина места 3, ST — K34 входа
  });
});
