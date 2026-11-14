// Сверка Stars1…Stars6 и жреца Звёзд со срезами эталона куска В — stages/9-magic/out/records/spells.json (как снято —
// stages/9-magic/out/scenarios.md). Полные трассы — ~/workspace/theocracy/work/9-magic/spells/<id>/rep1 (числа, взятые из
// трасс, а не из среза, вписаны ниже с пометкой «трасса»). Stars4 эталоном не снят (приказ в бою не прошёл: интерфейс дал
// «идти» — mode 0, doing 1 с кадра 532 записи e-stars4; 📖 в assumptions). Порт — стенд tests/lib/magic.ts и поле с боем.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { NO_LEAD_PCT, recalcStats, type Man } from '../src/core/index.ts';
import { liveOf, manaXp } from '../src/combat/index.ts';
import { cellPix, spellCost, spellInfo, type ActiveSpell } from '../src/magic/index.ts';
import { dirTo } from '../src/magic/spells/stars5.ts';
import { arena, frame, make, priestAt, put, rig, runSpell, selap, spellHits, STARS, type Field } from './lib/magic.ts';

const P = selap();
const here = dirname(fileURLToPath(import.meta.url));
interface RecSpell { no: number; cost: number; spent?: number | null; casterXp?: [number, number] | null; concentration?: number | null; finish?: number | null; gone?: number | null; phases: [number, number, number][]; target_px: [number, number] }
interface Rec { id: string; spells?: RecSpell[]; hits: { kind: string; d: number; caste: number; f: number; man: number }[] }
const RECS: Record<string, Rec> = JSON.parse(readFileSync(resolve(here, '../../stages/9-magic/out/records/spells.json'), 'utf8'));
const KNIGHT = 17; // число: каста всадника (сопротивление 33) — цели эталона
const ours = Object.entries(RECS).flatMap(([id, r]) => (r.spells ?? []).filter(s => s.no >= 13 && s.no <= 18 && s.finish != null).map((s, k) => ({ id: `${id}#${k}`, s, r })));
const mana = (f: Field) => { f.s.save.game.tribes[0].mana = [10000, 10000, 10000, 10000, 10000]; };
function dummy(f: Field, x: number, y: number, tribe = 1, dir = 2): Man {
  const m = put(f, 'Lovas', x, y, tribe, dir);
  m.magicRes = [33, 33, 33, 33, 33]; m.bonus[0] = 30000;
  recalcStats(m, [100, 100, 100, 100], P, NO_LEAD_PCT);
  m.cur[0] = m.max[0];
  return m;
}

describe('эталон Stars: фазы объекта относительно Spell_Finish', () => {
  it('записей Stars со списанием — не меньше 10 (Stars1 ×9, Stars2, Stars3, Stars5, Stars6)', () => { expect(ours.length).toBeGreaterThanOrEqual(10); });
  it.each(ours.map(o => [o.id, o] as const))('%s', (_id, { s }) => {
    const f = arena(); mana(f);
    const pr = priestAt(f, STARS, 40, 60, { high: true });
    const info = spellInfo(s.no)!;
    const t = put(f, 'Swordsman', 44, 60, 1);
    const r = rig(f);
    make(f, r, pr, s.no, info.target === 'enemy' ? { man: t.index } : info.target === 'area' ? { x: 46, y: 60 } : {});
    const port: [number, number, number][] = [];
    let last = -1;
    const max = s.gone != null ? s.gone - s.finish! + 5 : s.phases.at(-1)![0] - s.finish! + 5;
    const calls = runSpell(f, r, max, (k, sp) => { if (sp.phase !== last) { port.push([k - 1, sp.phase, sp.frame]); last = sp.phase; } });
    const rec = s.phases.filter(p => p[1] > 0).map(([fr, ph, pf]) => [fr - s.finish!, ph, pf]);
    expect(port.slice(0, rec.length)).toEqual(rec);
    if (s.gone != null) expect(calls - 1).toBe(s.gone - s.finish!);
    else expect(calls).toBe(-1); // Stars6 не кончается (STARS6_ENDLESS) / запись оборвана
  });
});

