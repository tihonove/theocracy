// check:full (THEO_FULL=1, живой эталон), этап 10, критерии 3 и 8: пересъёмка автобоя a1-sw10 (K0 + 10 × 10 мечников →
// Emulate) и дипломатии d5-ally-4550 (B0, казна 4550 → Offer Alliance Axocopan) скриптом stages/10-realm/src/realm_oracle.py
// в свежий каталог work/10-realm/full/<метка>/ и сверка порта с ними (как tests/realm-oracle-*.test.ts по записям). ~5 мин.
// Автобой новой съёмки — другой ГСЧ (кадры до Emulate зависят от настенного времени): порт обязан найти смещение ГСЧ, при
// котором ходы, HP всех людей и число вызовов ГСЧ за кадр совпадут побитово.
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { stepInPlace, type Command, type SaveData } from '../../src/core/index.ts';
import { repoRoot } from '../../src/platform/node/gamedir.ts';
import { workDir } from '../lib/data.ts';
import { realmMods, selap, world } from '../lib/realm.ts';
import { battleRecFromDir, diff, fight, findShift, scenJson, scenSave, scenState, show, wantTurns } from '../lib/realm-oracle.ts';

const tribesView = (s: SaveData) => s.game.tribes.slice(0, 8).map(t => ({ jewel: t.jewel, relation: t.relation, modification: t.modification })); // число: 8 держав

describe('эталон: сценарии Realm сняты заново и сошлись с портом', () => {
  it('a1-sw10 (автобой побитово) и d5-ally-4550 (союз за 4550)', () => {
    const tag = `full-${Date.now()}`;
    const out = join(workDir(), '10-realm/full', tag);
    execFileSync('python3', ['-I', join(repoRoot, 'stages/10-realm/src/realm_oracle.py'), 'a1-sw10,d5-ally-4550', '--tag', tag, '--out', out],
      { stdio: 'inherit', timeout: 1_800_000 });
    const a1 = join(out, 'a1-sw10'), rec = battleRecFromDir(a1);
    expect(rec.turns.length).toBeGreaterThan(0);
    const k = findShift(a1, rec, 25); // число: провинция 25
    expect(k).toBeGreaterThanOrEqual(0);
    const r = fight(a1, rec, 25, k); // число: провинция 25
    expect(r.turns).toEqual(wantTurns(rec));
    expect(r.hp).toEqual(r.want);
    expect(r.count).toBe(rec.lastFrame.rng.count);
    const d5 = join(out, 'd5-ally-4550'), s = scenState(d5), J = scenJson<{ jewels: number }>(d5, 'meta.json').jewels;
    s.save.game.tribes[0].jewel = J;
    stepInPlace(s, { dtUs: 0, commands: [{ type: 'diplomacyOffer', tribe: 0, other: 1, action: 'offerAlliance', jewels: J } as Command] }, realmMods(), selap(), world());
    expect(show(diff(tribesView(s.save), tribesView(scenSave(d5, 'after.tsg'))))).toBe('');
  }, 2_000_000);
});
