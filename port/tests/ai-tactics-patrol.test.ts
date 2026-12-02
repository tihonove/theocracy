// Этап 17, кусок Г: патруль человека (mode 8) и K34 — port/src/combat/patrol.ts против записей эталона
// stages/17-ai-tactics/src/patrol.py (срез stages/17-ai-tactics/out/records/patrol.json; старт и patrolled.tsg — work/17-ai-tactics,
// без них сценарии пропускаются). Разбор — stages/17-ai-tactics/out/notes-battleai.md §14, scenarios.md «Патруль».
//  P1 — мечник №280: приказ patrol (кнопка + правый щелчок) → ходит A ⇄ B; выход в Realm и снова вход — K34.
//  P2 — Comm1 №280 с 5 мечниками: патруль только у командира, подчинённые — Follow (userCmd 6).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  loadGame, menOf, resolveModules, stepInPlace, PROVINCE_FRAME_US, type GameEvent, type GameState, type Man, type World,
} from '../src/core/index.ts';
import { REGISTRY } from '../src/registry.ts';
import { provinceTerrain } from '../src/app/terrain.ts';
import { screenFiles, screenFromState } from '../src/view/province/index.ts';
import { gridFor, liveOf, moveCtx, MODE } from '../src/combat/index.ts';
import { patrolPlace, patrolPoint, patrolStamina } from '../src/combat/patrol.ts';
import { removeFromGrid } from '../src/combat/grid.ts';
import { repoRoot } from '../src/platform/node/gamedir.ts';
import { selapParams } from './lib/economy-oracle.ts';
import { ctxOf } from './lib/economy.ts';
import { provRes } from './lib/province-frames.ts';
import { setPhase } from './lib/battles.ts';
import { createMan } from '../src/economy/index.ts';
import { workDir } from './lib/data.ts';

const HOME = 25; // число: провинция 25 (patrol.py)
const P = selapParams();
type Row = { f: number; rng: [number, number]; men: Record<string, number[]> };
interface PRec { meta: { start: string; target: number[]; frameBeforeOrder: number; frameBeforeRealm?: number }; cols: string[]; rows: Row[]; placeRnd: [number, number, number, string[]][] }
const recPath = join(repoRoot, 'stages/17-ai-tactics/out/records/patrol.json');
const RECS: Record<string, PRec> = existsSync(recPath) ? JSON.parse(readFileSync(recPath, 'utf8')) : {};
const col = (r: PRec, name: string) => r.cols.indexOf(name);

describe('K34 (stages/4-balance/out/balance/combat.md «ходьба и ST»: при постановке на карту ST := 80 %)', () => {
  it('ST := maxSt · MIN_WALK_STAMINA_PERCENT / 100, целое (Man_PlaceOnMap 0x8095860, ветка патруля) — ✅ P1: 12000 → 9600', () => {
    expect(P.MIN_WALK_STAMINA_PERCENT).toBe(80); // число: selap
    expect(patrolStamina(12000, P.MIN_WALK_STAMINA_PERCENT)).toBe(9600); // число: ✅ P1, повторный вход
    expect(patrolStamina(14401, P.MIN_WALK_STAMINA_PERCENT)).toBe(11520); // число: отсечение (14401·80 = 1152080)
  });
});

/** Порт: старт → вход в 25 → кадры до `f` включительно. */
async function sim(save: string) {
  const s: GameState = loadGame(new Uint8Array(readFileSync(save)));
  const { res } = await provRes();
  await res.load(screenFiles(screenFromState(s, HOME).province));
  const world: World = { terrain: i => provinceTerrain(res, s.save.game.realm.provinces.items[i]) };
  const mods = resolveModules({ economy: 'original', combat: 'original' }, REGISTRY);
  const events: GameEvent[] = [...stepInPlace(s, { dtUs: 0, commands: [{ type: 'enterProvince', province: HOME }] }, mods, P, world)];
  const frame = () => (s.screen.kind === 'province' ? s.screen.frames : -1);
  const man = (i: number): Man | undefined => { for (const l of s.save.game.realm.provinces.items[HOME].men) for (const m of menOf(l)) if (m.index === i && m.doing !== 10) return m; return undefined; }; // число: 10 — призрак
  const step = (commands: GameEvent[] | never[] = []) => { events.push(...stepInPlace(s, { dtUs: PROVINCE_FRAME_US, commands: commands as never }, mods, P, world)); };
  return { s, world, events, frame, man, step };
}

