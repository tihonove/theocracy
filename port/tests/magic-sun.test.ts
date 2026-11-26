// Заклинания Солнца Sun1…Sun6 (src/magic/spells/sun*.ts) — stages/9-magic/out/mechanics.md §7.1 (адреса vslot8 у тестов),
// stages/9-magic/out/areas.md (формы областей), ошибки — stages/9-magic/out/original-bugs.md. Числа — selap.txt (effective):
// Sun1_Wound 7, Sun2_Wound 20, Sun2_FlyTime 30, Sun3_Dist 10, Sun3_Wound 12, Sun4 ATT +25 на 360, Sun5 R 100 / 15 звёзд /
// слепота 240, Sun6_Wound 36. Объект прогоняется стендом (tests/lib/magic.ts rig): create → insert → Spell_Finish → Process.
import { describe, expect, it } from 'vitest';
import { NO_LEAD_PCT, recalcStats, rngNext, type Man } from '../src/core/index.ts';
import { cellOf, cellPix, PHASE } from '../src/magic/index.ts';
import { SUN1_FLY } from '../src/magic/spells/sun1.ts';
import { arena, make, priestAt, put, rig, runSpell, selap, spellHits, SUN, type Field } from './lib/magic.ts';

const P = selap();
/** Мишень: мечник племени `tribe`, сопротивления 0, HP с запасом (удары считаются событиями manHit). */
function dummy(f: Field, x: number, y: number, tribe = 1): Man {
  const m = put(f, 'Swordsman', x, y, tribe);
  m.magicRes = [0, 0, 0, 0, 0]; m.bonus[0] = 30000;
  recalcStats(m, [100, 100, 100, 100], P, NO_LEAD_PCT);
  m.cur[0] = m.max[0];
  return m;
}
const mana = (f: Field, n = 10000) => { f.s.save.game.tribes[0].mana = [n, n, n, n, n]; };

describe('Sun1 Sacred Fire (cSpell_Sun1::vslot8 0x825c9d0)', () => {
  it('полёт 30 кадров (константа .data 0x84c7a08, не selap — SUN1_FLY_CONST), затем 15 кадров удар по цели и 8 соседям', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, SUN, 30, 30), t = dummy(f, 33, 30), nbr = dummy(f, 34, 30), far = dummy(f, 36, 30), own = dummy(f, 32, 30, 0);
    const r = rig(f);
    make(f, r, pr, 1, { man: t.index });
    const firstHit: number[] = [];
    const n = runSpell(f, r, 200, k => { if (spellHits(r.events).length && !firstHit.length) firstHit.push(k); });
    expect(SUN1_FLY).toBe(30);
    expect(n).toBe(1 + 45); // вызов фазы 1 + кадры 1…45 (animFrames sun1.sp0 = 45 — SPELL_DURATION_BY_SPRITE)
    expect(firstHit[0]).toBe(1 + 31); // кадр 31
    expect(spellHits(r.events, t.index).map(e => e.damage)).toEqual(new Array(15).fill(P.Sun1_Wound));
    expect(spellHits(r.events, nbr.index)).toHaveLength(15); // сосед клетки цели (34,30) — HITS_EVERY_FRAME
    expect([spellHits(r.events, far.index).length, spellHits(r.events, own.index).length]).toEqual([0, 0]); // далеко; свой — мимо (Man_TakeSpellHit)
    expect(f.s.save.game.tribes[0].mana[SUN]).toBe(10000 - P.Sun1_MannaCost);
  });
  it('цель погибла — кольцо соседей всё равно бьёт; цель ушла в соседнюю клетку — 2 удара за кадр', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, SUN, 30, 30), t = dummy(f, 33, 30);
    const r = rig(f);
    make(f, r, pr, 1, { man: t.index });
    runSpell(f, r, 200, (k, sp) => {
      if (k === 31) { r.c.g.occ[t.y * r.c.g.w + t.x + (t.y >> 1)] = 0; t.x = 34; r.c.g.occ[t.y * r.c.g.w + t.x + (t.y >> 1)] = t.index; }
      void sp;
    });
    const h = spellHits(r.events, t.index);
    expect(h.length).toBeGreaterThan(15); // кадры 32…45: прямой удар + из кольца
  });
});

