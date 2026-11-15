// Заклинания Звёзд Stars1…Stars6 (src/magic/spells/stars*.ts) — stages/9-magic/out/mechanics.md §7.3 (адреса у тестов),
// areas.md «Stars1/2/3/5», §5 (ГСЧ), ошибки — original-bugs.md (STARS1_ONE_STAR, STARS1_SUN5_SPRITE, STARS4_ANY,
// STARS5_FACING, STARS5_RELEASE_ALLIES, STARS6_ENDLESS, STARS6_EDGE, MOON6_SPIRAL_PARITY). Числа — selap.txt (effective):
// Star1 10 / 150, Star2 20 / 720, Star3 38 / 10 / 240, Star4 −10 / −10 / 540, Star5 20 / 360, Star6 5 теней, −1 HP раз в 13.
// Объект прогоняется стендом (tests/lib/magic.ts rig): create → insert → Spell_Finish → Process; вызов k — кадр k − 1.
import { describe, expect, it } from 'vitest';
import { NO_LEAD_PCT, recalcStats, rndScaled, rngNext, type Man } from '../src/core/index.ts';
import { liveOf, manToMapCell } from '../src/combat/index.ts';
import { PHASE, cellOf, frameCells, spriteFrames, vecLen, type ActiveSpell } from '../src/magic/index.ts';
import { Stars1 } from '../src/magic/spells/stars1.ts';
import { dirTo } from '../src/magic/spells/stars5.ts';
import { arena, frame, make, priestAt, put, rig, runSpell, selap, spellHits, STARS, type Field, type Rig } from './lib/magic.ts';
import { BLD, setCell } from './lib/move.ts';

const P = selap();
function dummy(f: Field, x: number, y: number, tribe = 1, dir = 2): Man {
  const m = put(f, 'Swordsman', x, y, tribe, dir);
  m.magicRes = [0, 0, 0, 0, 0]; m.bonus[0] = 30000;
  recalcStats(m, [100, 100, 100, 100], P, NO_LEAD_PCT);
  m.cur[0] = m.max[0];
  return m;
}
const mana = (f: Field, n = 10000) => { f.s.save.game.tribes[0].mana = [n, n, n, n, n]; };
/** Вызовы Process, на которых тело спрашивало клетки (body.at). */
const asked = (r: Rig): number[] => r.cells.map((c, k) => (c.length ? k : -1)).filter(k => k > 0);
/** Номер вызова → смена фазы: [вызов − 1, фаза, кадр]. */
function phases(f: Field, r: Rig, max: number): { calls: number; ph: [number, number, number][] } {
  const ph: [number, number, number][] = [];
  let last = -1;
  const calls = runSpell(f, r, max, (k, sp) => { if (sp.phase !== last) { ph.push([k - 1, sp.phase, sp.frame]); last = sp.phase; } });
  return { calls, ph };
}

