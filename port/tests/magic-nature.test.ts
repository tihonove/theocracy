// Заклинания Природы Nature1…Nature6 (src/magic/spells/nature*.ts) — stages/9-magic/out/mechanics.md §7.4 (адреса у тестов),
// areas.md «Nature3», «Nature4», ошибки — original-bugs.md (NATURE1_FOG_LEAK, NATURE2_RES_ZERO, NATURE2_DTOR_ANY_PHASE,
// RES_OVERWRITE, NATURE3_STAT, NATURE4_SQUAD, SOUL6_ANY_TRIBE, NATURE6_DEAD_CHECK, MOON6_SPIRAL_PARITY). Числа — selap.txt.
import { describe, expect, it } from 'vitest';
import { NO_LEAD_PCT, recalcStats, rndScaled, type Man, type RngState } from '../src/core/index.ts';
import { fightOf, liveOf } from '../src/combat/index.ts';
import { PHASE, cellOf, cellPix, magicOf, spellInfo, type ActiveSpell } from '../src/magic/index.ts';
import { arena, make, NATURE, priestAt, put, rig, runSpell, selap, spellHits, type Field, type Rig } from './lib/magic.ts';

const P = selap();
function dummy(f: Field, x: number, y: number, tribe = 1, caste = 'Swordsman'): Man {
  const m = put(f, caste, x, y, tribe);
  m.magicRes = [0, 0, 0, 0, 0]; m.bonus[0] = 30000;
  recalcStats(m, [100, 100, 100, 100], P, NO_LEAD_PCT);
  m.cur[0] = m.max[0];
  fightOf(m).visible = true; // бит 18 tribeMask — «виден» (иначе осмотр тип 9 его не берёт)
  return m;
}
const mana = (f: Field, n = 10000) => { f.s.save.game.tribes[0].mana = [n, n, n, n, n]; };
const rng = (f: Field): RngState => ({ ...f.s.rng.main });
const same = (a: RngState, b: RngState) => a.count === b.count && a.x === b.x;
/** Отряд: командир `leader` и подчинённые (в списках провинции). */
function squad(f: Field, leader: Man, members: Man[]): void {
  const l = f.s.save.game.realm.provinces.items[f.province].men[leader.tribe];
  l.singles = l.singles.filter(m => m !== leader && !members.includes(m));
  const g = l.groups.find(x => x.leader === leader);
  if (g) g.members.push(...members); else l.groups.push({ leader, members });
}
const prov = (f: Field) => f.s.save.game.realm.provinces.items[f.province];

describe('Nature1 Winged Eye (vslot8 0x826ce40, RevealFog 0x826cd10)', () => {
  it('полёта нет: глаз в точке приказа с фазы 1, 4 px за кадр, поворот по 1–2 Rnd за кадр; 260 кадров; туман ±1 — к концу снят', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, NATURE, 30, 40), r = rig(f);
    const sp = make(f, r, pr, 19, { x: 38, y: 30 })!;
    const tx = sp.targetX, ty = sp.targetY;
    let r0 = rng(f), ex = tx, ey = ty, dir = 2, ok = true, fogMid = -1;
    const D = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
    const calls = runSpell(f, r, 1000, (k, s) => {
      if (k === 1) { ok &&= s.posX === tx && s.posY === ty; r0 = rng(f); return; }
      if (k > 1 + P.Nature1_EndTime) return;
      ex += 4 * D[dir][0]; ey += 4 * D[dir][1];
      if (rndScaled(r0, 16) === 0) dir = rndScaled(r0, 2) === 0 ? (dir + 7) & 7 : (dir + 1) & 7;
      ok &&= s.data.ex === ex && s.data.ey === ey && same(r0, f.s.rng.main);
      if (k === 100) { const c = cellOf(ex, ey); fogMid = magicOf(prov(f)).fog!.filter(m => m.x === c.x && m.y === c.y && m.n === 1 && m.r === P.Nature1_VRADIUS).length; }
    });
    expect(ok).toBe(true);
    expect(calls).toBe(1 + P.Nature1_EndTime + 1);
    expect(fogMid).toBe(1);
    expect(magicOf(prov(f)).fog).toEqual([]);
  });
  it('ошибка NATURE1_FOG_LEAK: жрец погиб — круг тумана остаётся (+1 навсегда); не игроку — тумана нет, ГСЧ тратится', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, NATURE, 30, 40), r = rig(f);
    make(f, r, pr, 19, { x: 38, y: 30 });
    runSpell(f, r, 50, k => { if (k === 40) pr.doing = 10; });
    expect(magicOf(prov(f)).fog!.map(m => m.n)).toEqual([1]);
    const g = arena(); g.s.save.game.tribes[1].mana = [9999, 9999, 9999, 9999, 9999];
    const enemy = priestAt(g, NATURE, 30, 40, { tribe: 1 }), r2 = rig(g);
    make(g, r2, enemy, 19, { x: 38, y: 30 });
    const c0 = g.s.rng.main.count;
    runSpell(g, r2, 1000);
    expect(magicOf(prov(g)).fog ?? []).toEqual([]);
    expect(g.s.rng.main.count - c0).toBeGreaterThanOrEqual(P.Nature1_EndTime);
  });
});