describe('Sun2 Arms of the Father (0x825e120, Sun2_HitAround 0x825dc40)', () => {
  it('длительность: 30 (FlyTime) + 300 + (83 − 61) кадров после фазы 1 — 353 вызова', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, SUN, 30, 30);
    const r = rig(f);
    make(f, r, pr, 2);
    expect(runSpell(f, r)).toBe(1 + P.Sun2_FlyTime + 300 + (83 - 61));
  });
  it('жрец на чётной строке — огни обходят ровно 8 соседей; каждый кадр по 2 клетки (A, потом B)', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, SUN, 30, 30);
    const r = rig(f);
    make(f, r, pr, 2);
    runSpell(f, r);
    const rel = new Set(r.cells.flat().map(([x, y]) => `${x - 30},${y - 30}`));
    const ring = [[0, -2], [1, -1], [1, 0], [1, 1], [0, 2], [0, 1], [-1, 0], [0, -1]].map(([x, y]) => `${x},${y}`); // NB чётной строки
    expect([...rel].sort()).toEqual(ring.sort());
    expect(r.cells.slice(2, 4).map(c => c.length)).toEqual([2, 2]);
  });
  it('ошибка SUN2_PARITY: на нечётной строке левые диагонали (−16,±10) px не бьются, бьются (+48,±10)', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, SUN, 30, 31);
    const r = rig(f);
    make(f, r, pr, 2);
    runSpell(f, r);
    const o = cellPix(30, 31);
    const px = new Set(r.cells.flat().map(([x, y]) => { const q = cellPix(x, y); return `${q.x - o.x},${q.y - o.y}`; }));
    expect(px.has('-16,10') || px.has('-16,-10')).toBe(false);
    expect(px.has('48,10') && px.has('48,-10')).toBe(true);
  });
  it('враг рядом получает десятки ударов по 20 (HITS_EVERY_FRAME), сам жрец — нет', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, SUN, 30, 30), e = dummy(f, 31, 30);
    pr.magicRes = [0, 0, 0, 0, 0];
    const r = rig(f);
    make(f, r, pr, 2);
    runSpell(f, r, 5000, () => { e.cur[0] = e.max[0]; });
    const h = spellHits(r.events, e.index);
    expect(h.length).toBeGreaterThan(40);
    expect(h[0].damage).toBe(P.Sun2_Wound);
    expect(spellHits(r.events, pr.index)).toEqual([]);
  });
});

describe('Sun3 Daemon Ball (0x825eba0, Spell_SetFlightDistance 0x8157530)', () => {
  it('areas.md пример: жрец (20,40), точка (25,40) — dir (320,0), кадр 1 x20..21 × y38..41, 10 — x22..24 × y36..42, 30 — x28..31 × y34..43; 115 клеток', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, SUN, 20, 40);
    const r = rig(f);
    const sp = make(f, r, pr, 3, { x: 25, y: 40 })!;
    expect([sp.dirX, sp.dirY]).toEqual([320, 0]);
    expect(runSpell(f, r)).toBe(1 + 30);
    const box = (k: number) => { const c = r.cells[k + 1]; const xs = c.map(p => p[0]), ys = c.map(p => p[1]); return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys), c.length]; };
    expect(box(1)).toEqual([20, 21, 38, 41, 8]);
    expect(box(10)).toEqual([22, 24, 36, 42, 21]);
    expect(box(30)).toEqual([28, 31, 34, 43, 40]);
    expect(new Set(r.cells.flat().map(p => p.join())).size).toBe(115);
  });
  it('удар каждый кадр полёта по 12 (взрыва нет); жрец не бьётся', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, SUN, 20, 40), e = dummy(f, 24, 40);
    const r = rig(f);
    make(f, r, pr, 3, { x: 25, y: 40 });
    runSpell(f, r);
    const h = spellHits(r.events, e.index);
    expect(h.length).toBeGreaterThanOrEqual(5);
    expect(h.every(x => x.damage === P.Sun3_Wound)).toBe(true);
  });
  it('ошибка SUN3_DIV0: точка — клетка жреца (у оригинала деление на 0) — порт: шар стоит ❓', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, SUN, 20, 40);
    const r = rig(f);
    const sp = make(f, r, pr, 3, { x: 20, y: 40 })!;
    expect([sp.dirX, sp.dirY]).toEqual([0, 0]);
    expect(runSpell(f, r)).toBe(31);
  });
});

