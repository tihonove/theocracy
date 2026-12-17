// Этап 69: x — рассыпаться (FUN_081c2b90, combat/orders.ts spreadMen) против записи эталона (stages/69-hotkeys/src/x69_oracle.py →
// work/69-hotkeys/x69/x-*-{0,1}.json, сжато — tests/data/oracle-69-x.json; sha256 — stages/69-hotkeys/out/manifest-x69.sha256).
// Пробы: «x-lead» — выделен один командир B (его члены не выделены), «x-two» — рамка вокруг двух отрядов (выделены командиры A, B
// и одиночки в рамке). Из памяти до x: клетка, каста, командир (+0xc), выделен (+0xf8 & 0x80); после x — цель MoveTo (+0x16c,
// +0x170). Порт: те же люди на пустом поле (tests/lib/move.ts), те же отряды и выделение → spreadMen → цель «идти» каждого.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CASTES, rngInit, type Man } from '../src/core/index.ts';
import { liveOf, spreadMen, SELECTED, type MoveCtx } from '../src/combat/index.ts';
import { field, put } from './lib/move.ts';

interface Trial { rng0: [number, number]; rng1: [number, number]; frames: [number, number]; men: number[][] }
const X = JSON.parse(readFileSync(new URL('./data/oracle-69-x.json', import.meta.url), 'utf8')) as { columns: string[]; trials: Record<string, Trial> };
const col = (k: string) => X.columns.indexOf(k);
const W = 160, H = 320; // число: поле шире клеток людей провинции 25 у записи

/** Цель «идти» человека после spreadMen (userCmd 1). */
const goalOf = (m: Man) => { const u = liveOf(m).mv.userCmd; return u && u.cmd === 1 ? [u.x!, u.y!] : null; }; // число: userCmd 1 — идти

describe('x против эталона (x69_oracle.py)', () => {
  for (const [name, t] of Object.entries(X.trials)) {
    it(`${name}: цель каждого, кого рассыпал эталон, — как у порта`, () => {
      const f = field(W, H);
      const p = f.s.save.game.realm.provinces.items[f.province]!, l = p.men[0]!;
      const by = new Map<number, Man>();
      for (const r of t.men) {
        const m = put(f, CASTES[r[col('caste')]!]!, r[col('x')]!, r[col('y')]!);
        if (r[col('selected')]) m.unkF8 |= SELECTED;
        by.set(r[col('index')]!, m);
      }
      // отряды — по полю +0xc записи (командир — тот, на кого указывают; командирская каста — свой отряд с рождения)
      for (const r of t.men) {
        const lead = r[col('leader')]!, m = by.get(r[col('index')]!)!;
        if (!lead || !by.has(lead)) continue;
        const g = l.groups.find(x => x.leader === by.get(lead))!;
        l.singles = l.singles.filter(x => x !== m);
        g.members.push(m);
      }
      for (const g of l.groups) g.leader.formationLeading = 0; // строй не ведёт: подчинённых ставит их собственное «рассыпаться» (см. orders.ts)
      const sel = t.men.filter(r => r[col('selected')]).map(r => by.get(r[col('index')]!)!);
      spreadMen({ p, rng: rngInit() } as unknown as MoveCtx, sel);
      // стоящий в центре (dx = 0, dy / 2 = 0) — смещение по ГСЧ (trunc(3·Rnd − 1), 2·trunc(3·Rnd − 1)): между снимком памяти и x
      // игра тянет ГСЧ сотни раз (rng0 → rng1), поэтому сверяется не значение, а что цель — одна из допустимых и у порта, и у эталона
      const n = t.men.length, cx = Math.trunc(t.men.reduce((a, r) => a + r[col('x')]!, 0) / n), cy = Math.trunc(t.men.reduce((a, r) => a + r[col('y')]!, 0) / n);
      const atCenter = (r: number[]) => r[col('x')] === cx && Math.trunc((r[col('y')]! - cy) / 2) === 0; // число: dy / 2 (деление C)
      const allowed = (r: number[]) => {
        const out: string[] = [];
        for (const dx of [-1, 0, 1]) for (const dy of [-2, 0, 2]) { // число: trunc(3·Rnd − 1) ∈ {−1, 0, 1}; dy = 2·то же
          if (!dx && !dy) continue;
          const d = Math.trunc(Math.sqrt(dx * dx + ((dy * dy) >> 2))); // число: dy² >> 2
          out.push(`${r[col('x')]! + Math.trunc(5 * dx / d)},${r[col('y')]! + Math.trunc(5 * dy / d)}`); // число: шаг 5
        }
        return out;
      };
      let random = 0;
      for (const r of t.men) {
        const m = by.get(r[col('index')]!)!, got = goalOf(m), want = [r[col('destX')], r[col('destY')]];
        if (atCenter(r)) {
          random++;
          expect(allowed(r), `${r[col('index')]} (в центре): эталон`).toContain(want.join(','));
          expect(allowed(r), `${r[col('index')]} (в центре): порт`).toContain(got!.join(','));
        } else expect({ i: r[col('index')], goal: got }).toEqual({ i: r[col('index')], goal: want });
      }
      expect(random).toBeLessThanOrEqual(1); // число: в центре — не больше одного (в записи — по одному в каждой пробе)
    });
  }
});
