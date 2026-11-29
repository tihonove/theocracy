// Этап 35, строка 14 — частные правила правки (stages/35-feedback-5/out/feedback-b.md), по коду оригинала 📖:
//   FUN_0813c010 / FUN_0813be60 (economy/place.ts placeTents, spiral) и начало FUN_081ca040 + FUN_081ce810 (core/placemen.ts).
// Каждый тест закрывает мутацию валидатора №1 (stages/35-feedback-5/out/validation.md): C7, C8, C10, C6, B5, B7, B8, B11, B12.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { menOf, placeVoidMen, type GameState, type ProvinceTerrain } from '../src/core/index.ts';
import { footprintCells, leaveOrder, leavePositions, placeTents, spiral, spiralSteps, tentCenter } from '../src/economy/place.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { FB35_ARMY, FB35_M1 } from '../states/built/feedback-35b.ts';
import { playWorld } from './playthrough/lib/play.ts';
import { selap } from './lib/realm.ts';

const files = diskFiles();
const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const TENT = 52; // число: тип Tent (cBld_Tent::vslot3 = 0x34)
const AI = 2; // число: племя ИИ (любое из 1…6)
const VOID = 0xffff; // число: «без места»
const PLACED = 3, FROM_BUILDING = 2; // число: +0xfc — 3 «стоит», 2 «вышел из постройки»
const P = selap();

/** Палатка в (0, 0) с 24 людьми игрока в 19 (built/fb35-m1-tent) и карта 19. */
async function tentIn19(): Promise<{ s: GameState; t: ProvinceTerrain }> {
  const s = await cat.find(e => e.id === 'built/fb35-m1-tent')!.load(src);
  const w = await playWorld(s, [FB35_M1]);
  return { s, t: w.terrain(FB35_M1)! };
}
const prov = (s: GameState) => s.save.game.realm.provinces.items[FB35_M1];
const tentsOf = (s: GameState) => prov(s).buildings.filter(b => b.type === TENT);

describe('FUN_0813c010 / FUN_0813be60: палатки при входе', () => {
  it('C10, C6: спираль — кольцо r: по 2r клеток направлениями 1, 3, 5, 7 (проверка до шага), между кольцами шаг 6; центр не проверяется', () => {
    const W = 100, c = 50 * W + 50, { ring, next } = spiralSteps(W); // число: условная карта
    const seen: number[] = [];
    spiral(c, ring, next, Number.MAX_SAFE_INTEGER, i => { seen.push(i); return seen.length >= 24 ? i : null; }); // число: кольца 1 и 2
    // r = 0 — ни одной проверки, шаг 6 (−1); r = 1 — от c − 1: −W, −W, +W+1, +W+1, +W, +W, −(W+1), −(W+1)
    expect(seen.slice(0, 8).map(i => i - c)).toEqual([-1, -1 - W, -1 - 2 * W, -W, 1, 1 + W, 1 + 2 * W, W]);
    expect(seen.slice(8, 12).map(i => i - c)).toEqual([-2, -2 - W, -2 - 2 * W, -2 - 3 * W]); // r = 2 — от c − 2, по 4 клетки на сторону
    expect(seen).not.toContain(c);
    // граница: клетка с индексом last не годится (local_1c — исключительно)
    const seen2: number[] = [];
    spiral(c, ring, next, c - 1, i => { seen2.push(i); return null; });
    expect(seen2).not.toContain(c - 1);
    expect(seen2.every(i => i >= 0 && i < c - 1)).toBe(true);
  });

  it('C7: Place палатки — перемешивание мест выхода Tent (FUN_081b0410): по одному Rnd на место выхода, на каждую палатку', async () => {
    const { s, t } = await tentIn19();
    const n = leavePositions(TENT).length;
    expect(n).toBeGreaterThan(1); // число: у одного места перемешивания нет
    const before = [...leaveOrder(s, TENT)], rng = { ...s.rng.main };
    placeTents(s, prov(s), t, { params: P, rng });
    expect(rng.count - s.rng.main.count).toBe(n);
    expect([...leaveOrder(s, TENT)].sort((a, b) => a - b)).toEqual([...before].sort((a, b) => a - b));
    // вторая палатка — ещё n
    const { s: s2, t: t2 } = await tentIn19();
    prov(s2).buildings.push({ ...structuredClone(tentsOf(s2)[0]), index: 0x1ffe, workers: [], menInside: 0 }); // число: свободный хэндл
    const rng2 = { ...s2.rng.main };
    placeTents(s2, prov(s2), t2, { params: P, rng: rng2 });
    expect(rng2.count - s2.rng.main.count).toBe(2 * n); // число: две палатки
  });

  it('C8: две палатки встают в разные места — след первой учитывается при месте второй', async () => {
    const { s, t } = await tentIn19();
    prov(s).buildings.push({ ...structuredClone(tentsOf(s)[0]), index: 0x1ffe, workers: [], menInside: 0 }); // число: свободный хэндл
    placeTents(s, prov(s), t, { params: P, rng: { ...s.rng.main } });
    const [a, b] = tentsOf(s), key = (q: { x: number; y: number }) => `${q.x},${q.y}`;
    const ca = new Set(footprintCells(TENT, a.x, a.y).map(key));
    expect(footprintCells(TENT, b.x, b.y).some(q => ca.has(key(q)))).toBe(false);
    const c = tentCenter(prov(s), t);
    expect([a.x, a.y]).not.toEqual([0, 0]);
    expect(Math.abs(a.x - c.x) + Math.abs(a.y - c.y)).toBeLessThanOrEqual(Math.abs(b.x - c.x) + Math.abs(b.y - c.y) + 4); // число: первая — не дальше второй
  });
});

