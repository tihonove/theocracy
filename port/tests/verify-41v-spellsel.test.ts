// Этап 41, кусок В: выбор кнопки заклинания после приказа (vslot31) — у жреца Природы (cMan_JudasPriest4::vslot31 0x824f7c0)
// spellNo := 0xff (нет выбора): правый щелчок после Nature6 — только «идти» ✅ эталон v41-jag-follow (spellNo −1, userCmd 1);
// у прочих жрецов — 0 (первая кнопка). Раньше порт ставил 0 всем — у жреца Природы правый щелчок колдовал Nature1.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createManObject, rngInit } from '../src/core/index.ts';
import { afterOrder, selectedSpell } from '../src/app/magic-orders.ts';
import { repoRoot } from '../src/platform/node/gamedir.ts';
import { selapParams } from './lib/economy-oracle.ts';

const P = selapParams();
const Q = [100, 100, 100, 100]; // число: качество
const NATURE = 23, SUN = 0, MOON = 21, STARS = 22, SOUL = 24; // число: касты жрецов (castes.gen: JudasPriest4, JudasPriest, 2, 3, 5)

describe('vslot31 после приказа', () => {
  it('жрец Природы — нет выбора (−1), правая кнопка заклинания не даёт; прочие жрецы — кнопка 0', () => {
    const n = createManObject(NATURE, 0, 280, Q, P, rngInit());
    n.isHighPriest = 1;
    expect(afterOrder(n)).toBe(-1);
    expect(selectedSpell(n, new Map([[280, afterOrder(n)]]))).toBe(0);
    for (const c of [SUN, MOON, STARS, SOUL]) expect(afterOrder(createManObject(c, 0, 281, Q, P, rngInit())), String(c)).toBe(0);
  });
  it('эталон v41-jag-follow: после Nature6 у жреца spellNo −1, правый щелчок — «идти» (userCmd 1)', () => {
    const r = JSON.parse(readFileSync(join(repoRoot, 'stages/41-verify-tails/out/records-v/v41-magic.json'), 'utf8'))['v41-jag-follow'];
    const mv = r.steps.find((s: { kind: string }) => s.kind === 'move');
    expect(mv.accepted).toBe(true);
    const t = mv.tries.at(-1);
    expect(t.now.userCmd.slice(-2)).toBe('01'); // флаг приказа игрока; код 1 уже исполнен (mode 0 — идёт)
    expect(t.now.mode).toBe(0); // число: mode 0 — идёт
  });
});
