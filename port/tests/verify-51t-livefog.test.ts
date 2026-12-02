// Этап 51, кусок Т, критерий 12: живой туман (core/fog.ts liveFogNew / fogSync) — свойства на провинции 25 новой партии.
// Сверка с эталоном по кадрам — tests/verify-51t-fog.test.ts (сцены t-fogwalk*). Разбор — stages/51-verify-tails-2/out/part-t-fog.md.
import { describe, expect, it } from 'vitest';
import { countFog, FOG_BUILDING_VISION, fogSync, liveFogNew, liveVisibility, menOf, newGame, sameSide, type FogCount, type Man } from '../src/core/index.ts';
import { FOOTPRINTS } from '../src/economy/index.ts';
import { sceneMap, screenFiles, screenFromState, screenVisibility } from '../src/view/province/index.ts';
import { provRes } from './lib/province-frames.ts';
import { gameFile } from './lib/data.ts';

const PROV = 25; // число: провинция игрока новой партии

async function setup() {
  const s = newGame(gameFile('data/campaign/init.dat'));
  const p = s.save.game.realm.provinces.items[PROV];
  const { res } = await provRes();
  await res.load(screenFiles(p));
  const grid = sceneMap(res, p).grid;
  const inp: FogCount = { province: p, grid, tribes: s.save.game.tribes, playerTribe: s.save.game.playerTribe, buildingVision: FOG_BUILDING_VISION,
    mask: b => FOOTPRINTS[b.type].mask, radius: m => Math.min(m.visionBase, 20) }; // число: CAP_VISION
  const own = [...p.men.flatMap(l => [...menOf(l)])].filter(m => m.building === 0 && sameSide(inp.tribes, inp.playerTribe, m.tribe));
  return { s, p, inp, own };
}
const cells = (v: { count: ArrayLike<number> }) => Array.from(v.count);

describe('этап 51, кр. 12: живой туман', () => {
  it('с нуля = countFog (клетки, стороны, засветка, владельцы)', async () => {
    const { inp } = await setup();
    const lf = liveFogNew(inp, 5), v = countFog(inp), lv = liveVisibility(lf, inp.grid);
    expect(cells(lv)).toEqual(cells(v));
    expect(Array.from(lv.sides)).toEqual(Array.from(v.sides));
    expect(Array.from(lv.litBuilding)).toEqual(Array.from(v.litBuilding));
    expect(Array.from(lv.owner)).toEqual(Array.from(v.owner));
    expect(JSON.parse(JSON.stringify(lf))).toEqual(lf); // живёт в состоянии — сериализуемо JSON
  });

  it('шаг своего: снять старый круг, поставить новый — клетки = сумме кругов по местам', async () => {
    const { inp, own } = await setup();
    let lf = liveFogNew(inp, 1);
    const m = own[0] as Man;
    for (let k = 2; k < 12; k++) {
      m.x += 1; m.y += 2; // идёт вправо-вниз
      const prev = lf;
      lf = fogSync(lf, inp, k);
      expect(lf).toBe(prev); // ведётся на месте, не заново
      expect(lf.men[m.index]).toEqual([m.x, m.y, Math.min(m.visionBase, 20)]); // число: CAP_VISION
      expect(lf.count).toEqual(cells(countFog(inp)));
      expect(lf.frame).toBe(k);
    }
  });

  it('пропуск кадра или смена построек — счёт заново', async () => {
    const { inp, own, p } = await setup();
    const lf = liveFogNew(inp, 1);
    own[0].x += 3;
    const a = fogSync(lf, inp, 3); // кадр 2 пропущен
    expect(a).not.toBe(lf);
    expect(a.count).toEqual(cells(countFog(inp)));
    const b = fogSync(a, inp, 4);
    expect(b).toBe(a);
    p.buildings[0].tribe = 3; // постройка сменила хозяина — base другой
    const c = fogSync(b, inp, 5);
    expect(c).not.toBe(b);
    expect(c.lit).toEqual(Array.from(countFog(inp).litBuilding));
  });

  it('ушёл с карты (в постройку) — круг снят; ушёл из списков — тоже', async () => {
    const { inp, own, p } = await setup();
    let lf = liveFogNew(inp, 1);
    own[0].building = p.buildings[0].index;
    lf = fogSync(lf, inp, 2);
    expect(lf.men[own[0].index]).toBeUndefined();
    expect(lf.count).toEqual(cells(countFog(inp)));
    const i = own.slice(1).find(m => p.men.some(l => l?.singles.includes(m)))!.index; // одиночка
    for (const l of p.men) if (l) l.singles = l.singles.filter(m => m.index !== i);
    lf = fogSync(lf, inp, 3);
    expect(lf.men[i]).toBeUndefined();
    expect(lf.count).toEqual(cells(countFog(inp)));
  });

  it('круги Nature1: поставлен, сменился, снят', async () => {
    const { inp, own } = await setup();
    let lf = liveFogNew(inp, 1);
    const e = { x: own[0].x + 30, y: own[0].y + 60, r: 6, n: 1 }; // число: круг вдали от своих
    lf = fogSync(lf, { ...inp, eyes: [e] }, 2);
    expect(lf.count).toEqual(cells(countFog({ ...inp, eyes: [e] })));
    const e2 = { ...e, n: 2 };
    lf = fogSync(lf, { ...inp, eyes: [e2] }, 3);
    expect(lf.count).toEqual(cells(countFog({ ...inp, eyes: [e2] })));
    lf = fogSync(lf, { ...inp, eyes: [] }, 4);
    expect(lf.count).toEqual(cells(countFog(inp)));
    expect(lf.eyes).toEqual([]);
  });

  it('вид берёт живой туман, если ключ совпал; иначе — сумма кругов', async () => {
    const { s, p, inp } = await setup();
    const { res } = await provRes();
    p.fogLive = liveFogNew(inp, 1);
    p.fogLive.lit[0] = 1 - p.fogLive.lit[0]; // живой туман «помнит» иначе, чем счёт с нуля
    const v = screenVisibility(res, screenFromState(s, PROV))!;
    expect(v.litBuilding[0]).toBe(p.fogLive.lit[0]);
    p.fogLive = { ...p.fogLive, key: 'другой' };
    const w = screenVisibility(res, screenFromState(s, PROV))!;
    expect(w.litBuilding[0]).toBe(countFog(inp).litBuilding[0]);
  });
});
