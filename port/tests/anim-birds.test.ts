// Птицы cBird (этап 25): таблицы, розыгрыш входа и шаг — по коду, stages/25-animations/out/anim-ufo.md §1
// (cBird::cBird 0x8174740, FUN_081762e0, cBird::vslot2 0x8176020, FUN_081768f0). Сверка с памятью эталона — anim-oracle.test.ts.
import { describe, expect, it } from 'vitest';
import { rngInit } from '../src/core/index.ts';
import { mapPrepRng } from '../src/combat/enter.ts';
import { Resources } from '../src/view/resources.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { BIRD_KINDS, birdAt, birdBounds, birdFiles, birdFrame, birdObjects, wrapAxis } from '../src/view/province/birds.ts';

/** cBird::vslot2 по шагам — как в коде (эталон для замкнутых формул). */
function stepAxis(v: number, d: number, m: number): number {
  const n = v + d;
  return n < 0 ? m - 1 : n >= m ? 0 : n;
}
function stepFrame(f: number, count: number): number {
  const n = (f + 1) & 0xffff;
  return n === count ? 0 : n;
}

describe('птицы: таблицы (anim-ufo.md §1)', () => {
  it('виды 0…5: спрайты FUN_081768f0, шаги cBird::vslot2, направления cBird::cBird', () => {
    expect(BIRD_KINDS.map(k => k.files)).toEqual([['data/8/bird1.sp1'], ['data/8/bird2.sp1'],
      ['data/mapanim/parrot1.spn', 'data/mapanim/parrot2.spn'], ['data/mapanim/parrot3.spn'], ['data/mapanim/parrot4.spn'], ['data/spell/nature1.sp0']]);
    expect(BIRD_KINDS.map(k => k.step)).toEqual([[[-2, 1]], [[-2, 1]], [[2, 1], [2, -1]], [[-2, -1]], [[-2, 1]],
      [[0, -2], [4, -2], [4, 0], [4, 2], [0, 1], [-4, 2], [-4, 0], [-4, -2]]]);
    expect(BIRD_KINDS.map(k => k.dirRnd)).toEqual([0, 0, 2, 0, 0, 8]);
    expect(BIRD_KINDS[5].pal).toBe('data/spell/nature1.raw');
  });

  it('кадров петли (+0xd) — из спрайтов: 4, 4, 10/9, 9, 9, 32 >> 3', async () => {
    const r = new Resources(diskFiles());
    await r.load(birdFiles());
    const n = (f: string) => r.sprite(f).sprite.frames.length;
    expect(BIRD_KINDS.flatMap(k => k.files.map(f => Math.floor(n(f) / k.dirs)))).toEqual([4, 4, 10, 9, 9, 9, 4]);
  });

  it('края мира птиц: mapW = W·96 − 48, mapH = ⌊H·60/2⌋ − 30 (0x8078297)', () => {
    expect(birdBounds({ w: 40, h: 81 })).toEqual({ x: 40 * 96 - 48, y: Math.floor(81 * 60 / 2) - 30 });
  });
});

describe('птицы: шаг — замкнутая формула = vslot2 по шагам', () => {
  it('ось: заворот < 0 → m − 1, ≥ m → 0 (все шаги, разные старты, 3 периода)', () => {
    for (const d of [-4, -2, -1, 0, 1, 2, 4]) for (const m of [37, 100, 3792]) for (const v0 of [0, 1, 2, 3, m >> 1, m - 2, m - 1]) {
      let v = v0;
      for (let k = 0; k <= 3 * m; k++) {
        expect(wrapAxis(v0, d, m, k), `d ${d} m ${m} v0 ${v0} k ${k}`).toBe(v);
        v = stepAxis(v, d, m);
      }
    }
  });

  it('кадр: + 1, при кадров — 0; старт ≥ кадров (Rnd = 1) — до заворота u16', () => {
    for (const count of [4, 9, 10]) for (const f0 of [0, 1, count - 1, count, count + 3]) {
      let f = f0;
      for (let k = 0; k < 70000; k += k < 50 ? 1 : 997) {
        // шаги между проверками
        expect(birdFrame(f0, count, k), `count ${count} f0 ${f0} k ${k}`).toBe(f);
        const next = k < 50 ? k + 1 : k + 997;
        for (let j = k; j < next; j++) f = stepFrame(f, count);
      }
    }
  });

  it('птица: (x, y, кадр) после k кадров', () => {
    const b = { kind: 5, dir: 4, file: 'data/spell/nature1.sp0', count: 4, frame: 3, x: 100, y: 1499 };
    expect(birdAt(b, 0, { x: 3792, y: 1500 })).toEqual({ x: 100, y: 1499, frame: 3 });
    expect(birdAt(b, 1, { x: 3792, y: 1500 })).toEqual({ x: 100, y: 0, frame: 0 }); // y + 1 = край → 0
  });
});

describe('птицы: розыгрыш входа тратит ГСЧ как combat/enter.ts mapPrepRng (ГСЧ симуляции)', () => {
  it('порядок Rnd: вид → [направление] → кадр → x → y; число — ⌊W·H/100⌋', async () => {
    const r = new Resources(diskFiles());
    await r.load(birdFiles());
    for (const [w, h] of [[40, 81], [58, 120], [9, 11]]) {
      const a = rngInit(0x1234), b = { ...a };
      const birds = birdObjects(r, { w, h }, a);
      mapPrepRng({ w, h, flags: new Uint8Array(0), animStartModes: [] } as never, b);
      expect(a).toEqual(b);
      expect(birds.length).toBe(Math.floor(w * h / 100));
      const e = birdBounds({ w, h });
      for (const x of birds) {
        expect(x.kind).toBeLessThan(6);
        expect(x.x).toBeGreaterThanOrEqual(10);
        expect(x.x).toBeLessThan(e.x - 19);
        expect(x.y).toBeLessThan(e.y - 19);
        expect(x.frame).toBeLessThan(x.count);
      }
    }
  });
});
