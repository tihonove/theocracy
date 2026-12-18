// Этап 51, кусок Т, критерий 13: читатели Man_IsVisibleToPlayer в рисовании заклинаний (app/magic-view.ts ufoSprites) и
// узлы жертв Nature4/Soul6 (magic/spells/betray.ts nodes*). Разбор — stages/51-verify-tails-2/out/part-t-fog.md.
// cSpell_Stars2/Sun2::vslot9 — выход, если жрец ≠ 0 или в постройке; cSpell_Nature4/Soul6::vslot9 — по узлу: жертва жива,
// видна (≠ 2), у Nature4 ещё узел не погашен (≠ −1) и жертва не в постройке 📖.
import { describe, expect, it } from 'vitest';
import { ufoSprites } from '../src/app/magic-view.ts';
import { PHASE, type ActiveSpell, type SpellWorld } from '../src/magic/index.ts';
import { nodesFly, nodesInit, nodesStep } from '../src/magic/spells/betray.ts';
import { Nature4 } from '../src/magic/spells/nature4.ts';
import { Soul6 } from '../src/magic/spells/soul6.ts';
import { cellPix } from '../src/magic/geometry.ts';
import type { Man, Province } from '../src/core/index.ts';
import { man } from './lib/realm.ts';
import { manUnderPointer, type HelpScreen } from '../src/app/hover-help.ts';
import { cellCenter, manRect, manRectFar, mapWindow, MAN_H, MAN_W, VIEW_FAR, VIEW_NEAR } from '../src/view/province/index.ts';

const STARS2 = 14, SUN2 = 2, STARS1 = 13, NATURE4 = 22, SOUL6 = 30; // число: номера классов
const CASTER = 5, V1 = 7, V2 = 8; // число: номера людей

function spell(no: number, o: Partial<ActiveSpell> = {}): ActiveSpell {
  return { id: 1, no, sphere: 0, tribe: 0, caster: CASTER, target: 0, startX: 100, startY: 50, targetX: 0, targetY: 0, dirX: 0, dirY: 0, posX: 100, posY: 50,
    flightMode: 0, flightSteps: 0, flightAccel: 0, flightSpeed: 0, flightProgress: 0, flightFromX: 0, flightFromY: 0, spTurn: 0, spX: 0, spY: 0,
    spLeg: 0, spStep: 0, spDir: 0, cost: 0, phase: PHASE.act, frame: 3, animFrames: 9, cancelled: false, totalDamage: 0, inserted: true, men: [], data: {}, ...o };
}
function prov(men: Man[], sp: ActiveSpell): Province {
  return { men: [{ singles: men, groups: [] }], combat: { ufos: [{ spell: sp.id }] }, magic: { spells: [sp] } } as unknown as Province;
}
const alive = (i: number, o: Partial<Man> = {}) => { const m = man(23, 0, i, o); m.cur[0] = 10; m.doing = 0; m.building = 0; return m; }; // число: HP 10, стоит

describe('этап 51, кр. 13: Stars2/Sun2 — рисуются только при видимом жреце', () => {
  for (const no of [STARS2, SUN2]) {
    it(`класс ${no}: виден (0) — рисуется; в засаде (1), в тумане (2), в постройке — нет`, () => {
      // этап 71: Stars2 рисует только в фазе 3 (cSpell_Stars2::vslot9 0x8267fb0), Sun2 — в фазах 2–4
      const c = alive(CASTER), p = prov([c], spell(no, no === STARS2 ? { phase: PHASE.act2 } : {}));
      expect(ufoSprites(p, undefined, () => 0)).toHaveLength(1);
      expect(ufoSprites(p, undefined, () => 1)).toHaveLength(0);
      expect(ufoSprites(p, undefined, () => 2)).toHaveLength(0);
      expect(ufoSprites(p)).toHaveLength(1); // нет тумана — виден
      c.building = 3;
      expect(ufoSprites(p, undefined, () => 0)).toHaveLength(0);
    });
  }
  it('прочие классы (Stars1) видимость жреца не спрашивают', () => {
    // этап 71: Stars1 рисует звёзды (фаза 3, delay ≥ 0 — cSpell_Stars1::vslot9 0x8266fa0), не объект — одна звезда
    const p = prov([alive(CASTER)], spell(STARS1, { phase: PHASE.act2, data: { px: [100], py: [50], delay: [0] } }));
    expect(ufoSprites(p, undefined, () => 2)).toHaveLength(1);
  });
  it('жреца нет в провинции — рисуется (как до этапа)', () => {
    expect(ufoSprites(prov([], spell(STARS2, { phase: PHASE.act2 })), undefined, () => 2)).toHaveLength(1); // этап 71: фаза 3, искр нет
  });
});