describe('Stars1 Charge of the Stars (0x82674d0)', () => {
  it('фазы 1 → 2 (кадр 0) → 3 (кадр 1), удаление на кадре 8·animFrames = 80 (✅ c-stars1 490 → 570); STARS1_SUN5_SPRITE — рамки sun5.sp0 (10 кадров)', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, STARS, 40, 60), t = dummy(f, 44, 60);
    const r = rig(f);
    const sp = make(f, r, pr, 13, { man: t.index })!;
    expect([Stars1.sprite, sp.animFrames, sp.cost]).toEqual(['sun5', 10, P.Star1_MannaCost]);
    const { calls, ph } = phases(f, r, 200);
    expect(ph).toEqual([[0, PHASE.act, 0], [1, PHASE.act2, 1]]);
    expect(calls - 1).toBe(8 * 10);
  });
  it('ГСЧ (§5): 150 вызовов (на звезду rx, ry, задержка) — только на кадре фазы 2; скорость звезды trunc(10·v / round|v|)', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, STARS, 40, 60), t = dummy(f, 44, 60);
    const r = rig(f);
    const sp = make(f, r, pr, 13, { man: t.index })!;
    const used: number[] = [];
    let before = f.s.rng.main.count, snap = { ...f.s.rng.main };
    runSpell(f, r, 200, k => { used.push(f.s.rng.main.count - before); before = f.s.rng.main.count; if (k === 1) snap = { ...f.s.rng.main }; });
    expect(used.filter(n => n !== 0)).toEqual([150]);
    expect(used[1]).toBe(150);
    const ax = rndScaled(snap, 101, -50) + sp.targetX - sp.startX, ay = rndScaled(snap, 101, -50) + sp.targetY - sp.startY;
    const L = vecLen(ax, ay);
    expect([(sp.data.vx as number[])[0], (sp.data.vy as number[])[0]]).toEqual([Math.trunc(ax * 10 / L), Math.trunc(ay * 10 / L)]);
  });
  it('ошибка STARS1_ONE_STAR: общий счётчик +0x7c0 (150 = 3·50) — бьёт только звезда 0, кадры 2, 5, …, 80 (27 раз), рамка sun5[frame % 10] вокруг неё', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, STARS, 40, 60), t = dummy(f, 44, 60);
    const r = rig(f);
    const sp = make(f, r, pr, 13, { man: t.index })!;
    const pos: [number, number][] = [];
    runSpell(f, r, 200, () => { pos.push([(sp.data.px as number[])[0], (sp.data.py as number[])[0]]); });
    const hitCalls = Array.from({ length: 27 }, (_, i) => 3 + 3 * i);
    expect(asked(r)).toEqual(hitCalls);
    for (const k of [3, 30, 81]) {
      const [x, y] = pos[k - 1];
      const want = [...frameCells(x, y, spriteFrames('sun5')[(k - 1) % 10])].map(c => [c.x, c.y]);
      expect(r.cells[k]).toEqual(want);
    }
  });
  it('удар Star1_Wound каждому в запрошенных клетках, кроме жреца; свой — урона нет (Man_TakeSpellHit), totalDamage считает и его', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, STARS, 40, 60);
    const men = new Map<string, Man>();
    for (let x = 36; x <= 52; x++) for (let y = 48; y <= 66; y++) if (x !== 40 || y !== 60) men.set(`${x},${y}`, dummy(f, x, y, x === 41 && y === 58 ? 0 : 1));
    const own = men.get('41,58')!;
    const t = men.get('44,60')!;
    const r = rig(f);
    const sp = make(f, r, pr, 13, { man: t.index })!;
    let seen = 0, nominal = 0, ownHit = 0;
    runSpell(f, r, 200, k => {
      const got = spellHits(r.events).slice(seen).map(h => h.victim).sort((a, b) => a - b);
      seen = spellHits(r.events).length;
      const inCells = r.cells[k].map(([x, y]) => men.get(`${x},${y}`)).filter((m): m is Man => !!m);
      nominal += inCells.length; if (inCells.includes(own)) ownHit++;
      expect(got).toEqual(inCells.filter(m => m !== own).map(m => m.index).sort((a, b) => a - b));
      for (const m of men.values()) m.cur[0] = m.max[0];
    });
    expect(seen).toBeGreaterThan(0);
    expect(ownHit).toBeGreaterThan(0);
    expect(spellHits(r.events).every(h => h.damage === P.Star1_Wound && h.victim !== pr.index)).toBe(true);
    expect(sp.totalDamage).toBe(nominal * P.Star1_Wound);
  });
});

