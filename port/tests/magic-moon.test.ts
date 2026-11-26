// Заклинания Луны Moon1…Moon6 (src/magic/spells/moon*.ts) — stages/9-magic/out/mechanics.md §7.2 (адреса у тестов),
// areas.md «Moon3», ошибки — original-bugs.md (MOON1_FIXED_CELL, MOON2_MELEE_SUB, MOON2_DURATION, MOON3_ORIGIN,
// MOON3_SHARED_TIMER, MOON5_NO_REMOVE, MOON6_SPIRAL_PARITY). Числа — selap.txt (effective).
import { describe, expect, it } from 'vitest';
import { NO_LEAD_PCT, recalcStats, rngNext, type Man } from '../src/core/index.ts';
import { combatFrame, fightOf, liveOf, sbyte } from '../src/combat/index.ts';
import { cellOf, cellPix, cellsMidPix, findFreeCell, spiralStart } from '../src/magic/index.ts';
import { arena, ctxOf, frame, make, MOON, priestAt, put, rig, runSpell, selap, spellHits, type Field } from './lib/magic.ts';

const P = selap();
function dummy(f: Field, x: number, y: number, tribe = 1): Man {
  const m = put(f, 'Swordsman', x, y, tribe);
  m.magicRes = [0, 0, 0, 0, 0]; m.bonus[0] = 30000;
  recalcStats(m, [100, 100, 100, 100], P, NO_LEAD_PCT);
  m.cur[0] = m.max[0];
  return m;
}
const mana = (f: Field, n = 10000) => { f.s.save.game.tribes[0].mana = [n, n, n, n, n]; };

describe('Moon1 Anger of the Moon (0x8262640)', () => {
  it('кадр 16 фазы 2 — клетка цели; кадр 28 — 8 соседей; удалён на 31-м вызове', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, MOON, 30, 30), t = dummy(f, 34, 30), n = dummy(f, 35, 30);
    const r = rig(f);
    make(f, r, pr, 7, { man: t.index });
    const at: Record<number, number> = {};
    const calls = runSpell(f, r, 100, k => { for (const h of spellHits(r.events)) at[h.victim] ??= k; });
    expect(calls).toBe(32); // фаза 1 + кадры 1…30 + удаление на фазе 4
    expect([at[t.index], at[n.index]]).toEqual([1 + 16, 1 + 28]);
    expect(spellHits(r.events, t.index).map(h => h.damage)).toEqual([P.Moon1_Wound]); // центр второй раз не бьётся
  });
  it('ошибка MOON1_FIXED_CELL: цель ушла из клетки приказа — не задета, задет вставший туда', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, MOON, 30, 30), t = dummy(f, 34, 30), other = dummy(f, 40, 40);
    const r = rig(f);
    make(f, r, pr, 7, { man: t.index });
    const g = r.c.g, idx = (x: number, y: number) => y * g.w + x + (y >> 1);
    runSpell(f, r, 100, k => {
      if (k === 5) { g.occ[idx(34, 30)] = 0; g.occ[idx(40, 40)] = 0; t.x = 40; t.y = 40; other.x = 34; other.y = 30; g.occ[idx(34, 30)] = other.index; g.occ[idx(40, 40)] = t.index; }
    });
    expect([spellHits(r.events, t.index).length, spellHits(r.events, other.index).length]).toEqual([0, 1]);
  });
});

describe('Moon2 Shield of the Sky (0x8262de0, деструктор 0x8263880)', () => {
  it('MOON2_DURATION: щит с вызова фазы 1 до удаления — 510 вызовов (509 кадров: 17 + (480 − 17) + 29)', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, MOON, 30, 30);
    const r = rig(f);
    make(f, r, pr, 8);
    const res: number[] = [];
    expect(runSpell(f, r, 1000, k => { if (k === 1 || k === 509) res.push(pr.meleeRes); })).toBe(1 + 17 + (P.Moon2_AliveTime * 6 - 17) + 29);
    expect(res).toEqual([P.Moon2_ShieldPercent, P.Moon2_ShieldPercent]);
    expect(pr.meleeRes).toBe(0);
  });
  it('ошибка MOON2_MELEE_SUB: родной meleeRes 30 → 100 (потолок) → 20 после снятия', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, MOON, 30, 30);
    pr.meleeRes = 30;
    const r = rig(f);
    make(f, r, pr, 8);
    let mid = 0;
    runSpell(f, r, 1000, k => { if (k === 2) mid = pr.meleeRes; });
    expect([mid, pr.meleeRes]).toEqual([100, 20]);
  });
  it('ошибка MOON2_NOMANA (✅ c-nomana-moon2): маны мало — объект удалён при приказе, деструктор снимает щит, которого не было: 0 → −80', () => {
    const f = arena();
    f.s.save.game.tribes[0].mana[MOON] = P.Moon2_MannaCost - 1;
    const pr = priestAt(f, MOON, 30, 30);
    frame(f);
    frame(f, [{ type: 'cast', tribe: 0, province: f.province, spell: 8, caster: pr.index }]);
    expect(sbyte(pr.meleeRes)).toBe(-P.Moon2_ShieldPercent);
    expect([f.s.save.game.tribes[0].mana[MOON], pr.xp]).toEqual([P.Moon2_MannaCost - 1, 0]);
    expect(f.events.some(e => e.type === 'warning' && e.text === 'warning_castmana')).toBe(true);
    expect(f.events.some(e => e.type === 'spellStarted')).toBe(false);
  });
});

