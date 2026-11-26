// Этап 24, доработка («Входящие» от этапа 25, stages/25-animations/out/anim-ufo.md §3): режим вывода кадра заклинания —
// по классу (вызов cGD в vslot9 класса), а не общее сложение. 📖 по декомпиляту (work/4-balance/readable/theocracy.real):
//   cSpell_Moon1::vslot9 0x8262120 — (gd+0x14)->+0x34 (PutAnimBitmap, ключ) moon1.sp0 (DAT_08670020);
//   cSpell_Nature1::vslot9 0x826c8e0 — +0x34 nature1.sp0 (DAT_08670b00); cSpell_Nature3::vslot9 0x826de90 — +0x34 (nature3g/s);
//   cSpell_Stars3::vslot9 0x8268cc0 — +0x34 stars3b.sp0 (DAT_08670700), +0x40 Add stars3s.sp0 (DAT_0867075c, порт не рисует ❓);
//   cSpell_Sun1::vslot9 0x825c5b0 — только +0x40 (Add). Остальные классы — сложение (❓ там, где выбор по полю).
import { describe, expect, it } from 'vitest';
import { spellSprite } from '../src/app/magic-view.ts';
import { PHASE, type ActiveSpell } from '../src/magic/index.ts';

describe('режим вывода заклинания по классу', () => {
  const at = (no: number) => spellSprite({ no, phase: PHASE.act, frame: 0, posX: 0, posY: 0 } as ActiveSpell);
  it('Moon1, Nature1, Nature3, Stars3 (stars3b) — ключ (+0x34); Sun1, Moon3, Soul1 — сложение (+0x40)', () => {
    for (const [no, file] of [[7, 'moon1'], [19, 'nature1'], [21, 'nature3g'], [15, 'stars3b']] as const) // число: номера классов cSpell +0x3cc
      expect(at(no), file).toMatchObject({ file: `data/spell/${file}.sp0`, mode: 'key' });
    for (const no of [1, 9, 25]) expect(at(no)?.mode, String(no)).toBe('add'); // число: Sun1, Moon3, Soul1
  });
  it('выбор по полю (❓) и Moon2 / Soul4 (vslot9 пуст, рисуют vslot13–15) — пока сложение', () => {
    for (const no of [4, 10, 20, 23, 26, 16, 8, 28]) expect(at(no)?.mode, String(no)).toBe('add'); // число: Sun4, Moon4, Nature2, Nature5, Soul2, Stars4, Moon2, Soul4
  });
});