describe('Stars2 Cloud of Sparks (0x8268660)', () => {
  const EVEN = [[0, -2], [0, -1], [-1, 0], [0, 1], [0, 2], [1, 1], [1, 0], [1, -1], [1, -2], [1, -3], [0, -3], [-1, -2], [-1, -1], [-1, 1], [-1, 2], [0, 3], [1, 3], [1, 2], [2, 1], [2, -1]];
  const ODD = [[0, -2], [-1, -1], [-1, 0], [-1, 1], [0, 2], [0, 1], [1, 0], [0, -1], [1, -2], [0, -3], [-1, -3], [-1, -2], [-2, -1], [-2, 1], [-1, 2], [-1, 3], [0, 3], [1, 2], [1, 1], [1, -1]];
  it('фаза 2 пропущена: 1 → 3 (кадр 0), кадр 720 → 4, удаление на 721-м (✅ c-stars2 302 → 1022 → 1023); ГСЧ нет', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, STARS, 40, 60);
    const r = rig(f);
    make(f, r, pr, 14);
    const n0 = f.s.rng.main.count;
    const { calls, ph } = phases(f, r, 1000);
    expect(ph).toEqual([[0, PHASE.act2, 0], [P.Star2_EndTime, PHASE.end, P.Star2_EndTime]]);
    expect(calls - 1).toBe(P.Star2_EndTime + 1);
    expect(f.s.rng.main.count).toBe(n0);
  });
  it.each([[60, EVEN], [61, ODD]] as const)('кольцо 20 клеток вокруг жреца (строка %i) — по таблице mechanics.md §7.3 (путь DAT_084ce90a)', (y, cells) => {
    const f = arena(); mana(f);
    const pr = priestAt(f, STARS, 40, y);
    const r = rig(f);
    make(f, r, pr, 14);
    runSpell(f, r, 3);
    expect(r.cells[2].map(([cx, cy]) => [cx - 40, cy - y])).toEqual(cells);
  });
  it('счётчик клетки: враг в кольце — удар на каждый 6-й кадр (120 за 720), свой в кольце не бит; кольцо едет за жрецом', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, STARS, 40, 60), foe = dummy(f, 40, 58), own = dummy(f, 40, 59, 0);
    const r = rig(f);
    make(f, r, pr, 14);
    const at: number[] = [];
    let seen = 0;
    runSpell(f, r, 1000, k => { foe.cur[0] = foe.max[0]; const h = spellHits(r.events, foe.index).length; if (h > seen) { at.push(k - 1); seen = h; } });
    expect(at.slice(0, 3)).toEqual([6, 12, 18]);
    expect(at.length).toBe(P.Star2_EndTime / 6);
    expect(spellHits(r.events, own.index)).toEqual([]);
    expect(spellHits(r.events, foe.index).every(h => h.damage === P.Star2_Wound)).toBe(true);
  });
  it('свой в клетке сбрасывает её счётчик; ушедший враг оставляет счётчик клетке (следующий получит удар раньше)', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, STARS, 40, 60), foe = dummy(f, 40, 58), own = dummy(f, 50, 50, 0);
    const r = rig(f);
    const sp = make(f, r, pr, 14)!;
    const g = r.c.g, idx = (x: number, y: number) => y * g.w + x + (y >> 1);
    const move = (m: Man, x: number, y: number) => { g.occ[idx(m.x, m.y)] = 0; m.x = x; m.y = y; g.occ[idx(x, y)] = m.index; };
    const cnt: number[] = [];
    runSpell(f, r, 10, k => {
      if (k === 4) move(foe, 30, 30); // после кадра 3 враг ушёл — счётчик клетки 0 остаётся 3
      if (k === 6) move(own, 40, 58); // после кадра 5 свой встал в клетку — сброс
      if (k === 7) { move(own, 50, 50); move(foe, 40, 58); } // враг вернулся
      cnt.push((sp.data.cnt as number[])[0]);
    });
    expect(cnt).toEqual([0, 1, 2, 3, 3, 3, 0, 1, 2, 3]);
  });
});