describe('этап 51, кр. 13: Nature4/Soul6 — по узлу жертвы', () => {
  const nodes = { victims: [V1, V2], nx: [10, 20], ny: [30, 40], nf: [2, 3], step: 1 };
  it('узел видимой жертвы — спрайт soul6 в пикселе узла с кадром узла; жертва в тумане — нет', () => {
    for (const no of [NATURE4, SOUL6]) {
      const p = prov([alive(CASTER), alive(V1), alive(V2)], spell(no, { data: structuredClone(nodes) }));
      const s = ufoSprites(p, undefined, m => (m.index === V2 ? 2 : 0));
      expect(s).toEqual([{ file: 'data/spell/soul6.sp0', frame: 2, x: 10, y: 30, pal: 'data/spell/soul6.raw', mode: 'add' }]);
      expect(ufoSprites(p, undefined, m => (m.index === V2 ? 1 : 0))).toHaveLength(2); // засада (1) — рисуется
    }
  });
  it('только фазы 2–3', () => {
    for (const phase of [PHASE.wait, PHASE.finished, PHASE.end]) {
      expect(ufoSprites(prov([alive(V1), alive(V2)], spell(NATURE4, { phase, data: structuredClone(nodes) })))).toEqual([]);
    }
    expect(ufoSprites(prov([alive(V1), alive(V2)], spell(SOUL6, { phase: PHASE.act2, data: structuredClone(nodes) })))).toHaveLength(2);
  });
  it('мёртвый, умирающий, призрак — нет', () => {
    const a = alive(V1), b = alive(V2);
    a.cur[0] = 0; b.doing = 2;
    expect(ufoSprites(prov([a, b], spell(SOUL6, { data: structuredClone(nodes) })))).toEqual([]);
    b.doing = 10;
    expect(ufoSprites(prov([a, b], spell(SOUL6, { data: structuredClone(nodes) })))).toEqual([]);
  });
  it('Nature4: погашенный узел (−1) и жертва в постройке — нет; у Soul6 оба рисуются', () => {
    const a = alive(V1), b = alive(V2);
    b.building = 4;
    const d = { ...structuredClone(nodes), nf: [-1, 3] };
    expect(ufoSprites(prov([a, b], spell(NATURE4, { data: structuredClone(d) })))).toEqual([]);
    expect(ufoSprites(prov([a, b], spell(SOUL6, { data: { ...structuredClone(d), nf: [0, 3] } })))).toHaveLength(2);
  });
});

/** Мир для узлов: люди по номеру, никто не идёт (сдвиг 0). */
function world(men: Man[]): SpellWorld {
  const by = new Map(men.map(m => [m.index, m]));
  return { P: { Nature4_EndTime: 200 }, body: { man: (i: number) => by.get(i), anim: () => ({ frame: 0, endFrame: 0, stepAcc: 0 }),
    cloneAsCaste: (m: Man) => m, setTribe: () => undefined } } as unknown as SpellWorld;
}

