// Этап 93: «разрушить» (bld vslot59, core/ruin.ts) — юнит на каждый случай (stages/93-spain-ruins/out/research.md, таблица) и
// состояния лаборатории built/r93-*. Сверки с записями эталона — tests/ruin-93-oracle.test.ts.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  addToSlots, BUILDING_TYPES, CASTES, costOf, loadGame, menOf, resolveModules, ruinBuilding, ruinsNothing, saveGame, stepInPlace,
  type Building, type GameState, type Man, type Province,
} from '../src/core/index.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { parseAddress } from '../src/lab/address.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { openSession } from '../src/lab/session.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { R93_STATES } from '../states/built/ruins-93.ts';
import { selap, start } from './lib/economy.ts';

const P = selap(), HOME = 25, SPAIN = 6, SLAVE = CASTES.indexOf('Slave'); // число: провинция игрока, испанцы
const home = (s: GameState): Province => s.save.game.realm.provinces.items[HOME];
/** 70 % цены вниз — cost·0x46/100 (cBuilding::vslot59 0x81b8600). */
const cap = (type: number): number[] => costOf(type, P).map(v => Math.floor((v * 70) / 100)); // число: 0x46 / 100

describe('ruinBuilding — cBuilding::vslot59 0x81b8600 (stages/93-spain-ruins/out/research.md)', () => {
  it('needLeft := min(needLeft, цена·70/100) у каждого типа; единица стройки (constructResource, ticks) не трогается', () => {
    const p = home(start()), proto = p.buildings[0];
    let n = 0;
    BUILDING_TYPES.forEach((name, type) => {
      const full = costOf(type, P);
      for (const left of [full, full.map(v => Math.trunc(v * 0.9)), full.map(v => Math.trunc(v * 0.3)), full.map(() => 0)]) { // число: доли
        const b: Building = { ...structuredClone(proto), type, stage: 1, underConstruction: 1, unkB9: 1, constructResource: 2, constructTicksLeft: 5, needLeft: [...left] };
        const hit = ruinBuilding(p, b, P);
        expect(hit, name).toBe(!ruinsNothing(type));
        expect(b.needLeft, name).toEqual(hit ? left.map((v, r) => Math.min(v, cap(type)[r])) : left);
        expect([b.constructResource, b.constructTicksLeft, b.unkB9, b.stage], name).toEqual(hit ? [2, 5, 0, 3] : [2, 5, 1, 1]);
        n++;
      }
    });
    expect(n).toBe(BUILDING_TYPES.length * 4); // число: четыре доли
    // числа записи: Boathouse 210 → 147, Farm1 120 → 84, Hut 100 → 70 ✅ сцены enter, capture
    expect(['Boathouse', 'Farm1', 'Hut'].map(t => cap(BUILDING_TYPES.indexOf(t))[2])).toEqual([147, 84, 70]); // число: дерево
  });

  const staffed = () => {
    const s = start(), p = home(s), b = p.buildings[0], other = p.buildings[2];
    const [inside, outside, elsewhere, stranger] = p.men[0].singles.filter(m => m.caste === SLAVE);
    for (const m of [inside, outside, elsewhere]) { m.workBuilding = b.index; b.assignedMen[SLAVE]++; }
    stranger.workBuilding = other.index; other.assignedMen[SLAVE]++;
    inside.building = b.index; addToSlots(b, inside.index); b.menInside++;
    elsewhere.building = other.index; addToSlots(other, elsewhere.index); other.menInside++;
    return { s, p, b, other, inside, outside, elsewhere, stranger };
  };

  it('люди внутри погибают (Man_Die 0x8098980), приписанные сняты с работы (vslot61), чужие работники — нет', () => {
    const { p, b, other, inside, outside, elsewhere, stranger } = staffed();
    ruinBuilding(p, b, P);
    expect([inside.cur[0], inside.building, inside.workBuilding]).toEqual([0, 0, 0]);
    expect([outside.workBuilding, elsewhere.workBuilding, stranger.workBuilding]).toEqual([0, 0, other.index]);
    expect(outside.cur[0]).toBeGreaterThan(0);
    expect([b.assignedMen[SLAVE], b.menInside, b.workers.length]).toEqual([0, 0, 0]);
    expect([elsewhere.building, other.menInside]).toEqual([other.index, 1]);
  });

  it('хуки: Man_Die — внутри по порядку слотов, «без работы» — каждому снятому', () => {
    const { p, b, inside, outside, elsewhere } = staffed();
    const second = p.men[0].singles.filter(m => m.caste === SLAVE).at(-1)!;
    second.building = b.index; b.workers = [second.index, inside.index]; b.menInside = 2; // число: порядок слотов — обратный списку
    const died: number[] = [], off: number[] = [];
    ruinBuilding(p, b, P, { die: m => { died.push(m.index); m.cur[0] = 0; m.workBuilding = 0; }, offWork: m => off.push(m.index) });
    expect(died).toEqual([second.index, inside.index]);
    expect(off).toEqual([outside.index, elsewhere.index]);
  });

  it('у типа с пустым vslot59 (Quarry) работники и запасы остаются', () => {
    const s = start(), p = home(s), q = p.buildings.find(b => BUILDING_TYPES[b.type] === 'Quarry')!;
    const m = p.men[0].singles.find(x => x.caste === SLAVE)!;
    m.workBuilding = m.building = q.index; q.assignedMen[SLAVE]++; addToSlots(q, m.index); q.menInside++;
    const was = structuredClone(q);
    expect(ruinBuilding(p, q, P)).toBe(false);
    expect(q).toEqual(was);
    expect(m.cur[0]).toBeGreaterThan(0);
  });
});

