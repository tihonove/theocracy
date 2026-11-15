// Сверка Sun1…Sun6, Moon1…Moon6 и жреца со срезами эталона куска В — stages/9-magic/out/records/spells.json (как снято —
// stages/9-magic/out/scenarios.md). Полные трассы — ~/workspace/theocracy/work/9-magic/spells/<id>/rep1 (не нужны: срез в git).
// Сверяется то, что не зависит от расстановки людей: фазы (смены фаз и кадр фазы относительно кадра списания, кадр удаления),
// цена/списано/опыт, концентрация по касте, урон по сопротивлению 33 (всадник), длительности эффектов. Порт — стенд
// tests/lib/magic.ts (объект без жреца) и поле с настоящими боем и магией (жрец).
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { Man } from '../src/core/index.ts';
import { manaXp } from '../src/combat/index.ts';
import { spellInfo, spellCost } from '../src/magic/index.ts';
import { arena, frame, make, MOON, priestAt, put, rig, runSpell, selap, spellHits, SUN, type Field } from './lib/magic.ts';

const P = selap();
const here = dirname(fileURLToPath(import.meta.url));
interface RecSpell { no: number; cost: number; spent?: number | null; casterXp?: [number, number] | null; concentration?: number | null; finish?: number | null; gone?: number | null; phases: [number, number, number][]; cancelled: number }
interface Rec { id: string; spells?: RecSpell[]; hits: { kind: string; d: number; caste: number; f: number }[] }
const RECS: Record<string, Rec> = JSON.parse(readFileSync(resolve(here, '../../stages/9-magic/out/records/spells.json'), 'utf8'));
const KNIGHT = 17; // число: каста всадника (сопротивление 33) — цели эталона

const ours = Object.entries(RECS).flatMap(([id, r]) => (r.spells ?? []).filter(s => s.no >= 1 && s.no <= 12 && s.finish != null).map((s, k) => ({ id: `${id}#${k}`, s, r })));

function target(f: Field, no: number, pr: Man): { man?: number; x?: number; y?: number } {
  const info = spellInfo(no)!;
  if (info.target === 'enemy') { const t = put(f, 'Swordsman', pr.x + 4, pr.y, 1); return { man: t.index }; }
  if (info.target === 'friend') { const t = put(f, 'Swordsman', pr.x + 1, pr.y, 0); return { man: t.index }; }
  if (info.target === 'area') return { x: pr.x + 5, y: pr.y };
  return {};
}

describe('эталон: фазы объекта заклинания относительно Spell_Finish (records/spells.json)', () => {
  it('записей Sun/Moon со списанием — не меньше 15', () => { expect(ours.length).toBeGreaterThanOrEqual(15); });
  it.each(ours.map(o => [o.id, o] as const))('%s', (_id, { s }) => {
    const f = arena(); f.s.save.game.tribes[0].mana = [10000, 10000, 10000, 10000, 10000];
    const pr = priestAt(f, spellInfo(s.no)!.sphere, 40, 60, { high: true });
    const aim = target(f, s.no, pr);
    const r = rig(f);
    make(f, r, pr, s.no, aim);
    const port: [number, number, number][] = [];
    let last = -1;
    const max = s.gone != null ? s.gone - s.finish! + 5 : (s.phases.at(-1)![0] - s.finish! + 5);
    const calls = runSpell(f, r, max, (k, sp) => { if (sp.phase !== last) { port.push([k - 1, sp.phase, sp.frame]); last = sp.phase; } });
    const rec = s.phases.filter(p => p[1] > 0).map(([fr, ph, pf]) => [fr - s.finish!, ph, pf]);
    expect(port.slice(0, rec.length)).toEqual(rec);
    if (s.gone != null) expect(calls - 1).toBe(s.gone - s.finish!);
  });
});

describe('эталон: цена, списано, опыт ⌊33·цена/100⌋, концентрация по касте', () => {
  it.each(ours.filter(o => o.s.spent != null).map(o => [o.id, o] as const))('%s', (_id, { s }) => {
    expect(spellCost(spellInfo(s.no)!, P)).toBe(s.cost);
    if (s.spent) expect(s.spent).toBe(s.cost); // ИИ (e-res-*) списывает из 70000 — в срезе 0 у племени 0
    if (s.casterXp) expect(s.casterXp[1] - s.casterXp[0]).toBe(manaXp(s.cost, P));
  });
  it.each([[SUN, 1, 50], [MOON, 7, 79]] as const)('сфера %i: от вставки в ufoList до списания — как в эталоне', (sph, no, conc) => {
    const recConc = new Set(ours.filter(o => spellInfo(o.s.no)!.sphere === sph && o.s.concentration).map(o => o.s.concentration));
    expect([...recConc]).toEqual([conc]);
    const f = arena(); f.s.save.game.tribes[0].mana = [1000, 1000, 1000, 1000, 1000];
    const pr = priestAt(f, sph, 60, 60), t = put(f, 'Swordsman', 64, 60, 1, 6);
    frame(f); t.combat!.rt.stunTimer = 30000;
    frame(f, [{ type: 'cast', tribe: 0, province: f.province, spell: no, caster: pr.index, target: t.index }]);
    let k = 0;
    while (!f.events.some(e => e.type === 'spellCast') && k < 200) { frame(f); k++; }
    expect(k).toBe(conc);
  });
});

describe('эталон: урон по сопротивлению 33 — ⌊Wound·67/100⌋', () => {
  const magic = (id: string) => new Set(RECS[id].hits.filter(h => h.kind === 'magic' && h.caste === KNIGHT).map(h => -h.d));
  it.each([
    ['c-sun1/rep1', 1, 4], ['c-moon1/rep1', 7, 60], ['e-sun3/rep1', 3, 8], ['e-sun6/rep1', 6, 24], ['e-moon3/rep1', 9, 5],
  ] as const)('%s: №%i по %i', (id, no, d) => {
    expect(magic(id).has(d)).toBe(true);
    const f = arena(); f.s.save.game.tribes[0].mana = [10000, 10000, 10000, 10000, 10000];
    const pr = priestAt(f, spellInfo(no)!.sphere, 40, 60, { high: true });
    const t = put(f, 'Lovas', 44, 60, 1); t.magicRes = [33, 33, 33, 33, 33];
    const r = rig(f);
    make(f, r, pr, no, spellInfo(no)!.target === 'enemy' ? { man: t.index } : { x: 44, y: 60 });
    runSpell(f, r, 200, () => { t.cur[0] = t.max[0]; });
    expect(new Set(spellHits(r.events, t.index).map(h => h.damage))).toEqual(new Set([d]));
  });
  it('c-sun1: 15 ударов подряд по цели (кадры +31…+45 от списания)', () => {
    const fin = RECS['c-sun1/rep1'].spells![0].finish!;
    const fr = RECS['c-sun1/rep1'].hits.filter(h => h.kind === 'magic' && h.f > fin && h.f <= fin + 45 && -h.d >= 4).map(h => h.f - fin);
    expect(fr).toEqual(Array.from({ length: 15 }, (_, i) => 31 + i)); // +39: 16 = 4 + удар мечника в том же кадре
  });
});
