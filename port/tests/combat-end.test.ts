// Этап 8, кусок Д2 (критерий 9): конец боя, окно итогов, капитуляция, поражение GAME OVER — против записей эталона
// (stages/8-combat/out/scenarios.md «Захват, окно итогов, поражение»; окна work/8-combat/battles/<B>/rep<k>/summary.png).
// Правила: конец боя FUN_081d7e40 → Province_ChangeOwner 0x81d6570 / FUN_081c94c0 → окно cVOBattleStat (FUN_081d81d0,
// mechanics.md §6.2, §6.5) → флаг +0x40aad: выход в Realm → Realm_CheckGameEnd 0x81fa4f0 (§6.6, core/gameend.ts).
//
// Как: старт записи (start.tsg) → враги в кадры записи (tests/lib/battles.ts) → кадры до конца боя. Чтобы исход был тем же,
// что у эталона, HP людей после каждого кадра ставятся по трассе («повтор HP»: кто погиб у эталона — погибает и в порте,
// Man_Die), а проверка капитуляции — в кадр записи (счётчик DAT_084ca13d у эталона задаёт ГСЧ). Остальное (кто бьёт, где
// стоит) — порт сам. Проверяется: «Victory»/«Defeat», 7 строк × 4 числа окна, владелец, переход сдавшегося в рабы, выход
// в Realm и GAME OVER.
import { describe, expect, it } from 'vitest';
import { GAME_END, menOf, type GameEvent, type Man } from '../src/core/index.ts';
import { gridFor, kill, moveCtx, realmLive, type BattleSummary } from '../src/combat/index.ts';
import { battleRecords, cloneSim, fitPhases, frameOf, HOME, setPhase, simToSpawn, step, surrenderAt, type Rec, type Sim } from './lib/battles.ts';

const FIT = 60; // число: окно подбора фаз после появления врагов, кадров (как combat-battles-oracle.test.ts)
import { ctxOf } from './lib/economy.ts';

const W = (n: number) => [0, 0, n, 0, 0, 0, 0]; // число: строка Warrior — категория 2
const WS = (w: number, s: number) => [0, 0, w, 0, s, 0, 0]; // число: Warrior 2, Slave 4
/** Окна итогов эталона (summary.png): [победа, свои до, свои после, враги до, враги после]. */
const WINDOWS: Record<string, [boolean, number[], number[], number[], number[]]> = {
  'B1/1': [true, W(1), W(1), W(1), W(0)], // ✅ «Victory» Warrior 1/1 против 1/0
  'B3/1': [false, W(5), W(0), W(5), W(2)], // ✅ «Defeat»: 5/0 против 5/2 → GAME OVER (AZTEC)
  'B4/1': [true, W(10), WS(6, 1), W(5), W(0)], // ✅ сдавшийся лучник №328 — раб игрока (строка Slave 1); «до» — 5 врагов первой группы
  'B5/2': [true, W(1), W(1), W(1), W(0)], // ✅ сдавшийся стал рабом и добит своим (Slave 0)
  'B6/1': [true, W(1), W(0), W(1), W(0)], // ✅ «Victory» и при 0 своих, если врагов тоже 0
};
const GAME_OVER: Record<string, boolean> = { 'B1/1': false, 'B3/1': true, 'B4/1': false, 'B5/2': false, 'B6/1': false };

const manByIndex = (sim: Sim, i: number): Man | undefined => {
  for (const l of sim.s.save.game.realm.provinces.items[HOME].men) for (const m of menOf(l)) if (m.index === i && m.doing !== 10) return m; // число: 10 — призрак
  return undefined;
};

/** Повтор HP по трассе: живой у эталона — HP из трассы, погибший — Man_Die. */
function replayHp(sim: Sim, rec: Rec): void {
  const sc = sim.s.screen;
  if (sc.kind !== 'province') return;
  const row = rec.trace.find(r => r.f === sc.frames);
  if (!row) return;
  const c = moveCtx(sim.s, HOME, gridFor(sim.s, HOME, sim.world.terrain)!, { ...ctxOf(sim.s, sim.P), terrain: sim.world.terrain, dispatch: () => {} });
  for (const [id, t] of Object.entries(row.men)) {
    const m = manByIndex(sim, +id);
    if (!m || t.doing === 10 || m.caste !== t.caste) continue; // число: 10 — призрак
    if (t.hp <= 0 && m.cur[0] > 0) kill(c, m);
    else if (t.hp > 0 && m.cur[0] > 0) m.cur[0] = Math.min(t.hp, m.max[0]);
  }
}

