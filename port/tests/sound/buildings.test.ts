// Звук построек (port/src/sound/buildings.ts): cBuilding::vslot55 0x81b4980 (петли стройки и работы), vslot61/62 (работает ли),
// vslot54 0x81b4950 (выход), cBld_Jaguarlair::vslot1 0x8281c20 (тик очереди). sound-code.md §8; классы — table.gen.ts BUILDINGS
// (vtable cBld_X, extract.ts). Сверено эталоном ✅: склады в дальнем виде — loop+stop каждый кадр (views-1: 279 пар = порту),
// лесопилка с рабами — петля fureszel и стоп при выходе (work-loops-1).
import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES, newGame, provinceStock, type Building, type GameState } from '../../src/core/index.ts';
import { buildingClass, buildingOps, demolished, lairTicks, leaveOps, works } from '../../src/sound/buildings.ts';
import { originalSound } from '../../src/sound/index.ts';
import { BUILD, BUILDINGS, LAIR } from '../../src/sound/table.gen.ts';
import { gameFile } from '../lib/data.ts';

const T = (n: string) => BUILDING_TYPES.indexOf(n);
const st = (): GameState => newGame(gameFile('data/campaign/init.dat'), null);
function bld(type: string, o: Partial<Building> = {}): Building {
  return { type: T(type), index: 900, tribe: 0, x: 10, y: 10, w: 2, h: 2, stage: 2, unkC: 0, unk19: 0, stock: [0, 0, 0, 0, 0, 0, 0],
    needLeft: [0, 0, 0, 0, 0, 0, 0], assignedMen: new Array(42).fill(0), capacity: 0, constructTicksLeft: 0, constructResource: 0,
    menInside: 0, workers: [], underConstruction: 0, unkB9: 0, ...o } as Building;
}

describe('классы построек из vtable (BUILDINGS)', () => {
  it('склады — vslot40, работают всегда; больницы — vslot43; пирамиды — vslot44; кузница — тип 5 (anyType) 📖', () => {
    expect(BUILDINGS.Store1).toMatchObject({ work: 'data/sounds/builds/store.wav', v40: 1, run: 'always' });
    expect(BUILDINGS.Mstore.v40).toBe(1);
    expect(BUILDINGS.Hosp1).toMatchObject({ v43: 1, run: 'always' });
    expect(BUILDINGS.PyramidA1).toMatchObject({ v44: 1, work: 'data/sounds/builds/p1muk.wav' });
    expect(BUILDINGS.Blacksmith.type).toBe(BUILD.anyType);
    expect(BUILDINGS.Hut).toMatchObject({ work: 'data/sounds/builds/fureszel.wav', run: 'master', slave: 25, master: 19 });
    expect(BUILDINGS.Quarry).toMatchObject({ run: 'master', master: 20 });
    expect(BUILDINGS.Jaguarlair).toMatchObject({ run: 'animal', food: 1 });
    expect(BUILD).toMatchObject({ construction: 'data/sounds/builds/epites2.wav', builders: [25, 8], rowPx: 30 });
    expect(LAIR.priority).toBe(50);
  });
  it('тип ядра → класс; RoadStone_N/S/W/E — один класс; тип vslot3 = номер в BUILDING_TYPES', () => {
    expect(buildingClass(T('RoadStone_W'))).toBe(BUILDINGS.RoadStone);
    for (const [n, c] of Object.entries(BUILDINGS)) if (c.type !== null) expect(BUILDING_TYPES[c.type], n).toBe(n);
  });
});

