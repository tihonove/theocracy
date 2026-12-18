// Этап 74, п. 4 (stages/74-tails/out/research.md, «4. Знак жреца»): знак сферы верховного жреца (data/8/gl<сфера>.sp1 над
// головой) у оригинала рисуется только вне леса. cMan::Paint 0x8099c00 📖: 0x809a687 `cmpb $0, 0xe8(%edi); je 0x809aa66` —
// при +0xe8 == 0 переход к знаку (vslot 0x8c «верховный» 0x809aa77, рисование cGD +0x40 0x809ad33), затем тело; при +0xe8 ≠ 0
// (в лесу, 0x809a694…) — только флажок flag.spn и выход к предмету (0x809b0db). Порт рисовал знак и над флажком.
// Без файлов игры: ресурсы — заглушка, которая записывает, что у неё просят.
import { describe, expect, it } from 'vitest';
import type { Man } from '../src/core/index.ts';
import { createFrame } from '../src/view/index.ts';
import type { Resources } from '../src/view/resources.ts';
import { FLAG_SPN, paintMan, SPHERE_GLYPHS } from '../src/view/province/index.ts';

const W = 8, H = 6; // число: размер кадров заглушки
/** Ресурсы-заглушка: у каждого спрайта 400 кадров W×H, палитры — 256 цветов; пути, у которых просили спрайт, — в calls. */
function stubRes(calls: string[]): Resources {
  const frames = Array.from({ length: 400 }, () => ({ x: -(W >> 1), y: -H, width: W, height: H, pixels: new Uint8Array(W * H).fill(1) })); // число: кадров с запасом
  const pal = new Uint16Array(256).map((_, i) => i * 0x101); // число: 256 цветов
  const idx = { frames: Array.from({ length: 8 }, (_, k) => ({ frame: k })) }; // число: кадров .idx
  return {
    has: () => true,
    sprite: (path: string) => { calls.push(path); return { sprite: { frames }, pal: [pal] }; },
    image: (path: string) => { calls.push(path); return { pal, width: W, height: H, pixels: new Uint8Array(W * H) }; },
    idx: () => idx,
  } as unknown as Resources;
}

/** Верховный жрец звёзд игрока (каста 22, сфера 2), стоит. */
const priest = (high = 1, caste = 22, sphere = 2): Man => ({ // число: каста cMan_JudasPriest3, сфера звёзд
  caste, casteField: caste, tribe: 0, index: 1200, x: 109, y: 298, building: 0, doing: 0, dir: 3, unkB1: 0, cur: [90, 1, 1, 1], items: [], // число: как №1200 save02 человека
  isHighPriest: high, sphere,
} as unknown as Man);
const AT = { x: 300, y: 200 }, WIN = { x: 0, y: 0, w: 800, h: 600 }; // число: точка и окно

describe('этап 74, п. 4: знак верховного жреца — только вне леса (cMan::Paint 0x8099c00, ветка +0xe8 == 0)', () => {
  it('в лесу (+0xe8 ≠ 0): флажок, знака сферы нет — у всех пяти сфер, видимый и «скрытый»', () => {
    for (const [caste, sphere] of [[0, 0], [21, 1], [22, 2], [23, 3], [24, 4]] as const) { // число: касты жрецов и их сферы
      for (const hidden of [false, true]) {
        const calls: string[] = [];
        paintMan(createFrame(), stubRes(calls), priest(1, caste, sphere), AT, WIN, { forest: () => true, sight: () => (hidden ? 1 : 0), tick: 4 }); // число: кадр
        expect(calls, `каста ${caste}, скрытый ${hidden}`).toContain(FLAG_SPN);
        expect(calls.filter(p => SPHERE_GLYPHS.includes(p)), `каста ${caste}`).toEqual([]);
      }
    }
  });

  it('вне леса: знак своей сферы над головой (центр − (0, 20)), затем тело; не верховный — без знака', () => {
    for (const [caste, sphere] of [[0, 0], [22, 2], [24, 4]] as const) { // число: касты жрецов и их сферы
      const calls: string[] = [];
      paintMan(createFrame(), stubRes(calls), priest(1, caste, sphere), AT, WIN, { forest: () => false });
      expect(calls[0]).toBe(SPHERE_GLYPHS[sphere]);
      expect(calls).not.toContain(FLAG_SPN);
      expect(calls.some(p => p.endsWith('.spn'))).toBe(true);
    }
    const calls: string[] = [];
    paintMan(createFrame(), stubRes(calls), priest(0), AT, WIN, { forest: () => false });
    expect(calls.filter(p => SPHERE_GLYPHS.includes(p))).toEqual([]);
    // без предиката леса (лаборатория без тумана) — как вне леса
    const c2: string[] = [];
    paintMan(createFrame(), stubRes(c2), priest(1), AT, WIN);
    expect(c2).toContain(SPHERE_GLYPHS[2]);
  });

  it('кадр: в лесу над флажком пикселей знака нет — над точкой (центр − 20) кадр тот же, что у не верховного жреца', () => {
    const paint = (high: number, forest: boolean) => { const f = createFrame(); paintMan(f, stubRes([]), priest(high), AT, WIN, { forest: () => forest }); return f.px; };
    expect(paint(1, true)).toEqual(paint(0, true));
    expect(paint(1, false)).not.toEqual(paint(0, false));
  });
});
