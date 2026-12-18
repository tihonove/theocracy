// Этап 71, замечание 39, второй заход (stages/71-feedback-15/out/research-39.md, «Второй заход»): «ювелиры, которые стоят в
// главной провинции, почему-то не считаются моими юнитами». Это предметы на земле (cMitemObj: каста 5, «племя» 9): порт рисовал
// их анимацией касты data/mananim/magicitem_stand.spn — фигуркой человека в белом, как ювелир. У оригинала vslot46/47
// cMitemObj свои (0x8242240 / 0x8242620 📖): подставка data/8/mipic.sp0 кадр 0 (палитра mipic.raw; ключ, скрытый — Alfa) и
// предмет data/8/mitem.sp0 кадр (+0x210 mod 20) сложением (палитра mitem.raw); +0x210 крутит cMitemObj::vslot53 0x8242a00
// (+1, после 19 — 0). Без файлов игры: ресурсы — заглушка, которая записывает, что у неё просят.
import { describe, expect, it } from 'vitest';
import { mitemTick } from '../src/combat/index.ts';
import type { Man } from '../src/core/index.ts';
import { createFrame } from '../src/view/index.ts';
import type { Resources } from '../src/view/resources.ts';
import { FLAG_SPN, MITEM_FILES, paintMan, peopleFiles } from '../src/view/province/index.ts';

const W = 8, H = 6; // число: размер кадров заглушки
type Call = { kind: 'sprite' | 'image'; path: string; frame?: number };
/** Ресурсы-заглушка: у каждого спрайта 20 кадров W×H (пиксель кадра k — индекс k + 1), палитры — 256 цветов. */
function stubRes(calls: Call[]): Resources {
  const frames = Array.from({ length: 20 }, (_, k) => ({ x: -(W >> 1), y: -H, width: W, height: H, pixels: new Uint8Array(W * H).fill(k + 1) })); // число: кадров mitem.sp0
  const pal = new Uint16Array(256).map((_, i) => i * 0x101); // число: 256 цветов
  const sprite = (path: string) => {
    calls.push({ kind: 'sprite', path });
    return { sprite: { frames: new Proxy(frames, { get: (t, k) => { if (typeof k === 'string' && /^\d+$/.test(k)) calls.push({ kind: 'sprite', path, frame: Number(k) }); return Reflect.get(t, k); } }) }, pal: [pal] };
  };
  return { has: () => true, sprite, image: (path: string) => { calls.push({ kind: 'image', path }); return { pal, width: W, height: H, pixels: new Uint8Array(W * H) }; } } as unknown as Resources;
}

const item = (unk: number, x = 20, y = 10): Man => ({
  caste: 5, casteField: 5, tribe: 9, index: 7, x, y, building: 0, doing: 0, dir: 3, unkB1: 0, cur: [1, 1, 1, 1], items: [], // число: каста cMitemObj, «племя» 9
  mitem: { unk, item: { type: 26, flag: 0, handle: 0 } }, // число: предмет 26 (как в save02 человека)
} as unknown as Man);