describe('vslot61/62 — «работает»', () => {
  const p = st().save.game.realm.provinces.items[25];
  it('стройка: assignedMen строителей (25, 8)', () => {
    expect(works(bld('Hut', { underConstruction: 1 }), p)).toBe(false);
    const a = new Array(42).fill(0); a[8] = 1;
    expect(works(bld('Hut', { underConstruction: 1, assignedMen: a }), p)).toBe(true);
  });
  it('добывающая: раб или мастер; снесена — нет', () => {
    const a = new Array(42).fill(0); a[19] = 2;
    expect(works(bld('Hut', { assignedMen: a }), p)).toBe(true);
    expect(works(bld('Hut', { assignedMen: a, unkB9: 1 }), p)).toBe(false);
    expect(works(bld('Hut'), p)).toBe(false);
    expect(works(bld('Store1'), p)).toBe(true);
    expect(works(bld('Vampire'), p)).toBe(false);
  });
  it('школа: раб внутри (educateForever = 1 у всех школ — cBldReg_*::vslot1/2, этап 40), educateCount не важен; пирамида — флаг жертвы (+0x230 ❓)', () => {
    const a = new Array(42).fill(0); a[25] = 1;
    expect(works(bld('Barrack1', { assignedMen: a, school: { learnTimer: 0, educatedCaste: 1, educateCount: 3 } }), p)).toBe(true);
    // этап 40: при educateCount 0 школа всё равно звучит (FUN_081bd290: +0x22c || +0x228) ✅ c3 этапа 30 — петля barmuk2
    expect(works(bld('Barrack1', { assignedMen: a, school: { learnTimer: 0, educatedCaste: 1, educateCount: 0 } }), p)).toBe(true);
    expect(works(bld('School1', { assignedMen: a, school: { learnTimer: 0, educatedCaste: 1, educateCount: 0 } }), p)).toBe(true);
    expect(works(bld('Barrack1', { school: { learnTimer: 0, educatedCaste: 1, educateCount: 3 } }), p)).toBe(false);
    expect(works(bld('PyramidA1', { pyramid: { unk230: 1, victimsLeft: [], manaPerVictim: [], tail: [] } }), p)).toBe(true);
  });
});

describe('оружейная Hall of Wonders (cBld_Armourer, этап 23 — Wonderbow)', () => {
  const p = st().save.game.realm.provinces.items[25];
  it('harmor.wav — петля работы vslot55 (Armourer_InitCommon 0x827e9c0 → workSound); работает (cArmouryBuilding::vslot62 0x81bccf0) — раб и дерево', () => {
    const A = buildingClass(T('Armourer'));
    expect(A).toMatchObject({ work: 'data/sounds/builds/harmor.wav', run: 'armoury', slave: 25 });
    const a = new Array(42).fill(0); a[A.slave!] = 1;
    const wood = provinceStock(p)[2] !== 0; // число: ресурс «дерево» (cArmouryBuilding::vslot62 Province_GetResource(2))
    expect(wood).toBe(true);
    expect(works(bld('Armourer', { assignedMen: a }), p)).toBe(wood);
    expect(works(bld('Armourer'), p)).toBe(false);
    expect(buildingOps(bld('Armourer', { workers: [5] }), A, true, true, false, false)).toEqual(['volWork', 'loopWork']);
  });
});