describe('случаи: кто и когда зовёт vslot59', () => {
  const mods = resolveModules(PLAY_MODULES, REGISTRY);
  it('Realm, Province_ChangeOwner 0x81d6570 к 6: needLeft ≤ 70 % цены, люди внутри погибают; к 4 — без изменений', () => {
    for (const to of [SPAIN, 4]) { // число: испанцы, Iztahuacan
      const s = start(), p = home(s), b = p.buildings[0], m = p.men[0].singles.find(x => x.caste === SLAVE)!;
      m.building = m.workBuilding = b.index; b.assignedMen[SLAVE]++; addToSlots(b, m.index); b.menInside++;
      const left = p.buildings.map(x => [...x.needLeft]);
      stepInPlace(s, { dtUs: 0, commands: [{ type: 'provinceChangeOwner', province: HOME, tribe: to }] }, mods, P);
      expect(p.owner).toBe(to);
      expect(p.buildings.map(x => x.needLeft)).toEqual(p.buildings.map((x, i) => (to === SPAIN && !ruinsNothing(x.type) ? left[i].map((v, r) => Math.min(v, cap(x.type)[r])) : left[i])));
      const same = p.men.flatMap(l => menOf(l)).find(x => x.index === m.index)!; // погибший — призрак в списке, номер занят (этап 104)
      expect([same.doing === 10, same.cur[0] > 0]).toEqual(to === SPAIN ? [true, false] : [false, true]); // число: призрак
    }
  });
});

