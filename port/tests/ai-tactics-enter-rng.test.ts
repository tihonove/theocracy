// Этап 17, кусок Б2: ГСЧ подготовки карты при входе в провинцию ИИ — вывод из кода (tests/lib/enter-rng.ts,
// stages/17-ai-tactics/out/notes-enter-rng.md) против чисел, подобранных этапом 11 по записям эталона enter-* (1682 вызова
// в провинции 31, 1333 — в 32; tests/ai-oracle-enter.test.ts MAP_PREP).
import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES, rngNext } from '../src/core/index.ts';
import { aiDescr, spawnArmy } from '../src/ai/index.ts';
import { leavePositions } from '../src/economy/place.ts';
import { animPath, mapPath } from '../src/view/province/scene.ts';
import { aiJson, hasAi, vehicle } from './lib/ai-oracle.ts';
import { aiCtx } from './lib/ai.ts';
import { provRes } from './lib/province-frames.ts';
import { mapPrepRng } from './lib/enter-rng.ts';

const BEFORE_SPAWN = 2; // число: вызовов до AISpawnArmy — не в vslot1 (notes-enter-rng.md), как ai-oracle-enter.test.ts
const FITTED: Record<number, number> = { 31: 1682, 32: 1333 }; // число: подбор этапа 11 по сытости рабочих (✅ все 20 / 34 подряд)
const CASE = [['enter-31-escape', 31, 'before.tsg'], ['enter-31-emulate', 31, 'before.tsg'], ['enter-32-escape', 32, 'arrived.tsg']] as const;
const TENT = BUILDING_TYPES.indexOf('Tent');

describe.each(CASE.filter(([id]) => hasAi(id, 'meta.json')))('%s: ГСЧ подготовки карты (провинция %i)', (id, prov, f) => {
  it('анимации карты + птицы + места выхода построек = числу, подобранному по записи', async () => {
    const s = vehicle(id, f, '-');
    s.rng.main = { ...aiJson<{ rngBefore: { count: number; x: number } }>(id, 'meta.json').rngBefore };
    for (let k = 0; k < BEFORE_SPAWN; k++) rngNext(s.rng.main);
    const ctx = aiCtx(s);
    spawnArmy(s, s.save.game.empireAI[1]!, aiDescr(ctx, 1)!, prov, ctx); // число: Axocopan
    const p = s.save.game.realm.provinces.items[prov];
    const { res } = await provRes();
    await res.load([mapPath(p), animPath(p)]);
    const map = res.map(mapPath(p));
    const n = mapPrepRng({ ...s.rng.main }, {
      w: map.width - 1, h: map.height, // cProvince width = ширина .map − 1 (как cMap::SetupMap)
      animStartModes: res.has(animPath(p)) ? res.mapAnim(animPath(p))!.entries.map(e => e.startMode) : [],
      leaveCounts: p.buildings.filter(b => b.type !== TENT).map(b => leavePositions(b.type).length),
    });
    expect(n).toBe(FITTED[prov]);
  });
});