describe('Nature2 Ring of Love (vslot8 0x826d300, деструктор 0x826da50)', () => {
  it('magicRes := 70 (присваивание, и при родных 90), 24 лечения по 20 на кадрах 10…240, конец — := −70 (NATURE2_RES_ZERO) ✅ c-nature2', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, NATURE, 30, 30);
    pr.magicRes = [90, 50, 50, 50, 50]; pr.cur[0] = 1;
    const r = rig(f);
    make(f, r, pr, 20);
    let mid: number[] = [];
    const heals: number[] = [];
    const calls = runSpell(f, r, 1000, k => {
      if (k === 1) mid = pr.magicRes.slice();
      if (pr.cur[0] > 1) { heals.push(k - 1); expect(pr.cur[0]).toBe(1 + P.Nature2_Heal); pr.cur[0] = 1; } // вызов k — кадр k − 1
    });
    expect(calls).toBe(1 + P.Nature2_EndTime + 1);
    expect(mid).toEqual([70, 70, 70, 70, 70]);
    expect(pr.magicRes).toEqual([-70, -70, -70, -70, -70]);
    expect(heals).toEqual(Array.from({ length: 24 }, (_, i) => 10 * (i + 1)));
  });
  it('ошибка NATURE2_DTOR_ANY_PHASE: маны нет — отмена в Spell_Finish, деструктор всё равно := −70', () => {
    const f = arena(); f.s.save.game.tribes[0].mana = [0, 0, 0, 0, 0];
    const pr = priestAt(f, NATURE, 30, 30); pr.magicRes = [50, 50, 50, 50, 50];
    const r = rig(f);
    make(f, r, pr, 20);
    expect(runSpell(f, r, 10)).toBe(1);
    expect(pr.magicRes).toEqual([-70, -70, -70, -70, -70]);
  });
  it('ошибка RES_OVERWRITE: конец первого кольца пишет −70, пока второе ещё действует', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, NATURE, 30, 30);
    const r = rig(f);
    const a = make(f, r, pr, 20)!;
    r.c.spells!.insert(f.s, f.province, a.id); r.c.spells!.finish(f.s, f.province, a.id, r.body);
    for (let k = 0; k < 100; k++) r.c.spells!.process(f.s, f.province, a.id, r.body);
    const b = make(f, r, pr, 20)!;
    r.c.spells!.insert(f.s, f.province, b.id); r.c.spells!.finish(f.s, f.province, b.id, r.body);
    r.c.spells!.process(f.s, f.province, b.id, r.body); // второе: := 70
    let doneA = false;
    while (!doneA) { doneA = r.c.spells!.process(f.s, f.province, a.id, r.body); r.c.spells!.process(f.s, f.province, b.id, r.body); }
    expect(magicOf(prov(f)).spells.some(s => s.id === b.id)).toBe(true);
    expect(pr.magicRes).toEqual([-70, -70, -70, -70, -70]);
  });
});