const src: StateSource = {
  files: diskFiles(), async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const open = async (id: string, cmd = '', t = cmd ? 1 : 0): Promise<GameState> =>
  (await openSession(cat, src, parseAddress(`view=play&state=built/${id}&modules=${PLAY_MODULES}${cmd && `&cmd=${cmd}`}&t=${t}`))).state;
const PROV: Record<string, number> = { 'r93-capture': 25, 'r93-realm': 25 }; // число: провинции состояний; остальные — 41
const provOf = (s: GameState, id: string): Province => s.save.game.realm.provinces.items[PROV[id] ?? 41]; // число: Lizard Harbour
const enter = (id: string): string => `enterProvince:province=${PROV[id] ?? 41}`; // число: Lizard Harbour
const ruined = (b: Building): boolean => b.stage === 3 && b.underConstruction === 1 && b.stock.every(v => v === 0); // число: стадия развалин

describe('состояния лаборатории built/r93-*', () => {
  it('не меньше 5, все в каталоге; .tsg туда-обратно цел (формат сохранения не менялся)', async () => {
    expect(R93_STATES.length).toBeGreaterThanOrEqual(5); // число: критерий 3
    for (const b of R93_STATES) {
      expect(BUILT_STATES).toContain(b);
      const s = await open(b.id), back = loadGame(saveGame(s));
      expect(provOf(back, b.id).buildings.map(({ work: _, ...x }) => x), b.id).toEqual(provOf(s, b.id).buildings.map(({ work: _, ...x }) => x));
    }
  }, 300_000);

  it('вход в провинцию испанцев (cProvince::vslot1 0x81c81d0): r93-enter, r93-enter-men, r93-mines', async () => {
    for (const id of ['r93-enter', 'r93-enter-men', 'r93-mines']) {
      const a = provOf(await open(id), id), s = await open(id, enter(id)), b = provOf(s, id);
      expect(s.screen.kind).toBe('province');
      b.buildings.forEach((x, i) => {
        const was = a.buildings[i], none = ruinsNothing(x.type), what = `${id} ${BUILDING_TYPES[x.type]} ${x.index}`;
        expect(ruined(x), what).toBe(!none);
        expect(x.needLeft, what).toEqual(none ? was.needLeft : was.needLeft.map((v, r) => Math.min(v, cap(x.type)[r])));
        if (none) expect([x.stage, x.stock], what).toEqual([was.stage, was.stock]);
      });
      expect(b.buildings.filter(x => ruinsNothing(x.type)).length).toBe(id === 'r93-mines' ? 3 : 0); // число: три постройки
      const slaves: Man[] = menOf(b.men[SPAIN]).filter(m => m.caste === SLAVE);
      expect([slaves.filter(m => m.cur[0] > 0).length, slaves.filter(m => m.workBuilding).length]).toEqual(id === 'r93-enter-men' ? [6, 0] : [0, 0]); // число: шестеро снаружи живы
    }
  }, 300_000);

  it('вход в свою провинцию (r93-ruined): второй раз не режется — needLeft 70 % цены как был', async () => {
    const a = provOf(await open('r93-ruined'), 'r93-ruined'), b = provOf(await open('r93-ruined', enter('r93-ruined')), 'r93-ruined');
    expect(b.buildings.map(x => x.needLeft)).toEqual(a.buildings.map(x => x.needLeft));
    expect(b.owner).toBe(0); // число: игрок
  }, 300_000);

  it('захват в открытой провинции (Province_ChangeOwner, +0x50 = 0, to = 6): r93-capture', async () => {
    const id = 'r93-capture', a = provOf(await open(id), id), s = await open(id, enter(id), 3000), b = provOf(s, id); // число: кадров боя
    expect(b.owner).toBe(SPAIN);
    b.buildings.forEach((x, i) => {
      expect(ruined(x), BUILDING_TYPES[x.type]).toBe(!ruinsNothing(x.type));
      if (!ruinsNothing(x.type)) expect(x.needLeft, BUILDING_TYPES[x.type]).toEqual(a.buildings[i].needLeft.map((v, r) => Math.min(v, cap(x.type)[r])));
    });
  }, 300_000);

  it('закрытая провинция (r93-realm): рабы внутри погибают, постройки — развалины', async () => {
    const id = 'r93-realm', s = await open(id, 'provinceChangeOwner:province=25,tribe=6'), b = provOf(s, id);
    expect(b.owner).toBe(SPAIN);
    for (const x of b.buildings) expect(ruined(x), BUILDING_TYPES[x.type]).toBe(!ruinsNothing(x.type));
    expect(b.buildings.every(x => x.menInside === 0)).toBe(true);
  }, 300_000);
});
