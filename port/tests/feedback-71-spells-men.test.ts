// Этап 71, критерий 3, пачка «эффект на людях» (stages/71-feedback-15/out/spells.md, строки 4, 8, 10, 16, 20, 23, 26, 28, 29):
// Sun4, Moon2, Moon4, Stars4, Nature2, Nature5, Soul2, Soul4, Soul5 — vslot9 пуст, рисует человек с заклинанием в cMan +0x1b0:
// cMan::Paint 0x8099c00 зовёт vslot14 (ближний вид) / vslot13 (флажок в лесу) заклинания вместо своего рисования 📖
// (theocracy.real cSpell_<Класс>.c). Юнит без файлов игры (CI): число кадров — таблица рамок sprites.gen.ts, картинки — свои.
import { describe, expect, it } from 'vitest';
import { manSpellLook, manSpellLooks, spellSprites, ufoSprites } from '../src/app/magic-view.ts';
import { PHASE, spriteFrames, type ActiveSpell } from '../src/magic/index.ts';
import type { Man, Province } from '../src/core/index.ts';
import { paintMan, roundEven, scalePalette, type ManSpellLook } from '../src/view/province/index.ts';
import { createFrame, rgb565 } from '../src/view/index.ts';
import type { Resources } from '../src/view/resources.ts';

const SUN4 = 4, MOON2 = 8, MOON4 = 10, STARS4 = 16, NATURE2 = 20, NATURE5 = 23, SOUL2 = 26, SOUL4 = 28, SOUL5 = 29; // число: номера классов +0x3cc
const ALL = [PHASE.wait, PHASE.finished, PHASE.act, PHASE.act2, PHASE.end];
const NAME: Record<number, string> = { [SUN4]: 'sun4', [MOON2]: 'moon2', [MOON4]: 'moon4', [STARS4]: 'stars4', [NATURE2]: 'nature2', [NATURE5]: 'nature5', [SOUL2]: 'soul2', [SOUL4]: 'soul4' };
/** Функция эффекта класса (её зовут vslot13/14) — адрес у оригинала. */
const FX_FN: Record<number, string> = { [SUN4]: 'FUN_0825fe20', [MOON4]: 'FUN_08265a80', [STARS4]: 'FUN_0826ad70', [NATURE2]: 'FUN_0826d800', [NATURE5]: 'FUN_08270ae0', [SOUL2]: 'FUN_08274570' };

function spell(no: number, phase: number, frame: number, extra: Partial<ActiveSpell> = {}): ActiveSpell {
  return { id: 9, no, phase, frame, posX: 1500, posY: 2600, targetX: 0, targetY: 0, startX: 0, startY: 0, caster: 0, men: [], animFrames: 0, data: {}, ...extra } as unknown as ActiveSpell; // число: точка объекта
}
function man(index: number, extra: Partial<Man> = {}): Man {
  return { index, tribe: 0, caste: 26, casteField: 26, unkB1: 0, doing: 0, dir: 2, x: 10, y: 20, building: 0, cur: [5, 1, 1, 1], items: [], ...extra } as unknown as Man; // число: мечник, клетка, HP
}
const prov = (spells: ActiveSpell[], men: Man[]): Province => ({ men: [{ groups: [], singles: men }], magic: { spells }, combat: { ufos: spells.map(s => ({ spell: s.id })) } }) as unknown as Province;

describe('vslot9 этих классов пуст — объект в ufoList ничего не рисует', () => {
  it.each([SUN4, MOON2, MOON4, STARS4, NATURE2, NATURE5, SOUL2, SOUL4, SOUL5])('класс %i: spellSprites — пусто во всех фазах (до этапа 71 — один спрайт в posX/posY)', no => {
    for (const ph of ALL) expect(spellSprites(spell(no, ph, 3, { animFrames: 10 }))).toEqual([]); // число: кадр, кадров
  });
});