describe('этап 51, кр. 13: узлы — Process фазы 2–3', () => {
  it('SelectVictim: узлы в пикселе жреца, кадр 0, шаг 1; фаза 2: к жертве за (цель − узел)/(21 − кадр), на кадре 20 — в ней', () => {
    const c = alive(CASTER, { x: 100, y: 240 }), v = alive(V1, { x: 110, y: 251 }), sp = spell(NATURE4);
    const w = world([c, v]);
    sp.data.victims = [V1];
    nodesInit(sp, w, c, [V1]);
    expect(sp.data).toMatchObject({ nx: [cellPix(100, 240).x], ny: [cellPix(100, 240).y], nf: [0], step: 1 });
    const t = cellPix(110, 251), x0 = cellPix(100, 240).x;
    sp.frame = 1; nodesFly(sp, w);
    expect(sp.data.nx).toEqual([x0 + Math.trunc((t.x - x0) / 20)]); // число: 21 − 1
    for (let f = 2; f <= 20; f++) { sp.frame = f; nodesFly(sp, w); } // число: кадры полёта
    expect([sp.data.nx, sp.data.ny]).toEqual([[t.x], [t.y]]);
    nodesStep(sp); sp.data.step = -1; nodesStep(sp);
    expect(sp.data.nf).toEqual([0]);
  });
  it('деление — к нулю (C), а не вниз', () => {
    const c = alive(CASTER, { x: 100, y: 240 }), v = alive(V1, { x: 99, y: 240 }), sp = spell(SOUL6);
    const w = world([c, v]);
    sp.data.victims = [V1]; nodesInit(sp, w, c, [V1]);
    sp.frame = 1; nodesFly(sp, w); // −32 / 20 → −1 (вниз было бы −2)
    expect(sp.data.nx).toEqual([cellPix(100, 240).x - 1]);
  });
  it('Nature4/Soul6 фаза 2 (tick): узлы летят к жертве и на кадре 20 — в её пикселе; фаза 3', () => {
    for (const cls of [Nature4, Soul6]) {
      const c = alive(CASTER, { x: 100, y: 240 }), v = alive(V1, { x: 110, y: 251 }), sp = spell(cls === Nature4 ? NATURE4 : SOUL6);
      const w = world([c, v]);
      sp.data.victims = [V1]; nodesInit(sp, w, c, [V1]);
      for (let f = 1; f <= 20; f++) { sp.frame = f; cls.tick(sp, w); } // число: кадры полёта
      const t = cellPix(110, 251);
      expect([sp.data.nx, sp.data.ny, sp.phase]).toEqual([[t.x], [t.y], PHASE.act2]);
    }
  });
  it('Nature4 фаза 3: кадр узла +1 до animFrames + 19, затем −1; на 2·animFrames + 19 — −1 (погашен)', () => {
    const sp = spell(NATURE4, { phase: PHASE.act2, animFrames: 9, data: { victims: [V1], nx: [0], ny: [0], nf: [0], step: 1 } });
    const w = world([alive(CASTER)]);
    const seen: number[] = [];
    for (let f = 21; f <= 37; f++) { sp.frame = f; Nature4.tick(sp, w); seen.push((sp.data.nf as number[])[0]); } // число: 21…2·9+19
    expect(seen).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 7, 6, 5, 4, 3, 2, 1, 0, -1]);
    expect(sp.data.step).toBe(0);
  });
  it('Soul6 фаза 3: тот же ход кадра (шаг −1 с animFrames + 20), переход на 2·animFrames + 19', () => {
    const sp = spell(SOUL6, { phase: PHASE.act2, animFrames: 9, data: { victims: [V1], nx: [0], ny: [0], nf: [0], step: 1 } });
    const w = world([alive(CASTER)]);
    const seen: number[] = [];
    for (let f = 21; f <= 37; f++) { sp.frame = f; Soul6.tick(sp, w); seen.push((sp.data.nf as number[])[0]); }
    expect(seen).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 7, 6, 5, 4, 3, 2, 1, 0, -1]);
    expect(sp.phase).toBe(PHASE.end);
  });
});

describe('этап 51, кр. 13: подсказка и charinfo — человек под курсором +0x40e44 (FUN_081dd510 / FUN_081dd990), только видимый', () => {
  const views = { near: { x: 3000, y: 2000 }, far: { x: 400, y: 300 } }; // число: камеры ближнего и дальнего вида
  const at = (m: Man, far: boolean) => { // середина рамки человека → точка экрана
    const view = far ? views.far : views.near;
    const win = mapWindow(false);
    const r = far ? manRectFar(m, { x: 0, y: 0 }) : manRect(m, cellCenter(m.x, m.y, MAN_W, MAN_H));
    return { x: r.x + (r.w >> 1) - view.x + win.x, y: r.y + (r.h >> 1) - view.y + win.y };
  };
  for (const far of [false, true]) {
    it(`${far ? 'дальний' : 'ближний'} вид: виден (0, 1) — он; в тумане (2) — никого`, () => {
      const m = alive(V1, { x: 100, y: 210, tribe: 3 }); // число: клетка на экране камеры
      const p = prov([m], spell(STARS1));
      const s = (sight: number) => ({ province: p, view: far ? views.far : views.near, viewId: far ? VIEW_FAR : VIEW_NEAR, panel: false, people: { sight: () => sight }, mana: [] }) as HelpScreen;
      expect(manUnderPointer(s(0), at(m, far))?.index).toBe(V1);
      expect(manUnderPointer(s(1), at(m, far))?.index).toBe(V1);
      expect(manUnderPointer(s(2), at(m, far))).toBeNull();
    });
  }
});
