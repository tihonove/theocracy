// Старт своего ИИ — разовая материализация армии-числа оригинала в настоящих людей (stages/43-ai2-design/out/design.md §2.3).
// Формул здесь нет: всё делают функции оригинального ИИ через делегата (шов AiModule), тем же путём, что у оригинала при
// входе игрока в провинцию ИИ (AISpawnArmy + AIPlaceWorkers):
//   1. шаг 0 автомата (aiEmpireStep при state = 0: MenToArmy своих провинций до первой запертой, InitProvinces —
//      army = cap·80/100); если автомат уже не на шаге 0 (сохранение партии оригинала) — шаг 0 не делается, люди
//      создаются из армий, какие есть ❓ (out/assumptions.md этапа 44);
//   2. по каждой своей провинции, не запертой миссией: aiSpawnArmy, затем aiPlaceWorkers;
//   3. память автомата: state = 0, все army = armyRemainder = 0 — оригинал, открыв такое сохранение, примет племя «как
//      в начале партии» (§2.6). Герои, оставшиеся в запасе (empireAI.men), остаются там ❓ (D-2 этапа 43).
// Признак «материализовано» выводится из мира (§2.6, хвоста порта ещё нет): память автомата на шаге 0 и все армии 0. До
// материализации у init.dat в армиях мусор 0xAAAAAAAA, у сохранения партии оригинала — его армии; после — нули.

import { isAlive, menOf, type AiModule, type Command, type GameState, type SimContext } from '../core/index.ts';

declare module '../core/command.ts' {
  interface CommandMap {
    /** Своему ИИ: разовая материализация армии-числа племени `tribe` в людей (design.md §2.3). Отдаёт составная
     *  реализация ai=own в первые сутки (не правила ai2), исполняет она же. */
    ai2Materialize: { tribe: number };
  }
  interface EventMap {
    /** Материализация племени: сколько людей появилось в провинциях (SpawnArmy + PlaceWorkers) и по каким. */
    ai2Materialized: { tribe: number; men: number; provinces: number[]; step0: boolean };
  }
}

/** Провинция заперта миссией (AIProvince_IsMissionLocked, F G6) — предикат приходит из сборки (src/registry.ts). */
export type Locked = (s: Readonly<GameState>, province: number) => boolean;
export const neverLocked: Locked = () => false;

/** Шаг 0 автомата оригинала (EmpireAI_Process, case 0). */
const STATE_INIT = 0;

/** Армия-число племени уже превращена в людей (или памяти автомата нет — превращать нечего). */
export function isMaterialized(s: Readonly<GameState>, tribe: number): boolean {
  const ai = s.save.game.empireAI[tribe];
  return !ai || (ai.state === STATE_INIT && ai.provinces.every(p => p.army === 0 && p.armyRemainder === 0));
}

/** Свои провинции племени, не запертые миссией (номера по порядку). */
export function ownProvinces(s: Readonly<GameState>, tribe: number, locked: Locked): number[] {
  const out: number[] = [];
  s.save.game.realm.provinces.items.forEach((p, i) => { if (p.owner === tribe && !locked(s, i)) out.push(i); });
  return out;
}

/** Живые люди племени в провинции (списки men[племя]). */
export function liveMen(s: Readonly<GameState>, province: number, tribe: number): number {
  const l = s.save.game.realm.provinces.items[province]?.men[tribe];
  return l ? menOf(l).filter(m => isAlive(m) && m.cur[0] > 0).length : 0;
}

/** Материализация племени `tribe` функциями оригинала (делегат). Уже материализовано — ничего. */
export function materialize(s: GameState, tribe: number, delegate: AiModule, locked: Locked, ctx: SimContext): void {
  const ai = s.save.game.empireAI[tribe];
  if (!ai || isMaterialized(s, tribe)) return;
  const run = (c: Command) => { delegate.command?.(s, c, ctx); };
  const step0 = ai.state === STATE_INIT;
  if (step0) run({ type: 'aiEmpireStep', tribe });
  const provinces = ownProvinces(s, tribe, locked);
  const before = provinces.map(i => liveMen(s, i, tribe));
  for (const province of provinces) {
    run({ type: 'aiSpawnArmy', tribe, province });
    run({ type: 'aiPlaceWorkers', tribe, province });
  }
  ai.state = STATE_INIT;
  for (const p of ai.provinces) { p.army = 0; p.armyRemainder = 0; }
  const men = provinces.reduce((a, i, k) => a + liveMen(s, i, tribe) - before[k], 0);
  ctx.emit({ type: 'ai2Materialized', tribe, men, provinces, step0 });
}