describe('эталон Stars: цена, списано, опыт ⌊33·цена/100⌋, концентрация жреца Звёзд 72', () => {
  it.each(ours.filter(o => o.s.spent != null).map(o => [o.id, o] as const))('%s', (_id, { s }) => {
    expect(spellCost(spellInfo(s.no)!, P)).toBe(s.cost);
    expect(s.spent).toBe(s.cost);
    expect(s.casterXp![1] - s.casterXp![0]).toBe(manaXp(s.cost, P));
  });
  it('концентрация: от вставки в ufoList до списания — 72 кадра (событие 8 кадра 71 starpriest_cast)', () => {
    expect([...new Set(ours.map(o => o.s.concentration))]).toEqual([72]);
    const f = arena(); mana(f);
    const pr = priestAt(f, STARS, 60, 60);
    frame(f);
    frame(f, [{ type: 'cast', tribe: 0, province: f.province, spell: 14, caster: pr.index }]);
    let k = 0;
    while (!f.events.some(e => e.type === 'spellCast') && k < 200) { frame(f); k++; }
    expect(k).toBe(72);
  });
});

describe('эталон Stars: урон по сопротивлению 33 — ⌊Wound·67/100⌋', () => {
  const magic = (id: string) => RECS[id].hits.filter(h => h.kind === 'magic' && h.caste === KNIGHT);
  it.each([['c-stars1/rep1', 13, 6], ['e-stars3/rep1', 15, 25]] as const)('%s: №%i по %i', (id, no, d) => {
    expect(new Set(magic(id).map(h => -h.d)).has(d)).toBe(true);
    const f = arena(); mana(f);
    const pr = priestAt(f, STARS, 40, 60);
    const men: Man[] = [];
    for (let x = 41; x <= 50; x++) for (let y = 54; y <= 66; y++) men.push(dummy(f, x, y));
    const r = rig(f);
    make(f, r, pr, no, no === 13 ? { man: men[40].index } : { x: 44, y: 60 });
    runSpell(f, r, 300, () => { for (const m of men) m.cur[0] = m.max[0]; });
    expect(new Set(spellHits(r.events).map(h => h.damage))).toEqual(new Set([d]));
  });
  it('c-stars1 (STARS1_ONE_STAR): удары по всаднику — только на кадрах ≡ 2 (mod 3) от списания (+29, +35); в порте — то же', () => {
    const rec = RECS['c-stars1/rep1'];
    for (const s of rec.spells!.filter(x => x.gone != null)) {
      const fr = rec.hits.filter(h => h.kind === 'magic' && h.f > s.finish! && h.f <= s.gone!).map(h => h.f - s.finish!);
      expect(fr.length).toBe(2);
      expect(fr.every(x => x % 3 === 2)).toBe(true);
    }
    const f = arena(); mana(f);
    const pr = priestAt(f, STARS, 40, 60);
    const t = dummy(f, 52, 61); // запись: жрец (118,240), всадник (130,241) — та же чётность строк
    const r = rig(f);
    make(f, r, pr, 13, { man: t.index });
    const at: number[] = [];
    let seen = 0;
    runSpell(f, r, 200, k => { const n = spellHits(r.events, t.index).length; if (n > seen) { at.push(k - 1); seen = n; } t.cur[0] = t.max[0]; });
    expect(at.every(x => x % 3 === 2)).toBe(true);
  });
  it('e-stars3: удары по всадникам — только на кадрах ≡ 1 (mod 10) от списания (+1, +11, …)', () => {
    const rec = RECS['e-stars3/rep1'], s = rec.spells!.find(x => x.no === 15)!;
    const fr = rec.hits.filter(h => h.kind === 'magic' && h.f > s.finish! && h.f <= s.gone! && -h.d === 25).map(h => h.f - s.finish!);
    expect(fr.length).toBeGreaterThan(0);
    expect(fr.every(x => x % 10 === 1)).toBe(true);
  });
});