describe('Nature3 Sprouting of Roots (vslot8 0x826e4d0)', () => {
  it('90 Rnd на фазе 1 (счётчик, dx, dy × 30); корни — клетки точки ± Nature3_Radius индексов; жрец не бьётся; конец после 430', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, NATURE, 30, 40), r = rig(f);
    const sp = make(f, r, pr, 21, { x: 31, y: 40 })!;
    const c = cellOf(sp.targetX, sp.targetY);
    let r0 = rng(f), exp: number[] = [];
    const calls = runSpell(f, r, 2000, (k, s) => {
      if (k === 1) {
        exp = [];
        for (let i = 0; i < 30; i++) exp.push(rndScaled(r0, 21, -20), rndScaled(r0, 2 * P.Nature3_Radius + 1, -P.Nature3_Radius), rndScaled(r0, 2 * P.Nature3_Radius + 1, -P.Nature3_Radius));
        const got = (s.data.cnt as number[]).flatMap((v, i) => [v, (s.data.dx as number[])[i], (s.data.dy as number[])[i]]);
        expect(got).toEqual(exp);
        expect(same(r0, f.s.rng.main)).toBe(true);
      }
    });
    expect(calls).toBeGreaterThan(1 + P.Nature3_EndTime);
    const cells = r.cells.flat();
    expect(cells.length).toBeGreaterThan(30);
    expect(cells.every(([x, y]) => Math.abs(x - c.x) <= P.Nature3_Radius && Math.abs(y - c.y) <= P.Nature3_Radius)).toBe(true);
    expect(spellHits(r.events, pr.index)).toEqual([]);
  });
  it('удар — раз за цикл корня (17 − c0 кадров), по Nature3_Wound; NATURE3_STAT: totalDamage копит номинал и по своим', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, NATURE, 10, 40);
    const men: Man[] = [];
    for (let x = 30; x <= 50; x++) for (let y = 30; y <= 50; y++) men.push(dummy(f, x, y, (x + y) & 1 ? 0 : 1));
    const r = rig(f);
    const sp = make(f, r, pr, 21, { x: 40, y: 40 })!;
    expect(cellOf(sp.targetX, sp.targetY)).toEqual({ x: 40, y: 40 });
    runSpell(f, r, 2000, () => { for (const m of men) m.cur[0] = m.max[0]; });
    const hits = spellHits(r.events);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every(h => h.damage === P.Nature3_Wound && men.find(m => m.index === h.victim)!.tribe === 1)).toBe(true);
    expect(sp.totalDamage).toBeGreaterThan(hits.length * P.Nature3_Wound); // свои не задеты, но в статистике
    expect(sp.totalDamage % P.Nature3_Wound).toBe(0);
  });
});

