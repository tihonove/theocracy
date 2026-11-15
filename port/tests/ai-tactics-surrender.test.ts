// Этап 17, критерий 3: капитуляция (cProvince::Do 0x81da420, шаг 16) против эталона — stages/4-balance/out/balance/ai.md §9
// и «Что проверить» п. 6; сценарии и числа — stages/17-ai-tactics/out/scenarios.md «Капитуляция».
//  1. Формула R и порог (юнит, ai.md §9) — battle.ts surrenderRatio / surrenderThreshold.
//  2. Срез записей (в git, без эталона): период проверки — счётчик DAT_084ca13d −1 за кадр боя, на нуле новый
//     trunc(20 + 31·Rnd) — первый вызов RandomServer после предыдущего кадра; решение в каждой проверке — по людям записи.
//  3. Полные записи (work/, пропуск без них): порт из того же старта + те же враги в тот же кадр; HP — по трассе (повтор,
//     как combat-end.test.ts), новый счётчик после проверки — из записи (ГСЧ порта и эталона в провинции разные); кадры
//     проверок, кадр сдачи и сторона — порт сам.
import { describe, expect, it } from 'vitest';
import { menOf, rndScaled, rngNext, stepInPlace, PROVINCE_FRAME_US, type Man } from '../src/core/index.ts';
import { combatOf, gridFor, isAlive, isStrong, kill, moveCtx, realmLive, surrenderRatio, surrenderThreshold } from '../src/combat/index.ts';
import { HOME, simToSpawn, spawnDue, frameOf, type Sim } from './lib/battles.ts';
import { ctxOf } from './lib/economy.ts';
import { fullRec, surrenderRecs, type SMan, type SRec } from './lib/ai-surrender.ts';

const PLAYER = 0; // число: племя игрока Prophecy
const SPAIN = 6; // число: испанцы — не сдаются по перевесу (cProvince::Do: local_82 == 6)
const TRIBES = 8; // число: проверка — племена 0…7
const PERIOD_N = 31, PERIOD_MIN = 20; // число: trunc(20 + 31·Rnd) — ai.md §9 «раз в 20–50 кадров»

/** Суммы [ΣHP, ΣATT, ΣDEF, N] по бойцам (vslot 0x10 — CASTE_COMBAT.fighter). */
const sums = (men: { caste: number; hp: number; att: number; def: number }[]): number[] =>
  men.filter(m => combatOf(m.caste)?.fighter).reduce((s, m) => [s[0] + m.hp, s[1] + m.att, s[2] + m.def, s[3] + 1], [0, 0, 0, 0]);
const W = (n: number, hp: number, att: number, def: number) => Array.from({ length: n }, () => ({ caste: 26, hp, att, def })); // число: 26 — Swordsman
const H = (n: number, att: number) => Array.from({ length: n }, () => ({ caste: 34, hp: 230, att, def: 59 })); // число: Spearman_Hero №11 (✅ эталон: HP 230, DEF 59)

describe('R капитуляции (ai.md §9; cProvince::Do 0x81da420)', () => {
  // ✅ числа людей — память эталона (setup.json сценариев): мечник игрока 120/40/30, мечник ИИ (племя 1) 120/44/30,
  // испанец 120/40/30; герой №11 у игрока ATT 70, у врага ATT 76.
  it.each([
    ['10 мечников против мечника ИИ (С-1)', W(10, 120, 40, 30), W(1, 120, 44, 30), 10],
    ['9 мечников против мечника ИИ (С-3)', W(9, 120, 40, 30), W(1, 120, 44, 30), 9],
    ['1 мечник против 10 (С-2)', W(1, 120, 40, 30), W(10, 120, 44, 30), 0],
    ['10 мечников против испанца (С-5)', W(10, 120, 40, 30), W(1, 120, 40, 30), 10],
    ['11 героев против героя (С-4, кадр 99)', H(11, 70), H(1, 76), 10],
    ['22 героя против героя (С-6)', H(22, 70), H(1, 76), 20],
    ['11 героев против раненого героя HP 118 (С-4, кадр 141)', H(11, 70), [{ caste: 34, hp: 118, att: 76, def: 59 }], 20],
  ] as const)('%s: R = %#', (_n, p, e, r) => {
    expect(surrenderRatio(sums([...p]), sums([...e]))).toBe(r);
  });
  it('dP = 0 — сдачи нет (−1); ⌊ΣHPe/dP⌋ = 0 или dE = 0 — враг сдаётся без сравнения', () => {
    expect(surrenderRatio([120, 40, 30, 1], [120, 44, 100, 1])).toBe(-1); // число: DEF врага 100 — урон игрока 0
    expect(surrenderRatio([120, 40, 30, 1], [10, 44, 30, 1])).toBe(Number.POSITIVE_INFINITY); // число: ⌊10/28⌋ = 0
    expect(surrenderRatio([120, 40, 100, 1], [120, 44, 30, 1])).toBe(Number.POSITIVE_INFINITY); // число: dE = 0
  });
  it('порог: 10, при «особом» (герой — cHero::vslot21, верховный жрец — vslot33) — 20', () => {
    expect([surrenderThreshold(false), surrenderThreshold(true)]).toEqual([10, 20]); // число: 0x81daec7 cmp $9 / 0x81daec0 cmp $0x13
    expect([26, 33, 34, 35].map(c => isStrong({ caste: c } as Man))).toEqual([false, true, true, true]); // число: касты
    expect(isStrong({ caste: 0, isHighPriest: true } as unknown as Man)).toBe(true);
  });
});

