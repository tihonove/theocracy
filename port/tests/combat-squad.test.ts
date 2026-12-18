// Этап 8, кусок Д2: отряд и строй — stages/8-combat/out/mechanics.md §5 (адреса у правил), код port/src/combat/squad.ts.
// Против эталона (✅): записи squad/ куска В2 (stages/8-combat/out/scenarios.md «Отряд под командиром»): максимумы
// подчинённого под командиром 120/18000/50/40; марш squad/march (Follow 0xd → 0xe в ногу, ожидание IsTeamReady, сдвиг строя).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { END, exactRun, hasRng, loadBattle, rngDirs } from './lib/rng-battles.ts';
import {
  CASTES, loadGame, menOf, resolveModules, stepInPlace, PROVINCE_FRAME_US, type GameState, type Man, type World,
} from '../src/core/index.ts';
import {
  FORMATION_TEMPLATES, addInferior, arrange, findEmptyPlace, formPos, gridFor, groupOf, liveOf, layoutKey, MODE, moveCtx, placeOf,
  removeFromTeam, rotate, templatePlaces,
} from '../src/combat/index.ts';
import { REGISTRY } from '../src/registry.ts';
import { provinceTerrain } from '../src/app/terrain.ts';
import { screenFiles, screenFromState } from '../src/view/province/index.ts';
import { field, frame, put, type Field } from './lib/move.ts';
import { ctxOf } from './lib/economy.ts';
import { selapParams } from './lib/economy-oracle.ts';
import { provRes } from './lib/province-frames.ts';
import { frameOf, simToSpawn, standN, step, type Rec } from './lib/battles.ts';
import { workDir } from './lib/data.ts';

const C = (n: string) => CASTES.indexOf(n);
const cOf = (f: Field) => moveCtx(f.s, f.province, gridFor(f.s, f.province, f.world.terrain)!, { ...ctxOf(f.s, f.params), terrain: f.world.terrain, dispatch: () => {} });
const prov = (f: Field) => f.s.save.game.realm.provinces.items[f.province];

describe('сетки строя (§5.3: FindEmptyPlace 0x818fe40, шаблоны .data 0x84c9780, GetFormPosOnMap FUN_080a79b0)', () => {
  it('шаблоны из бинарника: мест 60, 120, 96, 80, 74, 110; командир — клетка «−1»', () => {
    expect(FORMATION_TEMPLATES.map(t => templatePlaces(t).max)).toEqual([60, 120, 96, 80, 74, 110]); // число: maxima — mechanics §5.3
    expect(templatePlaces(FORMATION_TEMPLATES[0]).leader).toEqual({ x: 10, y: 5 }); // число: клин — командир сзади
    expect(templatePlaces(FORMATION_TEMPLATES[1]).places.get(1)).toEqual({ x: 4, y: 5 }); // число: квадрат — место 1 перед командиром
  });
  it('FindEmptyPlace: обрезка к 0…10, кольца r = 1…10 от (x−r, y−r) вправо, вниз, влево, вверх', () => {
    const cells = new Array(121).fill(0);
    expect(findEmptyPlace(cells, { x: -3, y: 20 }, () => true)).toEqual({ x: 0, y: 10 });
    cells[5 + 5 * 11] = 7; // число: (5,5) занята
    expect(findEmptyPlace(cells, { x: 5, y: 5 }, () => true)).toEqual({ x: 4, y: 4 });
    expect(findEmptyPlace(cells, { x: 5, y: 5 }, () => false)).toEqual({ x: 5, y: 5 }); // номер без человека — свободна
  });
  it('повороты строя: 8 ориентаций (диагонали не нормированы)', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7].map(o => rotate(o, 1, 0))).toEqual([
      { x: 1, y: 0 }, { x: 1, y: 1 }, { x: -0, y: 1 }, { x: -1, y: 1 }, { x: -1, y: -0 }, { x: -1, y: -1 }, { x: 0, y: -1 }, { x: 1, y: -1 },
    ]);
  });
  it('ключ раскладки FUN_081a61e0: hp − xp + {мечник, пёс 100000; копейщик 80000; лучник 50000}, без знака', () => {
    expect(layoutKey({ caste: 26, cur: [120], xp: 0 } as unknown as Man)).toBe(100120);
    expect(layoutKey({ caste: 21, cur: [90], xp: 100 } as unknown as Man)).toBe(0xffffffff - 9); // число: −10 без знака — жрец в конец
  });
});

