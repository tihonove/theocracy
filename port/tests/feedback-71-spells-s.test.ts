// Этап 71, критерий 3, пачка S (stages/71-feedback-15/out/spells.md): вид заклинаний с одним вызовом cGD в vslot9 — фазы,
// точка, кадр, режим и проверка клетки карты по декомпиляту каждого класса 📖 (theocracy.real cSpell_<Класс>.c). Юнит без
// файлов игры (CI): число кадров — таблица рамок sprites.gen.ts.
import { describe, expect, it } from 'vitest';
import {
  moon1Sprites, nature1Sprites, spellSprites, stars5Sprites, sun1Sprites, sun2Sprites, sun3Sprites, sun6Sprites, ufoSprites, vampireSprites,
} from '../src/app/magic-view.ts';
import { PHASE, spriteFrames, type ActiveSpell } from '../src/magic/index.ts';
import type { Province } from '../src/core/index.ts';

const ALL = [PHASE.wait, PHASE.finished, PHASE.act, PHASE.act2, PHASE.end];
const POS = { posX: 1500, posY: 2600 }, TGT = { targetX: 1700, targetY: 2800 }; // число: точка объекта и цель
function spell(no: number, phase: number, frame: number, extra: Partial<ActiveSpell> = {}): ActiveSpell {
  return { id: 9, no, phase, frame, ...POS, ...TGT, startX: 1400, startY: 2500, caster: 0, animFrames: 0, data: {}, ...extra } as unknown as ActiveSpell; // число: пиксель жреца
}
const phasesDrawn = (f: (sp: ActiveSpell) => unknown[], no: number, extra?: Partial<ActiveSpell>) =>
  ALL.filter(ph => f(spell(no, ph, 1, extra)).length > 0);

describe('Sun1 Sacred Fire — cSpell_Sun1::vslot9 0x825c5b0', () => {
  it('фазы 2–3, sun1.sp0 кадр +0x3d0 в posX/posY, сложение, проверка клетки под точкой', () => {
    expect(phasesDrawn(sun1Sprites, 1)).toEqual([PHASE.act, PHASE.act2]); // число: Sun1
    expect(sun1Sprites(spell(1, PHASE.act, 4))).toEqual([{ file: 'data/spell/sun1.sp0', frame: 4, x: 1500, y: 2600, pal: 'data/spell/sun1.raw', mode: 'add', onCell: true }]); // число: кадр
  });
});

describe('Sun2 Arms of the Father — cSpell_Sun2::vslot9 0x825d490', () => {
  const n = spriteFrames('sun2').length;
  it('83 кадра: вход (фаза 2) frame + 16, цикл (фаза 3) frame % 15, выход (фаза 4) frame + 61; без проверки клетки', () => {
    expect(n).toBe(83); // число: кадров sun2.sp0
    expect(sun2Sprites(spell(2, PHASE.act, 10))[0]).toEqual({ file: 'data/spell/sun2.sp0', frame: 26, x: 1500, y: 2600, pal: 'data/spell/sun2.raw', mode: 'add' }); // число: 10 + 16
    expect(sun2Sprites(spell(2, PHASE.act2, 47))[0]!.frame).toBe(2); // число: 47 % 15
    expect(sun2Sprites(spell(2, PHASE.end, 21))[0]!.frame).toBe(82); // число: 21 + 61 — последний кадр
    expect(phasesDrawn(sun2Sprites, 2)).toEqual([PHASE.act, PHASE.act2, PHASE.end]); // число: Sun2
  });
  it('цикл фазы 3 не заходит в кадры входа и выхода (до правки — frame % 83 подряд)', () => {
    for (let f = 0; f <= 300; f++) expect(sun2Sprites(spell(2, PHASE.act2, f))[0]!.frame).toBeLessThan(15); // число: 300 кадров фазы 3, 15 кадров цикла
  });
});

describe('Sun3 Daemon Ball — cSpell_Sun3::vslot9 0x825e780', () => {
  it('только фаза 2, в posX/posY, проверка клетки', () => {
    expect(phasesDrawn(sun3Sprites, 3)).toEqual([PHASE.act]); // число: Sun3
    expect(sun3Sprites(spell(3, PHASE.act, 2))[0]).toMatchObject({ file: 'data/spell/sun3.sp0', x: 1500, y: 2600, mode: 'add', onCell: true }); // число: кадр
  });
});

describe('Sun6 Ring of Flame — cSpell_Sun6::vslot9 0x8261280', () => {
  it('только фаза 3, в ЦЕЛИ (targetX, targetY + 15), не у жреца; проверка клетки под той же точкой', () => {
    expect(phasesDrawn(sun6Sprites, 6)).toEqual([PHASE.act2]); // число: Sun6
    const [s] = sun6Sprites(spell(6, PHASE.act2, 5)); // число: кадр
    expect(s).toEqual({ file: 'data/spell/sun6.sp0', frame: 5, x: 1700, y: 2815, pal: 'data/spell/sun6.raw', mode: 'add', onCell: true }); // число: цель + 15
  });
});