const recs = surrenderRecs();
const alive = (m: SMan) => m.hp > 0 && m.doing !== 2 && m.doing !== 10; // число: +0x11c — 2 умирает, 10 призрак
/** Решение порта по людям кадра: сдаётся ли кто (племя) — то же правило, что battle.ts surrenderFrame. */
function decide(men: Record<string, SMan>): { loser: number | null; R: number | null; strong: boolean; main: number } {
  const own = Object.values(men).filter(m => m.tribe === PLAYER && alive(m));
  const cnt = new Array<number>(TRIBES).fill(0);
  let strong = false;
  const foes = Object.values(men).filter(m => m.tribe !== PLAYER && m.tribe < TRIBES && alive(m));
  for (const m of foes) { cnt[m.tribe]++; if (isStrong({ caste: m.caste } as Man)) strong = true; }
  let main = -1, best = 0;
  cnt.forEach((n, t) => { if (t !== PLAYER && n > best) { best = n; main = t; } });
  const p = sums(own), e = sums(foes);
  if (!best) return { loser: null, R: null, strong, main };
  if (!e[3]) return { loser: main, R: null, strong, main };
  if (!p[3]) return { loser: PLAYER, R: null, strong, main };
  const R = surrenderRatio(p, e);
  return { loser: main !== SPAIN && R >= surrenderThreshold(strong) ? main : null, R, strong, main };
}

describe.skipIf(!recs.length)('капитуляция: срез записей эталона (stages/17-ai-tactics/out/records/surrender.json)', () => {
  it.each(recs.map(r => [`${r.case}/rep${r.rep}`, r] as const))('%s: период — счётчик −1 за кадр боя, новый trunc(20 + 31·Rnd)', (_n, r: SRec) => {
    expect(r.checks.length).toBeGreaterThan(0);
    expect(r.checks[0].f).toBe(r.frameOrder + 1); // ✅ счётчик 1 из .data → проверка в первый кадр с врагами
    for (const c of r.checks) {
      expect(c.before).toBe(1);
      // вызов проверки — k-й после снимка кадра f−1 (Δ вызовов между снимками): без сдачи — последний в кадре (k = Δ − 1;
      // за ним только контрольная сумма следующего кадра — до Sleep/incl счётчика кадров в cProvince::Do); при сдаче за ним
      // ещё вызовы перевода (Man_CloneAsCaste и др.)
      const d = c.rng[0] - c.rngPrev[0], g = { count: 0, x: c.rngPrev[1] }, hits: number[] = [];
      for (let k = 1; k <= d; k++) if (rndScaled(g, PERIOD_N, PERIOD_MIN) === c.after) hits.push(k);
      expect(g.x).toBe(c.rng[1]); // ГСЧ записи — тот же генератор: Δ шагов от снимка f−1 дают снимок f
      if (r.surrender?.f === c.f) expect(hits.length, `кадр ${c.f}`).toBeGreaterThan(0);
      else expect({ f: c.f, k: hits.includes(d - 1) }).toEqual({ f: c.f, k: true });
      expect(c.after).toBeGreaterThanOrEqual(PERIOD_MIN);
      expect(c.after).toBeLessThan(PERIOD_MIN + PERIOD_N);
    }
    // между проверками — ровно −1 за кадр (кадры записи подряд, бой идёт)
    const rows = r.rows.filter(x => x.prov?.battleSituation);
    for (let i = 1; i < rows.length; i++) {
      const a = rows[i - 1], b = rows[i];
      if (b.f !== a.f + 1 || r.checks.some(c => c.f === b.f) || !b.prov?.hostilesPresent) continue; // hostilesPresent — шаг 4 кадра b
      expect([b.f, b.surr]).toEqual([b.f, (a.surr - 1) & 0xff]); // число: байт
    }
  });
  it.each(recs.map(r => [`${r.case}/rep${r.rep}`, r] as const))('%s: решение в каждой проверке = эталону', (_n, r: SRec) => {
    for (const c of r.checks) {
      const pre = r.rows.find(x => x.f === c.f - 1)!.men!;
      const d = decide(pre);
      expect({ f: c.f, R: d.R, strong: d.strong, main: d.main }).toEqual({ f: c.f, R: c.R, strong: c.strong, main: c.main });
      const surrendered = r.surrender?.f === c.f ? r.surrender.was : null;
      expect({ f: c.f, loser: d.loser }).toEqual({ f: c.f, loser: surrendered });
    }
    if (r.surrender) expect(r.checks.map(c => c.f)).toContain(r.surrender.f); // сдача — только в кадр проверки
  });
});

