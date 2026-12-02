// Этап 41, кусок В: срез записей эталона в git (stages/41-verify-tails/out/records-v/v41-magic.json, v_oracle.py slice) — то, что
// сцены показали об оригинале, проверяется без work/: ГСЧ панели человека (кр. 12б), ягуары за жрецом и дикие (кр. 12а),
// заклинание на отряд, жрец ИИ, нейтралы, два наложения подряд (кр. 13).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot } from '../src/platform/node/gamedir.ts';

interface Rec { priest: number; steps: { kind: string; f: number }[]; spells: [number, number[][]][];
  people: [number, number, number, number, number, number, number, number][]; outsideDo: Record<string, number> }
const R = JSON.parse(readFileSync(join(repoRoot, 'stages/41-verify-tails/out/records-v/v41-magic.json'), 'utf8')) as Record<string, Rec>;
const JAGUAR_TRIBE_WILD = 8; // число: племя диких (FollowMaster: Man_SetTribe(8))

describe('ГСЧ панели человека (cVOManInfo ⌊3·Rnd⌋) — только при входе', () => {
  it('v41-panel: выделение жреца, мечника, земли, рамкой и пробел — вызовов ГСЧ вне cProvince::Do нет (кроме конструктора консоли)', () => {
    const r = R['v41-panel'];
    expect(r.steps.map(s => s.kind)).toEqual(expect.arrayContaining(['select', 'click', 'box', 'key']));
    const callers = Object.keys(r.outsideDo);
    expect(callers.length).toBeGreaterThan(0);
    for (const k of callers) expect(k, k).toMatch(/^cMan::ctorNew/); // man swordsman 0 1 (консоль)
    expect(callers.some(k => k.includes('cVOManInfo'))).toBe(false);
  });
});

describe('ягуары Nature6 (FollowMaster)', () => {
  const tribeAt = (r: Rec, id: number, f: number) => r.people.filter(p => p[1] === id && p[0] <= f).at(-1)?.[2];
  it('v41-jag-follow: жрец ушёл — ягуары идут следом (клетка y уменьшается), племя 0 до конца', () => {
    const r = R['v41-jag-follow'];
    const jag = [...new Set(r.people.filter(p => p[1] !== r.priest).map(p => p[1]))];
    expect(jag.length).toBe(12); // число: Nature6_Beasts
    const moved = jag.filter(id => { const ys = r.people.filter(p => p[1] === id && p[3] > 0).map(p => p[5]); return Math.min(...ys) < Math.max(...ys) - 10; });
    expect(moved.length).toBeGreaterThan(6);
    for (const id of jag) expect(r.people.filter(p => p[1] === id).every(p => p[2] === 0), String(id)).toBe(true);
  });
  it('v41-jag-wild / jag-far / jag-dark: hp жреца := 0 — все ягуары → племя 8', () => {
    for (const n of ['v41-jag-wild', 'v41-jag-far', 'v41-jag-dark']) {
      const r = R[n];
      const poke = r.steps.find(s => s.kind === 'poke')!.f;
      const jag = [...new Set(r.people.filter(p => p[1] !== r.priest).map(p => p[1]))];
      for (const id of jag) {
        expect(tribeAt(r, id, poke - 1), `${n} ${id} до`).toBe(0);
        expect(r.people.some(p => p[1] === id && p[0] > poke && p[2] === JAGUAR_TRIBE_WILD), `${n} ${id} после`).toBe(true);
      }
    }
  });
});