describe('отряд: Man_AddInferior 0x80a7470, RemoveFromTeam 0x80a7870, команды GROUP/UNGROUP (0x29/0x2a), menOrder', () => {
  it('✅ мечник-новичок под командиром (leadPct 100/150/125/135): максимумы 120 / 18000 / 50 / 40', () => {
    const f = field();
    const L = put(f, 'Comm1', 60, 60), sw = put(f, 'Swordsman', 62, 60);
    expect(L.leadPct).toEqual([100, 150, 125, 135]); // ✅ formation_probe
    const c = cOf(f);
    expect(addInferior(c, L, sw)).toBe(true);
    expect(sw.max).toEqual([120, 18000, 50, 40]); // ✅ squad/setup: 30·1,35 = 40,5 → 40
    expect(groupOf(c, L)!.members[0]).toBe(sw); // в начало списка
    expect(liveOf(sw).mv.userCmd?.cmd).toBe(0xd); // открытая провинция — стоп
    const p = placeOf(sw, 0);
    expect(L.grids!.cells[0][p.x + p.y * 11]).toBe(sw.index);
    removeFromTeam(c, sw);
    expect(sw.max).toEqual([120, 12000, 40, 30]);
    expect(L.grids!.cells[0].includes(sw.index)).toBe(false);
    expect(prov(f).men[0].singles.at(-1)).toBe(sw);
  });
  it('лимит подчинённых: MoJaguar — MOJAGUAR_INFERIORS; лидер не может быть подчинённым', () => {
    const f = field();
    const L = put(f, 'MoJaguar', 60, 60);
    const c = cOf(f);
    const js = Array.from({ length: f.params.MOJAGUAR_INFERIORS + 1 }, (_, i) => put(f, 'Jaguar', 62 + i, 64));
    c.relink!();
    expect(js.map(j => addInferior(c, L, j)).filter(Boolean).length).toBe(f.params.MOJAGUAR_INFERIORS);
    expect(addInferior(c, L, put(f, 'Comm1', 70, 70))).toBe(false);
  });
  it('GROUP: один лидер, остальные — подчинённые, раскладка сеток 1, 2, 3, 0, сбор; UNGROUP — распустить', () => {
    const f = field();
    const L = put(f, 'Comm1', 60, 60), a = put(f, 'Swordsman', 62, 60), b = put(f, 'Archer', 60, 62), s2 = put(f, 'Spearman', 64, 60);
    frame(f, [{ type: 'menGroup', tribe: 0, province: f.province, men: [L.index, a.index, b.index, s2.index], group: true }]);
    const g = prov(f).men[0].groups.find(x => x.leader === L)!;
    expect(new Set(g.members)).toEqual(new Set([a, b, s2]));
    // сетка 1 по шаблону 0 (клин): командир (10,5); места по ключу: лучник (50000+) → 1, копейщик (80000+) → 2, мечник → 3
    const t0 = templatePlaces(FORMATION_TEMPLATES[0]);
    expect(placeOf(L, 1)).toEqual(t0.leader);
    expect([placeOf(b, 1), placeOf(s2, 1), placeOf(a, 1)]).toEqual([t0.places.get(1), t0.places.get(2), t0.places.get(3)]);
    frame(f, [{ type: 'menGroup', tribe: 0, province: f.province, men: [L.index, a.index], group: true }]);
    expect(f.events.some(e => e.type === 'unhandled')).toBe(false);
    frame(f, [{ type: 'menGroup', tribe: 0, province: f.province, men: [a.index, b.index], group: true }]);
    expect(f.events.some(e => e.type === 'unhandled')).toBe(true); // лидера нет
    frame(f, [{ type: 'menGroup', tribe: 0, province: f.province, men: [L.index], group: false }]);
    expect(prov(f).men[0].groups.find(x => x.leader === L)!.members).toEqual([]);
  });
  it('собранный отряд в покое встаёт на места строя (Rest: не на месте → 0x12 → 0x10 → место строя)', () => {
    const f = field();
    const L = put(f, 'Comm1', 60, 60), a = put(f, 'Swordsman', 70, 64), b = put(f, 'Swordsman', 52, 56);
    frame(f, [{ type: 'menGroup', tribe: 0, province: f.province, men: [L.index, a.index, b.index], group: true }]);
    for (let i = 0; i < 300; i++) frame(f);
    const c = cOf(f);
    for (const m of [a, b]) expect([m.x, m.y]).toEqual(Object.values(formPos(c, m)));
  });
  it('menOrder: stop — Rest и снять с работы; holdpos — Guard (guardFlag 1) и подчинённым; promote — у Comm1 нельзя, у мечника → Comm1 (этап 76, замечание 46)', () => {
    const f = field();
    const L = put(f, 'Comm1', 60, 60), a = put(f, 'Swordsman', 62, 60);
    frame(f, [{ type: 'menGroup', tribe: 0, province: f.province, men: [L.index, a.index], group: true }]);
    frame(f, [{ type: 'menOrder', tribe: 0, province: f.province, men: [L.index, a.index], order: 'holdpos', code: 0x16 }]);
    expect([liveOf(L).rt.guardFlag, liveOf(a).rt.guardFlag]).toEqual([1, 1]);
    frame(f, [{ type: 'menOrder', tribe: 0, province: f.province, men: [L.index], order: 'stop', code: 0x14 }]);
    expect([liveOf(L).rt.mode, liveOf(a).rt.mode]).toEqual([MODE.rest, MODE.rest]);
    // promote (труба 0x23 FUN_081c5f50): Comm1 — vslot55 = '*', без изменений; мечник — PromoteMan → Comm1 с тем же номером,
    // troopCaste — прежняя каста; приказ исполнен модулем боя (не unhandled) — этап 76, сверено с эталоном (promote-46-oracle)
    frame(f, [{ type: 'menOrder', tribe: 0, province: f.province, men: [L.index, a.index], order: 'promote', code: 0x23 }]);
    expect(f.events.some(e => e.type === 'unhandled')).toBe(false);
    expect(L.caste).toBe(C('Comm1'));
    expect({ caste: a.caste, heroId: a.heroId, index: a.index }).toEqual({ caste: C('Comm1'), heroId: C('Swordsman'), index: a.index });
  });
});