describe('Nature4 White Collar (vslot8 0x826f5c0, SelectVictim 0x826f170)', () => {
  function scene(f: Field, high = true) {
    mana(f);
    const pr = priestAt(f, NATURE, 18, 40, { high });
    return pr;
  }
  it('осмотр: спираль d < 18 от клетки жреца — (+12,+4) d 17 берётся, (+13,+3) d 18 нет (эталон e-nature4); свои/союзник/племя 9 — без Rnd', () => {
    const f = arena(); const pr = scene(f);
    const near = dummy(f, 30, 44), far = dummy(f, 31, 43), own = dummy(f, 19, 40, 0), item = dummy(f, 20, 40, 9);
    f.s.save.game.tribes[0].relation[2] = 5;
    const ally = dummy(f, 21, 40, 2);
    const r = rig(f);
    expect(r.body.lookAll(pr.x, pr.y, P.Nature4_Range).map(m => m.index).sort()).toEqual([near, own, item, ally].map(m => m.index).sort());
    void far;
    make(f, r, pr, 22);
    const r0 = rng(f);
    let victims: number[] = [];
    runSpell(f, r, 2, (k, s) => { if (k === 1) victims = (s.data.victims as number[]).slice(); });
    const a = rndScaled(r0, 101), exp = a <= P.Nature4_Percent ? (rndScaled(r0, 101) >= 0 ? [near.index] : []) : [];
    expect(victims).toEqual(exp);
    expect(same(r0, f.s.rng.main)).toBe(true); // ровно 1–2 Rnd — только на врага
  });
  it('кадр 29 (animFrames 9 + 20): жертва → лама (каста 28) в племени ЖРЕЦА, опыт 0, предметы на землю, из отряда (NATURE4_SQUAD); 2 Rnd на ламу', () => {
    const f = arena(); const pr = scene(f);
    const lead = dummy(f, 24, 40, 1, 'Comm1'), v = dummy(f, 23, 40, 1);
    v.xp = 500; v.magicRes = [0, 0, 0, 0, 0];
    v.items = [{ type: 15, flag: 0, handle: 1 }, { type: 3, flag: 0, handle: 2 }]; // число: Axe of Nature и ещё один предмет
    squad(f, lead, [v]);
    const r = rig(f);
    const sp = make(f, r, pr, 22)!;
    let rngAt28: RngState | null = null, rngAt29: RngState | null = null;
    const calls = runSpell(f, r, 1000, (k, s) => {
      if (k === 1) s.data.victims = [v.index]; // отбор подменён (шанс — тест выше)
      if (k === 29) rngAt28 = rng(f);
      if (k === 30) rngAt29 = rng(f);
    });
    expect(calls).toBe(1 + P.Nature4_EndTime + 1);
    const lama = r.body.man(v.index)!;
    expect([lama.caste, lama.tribe, lama.xp]).toEqual([28, 0, 0]);
    expect(prov(f).men[1].groups.find(g => g.leader === lead)?.members ?? []).not.toContain(lama);
    // предметы: у ламы нет, оба лежат на земле — cMitemObj (каста 5, племя 9) рядом, сначала 2-й, потом 1-й (Man_CloneAsCaste)
    expect(lama.items).toEqual([]);
    const drops = r.events.filter(e => e.type === 'itemDropped');
    expect(drops.map(e => e.type === 'itemDropped' ? [e.man, e.item] : [])).toEqual([[v.index, 3], [v.index, 15]]);
    const objs = prov(f).men[9].singles.filter(x => x.caste === 5); // число: племя 9, cMitemObj
    expect(objs.map(o => o.mitem?.item?.type).sort((x, y) => x! - y!)).toEqual([3, 15]);
    expect(objs.every(o => Math.abs(o.x - lama.x) + Math.abs(o.y - lama.y) <= 3)).toBe(true);
    expect(rngAt29!.count - rngAt28!.count).toBeGreaterThanOrEqual(2);
    expect(sp.animFrames).toBe(9);
  });
  it('жрец погиб до кадра 29 — никто не превращается', () => {
    const f = arena(); const pr = scene(f);
    const v = dummy(f, 23, 40, 1);
    const r = rig(f);
    make(f, r, pr, 22);
    runSpell(f, r, 1000, (k, s) => { if (k === 1) s.data.victims = [v.index]; if (k === 10) pr.doing = 10; });
    expect([v.caste, v.tribe]).toEqual([put(f, 'Swordsman', 1, 1).caste, 1]);
  });
});

describe('осмотр тип 9 (бой: look.ts lookAll ← FUN_0814aea0) — маска племён и край сетки', () => {
  it('маска: только племена маски; у края — клетки x ≤ 1 / y ≤ 1 не берутся', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, NATURE, 4, 40);
    const a = dummy(f, 6, 40, 1), b = dummy(f, 7, 40, 2), edge = dummy(f, 1, 40, 1);
    const r = rig(f);
    const all = r.body.lookAll(pr.x, pr.y, P.Nature4_Range);
    expect(all).toContain(a); expect(all).toContain(b); expect(all).not.toContain(edge);
    expect(r.body.lookAll(pr.x, pr.y, P.Nature4_Range, 1 << 2)).toEqual([b]);
  });
});