describe('Stars3 Night Vortex (0x82694b0)', () => {
  it('фаза 2 кадры 1…240, на 240-м отмена — удаление на следующем Process (✅ e-stars3 636 → 877); удары раз в 10 кадров (1, 11, …, 231 — 24)', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, STARS, 40, 60);
    const r = rig(f);
    make(f, r, pr, 15, { x: 60, y: 90 });
    const { calls, ph } = phases(f, r, 1000);
    expect(ph).toEqual([[0, PHASE.act, 0]]);
    expect(calls - 1).toBe(P.Star3_EndTime + 1);
    expect(asked(r)).toEqual(Array.from({ length: 24 }, (_, i) => 2 + 10 * i));
  });
  it('ГСЧ (§5): на кадрах 1, 21, …, 221 по 2…4 вызова (ось X, затем Y), на прочих — нет', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, STARS, 40, 60);
    const r = rig(f);
    make(f, r, pr, 15, { x: 60, y: 90 });
    const used = new Map<number, number>();
    let before = f.s.rng.main.count;
    runSpell(f, r, 1000, k => { const d = f.s.rng.main.count - before; before = f.s.rng.main.count; if (d) used.set(k - 1, d); });
    expect([...used.keys()]).toEqual(Array.from({ length: 12 }, (_, i) => 1 + 20 * i));
    expect([...used.values()].every(n => n >= 2 && n <= 4)).toBe(true);
  });
  it('удар Star3_Wound по рамке stars3b[frame % 30] вокруг вихря, кроме жреца; вихрь идёт по 1 px за кадр по осям', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, STARS, 59, 89);
    const t = dummy(f, 60, 90);
    const r = rig(f);
    const sp = make(f, r, pr, 15, { x: 60, y: 90 })!;
    const pos: [number, number][] = [];
    runSpell(f, r, 1000, () => pos.push([sp.posX, sp.posY]));
    const want = [...frameCells(pos[1][0], pos[1][1], spriteFrames('stars3b')[1])].map(c => [c.x, c.y]);
    expect(r.cells[2]).toEqual(want);
    for (let k = 2; k < 240; k++) expect(Math.abs(pos[k][0] - pos[k - 1][0]) <= 1 && Math.abs(pos[k][1] - pos[k - 1][1]) <= 1).toBe(true);
    expect(spellHits(r.events, t.index)[0].damage).toBe(P.Star3_Wound);
    expect(spellHits(r.events, pr.index)).toEqual([]);
  });
  it('шаг вихря: в клетку карты с постройкой (0x40) не входит, из неё выходит; за край карты не уходит', () => {
    const run = (inside: boolean, x: number, y: number) => {
      const f = arena(); mana(f);
      const home = manToMapCell(x, y);
      for (let Y = 0; Y < 60; Y++) for (let X = 0; X < 60; X++) {
        const isHome = X === home.x && Y === home.y;
        setCell(f, X, Y, isHome === inside ? 2 : BLD); // число: 2 — трава
      }
      const pr = priestAt(f, STARS, 20, 20);
      const r = rig(f);
      const sp = make(f, r, pr, 15, { x, y })!;
      const cells = new Set<string>();
      runSpell(f, r, 1000, () => { const c = cellOf(sp.posX, sp.posY), m = manToMapCell(c.x, c.y); cells.add(`${m.x},${m.y}`); });
      return { cells, home };
    };
    const a = run(true, 90, 90); // трава среди построек — только своя клетка карты
    expect([...a.cells]).toEqual([`${a.home.x},${a.home.y}`]);
    const b = run(false, 90, 90); // постройка среди травы — выходит
    expect(b.cells.size).toBeGreaterThan(1);
    const c = run(true, 8, 2); // угол: вне карты не уходит (cellOf → Y < 0 — нет клетки)
    expect([...c.cells].every(s => s.split(',').every(v => Number(v) >= 0))).toBe(true);
  });
});

