// Сверка Nature1…Nature6, Soul1…Soul6 со срезами эталона куска В — stages/9-magic/out/records/spells.json (как снято —
// stages/9-magic/out/scenarios.md; полные трассы — ~/workspace/theocracy/work/9-magic/spells/<id>/rep1). Сверяется то, что не
// зависит от расстановки людей и ГСЧ боя: фазы объекта относительно кадра списания, кадр удаления, цена/опыт, концентрация,
// эффекты (сопротивление, лечение, бонусы, ягуары, удары Soul1, телепорт), а для Nature4/Soul6 — кто попал в осмотр
// (расстановка — из трассы на кадре фазы 1). Порт — стенд tests/lib/magic.ts (объект без жреца) и поле с боем и магией.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { Man } from '../src/core/index.ts';
import { fightOf, manaXp } from '../src/combat/index.ts';
import { spellCost, spellInfo } from '../src/magic/index.ts';
import { arena, frame, make, MOON, NATURE, priestAt, put, rig, runSpell, selap, SOUL, spellHits, type Field } from './lib/magic.ts';

const P = selap();
const here = dirname(fileURLToPath(import.meta.url));
interface RecSpell { no: number; cost: number; spent?: number | null; casterXp?: [number, number] | null; concentration?: number | null; finish?: number | null; gone?: number | null; phases: [number, number, number][] }
interface Rec {
  id: string; spells?: RecSpell[]; hits: { kind: string; d: number; caste?: number; f: number; man: number }[];
  changes: [number, number, string, unknown, unknown][];
}
const RECS: Record<string, Rec> = JSON.parse(readFileSync(resolve(here, '../../stages/9-magic/out/records/spells.json'), 'utf8'));
const KNIGHT = 17; // число: каста всадника (сопротивление 33) — цели эталона

const ours = Object.entries(RECS).flatMap(([id, r]) => (r.spells ?? []).filter(s => s.no >= 19 && s.no <= 30 && s.finish != null).map((s, k) => ({ id: `${id}#${k}`, s, r })));
const mana = (f: Field, n = 10000) => { f.s.save.game.tribes[0].mana = [n, n, n, n, n]; };

function target(f: Field, no: number, pr: Man): { man?: number; x?: number; y?: number } {
  const info = spellInfo(no)!;
  if (info.target === 'enemy') { const t = put(f, 'Swordsman', pr.x + 4, pr.y, 1); return { man: t.index }; }
  if (info.target === 'friend') { const t = put(f, 'Swordsman', pr.x + 1, pr.y, 0); return { man: t.index }; }
  if (info.target === 'area') return { x: pr.x + 5, y: pr.y };
  return {};
}
const RNG_END: ReadonlySet<number> = new Set([27]); // Soul3: конец зависит от ГСЧ (число душ) — сверяются только фазы

describe('эталон: фазы объекта заклинания относительно Spell_Finish (Nature, Soul)', () => {
  it('записей Nature/Soul со списанием — не меньше 15', () => { expect(ours.length).toBeGreaterThanOrEqual(15); });
  it.each(ours.map(o => [o.id, o] as const))('%s', (_id, { s }) => {
    const f = arena(); mana(f);
    const pr = priestAt(f, spellInfo(s.no)!.sphere, 40, 60, { high: true });
    const aim = target(f, s.no, pr);
    const r = rig(f);
    const sp = make(f, r, pr, s.no, aim)!;
    const ph3 = s.phases.find(p => p[1] === 3);
    if (s.no === 25 && ph3) sp.data.delay = ph3[2] - 10; // Soul1: задержка — ГСЧ конструктора (фаза 3 на delay + 10)
    const port: [number, number, number][] = [];
    let last = -1;
    const max = s.gone != null ? s.gone - s.finish! + 5 : (s.phases.at(-1)![0] - s.finish! + 5);
    const calls = runSpell(f, r, max, (k, x) => { if (x.phase !== last) { port.push([k - 1, x.phase, x.frame]); last = x.phase; } });
    const rec = s.phases.filter(p => p[1] > 0).map(([fr, ph, pf]) => [fr - s.finish!, ph, pf]);
    expect(port.slice(0, rec.length)).toEqual(rec);
    // Soul1 охраны (e-soul3, e-soul6): цель погибла в бою раньше конца — объект удалён раньше (кадр зависит от боя)
    const early = s.no === 25 && (!ph3 || s.gone! - s.finish! < P.Soul1_EndTime + 36 + ph3[2] - 10); // число: Soul1 живёт до EndTime + 36 + delay
    if (s.gone != null && !RNG_END.has(s.no) && !early) expect(calls - 1).toBe(s.gone - s.finish!);
  });
});

