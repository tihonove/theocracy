// Этап 71, замечание человека 40 «у всех магов звёзд звёзды сфокусировались на них самих» (stages/71-feedback-15/out/research-40.md):
// вид Stars1 Charge of the Stars — cSpell_Stars1::vslot9 0x8266fa0 📖 (✅ кадры эталона — feedback-71-stars1-oracle.test.ts).
// Объект в posX/posY (пиксель жреца) не рисуется; в фазе 3 — по спрайту sun5.sp0 на каждую из 50 звёзд с delay ≥ 0, кадр
// (unsigned)delay % animFrames, в точке звезды (px, py), сложением, палитра sun5.raw; клетка карты под звездой вне карты или без
// глаз ((клетка+4) & 0x1fff = 0) — не рисуется. Юнит без файлов игры (CI).
import { describe, expect, it } from 'vitest';
import { spellSprite, spellSprites, stars1Sprites, ufoSprites } from '../src/app/magic-view.ts';
import { PHASE, type ActiveSpell } from '../src/magic/index.ts';
import { manCellAt, mapAnimCell, manToCell, onVisibleCell, type Visibility } from '../src/view/province/index.ts';
import { cellIndex } from '../src/view/province/geometry.ts';

const STARS1 = 13, STARS = 50, FRAMES = 10; // число: cSpell_Stars1 +0x3cc; звёзд (0x32); кадров sun5.sp0 (+0x3d4)
const SUN5 = 'data/spell/sun5.sp0', SUN5_RAW = 'data/spell/sun5.raw';

/** Объект Stars1: звезда i — в (1000 + 10i, 2000 + 5i), задержка delay[i]. */
function stars1(phase: number, delay: (i: number) => number): ActiveSpell {
  const z = (f: (i: number) => number) => Array.from({ length: STARS }, (_, i) => f(i));
  return { no: STARS1, phase, frame: 7, posX: 3536, posY: 3170, animFrames: FRAMES, // число: кадр фазы, пиксель жреца, кадров анимации
    data: { px: z(i => 1000 + 10 * i), py: z(i => 2000 + 5 * i), vx: z(() => 10), vy: z(() => 0), delay: z(delay), wound: 0 } } as unknown as ActiveSpell; // число: точки звёзд
}

describe('Stars1: спрайты звёзд (cSpell_Stars1::vslot9 0x8266fa0)', () => {
  it('фаза 3: по спрайту на звезду с delay ≥ 0 — в её точке, кадр delay % 10, сложение, палитра sun5.raw, с проверкой клетки', () => {
    const sp = stars1(PHASE.act2, i => i - 20); // число: звёзды 0…19 ещё не видны (delay −20…−1)
    const out = stars1Sprites(sp);
    expect(out).toHaveLength(30); // число: delay ≥ 0 у звёзд 20…49
    out.forEach((s, k) => {
      const i = k + 20, d = i - 20; // число: первая видимая — звезда 20
      expect(s).toEqual({ file: SUN5, frame: d % FRAMES, x: 1000 + 10 * i, y: 2000 + 5 * i, pal: SUN5_RAW, mode: 'add', onCell: true });
    });
    expect(out.some(s => s.x === sp.posX && s.y === sp.posY)).toBe(false); // не в точке объекта (жреца)
  });

  it('кадр — (unsigned)delay % animFrames: delay растёт на 1 за кадр, кадры идут 0…9 по кругу', () => {
    const out = stars1Sprites(stars1(PHASE.act2, i => i * 7)); // число: задержки 0, 7, 14, …
    expect(out.map(s => s.frame)).toEqual(Array.from({ length: STARS }, (_, i) => (i * 7) % FRAMES)); // число: шаг задержки
  });

  it('фазы 0, 1, 2 и 4 — ничего (фаза 2 у оригинала рисует мусор в (0, 0) — не повторяем, research-40.md §1)', () => {
    for (const ph of [PHASE.wait, PHASE.finished, PHASE.act, PHASE.end]) expect(stars1Sprites(stars1(ph, () => 0)), String(ph)).toEqual([]);
    expect(stars1Sprites(stars1(PHASE.act2, () => -1))).toEqual([]); // все ещё не вспыхнули
  });

  it('spellSprites: Stars1 — звёзды, не один спрайт в posX/posY (как было до правки); прочие классы — как прежде', () => {
    const sp = stars1(PHASE.act2, () => 0);
    expect(spellSprites(sp)).toEqual(stars1Sprites(sp));
    expect(spellSprite(sp)).toMatchObject({ file: SUN5, x: sp.posX, y: sp.posY }); // одиночный спрайт класса (до правки рисовался он)
    const sun1 = { ...sp, no: 1, data: {} } as ActiveSpell; // число: Sun1 (этап 71, пачка S: фазы 2–3 и проверка клетки — onCell)
    expect(spellSprites(sun1)).toEqual([{ ...spellSprite(sun1), onCell: true }]);
  });

  it('ufoSprites: объект Stars1 в ufoList — его звёзды по порядку', () => {
    const sp = { ...stars1(PHASE.act2, i => (i % 2 ? -1 : i)), id: 5 } as ActiveSpell; // число: чётные видны
    const p = { men: [], combat: { ufos: [{ spell: 5 }] }, magic: { spells: [sp] } } as unknown as Parameters<typeof ufoSprites>[0]; // число: id объекта
    const out = ufoSprites(p);
    expect(out).toHaveLength(25); // число: половина звёзд
    expect(out.map(s => s.x)).toEqual(Array.from({ length: 25 }, (_, k) => 1000 + 20 * k)); // число: точки чётных звёзд
  });
});

describe('Stars1: клетка карты под звездой (onVisibleCell)', () => {
  const grid = { w: 100, h: 200 }; // число: сетка карты
  const vis = (seen: (i: number) => boolean): Visibility =>
    ({ count: Int32Array.from({ length: cellIndex(grid, 0, grid.h) }, (_, i) => (seen(i) ? 1 : 0)) }) as unknown as Visibility;
  it('клетка людей — ⌊(8y ± 5x)/0xa0⌋, клетка карты — DAT_0865a420 (как cMapAnim::vslot3)', () => {
    for (const [x, y] of [[0, 0], [1234, 2345], [3536, 3170], [17, 999]]) {
      const m = manCellAt(x, y);
      expect(manToCell(m.x, m.y)).toEqual(mapAnimCell(x, y));
    }
  });
  it('нет карты — рисуется; вне карты (в т. ч. отрицательная клетка людей) — нет; без глаз — нет; с глазами — да', () => {
    expect(onVisibleCell(-50, -50, undefined, undefined)).toBe(true);
    expect(onVisibleCell(-50, 100, grid, undefined)).toBe(false);
    expect(onVisibleCell(100, -500, grid, undefined)).toBe(false); // число: клетка людей y < 0
    expect(onVisibleCell(100_000, 100_000, grid, undefined)).toBe(false); // число: за правым нижним краем
    const x = 1000, y = 1000, c = mapAnimCell(x, y), i = cellIndex(grid, c.x, c.y); // число: точка внутри карты
    expect(onVisibleCell(x, y, grid, undefined)).toBe(true);
    expect(onVisibleCell(x, y, grid, vis(k => k !== i))).toBe(false);
    expect(onVisibleCell(x, y, grid, vis(k => k === i))).toBe(true);
  });
});