/** Повтор HP по трассе (как combat-end.test.ts): живой у эталона — HP из трассы, погибший — Man_Die. */
function replayHp(sim: Sim): void {
  const sc = sim.s.screen;
  if (sc.kind !== 'province') return;
  const row = sim.rec.trace.find(r => r.f === sc.frames);
  if (!row) return;
  const c = moveCtx(sim.s, HOME, gridFor(sim.s, HOME, sim.world.terrain)!, { ...ctxOf(sim.s, sim.P), terrain: sim.world.terrain, dispatch: () => {} });
  const byIndex = new Map<number, Man>();
  for (const l of sim.s.save.game.realm.provinces.items[HOME].men) for (const m of menOf(l)) if (m.doing !== 10) byIndex.set(m.index, m); // число: 10 — призрак
  for (const [id, t] of Object.entries(row.men)) {
    const m = byIndex.get(+id);
    if (!m || t.doing === 10 || m.caste !== t.caste || m.tribe !== t.tribe) continue; // число: 10 — призрак
    if ((t.hp <= 0 || t.doing === 2) && m.cur[0] > 0) kill(c, m); // число: 2 — умирает
    else if (t.hp > 0 && m.cur[0] > 0) m.cur[0] = Math.min(t.hp, m.max[0]);
  }
}

/** Живые люди порта в провинции (номера по порядку). */
function aliveSet(sim: Sim, traced: Record<string, unknown>): string {
  const out: number[] = [];
  for (const l of sim.s.save.game.realm.provinces.items[HOME].men) for (const m of menOf(l)) if (isAlive(m) && String(m.index) in traced) out.push(m.index);
  return out.sort((a, b) => a - b).join();
}

const FULL = recs.map(r => [`${r.case}/rep${r.rep}`, r, fullRec(r)] as const).filter(([, , f]) => f);
describe.skipIf(!FULL.length)('капитуляция: порт из старта записи (полные записи work/17-ai-tactics/surrender)', () => {
  it.each(FULL)('%s: кадры проверок, кадр сдачи и сторона = эталону', async (_n, r, rec) => {
    const sim = await simToSpawn(rec!);
    const surr = new Map(r.rows.map(x => [x.f, x.surr] as const));
    const checks = new Set(r.checks.map(c => c.f));
    const end = r.rows.filter(x => x.prov?.battleSituation).at(-1)!.f;
    const portChecks: number[] = [], diffs: string[] = [], ev: { f: number; from: number; to: number }[] = [];
    // окно сверки — пока живые в порте = живым в трассе: удар порта может убить раньше эталона (бой без подбора фаз
    // расходится — этап 8), убитого повтор HP не воскресит, а без врагов (или своих) счётчик стоит
    let stopAt = end;
    while (frameOf(sim) < stopAt) {
      const f = frameOf(sim);
      if (checks.has(f)) realmLive({ s: sim.s } as never).surrender = surr.get(f)!; // новый счётчик — из записи (ГСЧ разный)
      const before = realmLive({ s: sim.s } as never).surrender ?? 1;
      const out = stepInPlace(sim.s, { dtUs: PROVINCE_FRAME_US }, sim.mods, sim.P, sim.world);
      sim.events.push(...out);
      for (const e of out) if (e.type === 'surrender') ev.push({ f: f + 1, from: e.from, to: e.to });
      spawnDue(sim);
      if (sim.s.screen.kind !== 'province') break;
      const now = realmLive({ s: sim.s } as never).surrender!;
      if (now > before) portChecks.push(frameOf(sim)); // проверка: счётчик дошёл до 0 и взят заново
      const want = surr.get(frameOf(sim));
      if (want !== undefined && !checks.has(frameOf(sim)) && now !== want) diffs.push(`${frameOf(sim)}: ${now}≠${want}`);
      replayHp(sim);
      const row = sim.rec.trace.find(x => x.f === frameOf(sim));
      if (row && aliveSet(sim, row.men) !== Object.entries(row.men).filter(([, t]) => t.hp > 0 && t.doing !== 2 && t.doing !== 10).map(([i]) => +i).sort((a, b) => a - b).join()) stopAt = frameOf(sim); // число: 2, 10
    }
    console.log(`${r.case}: сверено кадров ${r.frameOrder}…${stopAt} (бой до ${end}); проверки ${portChecks.join(', ')}; сдача ${JSON.stringify(ev)}`);
    expect(r.checks.every(c => c.f <= stopAt)).toBe(true); // все проверки записи — в окне сверки
    expect(diffs).toEqual([]);
    expect(portChecks).toEqual(r.checks.map(c => c.f));
    expect(ev).toEqual(r.surrender ? [{ f: r.surrender.f, from: r.surrender.was, to: r.surrender.now }] : []);
    if (r.surrender) {
      // кадр сдачи: после перевода — сдавшийся в племени игрока (как в записи)
      const row = r.rows.find(x => x.f === r.surrender!.f)!;
      const m = [...menOf(sim.s.save.game.realm.provinces.items[HOME].men[PLAYER]!)].find(x => x.index === r.surrender!.man);
      expect(m && { tribe: m.tribe, caste: m.caste }).toEqual({ tribe: row.men![String(r.surrender.man)].tribe, caste: row.men![String(r.surrender.man)].caste });
    }
  }, 600_000);
});