describe('эталон: цена, списано, опыт, концентрация (Природа 79, Душа 56 кадров)', () => {
  it.each(ours.filter(o => o.s.spent != null).map(o => [o.id, o] as const))('%s', (_id, { s }) => {
    expect(spellCost(spellInfo(s.no)!, P)).toBe(s.cost);
    if (s.spent) expect(s.spent).toBe(s.cost);
    if (s.casterXp) expect(s.casterXp[1] - s.casterXp[0]).toBe(manaXp(s.cost, P));
  });
  it.each([[NATURE, 20, 79], [SOUL, 26, 56]] as const)('сфера %i: от вставки в ufoList до списания', (sph, no, conc) => {
    const recConc = new Set(ours.filter(o => spellInfo(o.s.no)!.sphere === sph && o.s.concentration).map(o => o.s.concentration));
    expect([...recConc]).toEqual([conc]);
    const f = arena(); mana(f, 1000);
    const pr = priestAt(f, sph, 60, 60);
    frame(f);
    frame(f, [{ type: 'cast', tribe: 0, province: f.province, spell: no, caster: pr.index }]);
    let k = 0;
    while (!f.events.some(e => e.type === 'spellCast') && k < 200) { frame(f); k++; }
    expect(k).toBe(conc);
  });
});

/** Изменения поля человека в записи: [кадр − списание, до, после]. */
const changes = (id: string, field: string, finish: number) =>
  RECS[id].changes.filter(c => c[2] === field).map(c => [c[0] - finish, c[3], c[4]]);