/** Сценарий: приказ patrol в кадр, где у эталона человек ещё стоит (кадр приказа −1), фаза анимации — из записи; дальше —
 *  покадровое сравнение клетки, mode, status, индекса точки (до кадра `until`). */
async function replay(r: PRec, who: number[], sel: number[], until: number, foe?: number) {
  const start = join(workDir(), r.meta.start);
  const x = await sim(start);
  const iMode = col(r, 'mode'), iPat = col(r, 'patrol');
  const first = r.rows.find(row => who.some(i => row.men[String(i)]?.[iPat]) || row.men[String(who[0])]?.[iMode] === MODE.patrol)!.f;
  const pre = r.rows.find(row => row.f === first - 1)!;
  while (x.frame() < first - 1) x.step();
  // кадр анимации стояния и направление — из записи (переминание эталона крутит человека по его ГСЧ — как battles.ts этапа 8)
  for (const i of sel) { const m = x.man(i)!, t = pre.men[String(i)]; if (t) { setPhase(m, t[col(r, 'frame')]); m.dir = t[col(r, 'dir')]; } }
  const [tx, ty] = [r.rows.find(row => row.f === first)!.men[String(who[0])][col(r, 'bx')], r.rows.find(row => row.f === first)!.men[String(who[0])][col(r, 'by')]];
  x.step([{ type: 'manPatrol', tribe: 0, province: HOME, men: sel, x: tx, y: ty }] as never);
  const keys = ['x', 'y', 'mode', 'status', 'pidx'] as const;
  const diffs: string[] = [];
  let compared = 0;
  for (;;) {
    const row = r.rows.find(rr => rr.f === x.frame());
    if (row) for (const i of who) {
      const t = row.men[String(i)], m = x.man(i);
      if (!t || !m) continue;
      const port = { x: m.x, y: m.y, mode: liveOf(m).rt.mode, status: liveOf(m).rt.status, pidx: m.patrol[1] };
      const ora = Object.fromEntries(keys.map(k => [k, t[col(r, k)]]));
      compared++;
      if (keys.some(k => port[k] !== ora[k])) diffs.push(`${x.frame()} №${i}: порт ${JSON.stringify(port)} эталон ${JSON.stringify(ora)}`);
    }
    if (x.frame() >= until) break;
    x.step();
    const at = foe !== undefined ? r.rows.find(rr => rr.f === x.frame())?.men[String(foe)] : undefined;
    if (at && !x.man(foe!)) { // враг консолью эталона (кадр появления в трассе) — клетка, направление, HP/ST, фаза стояния — из записи
      const p = x.s.save.game.realm.provinces.items[HOME];
      const e = createMan(x.s, p, at[col(r, 'caste')], at[col(r, 'tribe')], 3, ctxOf(x.s, P)); // число: причина 3 — стоит
      Object.assign(e, { index: foe, x: at[col(r, 'x')], y: at[col(r, 'y')], dir: at[col(r, 'dir')] });
      e.cur[0] = at[col(r, 'hp')]; e.cur[1] = at[col(r, 'st')];
      setPhase(e, at[col(r, 'frame')]);
    }
  }
  return { x, first, compared, diffs };
}

