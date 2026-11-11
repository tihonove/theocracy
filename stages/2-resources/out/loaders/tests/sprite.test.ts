import { beforeAll, describe, expect, test } from 'vitest';
import { decodeC1, parseSprite, spriteKind } from '../src/formats/sprite.ts';
import { lookup } from '../src/registry.ts';
import { level1Row, prophecyResources } from '../src/node/level1.ts';
import { readGameFile, requireGameDir } from '../src/node/gamedata.ts';

beforeAll(() => { requireGameDir(); });

describe('сжатие C1', () => {
  test('пропуск, серия, переход серии через строку, 0 внутри серии — прозрачный', () => {
    // 3×2: [пропуск 1][серия 3: 5 0 6][серия 2: 7 8]
    const src = new Uint8Array([1, 0, 3, 5, 0, 6, 2, 7, 8]);
    const d = decodeC1(src, 0, 3, 2);
    expect([...d.pixels]).toEqual([0, 5, 0, 6, 7, 8]);
    expect(d).toMatchObject({ consumed: 9, clipped: false, exhausted: false });
  });
  test('серия за концом кадра обрезается, нехватка данных — exhausted', () => {
    expect(decodeC1(new Uint8Array([4, 1, 2, 3, 4]), 0, 2, 1)).toMatchObject({ clipped: true });
    expect(decodeC1(new Uint8Array([1, 9]), 0, 2, 1)).toMatchObject({ exhausted: true });
  });
});

describe('спрайты (.spn/.sp0/.sp1)', () => {
  test('SPN pointer/arrow.spn: 5 кадров, C1, 1 палитра, данные = Σlen, буфер игры +4n', () => {
    const s = parseSprite(readGameFile('data/pointer/arrow.spn'));
    expect([s.kind, s.bmType, s.frames.length, s.palettes.length]).toEqual(['SPN', 8, 5, 1]);
    const f = s.frames[0];
    expect([f.x, f.y, f.width, f.height, f.offset, f.length, f.c1]).toEqual([0, 0, 29, 26, 0, 420, 'exact']);
    expect([...f.pixels.subarray(0, 5)]).toEqual([199, 158, 200, 199, 0]);
    expect(s.frames[1].offset).toBe(420);
    expect(s.data.length).toBe(s.frames.reduce((n, x) => n + x.length, 0));
    expect(s.nativeDataSize).toBe(s.data.length + 4 * 5);
    expect(s.palettes[0].length).toBe(768);
  });

  test('SPN юнита: 64 кадра, 8 палитр; прямоугольник {−hx, −hy, w, h}', () => {
    const s = parseSprite(readGameFile('data/mananim/swordsman_walk.spn'));
    expect([s.frames.length, s.palettes.length]).toEqual([64, 8]);
    expect(s.frames.every(f => f.x <= 0 && f.y <= 0 && f.c1 === 'exact')).toBe(true);
  });

  test('SPN с кадрами длины w·h: хвост не читается (padded), обрезанный поток (truncated) дочитывает следующий кадр', () => {
    const s = parseSprite(readGameFile('data/bullet/spear.spn'));
    const t = s.frames[0];
    expect([t.c1, t.length]).toEqual(['truncated', 69]);
    expect(t.borrowed).toBeGreaterThan(0);
    expect(s.frames.filter(f => f.c1 === 'padded').length).toBe(30);
  });

  test('SPR\\0 юнита: сетка 8×29, флаг сжатия у кадра 0; заклинание без сжатия', () => {
    const s = parseSprite(readGameFile('data/8/farmer.sp0'));
    expect([s.kind, s.bmType, s.sprGrid, s.frames.length]).toEqual(['SPR0', 8, [8, 29], 232]);
    const r = parseSprite(readGameFile('data/spell/sun4.sp0'));
    expect([r.bmType, r.frames[0].width, r.frames[0].height, r.frames[0].x]).toEqual([2, 29, 39, -15]);
  });

  test('SPR\\0 8/musi.sp0: кадр 82 не сжат, вопреки флагам кадра 0', () => {
    const s = parseSprite(readGameFile('data/8/musi.sp0'));
    const f = s.frames[82];
    expect([f.ownFlagsDiffer, f.compressed, f.length]).toEqual([true, false, 250]);
  });

  test('SPR1 / SPR2 / SPR3 (+палитра 768 в конце)', () => {
    const a = parseSprite(readGameFile('data/8/bird1.sp1'));
    expect([a.kind, a.bmType, a.frames.length, a.frames[0].width, a.frames[0].height]).toEqual(['SPR1', 8, 4, 24, 19]);
    const b = parseSprite(readGameFile('data/8/apointer.sp1'));
    expect([b.kind, b.bmType, b.frames[1].offset]).toEqual(['SPR2', 2, 324]);
    const c = parseSprite(readGameFile('data/panel/manajug/k.sp0'));
    expect([c.kind, c.palettes.length, c.palettes[0].length]).toEqual(['SPR3', 1, 768]);
    const w = parseSprite(readGameFile('data/8/walldestruct.sp0'));
    expect([w.frames[0].x, w.frames[0].y]).toEqual([-1, -45]);
  });

  test('сигнатура, а не расширение: .sp1 бывает SPN', () => {
    expect(spriteKind(readGameFile('data/8/glmoon.sp1'))).toBe('SPN');
    expect(parseSprite(readGameFile('data/8/glmoon.sp1')).kind).toBe('SPN');
  });

  test('все спрайты Prophecy: уровень 1 без ошибок и остатков', () => {
    const ps = prophecyResources().filter(p => /\.(spn|sp0|sp1)$/i.test(p));
    expect(ps.length).toBeGreaterThan(60);
    for (const p of ps) {
      expect(lookup(p)?.format, p).toBe('sprite');
      const row = level1Row(p);
      expect(row.status, `${p}: ${row.message}`).toBe('ok');
    }
  });

  test('ошибки: чужая сигнатура, порча размера SPN', () => {
    expect(() => parseSprite(new TextEncoder().encode('XXXX0000'))).toThrow(/сигнатура/);
    const b = new Uint8Array(readGameFile('data/pointer/arrow.spn'));
    b[5] ^= 1;
    expect(() => parseSprite(b)).toThrow(/размер/);
  });
});