describe('эталон: эффекты', () => {
  it.each([['c-nature2/rep1', 20, 70, -70], ['e-res-nature2/rep1', 20, 70, -70], ['c-soul2/rep1', 26, 80, -80], ['e-res-soul2/rep1', 26, 80, -80]] as const)(
    '%s: magicRes 50 → %i в кадр списания, → %i в кадр конца (NATURE2_RES_ZERO / SOUL2_RES_ZERO)', (id, no, on, off) => {
      const fin = RECS[id].spells![0].finish!;
      const rec = changes(id, 'magicRes', fin);
      const f = arena(); mana(f);
      const pr = priestAt(f, spellInfo(no)!.sphere, 40, 60);
      pr.magicRes = [50, 50, 50, 50, 50];
      const r = rig(f);
      make(f, r, pr, no);
      const port: [number, number[], number[]][] = [];
      let prev = pr.magicRes.slice();
      const calls = runSpell(f, r, 1000, k => { if (pr.magicRes.join() !== prev.join()) { port.push([k - 1, prev, pr.magicRes.slice()]); prev = pr.magicRes.slice(); } });
      expect(rec).toEqual([[0, [50, 50, 50, 50, 50], Array(5).fill(on)], [calls - 1, Array(5).fill(on), Array(5).fill(off)]]);
      expect(port).toEqual(rec);
    });
  it('c-soul2: missileRes 0 → 80 → 0 (кадры 0 и 481)', () => {
    expect(changes('c-soul2/rep1', 'missileRes', RECS['c-soul2/rep1'].spells![0].finish!)).toEqual([[0, 0, 80], [P.Soul2_EndTime + 1, 80, 0]]);
    const f = arena(); mana(f);
    const pr = priestAt(f, SOUL, 40, 60);
    const r = rig(f);
    make(f, r, pr, 26);
    let mid = -1;
    expect(runSpell(f, r, 1000, k => { if (k === 1) mid = pr.missileRes; }) - 1).toBe(P.Soul2_EndTime + 1);
    expect([mid, pr.missileRes]).toEqual([80, 0]);
  });
  it.each([['e-res-nature2/rep1', NATURE, 20], ['e-res-soul2/rep1', SOUL, 26]] as const)('%s: Moon1 по жрецу после конца — 90 (сопротивление −70/−80 ≡ 0; при 50 было бы 45)', (id, sph, no) => {
    expect(RECS[id].hits.filter(h => h.kind === 'magic')[0].d).toBe(-P.Moon1_Wound);
    const f = arena(); mana(f); f.s.save.game.tribes[1].mana = [9999, 9999, 9999, 9999, 9999];
    const pr = priestAt(f, sph, 40, 60); pr.magicRes = [50, 50, 50, 50, 50];
    const foe = priestAt(f, MOON, 44, 60, { tribe: 1 });
    const moon = (rr: ReturnType<typeof rig>) => { make(f, rr, foe, 7, { man: pr.index }); runSpell(f, rr, 100, () => { pr.cur[0] = pr.max[0]; }); return spellHits(rr.events, pr.index)[0].damage; };
    expect(moon(rig(f))).toBe(Math.trunc(P.Moon1_Wound * 50 / 100));
    const r = rig(f);
    make(f, r, pr, no);
    runSpell(f, r, 1000);
    expect(moon(rig(f))).toBe(P.Moon1_Wound);
  });
  it('c-soul1: 5 ударов по 20 (30 при сопротивлении 33) раз в 5 кадров, с кадра 11 (delay 0)', () => {
    const fin = RECS['c-soul1/rep1'].spells![0].finish!;
    const rec = RECS['c-soul1/rep1'].hits.filter(h => h.kind === 'magic' && h.caste === KNIGHT && h.f > fin && h.f < fin + 40).map(h => [h.f - fin, -h.d]);
    expect(rec).toEqual([11, 16, 21, 26, 31].map(k => [k, 20]));
    const f = arena(); mana(f);
    const pr = priestAt(f, SOUL, 40, 60);
    const t = put(f, 'Lovas', 44, 60, 1); t.magicRes = [33, 33, 33, 33, 33];
    const r = rig(f);
    const sp = make(f, r, pr, 25, { man: t.index })!;
    sp.data.delay = 0;
    const port: number[][] = [];
    let n = 0;
    runSpell(f, r, 200, k => { const h = spellHits(r.events, t.index); if (h.length > n) { port.push([k - 1, h[n].damage]); n = h.length; } t.cur[0] = t.max[0]; });
    expect(port).toEqual(rec);
  });
  it('e-soul4: bonus [0,0,10,10] с кадра 240 по 481 (SOUL4_HALF)', () => {
    const fin = RECS['e-soul4/rep1'].spells![0].finish!;
    const rec = changes('e-soul4/rep1', 'bonus', fin);
    expect(rec).toEqual([[240, [0, 0, 0, 0], [0, 0, 10, 10]], [481, [0, 0, 10, 10], [0, 0, 0, 0]]]);
    const f = arena(); mana(f);
    const pr = priestAt(f, SOUL, 40, 60), own = put(f, 'Swordsman', 41, 60, 0);
    const r = rig(f);
    make(f, r, pr, 28, { man: own.index });
    const port: unknown[] = [];
    let prev = own.bonus.slice();
    const calls = runSpell(f, r, 1000, k => { if (own.bonus.join() !== prev.join()) { port.push([k - 1, prev, own.bonus.slice()]); prev = own.bonus.slice(); } });
    expect(calls - 1).toBe(481);
    expect(port).toEqual(rec);
  });
  it('e-nature5-heal2: +2 каждые 6 кадров с кадра 1 после списания', () => {
    const fin = RECS['e-nature5-heal2/rep1'].spells![0].finish!;
    const rec = RECS['e-nature5-heal2/rep1'].hits.filter(h => h.kind === 'heal').map(h => [h.f - fin, h.d]);
    expect(rec.slice(0, 5)).toEqual([1, 7, 13, 19, 25].map(k => [k, P.Nature5_Heal]));
    const f = arena(); mana(f);
    const pr = priestAt(f, NATURE, 40, 60), own = put(f, 'Swordsman', 41, 60, 0);
    own.cur[0] = own.max[0] - 61; // как в записи: 62 из 123 — 30 раз по +2, затем +1 до максимума
    const r = rig(f);
    make(f, r, pr, 23, { man: own.index });
    const port: number[][] = [];
    let prev = own.cur[0];
    runSpell(f, r, 1000, k => { if (own.cur[0] !== prev) { port.push([k - 1, own.cur[0] - prev]); prev = own.cur[0]; } });
    expect(port.slice(0, rec.length)).toEqual(rec);
  });
  it('e-nature6: 12 ягуаров (каста 2) с HP 300 гибнут в кадр 720 после списания', () => {
    const fin = RECS['e-nature6/rep1'].spells![0].finish!;
    const rec = RECS['e-nature6/rep1'].hits.filter(h => h.caste === 2);
    expect(rec.map(h => [h.f - fin, h.d])).toEqual(Array(12).fill([P.Nature6_EndTime, -300]));
    const f = arena(); mana(f);
    const pr = priestAt(f, NATURE, 40, 60, { high: true });
    const r = rig(f);
    const sp = make(f, r, pr, 24)!;
    let hp: number[] = [];
    const calls = runSpell(f, r, 2000, k => { if (k - 1 === 101) hp = (sp.data.beast as number[]).map(i => r.body.man(i)!.cur[0]); });
    expect([calls - 1, hp]).toEqual([P.Nature6_EndTime, Array(12).fill(300)]);
  });
});