describe('Stars4 Dark Flower (0x826a3c0; Apply 0x826a830, Remove 0x826a570)', () => {
  function squad(f: Field, tribe = 1) {
    const L = put(f, 'Comm1', 40, 40, tribe), a = put(f, 'Swordsman', 41, 40, tribe), b = put(f, 'Swordsman', 42, 40, tribe);
    const l = f.s.save.game.realm.provinces.items[f.province].men[tribe];
    l.singles = l.singles.filter(m => m !== a && m !== b);
    l.groups.find(g => g.leader === L)!.members.push(a, b);
    return { L, a, b };
  }
  it('цель — подчинённый: на командира и отряд DEF −10, ATT −10 на 540 кадров (1 + 540 + 1 вызов), деструктор снимает', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, STARS, 38, 40, { high: true }), { L, a, b } = squad(f);
    const r = rig(f);
    const sp = make(f, r, pr, 16, { man: a.index })!;
    expect(sp.target).toBe(L.index);
    let mid: number[][] = [];
    expect(runSpell(f, r, 1000, k => { if (k === 2) mid = [L, a, b].map(m => [m.bonus[2], m.bonus[3]]); })).toBe(1 + P.Star4_EndTime + 1);
    expect(mid).toEqual([L, a, b].map(() => [P.Star4_ModifyAtt, P.Star4_ModifyDef]));
    expect([L, a, b].map(m => [m.bonus[2], m.bonus[3]])).toEqual([[0, 0], [0, 0], [0, 0]]);
  });
  it('ошибка STARS4_ANY: свой отряд и сопротивление 100 — штраф всё равно', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, STARS, 38, 40, { high: true }), { L } = squad(f, 0);
    L.magicRes = [100, 100, 100, 100, 100];
    const r = rig(f);
    make(f, r, pr, 16, { man: L.index });
    let mid: number[] = [];
    runSpell(f, r, 10, k => { if (k === 2) mid = [L.bonus[2], L.bonus[3]]; });
    expect(mid).toEqual([P.Star4_ModifyAtt, P.Star4_ModifyDef]);
  });
  it('командир-цель стал призраком — досрочный конец (и в фазе 0), штраф снят с живых', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, STARS, 38, 40, { high: true }), { L, a } = squad(f);
    const r = rig(f);
    make(f, r, pr, 16, { man: L.index });
    const n = runSpell(f, r, 1000, k => { if (k === 50) L.doing = 10; });
    expect(n).toBe(51);
    expect([a.bonus[2], a.bonus[3]]).toEqual([0, 0]);
  });
});