// ------------------------------------------------------------------ марш против эталона
const SQUAD = join(workDir(), '8-combat/squad');
interface TRow { f: number; men: Record<string, { x: number; y: number; dir: number; mode: number; status: number; doing: number }> }
const HOME = 25; // число: провинция 25
const MODS = () => resolveModules({ economy: 'original', combat: 'original' }, REGISTRY);
async function marchSim(rep: number): Promise<{ s: GameState; world: World; trace: TRow[]; order: number; ids: number[] } | null> {
  const dir = join(SQUAD, `march/rep${rep}`);
  if (!existsSync(join(dir, 'trace.jsonl'))) return null;
  const trace = readFileSync(join(dir, 'trace.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l) as TRow);
  const meta = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8')) as { commander: number[]; swordsmen: number[] };
  const s = loadGame(new Uint8Array(readFileSync(join(SQUAD, 'start.tsg'))));
  const { res } = await provRes();
  await res.load(screenFiles(screenFromState(s, HOME).province));
  const world: World = { terrain: i => provinceTerrain(res, s.save.game.realm.provinces.items[i]) };
  const ids = [...meta.commander, ...meta.swordsmen];
  const order = trace.find(r => r.men[String(meta.commander[0])].mode === 0)!.f; // число: mode 0 — приказ исполнен
  const mods = MODS(), P = selapParams();
  stepInPlace(s, { dtUs: 0, commands: [{ type: 'enterProvince', province: HOME }] }, mods, P, world);
  while ((s.screen.kind === 'province' ? s.screen.frames : Infinity) < order - 1) stepInPlace(s, { dtUs: PROVINCE_FRAME_US }, mods, P, world);
  return { s, world, trace, order, ids };
}
function runMarch(base: NonNullable<Awaited<ReturnType<typeof marchSim>>>, phase: Map<number, number>, until: number, log = false): { mism: number; first: number; total: number; byId: Map<number, number> } {
  const s = structuredClone(base.s);
  const mods = MODS(), P = selapParams();
  const go = (cmds: never[] = []) => stepInPlace(s, { dtUs: PROVINCE_FRAME_US, commands: cmds }, mods, P, base.world);
  const fr = () => (s.screen.kind === 'province' ? s.screen.frames : Infinity);
  const men = new Map<number, Man>();
  for (const l of s.save.game.realm.provinces.items[HOME].men) for (const m of menOf(l)) men.set(m.index, m);
  const row0 = base.trace.find(r => r.f === base.order - 1)!;
  for (const id of base.ids) { // направления и фаза стояния на кадр приказа — из трассы и подбора (у эталона их задаёт ГСЧ переминания)
    const m = men.get(id)!, t = row0.men[String(id)];
    m.dir = t.dir;
    const mv = liveOf(m).mv; mv.endFrame = standN(m.caste); mv.frame = (phase.get(id) ?? 0) % mv.endFrame; m.doing = 0;
  }
  go([{ type: 'manMove', tribe: 0, province: HOME, men: [base.ids[0]], x: 128, y: 234 } as never]); // ✅ MM(128,234)
  let mism = 0, total = 0, first = Infinity;
  const byId = new Map<number, number>();
  for (;;) {
    const row = base.trace.find(r => r.f === fr());
    if (row) for (const id of base.ids) {
      const m = men.get(id)!, t = row.men[String(id)], lv = liveOf(m);
      total++;
      const p = [m.x, m.y, m.dir, lv.rt.mode, lv.rt.status, m.doing].join(','), o = [t.x, t.y, t.dir, t.mode, t.status, t.doing].join(',');
      if (p !== o) { mism++; first = Math.min(first, fr()); if (!byId.has(id)) byId.set(id, fr()); if (log && mism < 10) console.log(fr(), id, 'порт', p, 'эталон', o); }
    }
    if (fr() >= until) break;
    go();
  }
  return { mism, first, total, byId };
}

describe('марш отряда против эталона (squad/march: Follow 0xd → 0xe, IsTeamReady FUN_0809ec90, FUN_0809ee90)', () => {
  it.each([1, 2])('rep%i: каждый кадр — клетка, направление, mode/status/doing шести человек', async rep => {
    const base = await marchSim(rep);
    if (!base) return;
    const until = base.trace.at(-1)!.f;
    // фаза стояния — подбор по одному (20 значений), по первому расхождению до кадра «в ногу» (+15)
    const phase = new Map<number, number>();
    for (const id of base.ids) {
      let best = -1, bestAt = -1;
      for (let k = 0; k < 20; k++) { // число: endFrame стояния мечника
        phase.set(id, k);
        const r = runMarch(base, phase, base.order + 16);
        const at = r.byId.get(id) ?? base.order + 16; // первое расхождение этого человека
        if (at > bestAt) { bestAt = at; best = k; }
      }
      phase.set(id, best);
    }
    const r = runMarch(base, phase, until, true);
    console.log(`march rep${rep}: приказ @${base.order}, несовпавших (кадр·человек) ${r.mism}/${r.total}, первое ${r.first}`);
    expect(r.mism).toBe(0); // ✅ кадр в кадр: повороты к командиру, ожидание отряда, шаг в ногу, прибытие (+9, −6)
  }, 600_000);
});

// ------------------------------------------------------------------ бой отряда (vslot17) против эталона
describe('бой отряда против эталона (squad/fight: командир + 5 мечников против 5, cFormationLeader::vslot17)', () => {
  // rep2 этапа 8 заменён записью этапа 26 (SQ ниже): в старой записи нет кадра анимации и ГСЧ — враги, поставленные консолью,
  // у эталона получают фазу стояния, которой в трассе нет; порт расходится с ней через 8 кадров после появления врагов
  // (кадр 173: №311 status, появление @165) при любой правке правил — запись не воспроизводима (stages/26-battle-exact/out/
  // scenarios.md). rep1 той же записи совпадает до конца и остаётся.
  it.each([1])('rep%i: подчинённые дерутся в mode 4 по назначению строя, командир в охране; исход — Victory', async rep => {
    const dir = join(SQUAD, `fight/rep${rep}`);
    if (!existsSync(join(dir, 'trace.jsonl'))) return;
    const trace = readFileSync(join(dir, 'trace.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l));
    for (const r of trace) for (const t of Object.values(r.men) as { bonus?: number[] }[]) t.bonus ??= [0, 0, 0, 0]; // в трассе отряда прибавок нет
    const meta = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8'));
    const first = Math.min(...meta.foe.map((id: number) => trace.find((r: TRow) => r.men[String(id)])!.f));
    const rec = { meta: { battle: 'squad', rep, ok: true, desc: 'squad fight', own: [...meta.commander, ...meta.swordsmen], foe: meta.foe, frameOrder: first,
      frameEnd: null, survivors: { own: [], foe: [] }, deaths: {}, log: [] }, trace, start: join(SQUAD, 'start.tsg') } as unknown as Rec;
    const sim = await simToSpawn(rec);
    const modes = new Map<number, Set<number>>();
    while (frameOf(sim) < trace.at(-1).f + 600 && !sim.events.some(e => e.type === 'battleEnd')) { // число: запас кадров на конец боя
      step(sim);
      for (const id of rec.meta.own) { const m = sim.men.get(id); if (m?.combat) (modes.get(id) ?? modes.set(id, new Set()).get(id)!).add(m.combat.rt.mode); }
    }
    const end = sim.events.find(e => e.type === 'battleEnd') as { victory: boolean } | undefined;
    console.log(`squad fight rep${rep}: исход ${end?.victory ? 'Victory' : 'Defeat'}, режимы`, [...modes].map(([k, v]) => `${k}:${[...v].join('/')}`).join(' '));
    expect(end?.victory).toBe(true); // ✅ Victory ×2
    for (const id of meta.swordsmen) expect(modes.get(id)!.has(MODE.attack)).toBe(true); // ✅ подчинённые — mode 4
    expect(modes.get(meta.commander[0])!.has(MODE.attack)).toBe(false); // ✅ командир стоит (mode 7/6)
  }, 600_000);

  // Этап 26: тот же бой (start.tsg этапа 8, консоль `man swordsman 1 5`), снятый с rndshim и кадром анимации каждого человека
  // (stages/26-battle-exact/src/rng_oracle.py run SQ): порт с Load — кадр в кадр до конца (ГСЧ, люди, сервер шага 18), исход —
  // как у эталона (живы 4 своих, врагов 0 — Victory).
  it.skipIf(!hasRng(rngDirs().SQ))('SQ (замена rep2, с ГСЧ и фазами из памяти): кадр в кадр до конца, исход — как у эталона', async () => {
    const b = loadBattle(rngDirs().SQ, HOME);
    const r = await exactRun(b);
    console.log(`squad SQ: ${r.why.join('; ') || 'кадр в кадр до конца'}`);
    expect([r.enterPort, r.rng, r.men, r.srv]).toEqual([r.enterOracle, END, END, END]);
    const last = b.trace.at(-1)!;
    const alive = (t: number) => Object.values(last.men).filter(v => v.tribe === t && v.hp > 0).length;
    expect([alive(0), alive(1)]).toEqual([4, 0]); // число: эталон — Victory, 4 своих живы
  }, 600_000);
});
