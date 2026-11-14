// Заклинания Души Soul1…Soul6 (src/magic/spells/soul*.ts) — stages/9-magic/out/mechanics.md §7.5 (адреса у тестов),
// areas.md «Soul3», ошибки — original-bugs.md (SOUL1_DIV0, SOUL2_RES_ZERO, SOUL2_MISSILE, CASTER_DEATH_NO_UNDO, SOUL3_ORIGIN,
// SOUL4_LEAK, SOUL4_HALF, SOUL5_ROW, SOUL6_ANY_TRIBE). Числа — selap.txt.
import { describe, expect, it } from 'vitest';
import { NO_LEAD_PCT, recalcStats, rngInit, rndScaled, type Man, type RngState } from '../src/core/index.ts';
import { fightOf, liveOf, sbyte } from '../src/combat/index.ts';
import { cellOf, spriteFrames } from '../src/magic/index.ts';
import { arena, frame, make, priestAt, put, rig, runSpell, selap, spellHits, SOUL, type Field } from './lib/magic.ts';

const P = selap();
function dummy(f: Field, x: number, y: number, tribe = 1, caste = 'Swordsman'): Man {
  const m = put(f, caste, x, y, tribe);
  m.magicRes = [0, 0, 0, 0, 0]; m.bonus[0] = 30000;
  recalcStats(m, [100, 100, 100, 100], P, NO_LEAD_PCT);
  m.cur[0] = m.max[0];
  fightOf(m).visible = true;
  return m;
}
const mana = (f: Field, n = 10000) => { f.s.save.game.tribes[0].mana = [n, n, n, n, n]; };
const rng = (f: Field): RngState => ({ ...f.s.rng.main });
const same = (a: RngState, b: RngState) => a.count === b.count && a.x === b.x;
const prov = (f: Field) => f.s.save.game.realm.provinces.items[f.province];
function squad(f: Field, leader: Man, members: Man[]): void {
  const l = prov(f).men[leader.tribe];
  l.singles = l.singles.filter(m => m !== leader && !members.includes(m));
  const g = l.groups.find(x => x.leader === leader);
  if (g) g.members.push(...members); else l.groups.push({ leader, members });
}

describe('Soul1 Daemon of Blood (ctor 0x8271fe0, vslot8 0x8273530)', () => {
  it('1 Rnd в конструкторе (delay = trunc(21·Rnd − 10)); 5 ударов Soul1_Wound на кадрах delay+11, +16, …; жрец лечится на снятое ✅ c-soul1', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, SOUL, 30, 40), t = dummy(f, 34, 40);
    pr.cur[0] = 1;
    const r = rig(f);
    const r0 = rng(f);
    const sp = make(f, r, pr, 25, { man: t.index })!;
    const delay = rndScaled(r0, 21, -10);
    expect(sp.data.delay).toBe(delay);
    expect(same(r0, f.s.rng.main)).toBe(true);
    const at: number[] = [];
    let n = 0;
    const calls = runSpell(f, r, 200, k => { const h = spellHits(r.events, t.index).length; if (h > n) { at.push(k - 1); n = h; } });
    expect(at).toEqual([0, 5, 10, 15, 20].map(d => delay + 11 + d));
    expect(calls - 1).toBe(P.Soul1_EndTime + 36 + delay);
    expect(pr.cur[0]).toBe(Math.min(pr.max[0], 1 + 5 * P.Soul1_Wound)); // сопротивление цели 0 — снято 30 за удар
  });
  it('по своему — удар не проходит, лечения нет; цель-призрак — объект удаляется сразу (в концентрации тоже)', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, SOUL, 30, 40), own = dummy(f, 34, 40, 0), e = dummy(f, 36, 40);
    pr.cur[0] = 1;
    const r = rig(f);
    make(f, r, pr, 25, { man: own.index });
    runSpell(f, r, 200);
    expect([pr.cur[0], own.cur[0]]).toEqual([1, own.max[0]]);
    const r2 = rig(f);
    make(f, r2, pr, 25, { man: e.index });
    expect(runSpell(f, r2, 200, k => { if (k === 3) e.doing = 10; })).toBe(4); // следующий вызов
  });
});

