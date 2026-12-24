// Этап 93: «разрушить» (vslot59) против записей эталона work/93-spain-ruins (съёмка — stages/93-spain-ruins/src: mk-start.ts,
// oracle93.py; память игры по кадрам blds.jsonl и after.tsg) и сцен этапа 28 (lose-spain — Realm, m6 — Dragon1). Порт ведёт ту
// же партию теми же командами; сравнение построек — побитовое: тип, племя, стадия, стройка, снос, единица стройки, needLeft,
// запасы, назначенные, сколько внутри; полная цена +0x15c из памяти игры = costOf; capacity — в after.tsg (этап 95).
import { bldDiffs, showBld } from './lib/bld-fields.ts';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BUILDING_TYPES, costOf, loadGame, menOf, PROVINCE_FRAME_US, ruinsNothing, stepInPlace,
  type Building, type Command, type GameState, type Province,
} from '../src/core/index.ts';
import { selap } from './lib/economy.ts';
import { workDir } from './lib/data.ts';
import { hasRecord, hasScene, replayScene, sceneDir } from './lib/late.ts';
import { playMods, playWorld } from './playthrough/lib/play.ts';

const P = selap(), W = join(workDir(), '93-spain-ruins');
interface Bld {
  tribe: number; stage: number; underConstruction: number; demolish: number; res: number; ticks: number; menInside: number;
  stock: number[]; needLeft: number[]; cost: number[]; assigned: Record<string, number>;
}
interface Row { at: string; f: number; owner: number; blds?: Record<string, Bld>; men: Record<string, [number, number, number]>; day?: number }
interface Meta { ok: boolean; frame0: number; framesSeen: number; day: number; dayAfter: number }
const has = (n: string): boolean => existsSync(join(W, n, 'after.tsg'));
const rowsOf = (n: string): Row[] => readFileSync(join(W, n, 'blds.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l) as Row).filter(r => r.blds);
const metaOf = (n: string): Meta => JSON.parse(readFileSync(join(W, n, 'meta.json'), 'utf8')) as Meta;
const load = (n: string, f: string): GameState => loadGame(new Uint8Array(readFileSync(join(W, n, f))));
const prov = (s: GameState, i: number): Province => s.save.game.realm.provinces.items[i];
const isTent = (type: number): boolean => BUILDING_TYPES[type] === 'Tent';

const mine = (b: Building) => ({
  tribe: b.tribe, stage: b.stage, uc: b.underConstruction, demolish: b.unkB9, res: b.constructResource, ticks: b.constructTicksLeft,
  inside: b.menInside, stock: [...b.stock], needLeft: [...b.needLeft], cost: costOf(b.type, P),
  assigned: Object.fromEntries(b.assignedMen.flatMap((n, c) => (n ? [[c, n]] : []))),
});
const theirs = (b: Bld) => ({
  tribe: b.tribe, stage: b.stage, uc: b.underConstruction, demolish: b.demolish, res: b.res, ticks: b.ticks,
  inside: b.menInside, stock: b.stock, needLeft: b.needLeft, cost: b.cost, assigned: b.assigned,
});
/** Все постройки провинции порта = строке записи. Tent (палатка лагеря) убирается у порта раньше — отдельно, vslot59 у неё пустой. */
function same(p: Province, r: Row, what: string): void {
  expect(p.owner, what).toBe(r.owner);
  const port = p.buildings.filter(b => !isTent(b.type)), tents = new Set(p.buildings.filter(b => isTent(b.type)).map(b => b.index));
  for (const b of port) { expect(r.blds![b.index], `${what} ${b.index}`).toBeDefined(); expect(mine(b), `${what} ${BUILDING_TYPES[b.type]} ${b.index}`).toEqual(theirs(r.blds![b.index])); }
  expect(Object.keys(r.blds!).map(Number).filter(i => !port.some(b => b.index === i) && !tents.has(i)).length, what).toBeLessThanOrEqual(1); // число: одна палатка старта
}
/** Поля построек after.tsg эталона = порту после выхода; capacity — с этапа 95 (в blds.jsonl её нет: по памяти — capacity-95.test.ts). */
function sameTsg(p: Province, o: Province, what: string): void {
  const key = (b: Building) => ({ index: b.index, type: BUILDING_TYPES[b.type], x: b.x, y: b.y, capacity: b.capacity, ...mine(b), cost: 0 });
  expect(p.buildings.map(key), what).toEqual(o.buildings.map(key));
}
async function player(n: string, provinces: number[]) {
  const s = load(n, 'start.tsg'), world = await playWorld(s, provinces), mods = playMods();
  mods.economy.loaded?.(s, P); // загрузка сохранения (createRunner): InitCommon ставит capacity по типу — Farm3 старта 30 → 60 (этап 95)
  return { s, step: (dtUs: number, commands: Command[] = []) => stepInPlace(s, { dtUs, commands }, mods, P, world) };
}

describe('вход в провинцию испанцев (cProvince::vslot1 → vslot59) = эталон', () => {
  for (const n of ['enter', 'enter-men']) {
    it.skipIf(!has(n))(`${n}: 41, каждый снимок памяти и after.tsg`, { timeout: 300_000 }, async () => {
      const PROV = 41, rows = rowsOf(n), meta = metaOf(n), { s, step } = await player(n, [PROV]); // число: Lizard Harbour
      const before = structuredClone(prov(s, PROV).buildings);
      same(prov(s, PROV), rows[0], 'до входа');
      step(0, [{ type: 'enterProvince', province: PROV }]);
      let seen = 0;
      for (let f = 0; f <= meta.framesSeen; f++) {
        const r = rows.filter(x => x.at === 'prov' && x.f - meta.frame0 === f).at(-1);
        if (r) { same(prov(s, PROV), r, `кадр ${f}`); seen++; }
        if (f < meta.framesSeen) step(PROVINCE_FRAME_US);
      }
      expect(seen).toBeGreaterThanOrEqual(2); // число: испанская и уже отбитая
      if (n === 'enter-men') { // рабы испанцев: внутри погибли, снаружи живы ✅
        expect(rows.find(x => x.at === 'prov')!.men['0:25']).toEqual([6, 0, 6]); // число: живые снаружи, внутри, мёртвые
        expect(before.reduce((a, b) => a + b.menInside, 0)).toBe(6); // число: внутри было шестеро
      }
      step(0, [{ type: 'leaveProvince' }]);
      const o = load(n, 'after.tsg');
      sameTsg(prov(s, PROV), prov(o, PROV), 'after.tsg'); expect(showBld(bldDiffs(s.save, o.save))).toBe(''); /* все поля построек — этап 95 */
      expect(prov(s, PROV).men.map(l => menOf(l).length)).toEqual(prov(o, PROV).men.map(l => menOf(l).length));
      // все 16 типов с пустым vslot59 на месте; у остальных есть и урезанный, и не тронутый needLeft (выше и ниже 70 %)
      const now = new Map(prov(o, PROV).buildings.map(b => [b.index, b]));
      const none = before.filter(b => ruinsNothing(b.type)), hit = before.filter(b => !ruinsNothing(b.type) && b.needLeft.some(v => v));
      expect(new Set(none.map(b => b.type)).size).toBe(16); // число: типов
      expect(hit.some(b => now.get(b.index)!.needLeft.join() === b.needLeft.join())).toBe(true);
      expect(hit.some(b => now.get(b.index)!.needLeft.join() !== b.needLeft.join())).toBe(true);
    });
  }
});

describe('захват испанцами в открытой провинции (Province_ChangeOwner, +0x50 = 0, to = 6) = эталон', () => {
  // бой покадрово с записью не совпадает (капитуляция и конец боя у порта — в другом кадре); сверяется то, что делает захват
  const FRAMES = 6000; // число: предел кадров боя (эталон — 2641 и 2547)
  for (const n of ['capture', 'capture-pop']) {
    it.skipIf(!has(n))(`${n}: 25, после конца боя и after.tsg`, { timeout: 600_000 }, async () => {
      const PROV = 25, rows = rowsOf(n), { s, step } = await player(n, [PROV]); // число: Halls of Freedom
      same(prov(s, PROV), rows[0], 'до входа');
      expect(rows.filter(r => r.owner === 0).every(r => Object.values(r.blds!).every((b, i) => b.needLeft.join() === Object.values(rows[0].blds!)[i].needLeft.join()))).toBe(true); // до захвата не режется
      step(0, [{ type: 'enterProvince', province: PROV }]);
      for (let f = 0; f < FRAMES && prov(s, PROV).owner !== 6; f++) step(PROVINCE_FRAME_US); // число: испанцы
      same(prov(s, PROV), rows.find(r => r.owner === 6)!, 'захвачена'); // число: испанцы
      if (s.screen.kind === 'province') step(0, [{ type: 'leaveProvince' }]);
      const o = load(n, 'after.tsg');
      sameTsg(prov(s, PROV), prov(o, PROV), 'after.tsg'); expect(showBld(bldDiffs(s.save, o.save))).toBe(''); /* все поля построек — этап 95 */
    });
  }
});

describe('Dragon1 и Realm = эталон', () => {
  it.skipIf(!has('dragon'))('dragon: 43, cMissionTimer_Dragon1::Fire 0x82134e0', { timeout: 300_000 }, async () => {
    const PROV = 43, rows = rowsOf('dragon'), meta = metaOf('dragon'), { s, step } = await player('dragon', [PROV]); // число: Forbidden Valley
    same(prov(s, PROV), rows[0], 'до');
    for (let k = 0; k < 40 && s.save.game.realm.day < meta.dayAfter; k++) { s.timer.locks = 0; step(s.save.game.realm.msPerDay * 1000); } // число: предел шагов; мс → мкс
    expect(s.save.game.realm.day).toBe(meta.dayAfter);
    same(prov(s, PROV), rows.at(-1)!, 'после');
    sameTsg(prov(s, PROV), prov(load('dragon', 'after.tsg'), PROV), 'after.tsg'); expect(showBld(bldDiffs(s.save, load('dragon', 'after.tsg').save))).toBe(''); /* все поля построек — этап 95 */
  });
  for (const [id, PROV] of [['lose-spain', 25], ['m6', 43]] as const) { // число: провинции сцен этапа 28
    it.skipIf(!hasRecord(id) || !hasScene(id))(`${id} (этап 28): needLeft, стадия, запасы ${PROV} = after.tsg`, { timeout: 600_000 }, async () => {
      const o = loadGame(new Uint8Array(readFileSync(join(sceneDir(id), 'after.tsg'))));
      const run = await replayScene(id);
      const key = (b: Building) => [b.index, BUILDING_TYPES[b.type], b.stage, b.underConstruction, b.needLeft.join(), b.stock.join()];
      expect(prov(run.s, PROV).buildings.map(key)).toEqual(prov(o, PROV).buildings.map(key));
    });
  }
});