describe('Moon1 Anger of the Moon — cSpell_Moon1::vslot9 0x8262120', () => {
  it('фазы 2–3, (posX, posY − 15), ключ; клетка — под целью (targetX, targetY − 15)', () => {
    expect(phasesDrawn(moon1Sprites, 7)).toEqual([PHASE.act, PHASE.act2]); // число: Moon1
    expect(moon1Sprites(spell(7, PHASE.act2, 20))).toEqual([{ file: 'data/spell/moon1.sp0', frame: 20, x: 1500, y: 2585, pal: 'data/spell/moon1.raw', mode: 'key', onCell: true, cellAt: { x: 1700, y: 2785 } }]); // число: кадр, −15
  });
});

describe('Moon6 / Stars6 — vslot9 пуст (0x82668c0, 0x826c320)', () => {
  it('ничего ни в одной фазе (до правки — анимация у жреца, у Stars6 вечно в фазе 4)', () => {
    for (const no of [12, 18]) for (const ph of ALL) expect(spellSprites(spell(no, ph, 3)), `${no}/${ph}`).toEqual([]); // число: Moon6, Stars6
  });
});

describe('Stars5 Eyes of the Snake — cSpell_Stars5::vslot9 0x826b580', () => {
  it('фазы 2–3, в ЦЕЛИ, кадр +0x3d0 % +0x3d4, сложение, проверка клетки', () => {
    const n = spriteFrames('stars5').length;
    expect(phasesDrawn(stars5Sprites, 17, { animFrames: n })).toEqual([PHASE.act, PHASE.act2]); // число: Stars5
    expect(stars5Sprites(spell(17, PHASE.act2, n + 3, { animFrames: n }))).toEqual([{ file: 'data/spell/stars5.sp0', frame: 3, x: 1700, y: 2800, pal: 'data/spell/stars5.raw', mode: 'add', onCell: true }]); // число: кадр по модулю
  });
});

describe('Nature1 Winged Eye — cSpell_Nature1::vslot9 0x826c8e0', () => {
  const eye = (ph: number, frame: number, dir: number) => spell(19, ph, frame, { data: { ex: 1234, ey: 2345, dir } }); // число: Nature1, точка глаза
  it('фазы 2–3, в точке глаза (ex, ey), кадр = направление + (frame & 3)·8, ключ, проверка клетки', () => {
    expect(ALL.filter(ph => nature1Sprites(eye(ph, 1, 2)).length)).toEqual([PHASE.act, PHASE.act2]);
    expect(nature1Sprites(eye(PHASE.act2, 7, 5))).toEqual([{ file: 'data/spell/nature1.sp0', frame: 5 + 3 * 8, x: 1234, y: 2345, pal: 'data/spell/nature1.raw', mode: 'key', onCell: true }]); // число: dir 5, frame & 3 = 3
    expect([0, 1, 2, 3, 4].map(f => nature1Sprites(eye(PHASE.act2, f, 2))[0]!.frame)).toEqual([2, 10, 18, 26, 2]); // число: взмахи крыльев
  });
});

describe('Vampire1/2 Daemon Touch — cSpell_Vampire1::vslot9 0x825abd0, cSpell_Vampire2::vslot9 0x825b8b0', () => {
  it('только фаза 3, veres.spn кадр +0x3d0 в posX/posY, сложение, проверка клетки', () => {
    for (const no of [31, 32]) { // число: Vampire1, Vampire2
      expect(phasesDrawn(vampireSprites, no)).toEqual([PHASE.act2]);
      expect(vampireSprites(spell(no, PHASE.act2, 3))).toEqual([{ file: 'data/spell/veres.spn', frame: 3, x: 1500, y: 2600, pal: undefined, mode: 'add', onCell: true }]); // число: кадр
    }
  });
});

describe('ufoSprites: классы пачки идут через свои обработчики', () => {
  it('Sun6 и Stars5 — в цели, Stars6 — ничего', () => {
    const sps = [spell(6, PHASE.act2, 1, { id: 1 }), spell(18, PHASE.end, 1, { id: 2 }), spell(17, PHASE.act2, 1, { id: 3, animFrames: 4 })]; // число: Sun6, Stars6, Stars5
    const p = { men: [], magic: { spells: sps }, combat: { ufos: [{ spell: 1 }, { spell: 2 }, { spell: 3 }] } } as unknown as Province; // число: id
    expect(ufoSprites(p).map(s => [s.file, s.x, s.y])).toEqual([['data/spell/sun6.sp0', 1700, 2815], ['data/spell/stars5.sp0', 1700, 2800]]); // число: точки
  });
});