describe('эталон: Nature4 0 лам из 20, Soul6 1 из 10 — кто был в радиусе осмотра (спираль d < 18 от клетки жреца)', () => {
  // Живые всадники на кадре фазы 1 (трасса trace.jsonl: e-nature4 f=620, e-nature4-far f=594, e-soul6-far f=572); мёртвые
  // (hp 0, doing 2/10) осмотр не берёт (бит «жив»). «≈15 клеток» по x — это ≈ 21–26 по спирали: ось x сетки людей — две
  // оси спирали (смещение +1 по x = (j, i) = (+1, −1), d = √2 на клетку).
  const CASES = [
    { id: 'e-nature4', pr: [118, 240], radius: () => P.Nature4_Range, knights: { 323: [131, 243], 324: [130, 244], 327: [132, 242], 328: [131, 245], 345: [132, 243], 348: [129, 244] }, inside: [324, 348], changed: 0 },
    { id: 'e-nature4-far', pr: [118, 240], radius: () => P.Nature4_Range, knights: { 323: [136, 245], 325: [136, 244], 326: [136, 246], 327: [133, 245], 345: [133, 246], 348: [134, 246], 349: [135, 246] }, inside: [], changed: 0 },
    { id: 'e-soul6-far', pr: [122, 244], radius: () => P.Soul6_Range, knights: { 323: [136, 245], 325: [137, 245], 326: [136, 246], 327: [133, 245], 345: [133, 246], 348: [134, 246], 349: [135, 246] }, inside: [327, 345, 348], changed: 1 },
  ] as const;
  it.each(CASES.map(c => [c.id, c] as const))('%s', (id, c) => {
    const rec = RECS[`${id}/rep1`];
    const fin = rec.spells!.find(x => x.no === 22 || x.no === 30)!.finish!;
    // переход в племя 0 за время заклинания (позже — капитуляция всех всадников «Enemy surrenders», кадры 960/926)
    const tribeChanges = rec.changes.filter(x => x[2] === 'tribe' && x[4] === 0 && x[0] > fin && x[0] <= fin + 2 * 9 + 19); // число: кадр перехода 2·animFrames + 19
    expect(tribeChanges.length).toBe(c.changed);
    const f = arena(undefined, 60, 100);
    const pr = priestAt(f, id.startsWith('e-nature') ? NATURE : SOUL, c.pr[0], c.pr[1], { high: true });
    const byRec = new Map<number, Man>();
    for (const [k, [x, y]] of Object.entries(c.knights)) { const m = put(f, 'Lovas', x, y, 1); fightOf(m).visible = true; byRec.set(Number(k), m); }
    const r = rig(f);
    const seen = r.body.lookAll(pr.x, pr.y, c.radius());
    expect(seen.map(m => [...byRec].find(([, v]) => v === m)![0]).sort()).toEqual([...c.inside].sort());
    if (c.changed) expect(c.inside).toContain(tribeChanges[0][1] as never); // перешёл — из попавших в осмотр (№348)
    // шанс на всадника (сопротивление 33): 34/101 · 68/101 ≈ 22,7 %; «0 из 2» ≈ 60 %, «0 из 0» — всегда
  });
});