describe('Moon3 White Wind (0x82640d0)', () => {
  it('80 кадров; удары по 8; MOON3_ORIGIN — кадры 1 и 40 спрашивают угол карты (0,0…2); жрец не бьётся', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, MOON, 30, 30), e = dummy(f, 32, 30);
    pr.magicRes = [0, 0, 0, 0, 0];
    const r = rig(f);
    make(f, r, pr, 9, { x: 36, y: 30 });
    expect(runSpell(f, r, 200, () => { e.cur[0] = e.max[0]; })).toBe(81);
    const corner = (k: number) => r.cells[k + 1].filter(([x, y]) => x <= 0 && y <= 2).length > 0;
    expect([corner(1), corner(40), corner(2)]).toEqual([true, true, false]);
    expect(spellHits(r.events, e.index).every(h => h.damage === P.Moon3_Wound)).toBe(true);
    expect(spellHits(r.events, e.index).length).toBeGreaterThan(0);
    expect(spellHits(r.events, pr.index)).toEqual([]);
  });
  it('MOON3_SHARED_TIMER: один таймер на все частицы — кадры ударов как в расписании mechanics.md §7.2.3 (78 ударов)', () => {
    const SCHEDULE = `1:p0/D0 5:p2/D1 8:p1/D6 10:p1/D8 11:p5/D1 13:p2/D9 14:p5/D4 15:p7/D1 17:p0/D16 18:p1/D16 19:p1/D17 20:p1/D18 21:p0/D20
21:p10/D1 22:p9/D4 23:p7/D9 24:p5/D14 25:p2/D21 25:p12/D1 26:p9/D8 27:p5/D17 28:p1/D26 28:p11/D6 29:p6/D17 30:p1/D28
30:p11/D8 31:p5/D21 31:p15/D1 32:p10/D12 33:p5/D23 33:p15/D3 34:p10/D14 35:p5/D25 35:p15/D5 36:p10/D16 37:p5/D27
37:p15/D7 38:p10/D18 39:p5/D29 39:p15/D9 40:p10/D20 40:p20/D0 41:p15/D11 42:p10/D22 42:p20/D2 43:p15/D13 44:p10/D24
44:p20/D4 45:p15/D15 46:p10/D26 46:p20/D6 47:p15/D17 48:p10/D28 48:p20/D8 49:p15/D19 50:p10/D30 50:p20/D10 51:p16/D19
52:p12/D28 52:p22/D8 53:p19/D15 54:p16/D22 55:p14/D27 55:p24/D7 56:p22/D12 57:p21/D15 58:p20/D18 59:p20/D19 60:p20/D20
61:p21/D19 62:p22/D18 63:p24/D15 65:p19/D27 66:p22/D22 68:p20/D28 70:p20/D30 72:p22/D28 75:p24/D27`.split(/\s+/).map(x => Number(x.split(':')[0]));
    expect(SCHEDULE).toHaveLength(78);
    const f = arena(); mana(f);
    const pr = priestAt(f, MOON, 30, 30);
    const r = rig(f);
    make(f, r, pr, 9, { x: 36, y: 30 });
    runSpell(f, r, 200);
    const frames = r.cells.map((c, i) => (c.length ? i - 1 : -1)).filter(k => k > 0);
    expect(frames).toEqual([...new Set(SCHEDULE)]);
  });
  it('позиция posX/posY — «середина» прямоугольника клеток удара (0x82640d0, cellsMidPix; ✅ этап 27, сцена moon3: удар кадра 1 по (0,0) → (−8, −5))', () => {
    // кадр 0 moon3.sp0 {−16, −11, 31, 23} у точки (0, 0): клетки (−1, −2)…(0, 2) → (−8, −5) (запись moon3, кадр 455 = фаза 2, кадр 1)
    expect([cellOf(-16, -11), cellOf(15, 12)]).toEqual([{ x: -1, y: -2 }, { x: 0, y: 2 }]);
    expect(cellsMidPix({ x: -1, y: -2 }, { x: 0, y: 2 })).toEqual({ x: -8, y: -5 });
    expect(cellsMidPix({ x: 10, y: 20 }, { x: 10, y: 20 })).toEqual({ x: 328, y: 195 }); // sy 40, sx 20: A 40, B −1
    const f = arena(); mana(f);
    const pr = priestAt(f, MOON, 30, 30);
    const r = rig(f);
    make(f, r, pr, 9, { x: 36, y: 30 });
    const pos: number[][] = [];
    runSpell(f, r, 2, (_, sp) => pos.push([sp.posX, sp.posY]));
    expect(pos[1]).toEqual([-8, -5]);
  });
});