describe('Stars5 Eyes of the Snake (0x826b9c0; ParalyzeVictim 0x826b250, Release 0x826b430)', () => {
  const C = { x: 60, y: 90 };
  function field() {
    const f = arena(); mana(f);
    const pr = priestAt(f, STARS, 50, 90, { high: true });
    return { f, pr };
  }
  const facing = (x: number, y: number) => dirTo(x, y, C.x, C.y);
  const seen = (m: Man) => { m.unk1a0 |= 0x40000; return m; }; // число: бит 18 «виден» tribeMask (осмотр 0x50000)
  it('фаза 3 кадры 1…360, осмотр на кадрах 11, 22, …, 352 (32), кадр 361 — Release и удаление (✅ e-stars5 604 → 964 → 965)', () => {
    const { f, pr } = field();
    const r = rig(f);
    const looks: number[] = [];
    const base = r.body.lookAll;
    r.body.lookAll = (...a) => { looks.push(r.calls); return base(...a); };
    make(f, r, pr, 17, C);
    const { calls, ph } = phases(f, r, 1000);
    expect(ph).toEqual([[0, PHASE.act2, 0], [P.Star5_EndTime, PHASE.end, P.Star5_EndTime]]);
    expect(calls - 1).toBe(P.Star5_EndTime + 1);
    expect(looks).toEqual([...Array.from({ length: 32 }, (_, i) => 11 * (i + 1)), P.Star5_EndTime + 1]);
  });
  it('ошибка STARS5_FACING: оглушает (15 кадров) только смотрящего на центр, если trunc(101·Rnd) > сопротивления; бросок — только ему; клетку центра осмотр не обходит (спираль FUN_08149690 — d ≥ 1)', () => {
    let stunned = 0;
    for (let extra = 0; extra < 4; extra++) {
      const { f, pr } = field();
      const look = seen(dummy(f, 63, 92, 1, facing(63, 92))), away = seen(dummy(f, 57, 88, 1, (facing(57, 88) + 4) & 7));
      const centre = seen(dummy(f, C.x, C.y, 1, 4)); // в центре dirTo = 4, но d = 0 нет в спирали — не осматривается
      look.magicRes[STARS] = 30;
      const r = rig(f);
      make(f, r, pr, 17, C);
      for (let i = 0; i < extra; i++) rngNext(f.s.rng.main);
      let used = 0, before = f.s.rng.main.count, roll = -1;
      const st: number[][] = [];
      runSpell(f, r, 12, k => {
        if (k === 11) roll = rndScaled({ ...f.s.rng.main }, 101);
        if (k === 12) used = f.s.rng.main.count - before;
        before = f.s.rng.main.count;
        st.push([look, away, centre].map(m => liveOf(m).rt.stunTimer));
      });
      expect(used).toBe(1);
      expect(st[10]).toEqual([0, 0, 0]);
      expect(st[11]).toEqual([roll > 30 ? 15 : 0, 0, 0]);
      if (roll > 30) stunned++;
    }
    expect(stunned).toBeGreaterThan(0);
  });
  it('свои, союзники (отношение 5) и племя 9 — без броска; сопротивление 100 — не оглушается никогда', () => {
    const { f, pr } = field();
    f.s.save.game.tribes[0].relation[2] = 5;
    const own = seen(dummy(f, 63, 92, 0, facing(63, 92))), ally = seen(dummy(f, 57, 92, 2, facing(57, 92))), nine = seen(dummy(f, 63, 88, 9, facing(63, 88)));
    const res = seen(dummy(f, 57, 88, 1, facing(57, 88))); res.magicRes = [100, 100, 100, 100, 100];
    const r = rig(f);
    make(f, r, pr, 17, C);
    const n0 = f.s.rng.main.count;
    runSpell(f, r, 1000);
    expect(f.s.rng.main.count - n0).toBe(32); // только «res» — 32 осмотра
    expect([own, ally, nine, res].map(m => liveOf(m).rt.stunTimer)).toEqual([0, 0, 0, 0]);
  });
  it('ошибка STARS5_RELEASE_ALLIES: Release снимает оглушение со всех не своих, смотрящих на центр (и союзников); отвернувшихся не трогает', () => {
    const { f, pr } = field();
    f.s.save.game.tribes[0].relation[2] = 5;
    const ally = seen(dummy(f, 57, 92, 2, facing(57, 92))), own = seen(dummy(f, 63, 92, 0, facing(63, 92)));
    const away = seen(dummy(f, 57, 88, 1, (facing(57, 88) + 4) & 7));
    const r = rig(f);
    make(f, r, pr, 17, C);
    runSpell(f, r, 1000, k => { if (k === P.Star5_EndTime) for (const m of [ally, own, away]) liveOf(m).rt.stunTimer = 15; });
    expect([ally, own, away].map(m => liveOf(m).rt.stunTimer)).toEqual([0, 15, 15]);
  });
});

