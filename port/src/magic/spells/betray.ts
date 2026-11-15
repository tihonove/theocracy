// Общее Nature4 White Collar и Soul6 Souls of Betrayal — mechanics.md §7.4 Nature4 п. 5, §7.5 Soul6: осмотр тип 9 от клетки
// жреца (спираль d < GetRange, все племена 0…10, живые и видимые — шов SpellBody.lookAll) и обратный вызов SelectVictim
// (Nature4_SelectVictim 0x826f170, Soul6_SelectVictim 0x8279340): враг (не своё, не союз, не племя 9) → trunc(101·Rnd) ≤
// Percent → trunc(101·Rnd) ≥ сопротивление сферы (обрезка [0, 100]) → в хвост списка. 📖

import { rndScaled, type Man } from '../../core/index.ts';
import type { SpellWorld } from '../base.ts';

const ROLL = 101; // число: trunc(101.0·Rnd)
const RES_MAX = 100; // число: сопротивление обрезается в [0, 100]
const ALLY = 5, ITEMS = 9; // число: отношение «союз», племя предметов на карте
const BYTE = 0xff; // число: радиус осмотра — байт GetRange()

/** Жертвы осмотра вокруг жреца `c` по порядку спирали (Rnd — в том же порядке, 1 или 2 на врага, 0 на не-врага). */
export function selectVictims(w: SpellWorld, c: Man, radius: number, percent: number, sphere: number): number[] {
  const T = w.s.save.game.tribes[c.tribe];
  const rel = T?.relation ?? [];
  const out: number[] = [];
  for (const m of w.body.lookAll(c.x, c.y, radius & BYTE)) {
    if (m.tribe === c.tribe || rel[m.tribe] === ALLY || m.tribe === ITEMS) continue; // нейтралы 7, 8, 10 — тоже «враги»
    if (rndScaled(w.rng, ROLL) > percent) continue;
    const r2 = rndScaled(w.rng, ROLL);
    const res = Math.max(0, Math.min(RES_MAX, m.magicRes[sphere]));
    if (res <= r2) out.push(m.index);
  }
  return out;
}