describe('Sun4, Moon4, Stars4, Nature2, Nature5, Soul2 — vslot13/14 и функция эффекта (у всех одна, своя анимация)', () => {
  it.each([SUN4, MOON4, STARS4, NATURE2, NATURE5, SOUL2])('класс %i: человек — ключ, флажок — Alfa; эффект только в фазе 3: кадр (сдвиг + frame) % кадров в точке + (2, −10), сложение', no => {
    const n = spriteFrames(NAME[no]!).length, m = man(7); // число: номер человека — сдвиг кадра (у оригинала адрес cMan ❓)
    for (const ph of ALL) {
      const l = manSpellLook(spell(no, ph, 5), m); // число: кадр
      expect(l.man, FX_FN[no]).toBe('key');
      expect(l.flag).toBe('alfa');
      if (ph === PHASE.act2) expect(l.fx).toEqual({ file: `data/spell/${NAME[no]}.sp0`, pal: `data/spell/${NAME[no]}.raw`, frame: (7 + 5) % n, dx: 2, dy: -10, mode: 'add' }); // число: (7 + 5) % n, (2, −10)
      else expect(l.fx).toBeUndefined();
    }
    expect(manSpellLook(spell(no, PHASE.act2, 5), man(8)).fx!.frame, 'у каждого человека свой сдвиг').toBe((8 + 5) % n); // число: человек 8
    expect(manSpellLook(spell(no, PHASE.act2, n * 3 + 1), man(0)).fx!.frame).toBe(1); // число: по модулю числа кадров
  });
});

describe('Moon2 Shield of the Sky — FUN_082632e0', () => {
  const n = spriteFrames('moon2').length;
  it('фаза 2 — кадр +0x3d0, фаза 3 — (frame − 17) % 6 + 17, фаза 4 — +0x3d0; сдвига по человеку нет; (2, −10), сложение', () => {
    expect(manSpellLook(spell(MOON2, PHASE.act, 9), man(7)).fx).toMatchObject({ frame: 9, dx: 2, dy: -10, mode: 'add', file: 'data/spell/moon2.sp0' }); // число: кадр
    for (let f = 17; f < 17 + 60; f++) expect(manSpellLook(spell(MOON2, PHASE.act2, f), man(7)).fx!.frame).toBe((f - 17) % 6 + 17); // число: петля 17…22
    expect(manSpellLook(spell(MOON2, PHASE.end, 30), man(7)).fx!.frame).toBe(30); // число: кадр выхода
    expect(manSpellLook(spell(MOON2, PHASE.end, n), man(7)).fx, 'за последним кадром — нет').toBeUndefined();
    expect(manSpellLook(spell(MOON2, PHASE.finished, 0), man(7)).fx).toBeUndefined();
  });
});

describe('Soul4 Spirit of Braveness — FUN_082774c0', () => {
  const n = spriteFrames('soul4').length, P = { Soul4_EndTime: 480 }; // число: selap Soul4_EndTime
  it('фазы 2–3: кадр (сдвиг + frame) % +0x3d4, палитра soul4.raw · ((t + 10)² · 0.0625 / 120): t = frame (фаза 2) / EndTime − frame (фаза 3)', () => {
    const a = manSpellLook(spell(SOUL4, PHASE.act, 0), man(3), undefined, P).fx!; // число: человек 3
    expect(a).toMatchObject({ frame: 3 % n, dx: 2, dy: -10, mode: 'add', file: 'data/spell/soul4.sp0', pal: 'data/spell/soul4.raw' }); // число: кадр
    expect(a.scale).toBeCloseTo((10 * 10 * 0.0625) / 120, 12); // число: t = 0
    expect(manSpellLook(spell(SOUL4, PHASE.act, 30), man(3), undefined, P).fx!.scale).toBeCloseTo((40 * 40 * 0.0625) / 120, 12); // число: t = 30
    expect(manSpellLook(spell(SOUL4, PHASE.act2, 470), man(3), undefined, P).fx!.scale).toBeCloseTo((20 * 20 * 0.0625) / 120, 12); // число: 480 − 470 + 10
    expect(manSpellLook(spell(SOUL4, PHASE.end, 481), man(3), undefined, P).fx).toBeUndefined(); // число: фаза 4
  });
  it('FUN_08157fd0: канал · k, ROUND к чётному, потолок 0xff', () => {
    expect([roundEven(2.5), roundEven(3.5), roundEven(1.4), roundEven(1.6)]).toEqual([2, 4, 1, 2]); // число: половины — к чётному
    expect([...scalePalette(new Uint8Array([100, 5, 3, 200]), 0.5)]).toEqual([50, 2, 2, 100]); // число: 2.5 → 2, 1.5 → 2
    expect([...scalePalette(new Uint8Array([100, 0]), 32.5)]).toEqual([0xff, 0]); // число: потолок
  });
});