describe('Soul1: ошибка SOUL1_DIV0 (Rnd == 0 → delay −10, деление на ноль в фазе 2 у оригинала)', () => {
  it('порт не падает: объект удаляется на кадре 1 фазы 2 (❓ замена падения), ударов нет', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, SOUL, 30, 40), t = dummy(f, 34, 40);
    const r = rig(f);
    const sp = make(f, r, pr, 25, { man: t.index })!;
    sp.data.delay = -10;
    expect(runSpell(f, r, 200)).toBe(2);
    expect(spellHits(r.events, t.index)).toEqual([]);
  });
});

describe('Soul2 Protecting Veil (vslot8 0x8273f80, деструктор 0x82747c0)', () => {
  it('magicRes := 80, missileRes += 80 (потолок 100) на 480 кадров; конец: magicRes := −80, missileRes −= 80 (30 → 100 → 20) ✅ c-soul2', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, SOUL, 30, 30);
    pr.magicRes = [100, 50, 50, 50, 50]; pr.missileRes = 30;
    const r = rig(f);
    make(f, r, pr, 26);
    let mid: number[] = [];
    expect(runSpell(f, r, 1000, k => { if (k === 1) mid = [...pr.magicRes, sbyte(pr.missileRes)]; })).toBe(1 + P.Soul2_EndTime + 1);
    expect(mid).toEqual([80, 80, 80, 80, 80, 100]); // родное 100 затёрто до 80
    expect([...pr.magicRes, sbyte(pr.missileRes)]).toEqual([-80, -80, -80, -80, -80, 20]);
  });
  it('ошибка CASTER_DEATH_NO_UNDO: жрец погиб — деструктор эффект не снимает', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, SOUL, 30, 30);
    const r = rig(f);
    make(f, r, pr, 26);
    runSpell(f, r, 1000, k => { if (k === 100) pr.doing = 10; });
    expect([...pr.magicRes, sbyte(pr.missileRes)]).toEqual([80, 80, 80, 80, 80, 80]);
  });
});