describe('Sun4 Cloud of the Dragon (0x825f430; Apply 0x825f900, Remove 0x825f660)', () => {
  function squad(f: Field) {
    const L = put(f, 'Comm1', 40, 40, 0), a = put(f, 'Swordsman', 41, 40, 0), b = put(f, 'Swordsman', 42, 40, 0);
    const l = f.s.save.game.realm.provinces.items[f.province].men[0];
    l.singles = l.singles.filter(m => m !== a && m !== b);
    l.groups.find(g => g.leader === L)!.members.push(a, b);
    return { L, a, b };
  }
  it('цель — подчинённый: заклинание переходит на командира, ATT +25 командиру и отряду на 361 кадр, деструктор снимает', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, SUN, 38, 40), { L, a, b } = squad(f);
    const att0 = [L.bonus[2], a.bonus[2], b.bonus[2]];
    const r = rig(f);
    const sp = make(f, r, pr, 4, { man: a.index })!;
    expect(sp.target).toBe(L.index);
    let mid: number[] = [];
    const n = runSpell(f, r, 1000, k => { if (k === 100) mid = [L.bonus[2], a.bonus[2], b.bonus[2]]; });
    expect(n).toBe(1 + P.Sun4_EndTime + 1);
    expect(mid).toEqual(att0.map(x => x + P.Sun4_ModifyAttack));
    expect([L.bonus[2], a.bonus[2], b.bonus[2]]).toEqual(att0);
  });
  it('фазы 2/3: позиция — пиксель средней клетки живых из списка (FUN_08155070 ← 0x825f430; этап 27, ✅ запись sun4)', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, SUN, 38, 40), { L, a, b } = squad(f); // клетки (40,40), (41,40), (42,40)
    const r = rig(f);
    const sp = make(f, r, pr, 4, { man: L.index })!;
    const pos: number[][] = [];
    runSpell(f, r, 1000, k => {
      if (k === 10) pos.push([sp.posX, sp.posY]);
      if (k === 11) { b.cur[0] = 0; b.doing = 2; } // умирающий не считается
      if (k === 13) pos.push([sp.posX, sp.posY]);
      if (k === 14) a.y = 43; // ⌊(40 + 41)/2⌋ = 40, ⌊(40 + 43)/2⌋ = 41 — деление к нулю, нечётная строка
      if (k === 16) pos.push([sp.posX, sp.posY]);
    });
    const px = (x: number, y: number) => { const c = cellPix(x, y); return [c.x, c.y]; };
    expect(pos).toEqual([px(41, 40), px(40, 40), px(40, 41)]);
  });
  it('командир погиб — досрочный конец, бонус снят с живых; мёртвая цель при приказе — отмена', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, SUN, 38, 40), { L, a } = squad(f);
    const r = rig(f);
    make(f, r, pr, 4, { man: L.index });
    const n = runSpell(f, r, 1000, k => { if (k === 50) L.doing = 10; });
    expect(n).toBe(51);
    expect(a.bonus[2]).toBe(0);
    const r2 = rig(f);
    const sp = make(f, r2, pr, 4, { man: L.index })!;
    expect(sp.cancelled).toBe(true);
  });
});