describe('Soul5 Mouth of the Void — vslot13/14 0x8278410/0x8278450 → FUN_082784a0', () => {
  it('фазы 2–3: человек и флажок — frame & 3: 0 ключ, 1 Alfa, 2 не рисуется, 3 Alfa; палитра — племя жреца; иначе не рисуется', () => {
    expect([0, 1, 2, 3].map(f => manSpellLook(spell(SOUL5, PHASE.act, f), man(1), undefined, undefined, 4).man)).toEqual(['key', 'alfa', null, 'alfa']); // число: кадры, племя жреца 4
    expect(manSpellLook(spell(SOUL5, PHASE.act2, 5), man(1), undefined, undefined, 4)).toEqual({ man: 'alfa', flag: 'alfa', tribe: 4 }); // число: 5 & 3 = 1
    for (const ph of [PHASE.finished, PHASE.end]) expect(manSpellLook(spell(SOUL5, ph, 0), man(1))).toEqual({ man: null, flag: null });
  });
});

describe('кто под заклинанием (+0x1b0) — manSpellLooks', () => {
  it('групповые — список +0x388 (ActiveSpell.men, 0 — снят), «на себя» — жрец с фазы 2; мёртвый (HP 0) — нет (FUN_080974d0); нет заклинаний — undefined', () => {
    const a = man(1), b = man(2), c = man(3), dead = man(4, { cur: [0, 1, 1, 1] }), priest = man(5); // число: номера
    expect(manSpellLooks(prov([], [a]))).toBeUndefined();
    const look = manSpellLooks(prov([spell(SUN4, PHASE.act2, 0, { men: [1, 0, 4] }), spell(MOON2, PHASE.act, 0, { id: 10, caster: 5 })], [a, b, c, dead, priest]))!; // число: id, жрец
    expect([a, b, c, dead, priest].map(m => look(m) !== undefined)).toEqual([true, false, false, false, true]);
    const wait = manSpellLooks(prov([spell(NATURE2, PHASE.finished, 0, { caster: 5 })], [priest]));
    expect(wait?.(priest), 'фаза 1 — vslot8 ещё не поставил +0x1b0').toBeUndefined();
  });
  it('под двумя — позднее в списке заклинаний (у оригинала — последний ApplyToTarget ❓)', () => {
    const a = man(1);
    const look = manSpellLooks(prov([spell(SUN4, PHASE.act2, 0, { men: [1] }), spell(MOON4, PHASE.act2, 0, { id: 10, men: [1] })], [a]))!; // число: id
    expect(look(a)!.fx!.file).toBe('data/spell/moon4.sp0');
  });
  it('Soul5: палитра — племя жреца', () => {
    const p = man(5, { tribe: 3 }), m = man(1); // число: племя жреца
    expect(manSpellLooks(prov([spell(SOUL5, PHASE.act, 0, { caster: 5, men: [1, 5] })], [m, p]))!(m)!.tribe).toBe(3); // число: племя
  });
  it('ufoSprites — без спрайтов этих классов', () => {
    expect(ufoSprites(prov([spell(SUN4, PHASE.act2, 0, { men: [1] })], [man(1)]))).toEqual([]);
  });
});