describe('Nature5 Help from Nature (vslot8 0x8270060)', () => {
  it('цель-подчинённый → командир; весь отряд: +Nature5_Heal и снятие яда каждые 6 кадров (кадры 1, 7, …, 235 — 40 раз) ✅ e-nature5-heal2', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, NATURE, 30, 40), lead = dummy(f, 32, 40, 0, 'Comm1'), a = dummy(f, 33, 40, 0);
    squad(f, lead, [a]);
    a.cur[0] = 1; a.poisoned = 1; lead.cur[0] = 1;
    const r = rig(f);
    const sp = make(f, r, pr, 23, { man: a.index })!;
    expect(sp.target).toBe(lead.index);
    const hp: number[] = [];
    const calls = runSpell(f, r, 1000, () => hp.push(a.cur[0]));
    expect(calls).toBe(1 + P.Nature5_EndTime + 1);
    const heals = hp.map((h, i) => (i && h > hp[i - 1] ? i : 0)).filter(Boolean);
    expect(heals).toEqual(Array.from({ length: 40 }, (_, i) => 1 + 6 * i));
    expect([a.cur[0], a.poisoned, lead.cur[0]]).toEqual([Math.min(a.max[0], 1 + 40 * P.Nature5_Heal), 0, Math.min(lead.max[0], 1 + 40 * P.Nature5_Heal)]);
  });
  it('фазы 2/3: позиция — пиксель средней клетки списка (FUN_08155070 ← 0x8270060 case 2/3; этап 27, ✅ запись nature5 @343)', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, NATURE, 30, 40), lead = dummy(f, 32, 40, 0, 'Comm1'), a = dummy(f, 35, 41, 0);
    squad(f, lead, [a]);
    const r = rig(f);
    const sp = make(f, r, pr, 23, { man: lead.index })!;
    const pos: number[][] = [];
    runSpell(f, r, 1000, k => { if (k === 10) pos.push([sp.posX, sp.posY]); });
    const c = cellPix(Math.trunc((32 + 35) / 2), Math.trunc((40 + 41) / 2));
    expect(pos).toEqual([[c.x, c.y]]);
  });
  it('командир-цель стал призраком — заклинание кончается в тот же кадр (и в концентрации)', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, NATURE, 30, 40), own = dummy(f, 32, 40, 0);
    const r = rig(f);
    make(f, r, pr, 23, { man: own.index });
    expect(runSpell(f, r, 1000, k => { if (k === 50) own.doing = 10; })).toBe(51);
  });
});

