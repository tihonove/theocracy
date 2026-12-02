// Этап 50, реализатор М (stages/50-province-enter-2/out/mutations.md): ветки входа в провинцию этапа 39 (core/placemen.ts
// FUN_081ca040, combat/tactics-ops.ts BattleOps.menReach), которые сплошной проход мутациями нашёл непокрытыми.
import { describe, expect, it } from 'vitest';
import { menOf, paramsFromSelap, placeVoidMen, resolveModules, rngInit, SELAP_PATH, stepInPlace, type EconomyModule, type GameState, type Man, type ProvinceTerrain, type SimContext } from '../src/core/index.ts';
import { battleOps, originalCombat, step } from '../src/combat/index.ts';
import { originalEconomy } from '../src/economy/index.ts';
import { field } from './lib/move.ts';
import { loadSave } from './lib/province-frames.ts';
import { gameFile } from './lib/data.ts';

const HOME = 25; // число: Halls of Freedom
const params = paramsFromSelap(gameFile(SELAP_PATH));
const allMen = (s: GameState): Man[] => s.save.game.realm.provinces.items[HOME].men.flatMap(l => (l ? menOf(l) : []));
async function terrain(s: GameState): Promise<ProvinceTerrain> {
  const { provRes } = await import('./lib/province-frames.ts');
  const { provinceTerrain } = await import('../src/app/terrain.ts');
  const { screenFiles, screenFromState } = await import('../src/view/province/index.ts');
  const { res } = await provRes();
  await res.load(screenFiles(screenFromState(s, HOME).province));
  return provinceTerrain(res, s.save.game.realm.provinces.items[HOME]);
}

describe('этап 50 (М): BattleOps.menReach — FUN_0814fd20 от `from` к `to` (окно 96×96 вокруг `from`)', () => {
  it('коридор уходит за окно вокруг `to`, но в окне вокруг `from`: from → to — есть путь, to → from — нет (и наоборот)', () => {
    const f = field(120, 160); // число: клеток карты
    const ops = battleOps(f.s, f.province, { params, rng: rngInit(), terrain: f.world.terrain, emit: () => {} } as unknown as SimContext)!;
    // коридор: 40 шагов направлением 6, 8 — направлением 4, 37 — направлением 2 (найден перебором: окно отсекает его с одной стороны)
    const a = { x: 180, y: 240 }, cells = new Set<string>([`${a.x},${a.y}`]); // число: клетка людей
    let c = a;
    for (const [d, n] of [[6, 40], [4, 8], [2, 37]] as const) for (let i = 0; i < n; i++) { c = step(c.x, c.y, d); cells.add(`${c.x},${c.y}`); } // число: направления и шаги
    const b = c, free = (x: number, y: number) => cells.has(`${x},${y}`);
    expect([ops.menReach!(a, b, free), ops.menReach!(b, a, free)]).toEqual([false, true]);
  });
});

describe('этап 50 (М): FUN_081ca040 без шва экономики (EconomyModule.takeWorker нет) — как до этапа 39', () => {
  it('работник с постройкой работы в другой провинции с работы не снимается (fireAway — только при проходах работников)', async () => {
    const s = loadSave('5-core/saves/s3-built/X.tsg'), t = await terrain(s), p = s.save.game.realm.provinces.items[HOME];
    const away = s.save.game.realm.provinces.items.find((q, i) => i !== HOME && q.buildings.length)!.buildings[0];
    const w = p.men[0].singles.find(m => m.workBuilding === 629)!; // число: раб лесопилки
    w.workBuilding = away.index;
    const before = away.assignedMen[w.caste];
    placeVoidMen(s.save, HOME, t);
    expect([w.workBuilding, away.assignedMen[w.caste]]).toEqual([away.index, before]);
    expect(allMen(s).length).toBeGreaterThan(0);
  });
});