const P1 = RECS.P1, P2 = RECS.P2;
const has = (r?: PRec) => !!r && existsSync(join(workDir(), r.meta.start));
describe.skipIf(!has(P1))('P1: мечник патрулирует A ⇄ B (кнопка patrol, правый щелчок)', () => {
  it('точки A = клетка мечника, B = щелчок; клетки, mode 8, status и индекс по кадрам = эталону (≈ 9 кругов)', async () => {
    const until = (P1!.meta.frameBeforeRealm ?? 1180) - 2; // число: до выхода в Realm
    const { x, first, compared, diffs } = await replay(P1!, [280], [280], until);
    const m = x.man(280)!;
    expect([patrolPoint(m, 0), patrolPoint(m, 1)]).toEqual([{ x: 118, y: 240 }, { x: 125, y: 234 }]); // ✅ «Start patrolling between : mm(118,240) - mm(125,234)»
    console.log(`P1: приказ в кадре ${first}, сверено ${compared} кадров, расхождений ${diffs.length}${diffs.length ? `: первое ${diffs[0]}` : ''}`);
    expect(diffs).toEqual([]);
  }, 300_000);
  it('повторный вход (Man_PlaceOnMap, ветка патруля): 2 Rnd — индекс, точка пути; клетка (118, 239), индекс 1, ST 9600 (K34)', async () => {
    const save = join(workDir(), '17-ai-tactics/patrol/P1/patrolled.tsg');
    if (!existsSync(save)) return;
    const x = await sim(save);
    const m = x.man(280)!;
    const g = gridFor(x.s, HOME, x.world.terrain)!;
    const c = moveCtx(x.s, HOME, g, { ...ctxOf(x.s, P), terrain: x.world.terrain, dispatch: () => {} });
    // ГСЧ записи: состояние перед первым вызовом Man_PlaceOnMap (обратный шаг LCG от его x)
    const A_INV = 0x11111111; // число: (−15)⁻¹ mod 2³² (0xfffffff1·0x11111111 ≡ 1)
    const prev = (v: number) => Number((BigInt.asUintN(32, BigInt(v) - 0x7fffffffn) * BigInt(A_INV)) & 0xffffffffn); // число: C = 0x7fffffff
    expect(Math.imul(prev(P1!.placeRnd[0][1]), -15) + 0x7fffffff >>> 0).toBe(P1!.placeRnd[0][1]); // число: проверка обратного шага
    c.rng.x = prev(P1!.placeRnd[0][1]); c.rng.count = P1!.placeRnd[0][0] - 1;
    // вход порта уже поставил патрульного своим ГСЧ (при входе — placeOnMapEnter, этап 42); вернуть индекс из сохранения и поставить с ГСЧ записи
    // K34 при входе: ST 9600 + отдых кадра 1 (порт с этапа 42 ставит при входе, как оригинал: 1192 — 9600, 1193 — 9647 ✅)
    expect(m.cur[1]).toBe(9600 + P.REST_STAMINA); // число: ✅ P1
    m.patrol[1] = 0; // patrolled.tsg: +0x18a = 0
    removeFromGrid(c.g, m); // у оригинала человек при постановке ещё не на карте (его клетка свободна)
    patrolPlace(c, m);
    expect({ x: m.x, y: m.y, idx: m.patrol[1], st: m.cur[1], rng: c.rng.x }).toEqual({ x: 118, y: 239, idx: 1, st: 9600, rng: P1!.placeRnd[1][1] }); // число: ✅ кадр 1192 записи
  }, 300_000);
});

describe.skipIf(!has(P2))('P2: отряд (Comm1 + 5 мечников) — патрулирует командир, подчинённые идут за ним (Follow)', () => {
  it('патруль только у Comm1 (подчинённые выделенного строевого командира пропущены), A — средняя клетка; кадры командира = эталону', async () => {
    const subs = [281, 284, 285, 286, 287];
    const until = P2!.rows.at(-1)!.f - 1;
    const { x, compared, diffs } = await replay(P2!, [280], [280, ...subs], until);
    expect([patrolPoint(x.man(280)!, 0), patrolPoint(x.man(280)!, 1)]).toEqual([{ x: 119, y: 240 }, { x: 127, y: 233 }]); // ✅ «Start patrolling between : mm(119,240) - mm(127,233)»
    expect(subs.map(i => x.man(i)!.patrol[0])).toEqual([0, 0, 0, 0, 0]);
    console.log(`P2: сверено ${compared} кадров командира, расхождений ${diffs.length}${diffs.length ? `: первое ${diffs[0]}` : ''}`);
    expect(diffs.length).toBe(0);
  }, 300_000);
});

const P3 = RECS.P3;
describe.skipIf(!has(P3))('P3: патрульный встречает врага — осмотр на ходу (vtable+0x3c) → BloodThirst в mode 8', () => {
  it('до первого удара: клетки, mode, status патрульного = эталону; встреча — status 0x12 (BloodThirst), mode остаётся 8', async () => {
    const iSt = col(P3!, 'status');
    const bt = P3!.rows.find(row => row.men['280']?.[iSt] === 0x12)!.f; // число: 0x12 — BloodThirst
    const { x, compared, diffs } = await replay(P3!, [280], [280], bt, 281);
    console.log(`P3: BloodThirst у эталона в кадре ${bt}; сверено ${compared} кадров, расхождений ${diffs.length}${diffs.length ? `: первое ${diffs[0]}` : ''}`);
    expect({ mode: liveOf(x.man(280)!).rt.mode, status: liveOf(x.man(280)!).rt.status }).toEqual({ mode: MODE.patrol, status: 0x12 }); // число: 0x12
    expect(diffs).toEqual([]);
  }, 300_000);
});