describe('Stars6 Black Death (0x826c330, деструктор 0x826c590; тень cMan_Shadow)', () => {
  it('5 теней спиралью (✅ e-stars6: 5 теней в кадр после списания): (1,−2) (2,0) (1,2) (0,4) (−1,2), каста 3, племя жреца, doing 9; 2 Rnd на тень', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, STARS, 40, 60, { high: true });
    const r = rig(f);
    const sp = make(f, r, pr, 18)!;
    let used = 0, before = 0;
    const { ph } = phases(f, r, 3);
    void before;
    const men = (sp.data.men as number[]).map(i => r.body.man(i)!);
    expect(ph).toEqual([[0, PHASE.act2, 0], [1, PHASE.end, 1]]);
    expect(men.map(m => [m.x - 40, m.y - 60, m.caste, m.tribe, m.doing])).toEqual(
      [[1, -2], [2, 0], [1, 2], [0, 4], [-1, 2]].map(([x, y]) => [x, y, 3, 0, 9]));
    const f2 = arena(); mana(f2);
    const pr2 = priestAt(f2, STARS, 40, 60, { high: true });
    const r2 = rig(f2);
    make(f2, r2, pr2, 18);
    runSpell(f2, r2, 1);
    before = f2.s.rng.main.count;
    r2.c.spells!.process(f2.s, f2.province, r2.sp!.id, r2.body);
    used = f2.s.rng.main.count - before;
    expect(used).toBe(2 * P.Star6_Beasts);
  });
  it('ошибка STARS6_ENDLESS: объект не кончается; жрец стал призраком — отмена, деструктор убивает живых теней', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, STARS, 40, 60, { high: true });
    const r = rig(f);
    const sp = make(f, r, pr, 18)!;
    expect(runSpell(f, r, 3000)).toBe(-1);
    const men = (sp.data.men as number[]).map(i => r.body.man(i)!);
    expect(men.every(m => m.cur[0] > 0)).toBe(true);
    pr.doing = 10;
    expect(r.c.spells!.process(f.s, f.province, sp.id, r.body)).toBe(true);
    expect(men.every(m => m.cur[0] === 0)).toBe(true);
  });
  it('занятая к кадру 1 клетка — тени нет; непроходимая клетка — CreateMan отказ; STARS6_EDGE: за краем сетки — «свободно», тени нет', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, STARS, 40, 60, { high: true });
    setCell(f, manToMapCell(41, 58).x, manToMapCell(41, 58).y, 0); // число: 0 — непроходимо
    const r = rig(f);
    const sp = make(f, r, pr, 18)!;
    runSpell(f, r, 1, () => {});
    const blocker = put(f, 'Swordsman', 41, 62, 1); // (1,2) — занята после поиска клеток
    r.c.g.occ[62 * r.c.g.w + 41 + 31] = blocker.index; r.c.g.byIndex.set(blocker.index, blocker);
    runSpell(f, r, 1);
    const men = sp.data.men as number[];
    expect(men.map(i => (i ? 1 : 0))).toEqual(men.map((_, i) => (i === 0 || i === 2 ? 0 : 1)));
    const f2 = arena(undefined, 20, 20); mana(f2);
    const pr2 = priestAt(f2, STARS, 59, 40, { high: true }); // правый край сетки (w = 60)
    const r2 = rig(f2);
    const sp2 = make(f2, r2, pr2, 18)!;
    runSpell(f2, r2, 2);
    const cx = sp2.data.cx as number[];
    expect(cx.some(x => x >= 60)).toBe(true);
    expect((sp2.data.men as number[]).filter((_, i) => cx[i] >= 60)).toEqual(cx.filter(x => x >= 60).map(() => 0));
  });
  it('тень в бою (cMan_Shadow::vslot53 0x8240f00): −Star6_Heal раз в Star6_HealFrame с первого кадра; 40 HP — гибель на 508-м кадре', () => {
    const f = arena(); mana(f);
    const pr = priestAt(f, STARS, 40, 60, { high: true });
    frame(f);
    frame(f, [{ type: 'cast', tribe: 0, province: f.province, spell: 18, caster: pr.index }]);
    let k = 0, sh: Man | null = null;
    while (!sh && k < 300) {
      frame(f); k++;
      const sp = f.s.save.game.realm.provinces.items[f.province].magic?.spells.find(x => x.no === 18) as ActiveSpell | undefined;
      const id = (sp?.data.men as number[] | undefined)?.find(i => i);
      if (id) sh = f.s.save.game.realm.provinces.items[f.province].men[0].singles.find(m => m.index === id) ?? null;
    }
    expect(sh).not.toBeNull();
    const hp0 = sh!.max[0];
    const hp: number[] = [];
    for (let i = 0; i < 520; i++) { frame(f); hp.push(sh!.cur[0]); }
    expect(hp0).toBe(40);
    expect(hp.slice(0, 15)).toEqual([39, ...Array(12).fill(39), 38, 38]);
    const dead = hp.findIndex(x => x <= 0);
    expect(dead + 1).toBe(1 + 39 * P.Star6_HealFrame);
  });
});