async function play(rec: Rec): Promise<{ sim: Sim; end: Extract<GameEvent, { type: 'battleEnd' }> | undefined; surrendered: GameEvent[] }> {
  const sim = await simToSpawn(rec);
  const last = rec.trace.at(-1)!.f + 60; // число: запас кадров после записи (конец боя — 50 кадров без врагов)
  while (frameOf(sim) < last) { step(sim); replayHp(sim, rec); }
  const end = sim.events.find((e): e is Extract<GameEvent, { type: 'battleEnd' }> => e.type === 'battleEnd' && e.before.player.some(x => x > 0));
  return { sim, end, surrendered: sim.events.filter(e => e.type === 'surrender') };
}

const recs = battleRecords().filter(r => WINDOWS[`${r.meta.battle}/${r.meta.rep}`]);
describe.skipIf(!recs.length)('конец боя против окон эталона (повтор HP по трассе)', () => {
  it.each(recs.map(r => [`${r.meta.battle}/rep${r.meta.rep}`, r] as const))('%s: Victory/Defeat, окно итогов, владелец, GAME OVER', async (_n, rec) => {
    const key = `${rec.meta.battle}/${rec.meta.rep}`;
    const [victory, pb, pa, eb, ea] = WINDOWS[key];
    const { sim, end } = await play(rec);
    expect(end).toBeDefined();
    const sm: BattleSummary = { victory: end!.victory, before: end!.before, after: end!.after };
    expect(sm).toEqual({ victory, before: { player: pb, enemy: eb }, after: { player: pa, enemy: ea } });
    expect(sim.s.screen.kind).toBe('realm'); // флаг +0x40aad: провинцию закрывает сама игра ✅ «Shell Restored to Realm Shell»
    const p = sim.s.save.game.realm.provinces.items[HOME];
    if (GAME_OVER[key]) {
      expect(p.owner).not.toBe(sim.s.save.game.playerTribe); // FUN_081c94c0: бойцы только у врага → ChangeOwner(враг)
      expect(sim.s.flow).toBe('lost'); // ✅ «--- GAME OVER (AZTEC)---»
      expect(sim.events).toContainEqual({ type: 'outcome', result: 'lost', code: GAME_END.aztec });
    } else {
      expect(p.owner).toBe(sim.s.save.game.playerTribe);
      expect(sim.s.flow).toBe('playing'); // ✅ after.tsg сохранён — партия идёт
    }
  }, 300_000);
});

/** Капитуляция в кадр записи: состояние сдавшегося после перехода — как в трассе (племя, каста, HP/ST и максимумы, опыт, режим). */
const SURR = battleRecords().filter(r => ['B4/1', 'B5/2', 'B5/3'].includes(`${r.meta.battle}/${r.meta.rep}`));
describe.skipIf(!SURR.length)('капитуляция (cProvince::Do шаг 16 → Province_TransferTribe(…, 1)) против трассы', () => {
  it.each(SURR.map(r => [`${r.meta.battle}/rep${r.meta.rep}`, r] as const))('%s', async (_n, rec) => {
    const F = surrenderAt(rec)!;
    const base = await simToSpawn(rec);
    // фаза анимации стояния — как в тесте боёв кадр в кадр (combat-battles-oracle.test.ts): иначе удары идут в другие кадры
    const { ids, ph } = fitPhases(base, rec, [...rec.meta.own, ...rec.meta.foe], Math.min(F - 1, rec.meta.frameOrder! + FIT));
    const sim = cloneSim(base);
    ids.forEach((id, i) => { if (ph[i] >= 0) setPhase(sim.men.get(id)!, ph[i]); });
    while (frameOf(sim) < F) { step(sim); replayHp(sim, rec); }
    expect(sim.events.some(e => e.type === 'surrender' && e.from === 1 && e.to === 0)).toBe(true); // ✅ «Enemy surrenders.»
    const row = rec.trace.find(r => r.f === F)!;
    for (const [id, t] of Object.entries(row.men)) {
      if (t.caste !== 25 || t.tribe !== 0) continue; // число: раб игрока — сдавшийся
      const m = manByIndex(sim, +id)!;
      expect({ tribe: m.tribe, caste: m.caste, hp: m.cur[0], mhp: m.max[0], mst: m.max[1], att: m.cur[2], xp: m.xp, mode: m.combat!.rt.mode, status: m.combat!.rt.status })
        .toEqual({ tribe: 0, caste: 25, hp: t.hp, mhp: t.mhp, mst: t.mst, att: t.att, xp: t.xp, mode: t.mode, status: t.status });
      // ST — та же доля (Man_RecalcStats); ST до перехода у порта своя (удары/ходьба в другие кадры) — только предел
      expect(m.cur[1]).toBeLessThanOrEqual(m.max[1]);
    }
    expect(realmLive({ s: sim.s } as never).surrender).toBeGreaterThanOrEqual(20); // новый счётчик trunc(20 + 31·Rnd)
  }, 1_200_000); // число: подбор фаз 20 человек B4 — долго (под покрытием — дольше 5 мин)
});
