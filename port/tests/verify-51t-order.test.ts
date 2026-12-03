// Этап 51, кусок Т, критерий 12: порядок событий живого тумана, который сцены эталона t-fogwalk* не различают, — закреплён по
// коду (📖): шаг глаза — FUN_08075270 (сначала −1 клеткам, ушедшим из круга, затем +1 новым: FUN_08075140(…, −1, список dir^4),
// затем (…, +1, список dir)); смена радиуса — Man_UpdateVision 0x8093cd0 (vslot33 снятие, затем vslot32 постановка); радиус —
// min(обзор, CAP_VISION). Прогон: провинция 25 новой партии, постройки чужие (племя 3), один свой глаз ходит по клеткам людей
// случайно (свой ГСЧ теста) через траву и лес; итог по шагам (+0x11, +0x15 всех построек) — отпечаток, снятый с порта
// после сверки t-fogwalk (= эталону кадр в кадр). Мутация порядка меняет отпечаток.
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { defaultParams, fogSync, menOf, newGame, PROVINCE_FRAME_US, type Man } from '../src/core/index.ts';
import { fogFrame } from '../src/combat/fog.ts';
import { FOOTPRINTS } from '../src/economy/index.ts';
import { gameFile } from './lib/data.ts';
import { playWorld } from './playthrough/lib/play.ts';

const PROV = 25, FOE = 3, MSTORE = 18; // число: провинция новой партии; чужое племя; тип Mstore
const PAIR = [[1000, 42, 86], [1001, 43, 88]] as const; // число: номера и клетки новых построек (сцена t-fogwalk)

async function walk(seed: number, steps: number, vision: number): Promise<string> {
  const s = newGame(gameFile('data/campaign/init.dat'));
  const g = s.save.game, p = g.realm.provinces.items[PROV];
  const world = await playWorld(s, [PROV]);
  for (const b of p.buildings) b.tribe = FOE;
  const own = p.men.flatMap(l => [...menOf(l)]).filter(m => m.tribe === g.playerTribe && m.building === 0);
  const eye = own[0] as Man;
  for (const m of own.slice(1)) m.building = p.buildings[0].index; // остальные — в постройке (кругов нет)
  eye.visionBase = vision;
  const tmpl = p.buildings.find(b => b.type === MSTORE)!;
  for (const [i, bx, by] of PAIR) p.buildings.push({ ...structuredClone(tmpl), index: i, x: bx, y: by, tribe: FOE }); // две чужие Mstore вплотную (как t-fogwalk)
  const box = { x0: PAIR[0][1] * 3 - 20, x1: PAIR[1][1] * 3 + 26, y0: PAIR[0][2] * 3 - 30, y1: PAIR[1][2] * 3 + 36 }; // число: окно прохода, клетки людей
  eye.x = box.x1; eye.y = box.y1;
  s.screen = { ...s.screen, kind: 'province', province: PROV, frames: 0 } as typeof s.screen;
  const ctx = { terrain: (i: number) => world.terrain(i, true), params: defaultParams(), buildingMask: (b: { type: number }) => FOOTPRINTS[b.type].mask } as never;
  let x = seed >>> 0;
  const rnd = (n: number) => { x = (Math.imul(x, 1103515245) + 12345) >>> 0; return (x >>> 16) % n; }; // число: ЛКГ теста
  const h = createHash('sha256');
  for (let k = 0; k < steps; k++) {
    (s.screen as { frames: number }).frames = k;
    fogFrame(s, PROV, ctx);
    const lf = p.fogLive!;
    h.update(JSON.stringify([lf.bCount, lf.lit]));
    const dx = rnd(3) - 1, dy = rnd(3) - 1;
    eye.x = Math.max(box.x0, Math.min(box.x1, eye.x + dx)); eye.y = Math.max(box.y0, Math.min(box.y1, eye.y + 2 * dy)); // число: шаг по y — две строки людей
  }
  void PROVINCE_FRAME_US; void fogSync;
  return h.digest('hex').slice(0, 16);
}

describe('этап 51, кр. 12: порядок событий живого тумана (📖)', () => {
  it('случайный проход глаза у чужих построек — отпечаток засветки', async () => {
    const got = [await walk(1, 1500, 8), await walk(7, 1500, 8), await walk(3, 1500, 30)];
    expect(got).toEqual(GOLD);
  }, 300_000);
});

const GOLD: string[] = ['2787f6918cf36e26', '68c745721f9ef1bd', '134f5ea3777db6b9']; // снято с порта после сверки t-fogwalk (= эталону кадр в кадр)