describe('Moon4 Skin of Stone / Moon5 Shroud of the Moon (общий код групповых 0x8265090 / 0x8266080)', () => {
  it('Moon4: DEF + 20 на 540 кадров (541 вызов + фаза 1), снимается деструктором', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, MOON, 30, 30), own = dummy(f, 31, 30, 0);
    const r = rig(f);
    make(f, r, pr, 10, { man: own.index });
    let mid = 0;
    expect(runSpell(f, r, 1000, k => { if (k === 2) mid = own.bonus[3]; })).toBe(1 + P.Moon4_EndTime + 1);
    expect([mid, own.bonus[3]]).toEqual([P.Moon4_ModifyDef, 0]);
  });
  it('Moon5: hideTime += 240 (без проверки «жив»), конец невидимость не снимает (MOON5_NO_REMOVE); бой видит невидимость', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, MOON, 30, 30), own = dummy(f, 31, 30, 0);
    frame(f);
    const r = rig(f);
    make(f, r, pr, 11, { man: own.index });
    let hide = 0;
    expect(runSpell(f, r, 1000, k => { if (k === 1) hide = own.combat!.rt.hideTime; })).toBe(1 + P.Moon5_EndTime + 1);
    expect(hide).toBe(P.Moon5_EndTime);
    expect(own.combat!.rt.hideTime).toBe(P.Moon5_EndTime); // кадров боя не было — не убывало, снятия нет
    for (let i = 0; i < 25; i++) combatFrame(f.s, f.province, { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} });
    expect([own.combat!.rt.hideTime, fightOf(own).visible]).toEqual([P.Moon5_EndTime - 25, false]); // засвет 20 кадров прошёл
  });
});

describe('Moon6 Grey Death (0x82668d0, Spell_FindFreeCell 0x8157160)', () => {
  it('8 каменных воинов спиралью (✅ e-moon6: (1,−2) (2,0) (1,2) (0,4) (−1,2) (−2,0) (−1,−2) (0,−4) от жреца), кадр 18; 2 Rnd на воина; живут до 2880; деструктор убивает', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, MOON, 40, 60, { high: true });
    const r = rig(f);
    make(f, r, pr, 12);
    let rng0 = { ...f.s.rng.main }, rngOk = false, men: Man[] = [];
    const calls = runSpell(f, r, 4000, (k, sp) => {
      if (k === 18) rng0 = { ...f.s.rng.main };
      if (k === 19) {
        for (let i = 0; i < 2 * 8; i++) rngNext(rng0);
        rngOk = JSON.stringify(rng0) === JSON.stringify(f.s.rng.main);
        men = (sp.data.men as number[]).map(i => r.body.man(i)!);
      }
    });
    expect(calls).toBe(1 + P.Moon6_EndTime + 1);
    expect(rngOk).toBe(true);
    expect(men.map(m => [m.x - 40, m.y - 60, m.caste, m.tribe])).toEqual(
      [[1, -2], [2, 0], [1, 2], [0, 4], [-1, 2], [-2, 0], [-1, -2], [0, -4]].map(([x, y]) => [x, y, 4, 0]));
    expect(men.every(m => m.cur[0] === 0)).toBe(true); // деструктор: Man_Die
    expect(men[0].doing).not.toBe(10);
  });
  it('занятая к кадру 18 клетка — воина нет (MOON6: меньше 8); спираль у края пропускает x < 6, y < 6; MOON6_SPIRAL_PARITY — та же чётность строки', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, MOON, 40, 60, { high: true });
    dummy(f, 42, 60, 0); // клетка (2,0) спирали — занята уже при поиске: спираль её пропустит
    const r = rig(f);
    const sp = make(f, r, pr, 12)!;
    runSpell(f, r, 20);
    const cells = (sp.data.cx as number[]).map((x, i) => [x - 40, (sp.data.cy as number[])[i] - 60]);
    expect(cells[1]).toEqual([1, 2]);
    expect(cells.every(([, y]) => (y & 1) === 0)).toBe(true);
    const sp2 = { ...sp, data: {} };
    spiralStart(sp2, 3, 3);
    const p = findFreeCell(sp2, { ...r, s: f.s, p: f.s.save.game.realm.provinces.items[f.province], province: f.province, P, rng: f.s.rng.main, emit: () => {}, body: r.body });
    expect(p.x >= 6 && p.y >= 6).toBe(true);
    void cellPix; void liveOf;
  });
});