describe('FUN_081ca040 (начало) + FUN_081ce810: люди палатки при входе', () => {
  async function placed(edit?: (s: GameState) => void, skip?: (tribe: number) => boolean, flat = false) {
    const { s, t } = await tentIn19();
    placeTents(s, prov(s), t, { params: P, rng: { ...s.rng.main } });
    edit?.(s);
    const terr = flat ? { ...t, flags: new Uint8Array(t.flags.length) } : t; // число: тип 0 — встать негде
    return { s, r: placeVoidMen(s.save, FB35_M1, terr, skip) };
  }
  it('B5, B7: все 24 вышли из палатки и стоят: +0xfc 3, +0x100 0, счётчик placed = 24', async () => {
    const { s, r } = await placed();
    const tent = tentsOf(s)[0], men = menOf(prov(s).men[0]).filter(m => m.voidPosReason === PLACED && m.x !== VOID);
    expect(tent.menInside).toBe(0);
    const army = menOf(prov(s).men[0]).filter(m => m.building === 0 && m.unk100 === 0 && m.x !== VOID);
    expect(army.length).toBeGreaterThanOrEqual(FB35_ARMY);
    expect(men.every(m => m.unk100 === 0)).toBe(true);
    expect(r.placed).toBe(FB35_ARMY);
  });
  it('B11: мёртвый в палатке выселяется, но на карту не встаёт', async () => {
    let dead = -1;
    const { s } = await placed(s => {
      const tent = tentsOf(s)[0];
      const m = prov(s).men[0].singles.find(x => x.building === tent.index)!;
      m.cur[0] = 0; dead = m.index;
    });
    const m = menOf(prov(s).men[0]).find(x => x.index === dead)!;
    expect([m.x, m.y, m.building, m.voidPosReason]).toEqual([VOID, VOID, 0, FROM_BUILDING]);
  });
  it('B8: племя, пропущенное расстановкой (бой: ИИ 0…7 ставит cBattleAI::Init), из палатки не выселяется', async () => {
    let tentIdx = 0;
    const move = (s: GameState) => { // палатка и люди — племени ИИ
      const p = prov(s), tent = tentsOf(s)[0]; tentIdx = tent.index;
      tent.tribe = AI;
      const mine = p.men[0].singles.filter(m => m.building === tent.index);
      p.men[0].singles = p.men[0].singles.filter(m => !mine.includes(m));
      for (const m of mine) m.tribe = AI;
      p.men[AI].singles.push(...mine);
    };
    const { s } = await placed(move, t => t === AI);
    expect(menOf(prov(s).men[AI]).filter(m => m.building === tentIdx).length).toBe(FB35_ARMY);
    expect(tentsOf(s)[0].menInside).toBe(FB35_ARMY);
    const { s: s2 } = await placed(move); // без пропуска — выселяются и встают
    expect(menOf(prov(s2).men[AI]).filter(m => m.building === tentIdx).length).toBe(0);
  });
  it('B12: встать негде — «Couldn\'t find place for man leaved building»: notFound = 24, люди без места', async () => {
    const { s, r } = await placed(undefined, undefined, true);
    // этап 36: люди с местом (командиры и одиночки без места работы) тоже встают по очереди (FUN_081cd500) — встать негде,
    // «cProvince::PlaceMan : Couldn't find place for man»: каждый из них — тоже в счётчике
    const standing = prov(s).men.flatMap(l => (l ? [...l.groups.map(g => g.leader), ...l.singles] : []))
      .filter(m => m.x !== VOID && m.building === 0 && m.cur[0] > 0 && m.doing !== 2 && m.doing !== 10 && !(m.workBuilding && prov(s).buildings.some(b => b.index === m.workBuilding))); // число: doing 2 умирает, 10 призрак
    expect(r.notFound).toBe(FB35_ARMY + standing.length);
    const tent = tentsOf(s)[0];
    expect(menOf(prov(s).men[0]).filter(m => m.unk100 === tent.index && m.x === VOID && m.voidPosReason === FROM_BUILDING).length).toBe(FB35_ARMY);
  });
});