describe('этап 50 (М): FUN_081ca040 — кого ставить в проходах по кастам (s3-built, проход 2: командиры 768, 1612, 756, затем одиночки)', () => {
  const VOID = 0xffff; // число: места нет
  const man = (s: GameState, i: number) => allMen(s).find(m => m.index === i)!;
  /** Одиночку `i` — в подчинённые командира 768 (оба — проход 2). */
  function member(s: GameState, i: number): Man {
    const l = s.save.game.realm.provinces.items[HOME].men[0], m = l.singles.find(x => x.index === i)!;
    l.singles.splice(l.singles.indexOf(m), 1);
    l.groups.find(g => g.leader.index === 768)!.members.push(m); // число: командир
    return m;
  }
  it('без экономики: командир-работник, сидящий в постройке работы, в проходе не ставится (место не меняется, хоть клетка и занята)', async () => {
    const s = loadSave('5-core/saves/s3-built/X.tsg'), t = await terrain(s), p = s.save.game.realm.provinces.items[HOME];
    const lead = man(s, 768), slave = man(s, 794); // число: командир (каста 34, проход 2), раб (проход 0 — встаёт раньше)
    const b = p.buildings.find(x => x.index === 629)!; // число: лесопилка
    lead.building = 629; lead.workBuilding = 629; b.workers.push(768); // число: работает и сидит в ней
    lead.x = slave.x; lead.y = slave.y; // его место (сохранено при входе) — клетка раба
    const at = [slave.x, slave.y];
    placeVoidMen(s.save, HOME, t);
    expect([lead.building, lead.x, lead.y]).toEqual([629, at[0], at[1]]); // число: внутри, место — как было
  });
  it('без экономики: подчинённый «из постройки» встаёт на матрицу — следующий из той же постройки встаёт в другую клетку', async () => {
    const s = loadSave('5-core/saves/s3-built/X.tsg'), t = await terrain(s);
    const a = member(s, 778), b = man(s, 779); // число: подчинённый 768 и одиночка, оба — проход 2
    a.building = 629; b.building = 629; // число: лесопилка — выселит FUN_081ca040 (+0xfc = 2, +0x100 = 629)
    placeVoidMen(s.save, HOME, t);
    expect(a.x === VOID || b.x === VOID).toBe(false);
    expect(`${a.x},${a.y}`).not.toBe(`${b.x},${b.y}`);
  });
  it('пропущенное племя (бой: ставит cBattleAI::Init) — PlaceInferior его подчинённых не ставит (0x81ca040: проверка DAT_084c75b4 и в проходе 3)', async () => {
    const s = loadSave('5-core/saves/s3-built/X.tsg'), t = await terrain(s);
    const a = member(s, 778); // число: подчинённый 768
    a.x = VOID; a.y = VOID; a.voidPosReason = 3; // число: места нет, «стоит»
    placeVoidMen(s.save, HOME, t, tr => tr === 0, { takeWorker: () => true, menReach: () => true }); // число: племя 0 пропущено
    expect([a.x, a.y]).toEqual([VOID, VOID]);
  });
  it('мёртвый командир (hp 0) — его подчинённых PlaceInferior не ставит (0x81ca040: hp > 0, doing ∉ {2, 10} у командира)', async () => {
    for (const kill of [(m: Man) => { m.cur[0] = 0; }, (m: Man) => { m.doing = 2; }, (m: Man) => { m.doing = 10; }]) { // число: doing
      const s = loadSave('5-core/saves/s3-built/X.tsg'), t = await terrain(s);
      const a = member(s, 778); // число: подчинённый 768
      a.x = VOID; a.y = VOID; a.voidPosReason = 3; // число: места нет, «стоит»
      kill(man(s, 768)); // число: командир
      placeVoidMen(s.save, HOME, t, undefined, { takeWorker: () => true, menReach: () => true });
      expect([a.x, a.y]).toEqual([VOID, VOID]);
    }
  });
});

describe('этап 50 (М): FUN_081ca040 → EconomyModule.takeWorker получает матрицу расстановки (EnterCells)', () => {
  it('inMen — ромб W·3 × H·3; free — нет человека на матрице (уже поставленные) и клетка годна', async () => {
    const s = loadSave('5-core/saves/s3-built/X.tsg'), t = await terrain(s);
    const got: { inMen: boolean[]; freeTaken: boolean; freeEmpty: boolean }[] = [];
    placeVoidMen(s.save, HOME, t, undefined, {
      menReach: () => true,
      takeWorker: (_b, _m, cells) => {
        // поставленные до проходов работников (командиры и одиночки) — заняты
        const p = allMen(s).find(x => x.building === 0 && x.x !== 0xffff && x.cur[0] > 0 && !x.workBuilding)!; // число: места нет
        let empty: { x: number; y: number } | null = null;
        for (let y = 200; y < 260 && !empty; y++) for (let x = 100; x < 140 && !empty; x++) { // число: клетки людей у лесопилки
          if (!allMen(s).some(m => m.x === x && m.y === y) && cells.free(x, y)) empty = { x, y };
        }
        got.push({ inMen: [cells.inMen(0, 0), cells.inMen(t.w * 3 - 1, t.h * 3 - 1), cells.inMen(t.w * 3, 0), cells.inMen(0, t.h * 3)], // число: края ромба
          freeTaken: cells.free(p.x, p.y), freeEmpty: !!empty });
        return true;
      },
    });
    expect(got.length).toBeGreaterThan(0);
    for (const g of got) expect(g).toEqual({ inMen: [true, true, false, false], freeTaken: false, freeEmpty: true });
  });
});

