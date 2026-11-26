// Живая карта (этап 25): таблицы и темпы воды и анимаций карты — по коду, stages/25-animations/out/anim.md.
import { describe, expect, it } from 'vitest';
import { rngInit, rngNext, rndScaled } from '../src/core/index.ts';
import { Resources } from '../src/view/resources.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import {
  MAP_ANIM_MODE, mapAnimFrame, mapAnimObjects, parseWaterTables, WATER_FILES, waterStep, waterTables, waterTile,
} from '../src/view/province/anim.ts';
import { MAP_ANIM_SPRITES, WATER_ON, WATER_STEP } from '../src/view/province/anim-tables.gen.ts';

const MAP25 = 'data/campaign/map/realm/map25.anim';

async function res(paths: string[]): Promise<Resources> {
  const r = new Resources(diskFiles());
  await r.load(paths);
  return r;
}

describe('вода (anim.md §1: FUN_08075f40, DAT_084c76c3, tablejo2…5)', () => {
  it('шаг по счётчику & 0xf — DAT_084c76c3 из .data, вода включена (DAT_084c76c2)', () => {
    expect(WATER_STEP).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 3, 3, 2, 2, 1, 1]);
    expect(WATER_ON).toBe(1);
    expect([0, 2, 8, 16, 18, 31].map(waterStep)).toEqual([0, 1, 4, 0, 1, 1]);
  });

  it('таблицы tablejo: 13 групп, тайлы 150…1018, сдвиги шагов 1…4', async () => {
    const t = waterTables(await res(WATER_FILES))!;
    expect(t.offs.length).toBe(13);
    expect([149, 150, 202, 203, 207, 661, 1018, 1019].map(x => t.group[x])).toEqual([0xff, 0, 0, 0xff, 1, 8, 12, 0xff]);
    expect([...t.offs[0]]).toEqual([870, 1100, 1330, 1560]);
    expect([...t.offs[12]]).toEqual([231, 461, 691, 921]);
    expect(waterTile(t, 150, 0)).toBe(150);
    expect(waterTile(t, 150, 1)).toBe(1020);
    expect(waterTile(t, 1018, 4)).toBe(1939);
    expect(waterTile(t, 100, 3)).toBe(100);
  });

  it('разбор: только строки, где три числа (sscanf = 3), номер группы — по таким строкам', () => {
    const t = parseWaterTables([['1 [ 5 - 6 ]', 'мусор', '2 [ 9 - 9 ]'], ['10 [ 0 - 0 ]', '20 [ 0 - 0 ]'], [], []]);
    expect([t.group[5], t.group[6], t.group[9], t.group[7]]).toEqual([0, 0, 1, 0xff]);
    expect([...t.offs[0]]).toEqual([1, 10, 0, 0]);
    expect([...t.offs[1]]).toEqual([2, 20, 0, 0]);
  });
});

describe('анимации карты cMapAnim (anim.md §2: 0x814d2d0, FUN_0814d600, vslot2 0x814d6c0, vslot3 0x814d760)', () => {
  it('режим +0x1c → cGD_LFB16: 0 PutAnimBitmap (ключ), 1 Add, 2 Sub, 3 Alfa', () => {
    expect(MAP_ANIM_MODE).toEqual(['key', 'add', 'sub', 'alfa']);
  });

  it('шаг: +1 за кадр провинции, в конце — пауза (не рисуется) n + пауза, затем снова с кадра 0', () => {
    const o = { n: 4, start: 2, pause: 3 };
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => mapAnimFrame(o, k))).toEqual([2, 3, -1, -1, -1, 0, 1, 2, 3, -1]);
    expect([0, 1, 2, 3, 4].map(k => mapAnimFrame({ n: 3, start: 0, pause: 0 }, k))).toEqual([0, 1, 2, 0, 1]);
    // старт = числу кадров (Rnd = 1): следующий шаг — сразу в паузу
    expect([0, 1, 2, 3].map(k => mapAnimFrame({ n: 3, start: 3, pause: 1 }, k))).toEqual([-1, -1, 0, 1]);
    // пауза < 0 — один проход и удаление
    expect([0, 1, 2, 3].map(k => mapAnimFrame({ n: 3, start: 1, pause: -1 }, k))).toEqual([1, 2, -1, -1]);
  });

  it('карта 31: 19 вызовов ГСЧ старта = rndshim этапа 17 (B1–B3, находка 3) ✅', async () => {
    const m = 'data/campaign/map/realm/map31.anim';
    const r = await res([m, ...MAP_ANIM_SPRITES[m]]);
    const rng = rngInit(), c0 = rng.count;
    mapAnimObjects(r, r.mapAnim(m), rng);
    expect(rng.count - c0).toBe(19);
  });

  it('карта 25: ГСЧ старта — по записи с режимом 1 (в т. ч. удаляемые MAP_ANIM_SKIP), стартовые кадры', async () => {
    const r = await res([MAP25, ...MAP_ANIM_SPRITES[MAP25]]);
    const anim = r.mapAnim(MAP25)!;
    const rng = rngInit(), ref = { ...rng };
    const objs = mapAnimObjects(r, anim, rng);
    expect(rng.count - ref.count).toBe(anim.entries.filter(e => e.startMode === 1).length);
    expect(objs.length).toBe(anim.entries.length - 8); // 8 записей карты 25 — из списка исключений (cshalasz×3, halasz×2, mos1, malom, nyuz1)
    // старт — (int)(Rnd·кадров) тем же ГСЧ по порядку файла
    const again = { ...ref };
    for (const e of anim.entries) {
      if (e.startMode !== 1) continue;
      const o = objs.find(x => x.x === e.x && x.y === e.y && x.file === e.path);
      if (o) expect(o.start).toBe(rndScaled({ ...again }, o.n));
      rngNext(again);
    }
  });
});