// ---------------------------------------------------------------- рисование (people.ts paintMan): свои картинки 1×1
const RED = [200, 0, 0], BLUE = [0, 0, 100], GRN = [0, 80, 0]; // число: цвета палитр
const px1 = (x: number, y: number) => ({ x, y, width: 1, height: 1, pixels: new Uint8Array([1]) });
function fakeRes(): Resources {
  const pal = (c: number[]) => { const p = new Uint16Array(256); p[1] = rgb565(c[0]!, c[1]!, c[2]!); return p; }; // число: индексов
  const rawPal = new Uint8Array(6); rawPal.set([0, 0, 0, ...GRN]); // число: индекс 1 — зелёный
  const sprites: Record<string, unknown> = {
    'data/mananim/swordsman_stand.spn': { sprite: { frames: Array.from({ length: 8 }, () => px1(0, 0)) }, pal: [pal(RED)] }, // число: 8 направлений
    'data/mananim/flag.spn': { sprite: { frames: Array.from({ length: 6 }, (_, k) => px1(k, 0)) }, pal: [pal(RED)] }, // число: 6 кадров, кадр k — сдвиг x на k
    'data/spell/sun4.sp0': { sprite: { frames: [px1(0, 0)] }, pal: [] },
  };
  const images: Record<string, unknown> = { 'data/spell/sun4.raw': { img: { palette: rawPal }, pal: pal(GRN) } };
  return {
    has: (f: string) => f in sprites || f in images || f === 'data/mananim/swordsman_stand.idx',
    sprite: (f: string) => sprites[f], image: (f: string) => images[f], idx: () => ({ frames: [{ frame: 0 }] }),
  } as unknown as Resources;
}
const WIN = { x: 0, y: 0, w: 64, h: 64 }; // число: окно
const C = { x: 20, y: 30 }; // число: точка человека на экране
const at = (f: ReturnType<typeof createFrame>, x: number, y: number) => f.px[y * f.width + x];
const BG = rgb565(0, 0, 100); // число: фон

describe('paintMan с ManSpellLook (cMan::Paint → vslot14/13)', () => {
  const look: ManSpellLook = { man: 'key', flag: 'alfa', fx: { file: 'data/spell/sun4.sp0', pal: 'data/spell/sun4.raw', frame: 0, dx: 2, dy: -10, mode: 'add' } };
  const fresh = () => { const f = createFrame(64, 64); f.px.fill(BG); return f; }; // число: размер
  it('«скрытый» (видимость 1) под заклинанием — ключом, не полупрозрачно; кадр заклинания — сложением в точке + (2, −10)', () => {
    const f = fresh();
    paintMan(f, fakeRes(), man(1, { dir: 0 }), C, WIN, { sight: () => 1, spell: () => look });
    expect(at(f, C.x, C.y)).toBe(rgb565(RED[0]!, RED[1]!, RED[2]!));
    const g = fresh();
    paintMan(g, fakeRes(), man(1, { dir: 0 }), C, WIN, { sight: () => 1 });
    expect(at(g, C.x, C.y), 'без заклинания — Alfa').not.toBe(rgb565(RED[0]!, RED[1]!, RED[2]!));
    expect(at(f, C.x + 2, C.y - 10), 'эффект — сложение с фоном').toBe(rgb565(0, 80, 100)); // число: зелёный + синий фон
  });
  it('палитра эффекта · scale (Soul4)', () => {
    const f = fresh();
    paintMan(f, fakeRes(), man(1, { dir: 0 }), C, WIN, { spell: () => ({ ...look, fx: { ...look.fx!, scale: 2 } }) }); // число: ·2
    expect(at(f, C.x + 2, C.y - 10)).toBe(rgb565(0, 160, 100)); // число: 80·2 + фон
  });
  it('man: null — человек не рисуется (Soul5, frame & 3 = 2)', () => {
    const f = fresh();
    paintMan(f, fakeRes(), man(1, { dir: 0 }), C, WIN, { spell: () => ({ man: null, flag: null }) });
    expect(at(f, C.x, C.y)).toBe(BG);
  });
  it('в лесу — флажок Alfa, кадр — счётчик DAT_084c76e4 без сдвига по человеку', () => {
    const f = fresh();
    paintMan(f, fakeRes(), man(4), C, WIN, { forest: () => true, tick: 1, spell: () => ({ man: 'key', flag: 'alfa' }) }); // число: человек 4, счётчик 1
    expect(at(f, C.x + 1, C.y), 'кадр 1 (не (4 + 1) % 6)').not.toBe(BG); // число: кадр 1 — x + 1
    expect(at(f, C.x + 1, C.y)).not.toBe(rgb565(RED[0]!, RED[1]!, RED[2]!)); // Alfa
    const g = fresh();
    paintMan(g, fakeRes(), man(4), C, WIN, { forest: () => true, tick: 1 }); // число: без заклинания — кадр (4 + 1) % 6 = 5
    expect(at(g, C.x + 5, C.y)).toBe(rgb565(RED[0]!, RED[1]!, RED[2]!)); // число: кадр 5
  });
});
