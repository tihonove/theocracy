// Общее для тестов тактического ИИ (этап 17): вход игрока в провинцию ИИ по записям этапа 11 (work/11-ai/scenarios/enter-*)
// до cBattleAI::Init включительно — тем же путём, что тест этапа 11 ai-oracle-enter (ГСЧ эталона перед входом + 2,
// SpawnArmy, подготовка карты (число вызовов — notes-enter-rng.md), PlaceWorkers), затем SetupBattleAI и Init порта.
import { placeEntryMen, placeVoidMen, rngNext, type GameState, type SimContext, type World } from '../../src/core/index.ts';
import { aiDescr, placeWorkers, spawnArmy } from '../../src/ai/index.ts';
import { battleInit, battleSetup } from '../../src/ai/tactics/index.ts';
import { battleOps } from '../../src/combat/index.ts';
import { originalMagic } from '../../src/magic/index.ts';
import { formsFrom } from '../../src/app/realm-world.ts';
import { parseDsc } from '@loaders/formats/dsc.ts';
import { provinceTerrain } from '../../src/app/terrain.ts';
import { screenFiles, screenFromState } from '../../src/view/province/index.ts';
import { aiJson, vehicle } from './ai-oracle.ts';
import { aiCtx } from './ai.ts';
import { gameFile } from './data.ts';
import { provRes } from './province-frames.ts';

export const BEFORE_SPAWN = 2; // число: вызовов ГСЧ до AISpawnArmy (этап 11, Д-В2-3; не ИИ)
export const MAP_PREP: Record<number, number> = { 31: 1682, 32: 1333 }; // число: подготовка карты (notes-enter-rng.md ✅)
export const ENTER_CASES = [['enter-31-escape', 31, 'before.tsg'], ['enter-31-emulate', 31, 'before.tsg'], ['enter-32-escape', 32, 'arrived.tsg']] as const;

export const formsOf = (t: number): string[] | null => { try { const d = parseDsc(gameFile(`data/descr/forms/tribe${t}.dsc`)); return d.kind === 'forms' ? formsFrom(d.formations) : null; } catch { return null; } };

/** Контекст с картой провинции, шаблонами строя и швом боя. */
export async function tacticsCtx(s: GameState, prov: number): Promise<SimContext> {
  const { res } = await provRes();
  await res.load(screenFiles(screenFromState(s, prov).province));
  const world: World = { terrain: (i, framed = false) => provinceTerrain(res, s.save.game.realm.provinces.items[i], framed) }; // при входе враги — край без рамки
  const ctx = aiCtx(s) as SimContext & { terrain?: World['terrain'] };
  const full: SimContext = { ...ctx, terrain: world.terrain, tribeForms: formsOf };
  (full as { battleOps?: SimContext['battleOps'] }).battleOps = (st, p) => battleOps(st, p, full);
  (full as { spells?: SimContext['spells'] }).spells = originalMagic().caster?.(full); // жрецы ИИ: тип цели кнопки, «своё заклинание на человеке»
  return full;
}

/** Вход до Init включительно; `ctx.rng` — ГСЧ состояния. Возврат: состояние, ГСЧ (count) до Init и после. */
export async function enterWithInit(id: string, prov: number, f: string, shift = 0, init = true): Promise<{ s: GameState; before: number; after: number; ctx: SimContext }> {
  const s = vehicle(id, f, '-');
  s.rng.main = { ...aiJson<{ rngBefore: { count: number; x: number } }>(id, 'meta.json').rngBefore };
  for (let k = 0; k < BEFORE_SPAWN; k++) rngNext(s.rng.main);
  const ctx = await tacticsCtx(s, prov);
  const ai = s.save.game.empireAI[1]!, d = aiDescr(ctx, 1)!; // число: Axocopan
  spawnArmy(s, ai, d, prov, ctx);
  for (let k = 0; k < MAP_PREP[prov]; k++) rngNext(s.rng.main);
  placeWorkers(s, ai, d, prov, ctx);
  const battle = battleSetup(s, prov, ctx);
  const t = ctx.terrain!(prov)!;
  const player = s.save.game.playerTribe;
  placeVoidMen(s.save, prov, t, battle ? x => x < 8 && x !== player : undefined); // число: племена 0…7
  for (let k = 0; k < shift; k++) rngNext(s.rng.main);
  const before = s.rng.main.count;
  if (battle && init) battleInit(s, prov, ctx);
  if (init) placeEntryMen(s.save, prov, ctx.battleOps!(s, prov)!); // FUN_081c6500 — люди точек входа (ядро)
  return { s, before, after: s.rng.main.count, ctx };
}
