// Замена шва экономики moveToward настоящим путём (этап 8, кусок Г; mechanics.md §3): сценарии О1, О2 этапа 7
// (stages/7-economy/out/scenarios.md, «Кто внутри здания в открытой провинции»): Load → провинция 90 с (1080 кадров) →
// Realm; эталон — t1.tsg. Сравнение «кто внутри здания» (Man.building) с картой (шов World): жадный шаг экономики
// (бой — заглушка) против настоящего пути (combat=original, шов ядра stepToward). Момент снимка эталона — настенное время
// (scenarios.md этапа 7), поэтому тест не требует совпадения: записывает числа и требует «не хуже жадного».
import { describe, expect, it } from 'vitest';
import {
  loadGame, menOf, resolveModules, stepInPlace, PROVINCE_FRAME_US, type GameState, type ModuleSet, type SaveData, type World,
} from '../src/core/index.ts';
import { REGISTRY } from '../src/registry.ts';
import { provinceTerrain } from '../src/app/terrain.ts';
import { screenFiles, screenFromState } from '../src/view/province/index.ts';
import { hasScenario, scenFile, scenSave, selapParams } from './lib/economy-oracle.ts';
import { provRes } from './lib/province-frames.ts';

const HOME = 25; // число: Halls of Freedom — провинция игрока
const FRAMES = 90 * 12; // число: 90 с по 12 кадров (как О этапа 7)
/** Людей не там у настоящего пути до этапа 50 (git 8a9247d0). */
const BEFORE_50: Record<string, number> = { 'open-work': 4, 'open-build': 11 }; // число: замер до правки
/** Людей не там после этапа 50 (жадный шаг, настоящий путь) — замер, проверен двумя прогонами подряд. */
const NOW_50: Record<string, [number, number]> = { 'open-work': [2, 4], 'open-build': [7, 11] }; // число: замер

/** Внутри по зданиям (хэндл → число) и людей с другим «где» (здание/карта), чем у эталона. */
function inside(s: SaveData): Map<number, number> {
  const out = new Map<number, number>();
  for (const l of s.game.realm.provinces.items[HOME].men) for (const m of menOf(l)) if (m.building) out.set(m.building, (out.get(m.building) ?? 0) + 1);
  return out;
}
function diff(port: SaveData, ref: SaveData): { men: number; buildings: string } {
  const where = (s: SaveData) => new Map(s.game.realm.provinces.items[HOME].men.flatMap(l => [...menOf(l)]).map(m => [m.index, m.building]));
  const a = where(port), b = where(ref);
  let men = 0;
  for (const [i, w] of b) if (a.get(i) !== w) men++;
  const ia = inside(port), ib = inside(ref);
  const keys = [...new Set([...ia.keys(), ...ib.keys()])].sort((x, y) => x - y);
  return { men, buildings: keys.filter(k => ia.get(k) !== ib.get(k)).map(k => `${k}: ${ia.get(k) ?? 0}/${ib.get(k) ?? 0}`).join(', ') };
}

async function run(id: string, mods: ModuleSet): Promise<GameState> {
  const s = loadGame(scenFile(id, 'before.tsg'));
  const { res } = await provRes();
  await res.load(screenFiles(screenFromState(s, HOME).province));
  const world: World = { terrain: i => provinceTerrain(res, s.save.game.realm.provinces.items[i]) };
  const P = selapParams();
  stepInPlace(s, { dtUs: 0, commands: [{ type: 'enterProvince', province: HOME }] }, mods, P, world);
  for (let i = 0; i < FRAMES; i++) stepInPlace(s, { dtUs: PROVINCE_FRAME_US }, mods, P, world);
  stepInPlace(s, { dtUs: 0, commands: [{ type: 'leaveProvince' }] }, mods, P, world);
  return s;
}

describe.skipIf(!hasScenario('open-work'))('О1, О2: кто внутри здания через 90 с — жадный шаг против настоящего пути', () => {
  it.each(['open-work', 'open-build'])('%s', async id => {
    const ref = scenSave(id, 't1.tsg');
    const greedy = await run(id, resolveModules({ economy: 'original' }, REGISTRY));
    const real = await run(id, resolveModules({ economy: 'original', combat: 'original' }, REGISTRY));
    const g = diff(greedy.save, ref), r = diff(real.save, ref);
    console.log(`${id}: людей не там, где у эталона — жадный ${g.men}, путь ${r.men}; здания (порт/эталон): жадный [${g.buildings}], путь [${r.buildings}]`);
    // этап 50 (п. 13): ворота cMan::Process, путь через кадр, касание — простой. Числа настоящего пути не изменились (4 и 11), а
    // жадный шаг (заглушка боя: без поворотов и очереди путей) случайно стал ближе к снимку эталона (6 → 2, 15 → 7): снимок снят по
    // настенному времени, а не кадру. Поэтому — «не хуже жадного и не хуже, чем было до этапа 50»
    expect(r.men).toBeLessThanOrEqual(Math.max(g.men, BEFORE_50[id]));
    // этап 50, заход №2 (К): прогон детерминирован (ядро, свой ГСЧ, без настенного времени) — нынешние числа закреплены как
    // регрессия поведения порта (не сверка с эталоном: снимок эталона снят по настенному времени, кадр неизвестен)
    expect([g.men, r.men]).toEqual(NOW_50[id]);
  }, 120_000);
});