describe('vslot55 — операции кадра', () => {
  const S = BUILDINGS.Store1, H = BUILDINGS.Hut, P = BUILDINGS.PyramidA1;
  it('склад без людей: слышно — петля и тут же стоп (зонд, ✅ views-1/march-work); не слышно — только громкость', () => {
    expect(buildingOps(bld('Store1'), S, true, true, false, false)).toEqual(['volWork', 'loopWork', 'stopWork']);
    expect(buildingOps(bld('Store1'), S, true, false, false, false)).toEqual(['volWork']);
  });
  it('лесопилка: петля только с людьми внутри и vslot61; без людей звучащая — стоп', () => {
    expect(buildingOps(bld('Hut', { workers: [5] }), H, true, true, false, false)).toEqual(['volWork', 'loopWork']);
    expect(buildingOps(bld('Hut'), H, true, true, false, false)).toEqual(['volWork']);
    expect(buildingOps(bld('Hut'), H, true, true, false, true)).toEqual(['volWork', 'stopWork']);
    expect(buildingOps(bld('Hut', { workers: [5] }), H, true, false, false, true)).toEqual(['volWork']); // не слышно — звучит дальше
  });
  it('пирамида (vslot44): петля без условий, не останавливается', () => {
    expect(buildingOps(bld('PyramidA1'), P, false, true, false, false)).toEqual(['volWork', 'loopWork']);
    expect(buildingOps(bld('PyramidA1'), P, false, true, false, true)).toEqual(['volWork']);
  });
  it('стройка: петля epites2 со строителями внутри; не слышно и людей нет — стоп; снесена — стоп обоих', () => {
    const b = bld('Hut', { underConstruction: 1, workers: [3] });
    expect(buildingOps(b, H, true, true, false, false)).toEqual(['volBuild', 'loopBuild']);
    expect(buildingOps({ ...b, workers: [] }, H, true, false, true, false)).toEqual(['volBuild', 'stopBuild']);
    expect(buildingOps({ ...b, workers: [] }, H, true, true, true, false)).toEqual(['volBuild']);
    expect(buildingOps(bld('Hut', { unkB9: 1 }), H, false, true, true, true)).toEqual(['stopBuild', 'stopWork']);
    expect(demolished(bld('Hut', { unkB9: 1 }))).toBe(true);
  });
  it('без сэмпла работы и не строится — ничего; выход (vslot54) — стоп работы и стройки', () => {
    expect(buildingOps(bld('Farm1'), BUILDINGS.Farm1, true, true, false, false)).toEqual([]);
    expect(leaveOps(bld('Hut', { underConstruction: 1 }))).toEqual(['stopWork', 'stopBuild']);
    expect(leaveOps(bld('Farm1'))).toEqual([]);
  });
});

describe('логово ягуаров: очередь FUN_081a3280 (cBld_Jaguarlair::vslot1)', () => {
  it('тик — только готовое неснесённое работающее логово', () => {
    expect(lairTicks(bld('Jaguarlair'), true)).toBe(true);
    expect(lairTicks(bld('Jaguarlair', { underConstruction: 1 }), true)).toBe(false);
    expect(lairTicks(bld('Jaguarlair'), false)).toBe(false);
  });
  it('счётчик 20…220 кадров (ГСЧ звука): jaglair с приоритетом 50, затем новая пауза', () => {
    const s = st(), snd = originalSound();
    const p = s.save.game.realm.provinces.items[25];
    const a = new Array(42).fill(0); a[29] = 1;
    p.buildings.push(bld('Jaguarlair', { index: 999, x: 123, y: 226 / 2 | 0, assignedMen: a, school: { learnTimer: 0, educatedCaste: 29, educateCount: 0 },
      stock: [0, 50, 0, 0, 0, 0, 0] }));
    s.screen = { kind: 'province', province: 25, accUs: 0, frames: 0, owner: 0 } as GameState['screen'];
    const plays: number[] = [];
    for (let k = 1; k <= 500; k++) {
      (s.screen as { frames: number }).frames = k;
      snd.frame!(s, 0, { listener: { view: 0, x: 123 * 96 - 400, y: 113 * 30 - 273, w: 800, h: 546 }, terrain: () => null });
      if (snd.log.at(-1)?.file === LAIR.files[0] && snd.log.at(-1)?.ev === 'play' && snd.log.at(-1)?.pf === k) plays.push(k);
    }
    expect(plays.length).toBeGreaterThanOrEqual(2);
    for (let i = 1; i < plays.length; i++) { expect(plays[i] - plays[i - 1]).toBeGreaterThanOrEqual(LAIR.min + 1); expect(plays[i] - plays[i - 1]).toBeLessThanOrEqual(LAIR.max + LAIR.min + 1); }
    expect(snd.log.find(l => l.file === LAIR.files[0] && l.ev === 'play')!.pri).toBe(LAIR.priority);
  });
});