describe('эталон Stars5 e-stars5: 9 всадников, оглушённых 0 — объяснено STARS5_FACING', () => {
  // Трасса (python по ~/workspace/theocracy/work/9-magic/spells/e-stars5/rep1/trace.jsonl): на 32 осмотрах фазы 3 живых
  // всадников 117 «осмотро-человек»; взгляд всадника = направление на того, кого он рубил последним (удары из среза), — у всех
  // известных 0 или 7 (на каменных воинов вверх-влево), а направление на центр (131,244) — 2…5: совпадений 0 из 117.
  // Снимок кадра 769 (k = 165), все 4 живых всадника с известным взглядом: (130,244) 7, (132,242) 7, (130,245) 0, (132,243) 0.
  const SNAP: [number, number, number][] = [[130, 244, 7], [132, 242, 7], [130, 245, 0], [132, 243, 0]];
  const CENTER = { x: 131, y: 244 }; // target_px записи (4208, 2430) = пиксель клетки (131, 244)
  it('центр записи — клетка (131,244); у всадников снимка направление на центр ≠ взгляду', () => {
    const s = RECS['e-stars5/rep1'].spells!.find(x => x.no === 17)!;
    const c = cellPix(CENTER.x, CENTER.y);
    expect(s.target_px).toEqual([c.x, c.y]);
    expect(SNAP.map(([x, y, d]) => dirTo(x, y, CENTER.x, CENTER.y) === d)).toEqual([false, false, false, false]);
  });
  it('порт на том же расположении (сдвиг −90, −180 — чётность строк та же): оглушённых 0, бросков ГСЧ 0; повёрнутый к центру — оглушается', () => {
    const run = (turn: boolean) => {
      const f = arena(); mana(f);
      const pr = priestAt(f, STARS, 118 - 90, 240 - 180, { high: true });
      const men = SNAP.map(([x, y, d]) => { const m = dummy(f, x - 90, y - 180, 1, turn ? dirTo(x, y, CENTER.x, CENTER.y) : d); m.unk1a0 |= 0x40000; return m; }); // число: бит «виден»
      const r = rig(f);
      make(f, r, pr, 17, { x: CENTER.x - 90, y: CENTER.y - 180 });
      const n0 = f.s.rng.main.count;
      let stunned = 0;
      runSpell(f, r, 400, k => { if (k <= 360) stunned = Math.max(stunned, men.filter(m => liveOf(m).rt.stunTimer).length); });
      return { stunned, rolls: f.s.rng.main.count - n0 };
    };
    expect(run(false)).toEqual({ stunned: 0, rolls: 0 });
    const t = run(true);
    expect(t.rolls).toBe(32 * 4);
    expect(t.stunned).toBeGreaterThan(0);
  });
});

describe('эталон Stars6 e-stars6: 5 теней, угасание', () => {
  it('тени в кадр после списания (586) в клетках (1,−2) (2,0) (1,2) (0,4) (−1,2) от жреца, doing 9 (трасса); в порте — те же', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, STARS, 40, 60, { high: true });
    const r = rig(f);
    const sp = make(f, r, pr, 18)! as ActiveSpell;
    runSpell(f, r, 2);
    const men = (sp.data.men as number[]).map(i => r.body.man(i)!);
    expect(men.map(m => [m.x - 40, m.y - 60, m.doing])).toEqual([[1, -2, 9], [2, 0, 9], [1, 2, 9], [0, 4, 9], [-1, 2, 9]]);
  });
  it('угасание тени: −1 HP на первом кадре после создания (587), затем раз в 13 (600, 613, …) — Star6_Heal / Star6_HealFrame', () => {
    const rec = RECS['e-stars6/rep1'];
    const fin = rec.spells!.find(x => x.no === 18)!.finish!;
    const shadows = new Set(rec.hits.filter(h => h.caste === 3).map(h => h.man));
    expect(shadows.size).toBe(P.Star6_Beasts);
    for (const id of shadows) {
      const fr = rec.hits.filter(h => h.man === id && h.d === P.Star6_Heal).map(h => h.f - fin);
      expect(fr).toEqual(fr.map((_, i) => 2 + i * P.Star6_HealFrame));
    }
  });
});