describe('Nature6 Yellow Death (vslot8 0x8271750, деструктор 0x8271c80)', () => {
  it('ГСЧ облака (кадры 1…100), 12 ягуаров на кадре 101 спиралью от клетки жреца при ПРИКАЗЕ, HP 300, ATT +20; гибнут на 720 ✅ e-nature6', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, NATURE, 40, 60, { high: true }), r = rig(f);
    const sp = make(f, r, pr, 24)!;
    pr.x = 44; // жрец ушёл — центр спирали прежний
    let r0 = rng(f), ok = true, n = 0;
    const age: number[] = [];
    let beasts: Man[] = [];
    const calls = runSpell(f, r, 2000, (k, s) => {
      if (k === 1) { r0 = rng(f); return; }
      const fr = k - 1;
      if (fr >= 1 && fr <= 100) {
        for (let i = 0; i < n; i++) if (++age[i] % 7 === 0) { rndScaled(r0, 11, -5); rndScaled(r0, 11, -5); }
        if (n <= 49 && fr <= 99 && rndScaled(r0, 4) !== 0) { age[n++] = 0; rndScaled(r0, 61, -30); rndScaled(r0, 61, -30); }
        ok &&= same(r0, f.s.rng.main) && s.data.count === n;
      }
      if (fr === 101) beasts = (s.data.beast as number[]).map(i => r.body.man(i)!);
    });
    expect(ok).toBe(true);
    expect(calls).toBe(1 + P.Nature6_EndTime);
    expect(beasts).toHaveLength(P.Nature6_Beasts);
    expect(beasts.map(m => [m.x - 40, m.y - 60]).slice(0, 8)).toEqual([[1, -2], [2, 0], [1, 2], [0, 4], [-1, 2], [-2, 0], [-1, -2], [0, -4]]);
    expect(beasts.every(m => m.caste === 2 && m.tribe === 0 && m.cur[0] === 0)).toBe(true); // деструктор: Man_Die
    expect(sp.animFrames).toBe(7);
  });
  it('ягуар после CreateManAt — Man_PlaceOnMap 0x8095860 → Man_GoToWork: стоит (doing 0), кадр 0 анимации стояния (12 кадров), ГСЧ не тратит (этап 27, ✅ nature6 @249)', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, NATURE, 40, 60, { high: true }), r = rig(f);
    make(f, r, pr, 24);
    let st: number[] = [];
    runSpell(f, r, 2000, (k, s) => {
      if (k - 1 !== 101) return;
      const j = r.body.man((s.data.beast as number[])[0])!, lv = liveOf(j);
      st = [j.doing, lv.mv.frame, lv.mv.endFrame, lv.rt.mode];
    });
    expect(st).toEqual([0, 0, 12, 6]); // число: doing стоит, кадр 0, jaguar_stand 12 кадров, mode 6 Rest
  });
  // ошибка NATURE6_DEAD_CHECK (original-bugs.md): в фазе 2 vslot8 0x8271750 проверяет frame == 150 (→ фаза 3, frame 0), но
  // фаза 2 кончается на кадре 100 — проверка недостижима. Фазы: 2 (кадры 1…100) → 3 на кадре 100 → ягуары на 101 → 4 до EndTime.
  it('ошибка NATURE6_DEAD_CHECK: фаза 2 не доживает до кадра 150 — смена фаз 2@0 → 3@100 → 4@101, frame не сбрасывается', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, NATURE, 40, 60, { high: true }), r = rig(f);
    make(f, r, pr, 24);
    const seq: [number, number][] = [];
    let last = -1, maxAct = 0;
    runSpell(f, r, 2000, (_k, s) => {
      if (s.phase === PHASE.act) maxAct = Math.max(maxAct, s.frame);
      if (s.phase !== last) { seq.push([s.phase, s.frame]); last = s.phase; }
    });
    expect(maxAct).toBeLessThan(150); // число: DEAD_CHECK 0x8271750
    expect(seq.filter(([ph]) => ph !== PHASE.finished)).toEqual([[PHASE.act, 0], [PHASE.act2, 100], [PHASE.end, 101]]);
  });
  it('HP ягуара 300 (180 + Nature6_ModifyHP), ATT +Nature6_ModifyAttack; смерть жреца — ягуары гибнут (отмена → деструктор)', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, NATURE, 40, 60, { high: true }), r = rig(f);
    make(f, r, pr, 24);
    let hp: number[] = [], att: number[] = [], beasts: Man[] = [];
    runSpell(f, r, 2000, (k, s) => {
      if (k === 103) { beasts = (s.data.beast as number[]).map(i => r.body.man(i)!); hp = beasts.map(m => m.cur[0]); att = beasts.map(m => m.bonus[2]); pr.doing = 10; }
    });
    expect(hp.every(h => h === 300)).toBe(true);
    expect(att.every(a => a === P.Nature6_ModifyAttack)).toBe(true);
    expect(beasts.every(m => m.cur[0] === 0)).toBe(true);
  });
});

describe('кнопки жреца Природы (vslot29): 3 → Nature5 №23 (обычный жрец), 4 → Nature4 №22 (верховный) ✅ e-nature5, e-nature4', () => {
  it('обычный жрец знает Nature5, но не Nature4', async () => {
    const { knowsSpell, spellOfButton } = await import('../src/magic/index.ts');
    const f = arena();
    const lo = priestAt(f, NATURE, 30, 30), hi = priestAt(f, NATURE, 32, 30, { high: true });
    expect([spellOfButton(lo.caste, 3), spellOfButton(lo.caste, 4)]).toEqual([23, 22]);
    expect([knowsSpell(lo, spellInfo(23)!), knowsSpell(lo, spellInfo(22)!), knowsSpell(hi, spellInfo(22)!)]).toEqual([true, false, true]);
  });
});

export type { ActiveSpell, Rig };