describe('этап 50 (М): FUN_081ca040, проходы работников — отказ takeWorker и места у постройки нет', () => {
  it('+0xfc = 2, +0x100 = постройка, место (−1, −1) — FUN_081ce810 места не нашёл, так и остаётся (не прежнее место)', async () => {
    const s = loadSave('5-core/saves/s3-built/X.tsg'), t0 = await terrain(s);
    const t: ProvinceTerrain = { ...t0, flags: new Uint8Array(t0.flags.length) }; // число: вся карта — тип 0 (встать нельзя)
    const w = allMen(s).find(m => m.workBuilding === 629 && m.caste === 25 && m.building === 0 && m.x !== 0xffff)!; // число: раб лесопилки — снаружи, с местом
    w.voidPosReason = 3; w.unk100 = 0; // число: «стоит»
    placeVoidMen(s.save, HOME, t, undefined, { takeWorker: () => false, menReach: () => true });
    expect([w.x, w.y, w.voidPosReason, w.unk100]).toEqual([0xffff, 0xffff, 2, 629]); // число: места нет, «из постройки», лесопилка
  });
});

describe('этап 50 (М): FUN_081ca040, в конце — prov.vslot35 у всех племён (без проверки DAT_084c75b4)', () => {
  it('пропущенное племя (бой): командир-работник вне постройки всё равно входит в постройку работы', async () => {
    const s = loadSave('5-core/saves/s3-built/X.tsg'), t = await terrain(s);
    const lead = allMen(s).find(m => m.index === 768)!; // число: командир
    lead.workBuilding = 629; lead.building = 0; // число: лесопилка
    placeVoidMen(s.save, HOME, t, tr => tr === 0, { takeWorker: () => true, addMan: () => true, menReach: () => true }); // число: племя 0 пропущено
    expect(lead.building).toBe(629); // число: лесопилка
  });
});

describe('этап 50 (М): PlaceInferior → menReach получает матрицу расстановки', () => {
  it('free: клетка командира (он уже на матрице) — занята; пустая годная клетка — свободна', async () => {
    const s = loadSave('5-core/saves/s3-built/X.tsg'), t = await terrain(s);
    const l = s.save.game.realm.provinces.items[HOME].men[0], m = l.singles.find(x => x.index === 778)!; // число: одиночка (каста 26)
    l.singles.splice(l.singles.indexOf(m), 1);
    const g = l.groups.find(x => x.leader.index === 768)!; g.members.push(m); // число: командир
    const seen: boolean[][] = [];
    placeVoidMen(s.save, HOME, t, undefined, {
      takeWorker: () => true,
      menReach: (from, _to, free) => {
        let empty = false;
        for (let d = 1; d < 12 && !empty; d++) if (free(from.x + d, from.y) && !allMen(s).some(x => x.x === from.x + d && x.y === from.y)) empty = true; // число: клетки правее командира
        seen.push([free(from.x, from.y), empty]);
        return true;
      },
    });
    expect([from768(s), seen]).toEqual([true, [[false, true]]]);
  });
});
const from768 = (s: GameState) => allMen(s).some(m => m.index === 768 && m.x !== 0xffff); // число: командир поставлен

describe('этап 50 (М): связка ядра (step.ts) — швы входа получают провинцию входа', () => {
  it('takeWorker и addMan (prov.vslot35 в конце FUN_081ca040) — провинция 25, не другая', async () => {
    const s = loadSave('5-core/saves/s3-built/X.tsg'), t = await terrain(s), p = s.save.game.realm.provinces.items[HOME];
    p.men[0].groups[0].leader.workBuilding = 629; // число: лесопилка — командир-работник войдёт (AddMan)
    const seen: string[] = [];
    const eco = (): EconomyModule => {
      const e = originalEconomy();
      return { ...e, takeWorker: (st, pr, b, m, cells, ctx) => { seen.push(`t${pr}`); return e.takeWorker!(st, pr, b, m, cells, ctx); },
        addMan: (st, pr, b, m, ctx) => { seen.push(`a${pr}`); return e.addMan!(st, pr, b, m, ctx); } };
    };
    const mods = resolveModules({ combat: 'original', economy: 'x' }, { combat: { original: originalCombat }, economy: { x: eco } });
    stepInPlace(s, { dtUs: 0, commands: [{ type: 'enterProvince', province: HOME }] }, mods, params, { terrain: () => t });
    expect(seen.some(x => x.startsWith('a'))).toBe(true);
    expect(seen.some(x => x.startsWith('t'))).toBe(true);
    expect(new Set(seen.map(x => x.slice(1)))).toEqual(new Set([String(HOME)]));
  }, 120_000);
});
