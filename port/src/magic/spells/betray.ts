// Общее Nature4 White Collar и Soul6 Souls of Betrayal — mechanics.md §7.4 Nature4 п. 5, §7.5 Soul6: осмотр тип 9 от клетки
// жреца (спираль d < GetRange, все племена 0…10, живые и видимые — шов SpellBody.lookAll) и обратный вызов SelectVictim
// (Nature4_SelectVictim 0x826f170, Soul6_SelectVictim 0x8279340): враг (не своё, не союз, не племя 9) → trunc(101·Rnd) ≤
// Percent → trunc(101·Rnd) ≥ сопротивление сферы (обрезка [0, 100]) → в хвост списка. 📖

import { rndScaled, type Man } from '../../core/index.ts';
import { arr, num, type ActiveSpell, type SpellWorld } from '../base.ts';
import { manPix } from '../geometry.ts';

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

// ---------------------------------------------------------------- «ошейники» / «души» — узлы списка жертв (этап 51, кусок Т)
// Узел списка +0x3dc (Nature4: 0x18 байт; Soul6: 0x14) — номер жертвы, кадр анимации (+4), пиксель (+9/+0xd у Nature4,
// +8/+0xc у Soul6). Рисует их vslot9 класса (cSpell_Nature4 0x826ee50, cSpell_Soul6 0x8279050; app/magic-view.ts
// nodeSprites); симуляция их не читает. 📖

/** SelectVictim (0x826f170 / 0x8279340): новый узел — в пикселе ЖРЕЦА (клетка + FUN_080997e0), кадр 0. Порядок — как жертвы. */
export function nodesInit(sp: ActiveSpell, w: SpellWorld, c: Man, victims: readonly number[]): void {
  const at = manPix(c, w.body);
  sp.data.nx = victims.map(() => at.x);
  sp.data.ny = victims.map(() => at.y);
  sp.data.nf = victims.map(() => 0);
  sp.data.step = 1; // число: +0x3e0 = 1 (конструктор класса)
}

const FLY_END = 21; // число: Process фаза 2 — шаг (цель − узел) / (0x15 − кадр)

/** Process, фаза 2: каждый узел — к пикселю жертвы (клетка + сдвиг идущего) на (цель − узел) / (21 − кадр), деление C. */
export function nodesFly(sp: ActiveSpell, w: SpellWorld): void {
  const v = arr(sp, 'victims'), nx = arr(sp, 'nx'), ny = arr(sp, 'ny'), k = FLY_END - sp.frame;
  for (let i = 0; i < v.length && i < nx.length; i++) {
    const m = w.body.man(v[i]);
    if (!m) continue; // у оригинала manByIndex[номер] — объект жив до удаления заклинания ❓ (порт: человека нет — узел стоит)
    const t = manPix(m, w.body);
    nx[i] += Math.trunc((t.x - nx[i]) / k);
    ny[i] += Math.trunc((t.y - ny[i]) / k);
  }
}

/** Process, фаза 3: кадр каждого узла += шаг (+0x3e0). */
export function nodesStep(sp: ActiveSpell): void {
  const nf = arr(sp, 'nf'), d = num(sp, 'step');
  for (let i = 0; i < nf.length; i++) nf[i] += d;
}