describe('Soul3 Charge of Souls (vslot8 0x8275630)', () => {
  /** Состояние ГСЧ, при котором в первой волне (f = 2) родится ≥ 2 душ. */
  function seedFirstWave(): RngState {
    for (let s = 1; ; s++) { const r = rngInit(s), c = { ...r }; if (rndScaled(c, 21, -10) >= 2) return r; }
  }
  it('Rnd в порядке оригинала; общий таймер — залпы на f = 2, 42, 82…; рамки soul3a.sp0[f % 23]; SOUL3_ORIGIN: первая партия кроме души 0 — в (0, 0)', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, SOUL, 30, 40), r = rig(f);
    const sp = make(f, r, pr, 27, { x: 40, y: 40 })!;
    Object.assign(f.s.rng.main, seedFirstWave());
    let r0 = rng(f), total = 0, wave = 0, ok = true;
    const calls = runSpell(f, r, 2000, (k, s) => {
      const fr = k - 1;
      if (fr < 2) { r0 = rng(f); return; }
      const cnt = Math.max(rndScaled(r0, Math.floor(fr / 15) + 21, -10), 0);
      if (total + cnt < 800) {
        wave++;
        for (let i = 0; i < cnt; i++) { rndScaled(r0, 3, -2); if (total) rndScaled(r0, 2 * wave + 1, -wave); }
        total += cnt;
      }
      ok &&= same(r0, f.s.rng.main) && s.data.total === total;
      if (fr === 2) {
        const sx = s.data.sx as number[], sy = s.data.sy as number[];
        ok &&= sx[0] === s.startX + Math.trunc(s.dirX / 4) && sy[0] === s.startY + Math.trunc(s.dirY / 4);
        ok &&= sx.slice(1, total).every(v => v === 0) && sy.slice(1, total).every(v => v === 0);
      }
    });
    expect(ok).toBe(true);
    expect(total).toBeGreaterThan(400);
    expect(calls).toBeGreaterThan(100);
    const volleys = r.cells.map((c, i) => (c.length ? i - 1 : -1)).filter(k => k > 0);
    expect(volleys.slice(0, 3)).toEqual([2, 42, 82]);
    expect(volleys.every(v => (v - 2) % P.Soul3_WoundFrame === 0)).toBe(true);
    const corner = r.cells[2 + 1].filter(([x, y]) => x <= 1 && y <= 3).length; // души 1…cnt−1 бьют у (0, 0)
    expect(corner).toBeGreaterThan(0);
    expect(sp.animFrames).toBe(spriteFrames('soul3a').length);
  });
  it('удар Soul3_Wound по клеткам рамки души, жрец исключён, свои — нет урона', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, SOUL, 30, 40);
    const e = dummy(f, 31, 40), own = dummy(f, 31, 41, 0);
    const r = rig(f);
    make(f, r, pr, 27, { x: 40, y: 40 });
    runSpell(f, r, 2000, () => { e.cur[0] = e.max[0]; });
    expect(spellHits(r.events, pr.index)).toEqual([]);
    expect(spellHits(r.events, own.index).every(h => h.damage === 0)).toBe(true);
    expect(spellHits(r.events, e.index).length).toBeGreaterThan(0);
    expect(spellHits(r.events, e.index).every(h => h.damage === P.Soul3_Wound)).toBe(true);
  });
});

describe('Soul4 Spirit of Braveness (vslot8 0x82768f0, деструктор 0x8277a20)', () => {
  it('ошибка SOUL4_HALF: ATT/DEF +10 только с кадра 240 по 481 (241 кадр) — отряду командира ✅ e-soul4', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, SOUL, 30, 40), lead = dummy(f, 32, 40, 0, 'Comm1'), a = dummy(f, 33, 40, 0);
    squad(f, lead, [a]);
    const r = rig(f);
    make(f, r, pr, 28, { man: a.index });
    const on: number[] = [];
    const calls = runSpell(f, r, 1000, k => { if (a.bonus[2] === P.Soul4_ModifyAttack && lead.bonus[3] === P.Soul4_ModifyDefense) on.push(k - 1); });
    expect(calls).toBe(1 + P.Soul4_EndTime + 1);
    expect([on[0], on.at(-1), on.length]).toEqual([P.Soul4_EndTime / 2, P.Soul4_EndTime, P.Soul4_EndTime / 2 + 1]);
    expect([a.bonus[2], a.bonus[3], lead.bonus[2]]).toEqual([0, 0, 0]);
  });
  it('ошибка SOUL4_LEAK: командир-цель стал призраком — объект удалён, бонусы подчинённого остаются', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, SOUL, 30, 40), lead = dummy(f, 32, 40, 0, 'Comm1'), a = dummy(f, 33, 40, 0);
    squad(f, lead, [a]);
    const r = rig(f);
    make(f, r, pr, 28, { man: lead.index });
    expect(runSpell(f, r, 1000, k => { if (k === 300) lead.doing = 10; })).toBe(301); // следующий вызов
    expect([a.bonus[2], a.bonus[3]]).toEqual([P.Soul4_ModifyAttack, P.Soul4_ModifyDefense]);
  });
});