describe('Sun5 Flash of Sun (ctor 0x8260330 — 42 Rnd; vslot8 0x8260ae0)', () => {
  it('конструктор берёт 3·(StarCount − 1) = 42 числа ГСЧ', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, SUN, 20, 40);
    const r = rig(f);
    const probe = { ...f.s.rng.main };
    make(f, r, pr, 5, { x: 22, y: 40 });
    for (let i = 0; i < 3 * (P.Sun5_StarCount - 1); i++) rngNext(probe);
    expect(f.s.rng.main).toEqual(probe);
  });
  it('прямоугольник клеток точка ± 100 px: для (20,40) — dx −3…+4, dy −11…+9 (168 клеток), обход x внешний', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, SUN, 10, 10);
    const r = rig(f);
    make(f, r, pr, 5, { x: 20, y: 40 });
    runSpell(f, r, 5);
    const c = r.cells[1];
    expect(c.length).toBe(168);
    expect([c[0], c[1], c.at(-1)]).toEqual([[17, 29], [17, 30], [24, 49]]);
  });
  it('слепит врагов и нейтралов (SUN5_NEUTRAL), не своих и не союзников; бросок trunc(101·Rnd) ≥ magicRes[0]; 1 Rnd на «не своего»', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, SUN, 10, 10);
    const e = dummy(f, 20, 40, 1), n = dummy(f, 21, 40, 2), own = dummy(f, 19, 40, 0), ally = dummy(f, 20, 42, 3);
    f.s.save.game.tribes[0].relation[3] = 5; // союз
    f.s.save.game.tribes[0].relation[2] = 0;
    const r = rig(f);
    make(f, r, pr, 5, { x: 20, y: 40 });
    const before = { ...f.s.rng.main };
    runSpell(f, r, 1);
    const probe = { ...before }; rngNext(probe); rngNext(probe);
    expect(f.s.rng.main).toEqual(probe); // двое «не своих»
    const blind = (m: Man) => m.combat?.rt.blindTimer ?? 0;
    expect([blind(e), blind(n), blind(own), blind(ally)]).toEqual([P.Sun5_BlindTime, P.Sun5_BlindTime, 0, 0]);
    expect(spellHits(r.events)).toEqual([]); // урона нет
  });
  it('после вспышки — только анимация звёзд: конец, когда все задержки дошли до animFrames − 1', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, SUN, 10, 10);
    const r = rig(f);
    const sp = make(f, r, pr, 5, { x: 20, y: 40 })!;
    const minDelay = Math.min(...(sp.data.delay as number[]));
    expect(runSpell(f, r)).toBe(1 + (10 - 1 - minDelay) + 1);
    expect(sp.phase).toBe(PHASE.act2);
  });
});

describe('Sun6 Ring of Flame (0x8261790)', () => {
  it('сплошной прямоугольник рамки sun6.sp0 вокруг точки + 10 px, кадры 1…29: к1 dx −2..+2, dy −6..+6 (65 клеток); центр — все 29', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, SUN, 10, 10), e = dummy(f, 20, 40);
    const r = rig(f);
    make(f, r, pr, 6, { x: 20, y: 40 });
    expect(runSpell(f, r, 5000, () => { e.cur[0] = e.max[0]; })).toBe(1 + 29);
    const c = r.cells[2];
    const xs = c.map(p => p[0] - 20), ys = c.map(p => p[1] - 40);
    expect([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys), c.length]).toEqual([-2, 2, -6, 6, 65]);
    expect(spellHits(r.events, e.index).map(h => h.damage)).toEqual(new Array(29).fill(P.Sun6_Wound));
  });
});

describe('геометрия (mechanics.md §1.3)', () => {
  it('cellPix ↔ cellOf; пример (3,4) ↔ (112,30)', () => {
    expect(cellPix(3, 4)).toEqual({ x: 112, y: 30 });
    for (let y = 0; y < 50; y++) for (let x = 0; x < 30; x++) { const p = cellPix(x, y); expect(cellOf(p.x, p.y)).toEqual({ x, y }); }
  });
});
