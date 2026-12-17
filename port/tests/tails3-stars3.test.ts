// Этап 40, кусок Б, критерий 15: второй спрайт Stars3 — cSpell_Stars3::vslot9 0x8268cc0 (разбор —
// stages/40-shell-tails-3/out/part-b-realm.md, «Stars3»). Только фаза 2: stars3b.sp0 (+0x34, ключ, палитра stars3b.raw), затем
// stars3s.sp0 (+0x40 Add, палитра stars3s.raw), кадр +0x3d0 по модулю числа кадров каждого файла, точка +0x3b1/+0x3b5.
import { describe, expect, it } from 'vitest';
import { spellFiles, spellSprites, ufoSprites } from '../src/app/magic-view.ts';
import { PHASE, SPELL_CLASSES, spriteFrames, type ActiveSpell } from '../src/magic/index.ts';
import type { Province } from '../src/core/index.ts';

const STARS3 = 15; // число: cSpell_Stars3 +0x3cc
const vortex = (phase: number, frame: number) => ({ id: 7, no: STARS3, phase, frame, posX: 300, posY: 200 } as unknown as ActiveSpell);

describe('Stars3: два спрайта (vslot9 0x8268cc0)', () => {
  it('фаза 2: stars3b ключом, затем stars3s сложением — в той же точке; кадр по модулю числа кадров своего файла', () => {
    const f = 47; // число: кадр объекта больше числа кадров (30) — по модулю
    expect(spellSprites(vortex(PHASE.act, f))).toEqual([
      { file: 'data/spell/stars3b.sp0', frame: f % spriteFrames('stars3b').length, x: 300, y: 200, pal: 'data/spell/stars3b.raw', mode: 'key', onCell: true }, // этап 71: проверка клетки карты под вихрем (vslot9) 📖
      { file: 'data/spell/stars3s.sp0', frame: f % spriteFrames('stars3s').length, x: 300, y: 200, pal: 'data/spell/stars3s.raw', mode: 'add', onCell: true },
    ]);
  });
  it('другие фазы — ничего (vslot9: +0x3c4 ≠ 2 → выход)', () => {
    for (const ph of [PHASE.wait, PHASE.finished, PHASE.act2, PHASE.end]) expect(spellSprites(vortex(ph, 3))).toEqual([]);
  });
  it('прочие классы — один спрайт, как раньше (Sun1)', () => {
    expect(spellSprites({ ...vortex(PHASE.act, 5), no: 1 }).map(s => s.file)).toEqual(['data/spell/sun1.sp0']); // число: Sun1
  });
  it('ufoSprites: у вихря в ufoList — оба спрайта по порядку; файлы stars3s грузятся с экраном', () => {
    const p = { magic: { spells: [vortex(PHASE.act, 2)] }, combat: { ufos: [{ spell: 7 }] } } as unknown as Province;
    expect(ufoSprites(p).map(s => [s.file, s.mode])).toEqual([['data/spell/stars3b.sp0', 'key'], ['data/spell/stars3s.sp0', 'add']]);
    expect(spellFiles(SPELL_CLASSES)).toEqual(expect.arrayContaining(['data/spell/stars3s.sp0', 'data/spell/stars3s.raw']));
  });
});