describe('Soul5 Mouth of the Void (vslot8 0x8277ec0, Man_Teleport 0x80a8b20, mode 9)', () => {
  it('сдвиг cellOf(точка − пиксель жреца) с +1 к строке (SOUL5_ROW), кадр 15; 31 кадр', () => {
    const f = arena(undefined, 60, 100); mana(f);
    const pr = priestAt(f, SOUL, 118, 240, { high: true }), r = rig(f);
    const sp = make(f, r, pr, 29, { x: 126, y: 230 })!;
    let cmd: unknown = null;
    expect(runSpell(f, r, 100, k => { if (k === 16) cmd = liveOf(pr).mv.userCmd; })).toBe(1 + P.Soul5_EndTime + 1);
    const d = cellOf(sp.targetX - sp.startX, sp.targetY - sp.startY);
    expect(d).toEqual({ x: 8, y: -9 }); // y: −10 + 1
    expect(cmd).toMatchObject({ cmd: 4, x: 126, y: 231 });
  });
  it('отряд: жрец-подчинённый — переносятся все (подчинённые, затем командир); одиночка — только сам', () => {
    const f = arena(); mana(f);
    const lead = dummy(f, 30, 40, 0, 'Comm1'), pr = priestAt(f, SOUL, 31, 40, { high: true }), a = dummy(f, 32, 40, 0);
    squad(f, lead, [pr, a]);
    const r = rig(f);
    const sp = make(f, r, pr, 29, { x: 40, y: 40 })!;
    runSpell(f, r, 3);
    expect(sp.men).toEqual([pr.index, a.index, lead.index]);
  });
});

describe('Soul6 Souls of Betrayal (vslot8 0x82797b0, SelectVictim 0x8279340)', () => {
  it('отбор по спирали d < 18 (1–2 Rnd на врага против magicRes[4]); кадр 37 — в племя ЖРЕЦА (SOUL6_ANY_TRIBE), отряд распадается; 200 кадров', () => {
    const f = arena(); f.s.save.game.tribes[1].mana = [9999, 9999, 9999, 9999, 9999];
    const pr = priestAt(f, SOUL, 18, 40, { tribe: 1, high: true }); // ИИ-жрец переманивает людей игрока
    const lead = dummy(f, 22, 40, 0, 'Comm1'), a = dummy(f, 23, 40, 0);
    squad(f, lead, [a]);
    const r = rig(f);
    make(f, r, pr, 30);
    const r0 = rng(f);
    let victims: number[] = [];
    const calls = runSpell(f, r, 1000, (k, s) => {
      if (k === 1) {
        const exp: number[] = [];
        for (const m of r.body.lookAll(pr.x, pr.y, P.Soul6_Range)) {
          if (m.tribe === 1) continue;
          if (rndScaled(r0, 101) > P.Soul6_Percent) continue;
          if (m.magicRes[4] <= rndScaled(r0, 101)) exp.push(m.index);
        }
        expect(s.data.victims).toEqual(exp);
        expect(same(r0, f.s.rng.main)).toBe(true);
        s.data.victims = [a.index, lead.index];
      }
      if (k === 37) victims = [a.tribe, lead.tribe];
    });
    expect(calls).toBe(1 + P.Soul6_EndTime);
    expect(victims).toEqual([0, 0]);
    expect([a.tribe, lead.tribe]).toEqual([1, 1]);
    expect(prov(f).men[1].groups.find(g => g.leader === lead)?.members ?? []).toEqual([]);
  });
});

describe('кадры провинции (бой + магия): Soul5 переносит жреца ✅ e-soul5', () => {
  it('жрец (118,240), щелчок в (126,230) → (125,230)', () => {
    const f = arena(undefined, 60, 100); mana(f);
    const pr = priestAt(f, SOUL, 118, 240, { high: true });
    frame(f);
    frame(f, [{ type: 'cast', tribe: 0, province: f.province, spell: 29, caster: pr.index, x: 126, y: 230 }]);
    for (let k = 0; k < 200 && !(pr.x === 125 && pr.y === 230); k++) frame(f);
    expect([pr.x, pr.y]).toEqual([125, 230]);
  });
});