describe('замечание 39: предмет на земле (cMitemObj) рисуется предметом, не фигуркой человека', () => {
  it('paintMan: подставка mipic.sp0 кадр 0, затем mitem.sp0 кадр (+0x210 mod 20); анимация касты magicitem_stand.spn не нужна', () => {
    for (const unk of [0, 7, 19, 45]) { // число: +0x210 — в цикле и за ним (45 mod 20 = 5)
      const calls: Call[] = [], f = createFrame();
      paintMan(f, stubRes(calls), item(unk), { x: 300, y: 200 }, { x: 0, y: 0, w: 800, h: 600 }); // число: точка и окно
      const paths = calls.map(c => c.path);
      expect(paths.some(p => p.includes('magicitem_stand'))).toBe(false);
      const frames = calls.filter(c => c.frame !== undefined).map(c => [c.path, c.frame]);
      expect(frames).toEqual([[MITEM_FILES.base, 0], [MITEM_FILES.item, unk % 20]]); // число: 20 кадров предмета
      expect(paths).toContain(MITEM_FILES.basePal);
      expect(paths).toContain(MITEM_FILES.itemPal);
      // нарисовано в точке (300, 200) + смещение кадра: подставка ключом, предмет сложением
      expect(f.px[(200 - 1) * 800 + 300]).not.toBe(0); // число: строка над точкой (кадр y −H…−1)
    }
  });

  it('peopleFiles: для предмета на земле — файлы подставки и предмета, без magicitem_stand', () => {
    const p = { men: [{ groups: [], singles: [] }, ...Array.from({ length: 8 }, () => ({ groups: [], singles: [] })), { groups: [], singles: [item(0)] }] }; // число: 10 списков племён
    const fs = peopleFiles(p as never);
    for (const x of Object.values(MITEM_FILES)) expect(fs).toContain(x);
    expect(fs.some(x => x.includes('magicitem_stand'))).toBe(false);
  });

  it('в лесной клетке (+0xe8 ≠ 0) предмет — тоже подставка и предмет, не флажок: cMan::Paint зовёт vslot46/47 и в лесу, у cMitemObj они не читают флажок (валидация этапа 71, заход 1)', () => {
    for (const hidden of [false, true]) { // vslot46 (ключ) / vslot47 (Alfa) — видимость 0 / 1
      const calls: Call[] = [];
      paintMan(createFrame(), stubRes(calls), item(13), { x: 300, y: 200 }, { x: 0, y: 0, w: 800, h: 600 }, { forest: () => true, sight: () => (hidden ? 1 : 0), tick: 5 }); // число: точка, окно, кадр
      expect(calls.some(c => c.path === FLAG_SPN || c.path.includes('flag')), `флажок (скрытый: ${hidden})`).toBe(false);
      expect(calls.filter(c => c.frame !== undefined).map(c => [c.path, c.frame])).toEqual([[MITEM_FILES.base, 0], [MITEM_FILES.item, 13]]); // число: +0x210
    }
    // человек (не предмет) в лесу — флажок, как было
    const calls: Call[] = [], man = { ...item(0), caste: 15, casteField: 15, tribe: 0, mitem: undefined } as unknown as Man; // число: каста крестьянина, племя игрока
    paintMan(createFrame(), stubRes(calls), man, { x: 300, y: 200 }, { x: 0, y: 0, w: 800, h: 600 }, { forest: () => true }); // число: точка и окно
    expect(calls.some(c => c.path === FLAG_SPN)).toBe(true);
  });

  it('cMitemObj::vslot53 дословно: +1; в 0 — только если старое значение 19 (int +0x210: ≥ 20 растёт дальше, переполнение — по модулю 2³²)', () => {
    const next = (u: number) => { const m = item(u); mitemTick(m); return m.mitem!.unk; };
    expect([0, 18, 19, 20, 25, 39].map(next)).toEqual([1, 19, 0, 21, 26, 40]); // число: значения счётчика
    expect(next(0x7fffffff)).toBe(0x80000000); // число: int 0x7fffffff + 1 — биты 0x80000000
    expect(next(0xffffffff)).toBe(0); // число: int −1 + 1 = 0
    // кадр рисования — (uint)+0x210 % 20 (vslot46 0x8242400): счётчик 21 — кадр 1
    const calls: Call[] = [];
    paintMan(createFrame(), stubRes(calls), item(next(20)), { x: 300, y: 200 }, { x: 0, y: 0, w: 800, h: 600 }); // число: точка и окно
    expect(calls.filter(c => c.path === MITEM_FILES.item && c.frame !== undefined).map(c => c.frame)).toEqual([1]); // число: 21 mod 20
  });

  it('cMitemObj::vslot53: счётчик кадра +0x210 — +1 за кадр, после 19 снова 0', () => {
    const m = item(17);
    const seen: number[] = [];
    for (let i = 0; i < 25; i++) { mitemTick(m); seen.push(m.mitem!.unk); } // число: кадров
    expect(seen.slice(0, 5)).toEqual([18, 19, 0, 1, 2]); // число: цикл 0…19
    expect(seen.every(v => v >= 0 && v < 20)).toBe(true); // число: 20 кадров
  });
});
