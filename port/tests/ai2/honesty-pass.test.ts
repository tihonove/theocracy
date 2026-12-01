// Этап 44, критерий 4 «ресурсы и люди сходятся по балансу», усиление (кусок В): свой ИИ живёт по ТОМУ ЖЕ суточному
// проходу экономики, что игрок, без бонусов.
//   (д) «та же провинция у игрока»: состояние после 10 суток своего ИИ (люди расставлены, стройки идут); копия A — как
//       есть (племя T под своим ИИ), копия B — то же, но игрок — племя T (playerTribe = T; прежний игрок 0 сам становится
//       племенем своего ИИ, его экономика идёт так же). Решения ИИ выключены (think → []), назначения те же. За 7 суток
//       провинции племени T, его казна и мана в A и B — побайтно одинаковы (JSON провинций), как и ГСЧ. Отличие было бы
//       бонусом или штрафом ИИ в проходе. Исключение — провинции, запертые миссией (E-5): у своего ИИ они заморожены
//       (экономика не идёт, как у оригинального ИИ), у игрока живут — это проверяется отдельно (assumptions.md В-8);
//   (е) годовой баланс: партия 1 год из состояний каталога A; по каждому своему племени и каждому ресурсу (7 запасов
//       провинций, Stored = постройки + груз людей), казне и числу живых людей — изменение за сутки равно сумме изменений
//       в суточном проходе экономики (economy.provincesPass), проходе пирамид (magic.provincesPass — тот же проход
//       провинций FUN_081faba0, у игрока так же) и в командах своего ИИ (снимки до/после каждой). Изменений в think, в
//       командах не своего ИИ и «где-то ещё» (Realm, миссии, ИИ других племён) — нет.
import { describe, expect, it } from 'vitest';
import {
  isAlive, menOf, provinceStock, resolveModules, stepInPlace,
  type Command, type GameEvent, type GameState, type ModuleSet,
} from '../../src/core/index.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { AI2_ENV, REGISTRY } from '../../src/registry.ts';
import { arenaModules, arenaStart, runArena } from '../../scripts/arena-lib.ts';
import { CHECK_SCENARIOS } from '../../scripts/ai2-scenarios-lib.ts';
import { AI2_STATES } from '../../states/built/ai2.ts';
import { soakWorld } from '../playthrough/lib/soak-world.ts';

const OWN = [1, 2, 3, 4, 5]; // число: свои племена Prophecy
const files = diskFiles();

/** Сводка племени: Stored по 7 ресурсам (все его провинции), казна, живые люди. */
function tally(s: Readonly<GameState>, t: number): number[] {
  const out = new Array<number>(9).fill(0); // число: 7 ресурсов + казна + люди
  for (const p of s.save.game.realm.provinces.items) {
    if (p.owner !== t) continue;
    provinceStock(p).forEach((v, r) => { out[r] += v; });
    for (const m of menOf(p.men[t] ?? { groups: [], singles: [] })) if (isAlive(m) && m.cur[0] > 0) out[8]++; // число: поле «люди»
  }
  out[7] = s.save.game.tribes[t]?.jewel ?? 0; // число: поле «казна»
  return out;
}
const FIELDS = ['corn', 'meat', 'wood', 'stone', 'gold', 'jade', 'jewel', 'казна', 'люди'];
const sub = (a: readonly number[], b: readonly number[]) => a.map((x, i) => x - b[i]);
const add = (a: number[], b: readonly number[]) => { b.forEach((x, i) => { a[i] += x; }); };
const zero = () => new Array<number>(FIELDS.length).fill(0);

describe('(д) та же провинция у игрока: проход экономики тот же, без бонусов', () => {
  it('7 суток без решений: провинции, казна и мана племени T — как у игрока T', async () => {
    const init = await files.read('data/campaign/init.dat');
    let s0 = arenaStart(init);
    const sw = await soakWorld(files, () => s0);
    const own = resolveModules(arenaModules('own'), REGISTRY);
    const env = { params: sw.params, modules: own, own, world: sw.world };
    s0 = AI2_STATES.find(x => x.id === 'ai2-start')!.build(s0, env);
    // 10 суток своего ИИ: люди расставлены, стройки поставлены
    const mods = resolveModules('economy=original,ai=own', REGISTRY);
    const day = (s: GameState, m: ModuleSet, cmds: Command[] = []) => stepInPlace(s, { dtUs: s.save.game.realm.msPerDay * 1000, commands: cmds }, m, sw.params, sw.world); // число: мс → мкс
    for (let i = 0; i < 10; i++) day(s0, mods, i ? [] : [{ type: 'resume' }]); // число: сутки
    let locked = 0;
    for (const T of OWN) {
      const a = structuredClone(s0), b = structuredClone(s0);
      b.save.game.playerTribe = T;
      const quiet = (): ModuleSet => { const m = resolveModules('economy=original,ai=own', REGISTRY); m.ai = { ...m.ai, think: () => [] }; return m; };
      const ma = quiet(), mb = quiet();
      const assigned = (s: GameState) => s.save.game.realm.provinces.items.filter(p => p.owner === T)
        .reduce((x, p) => x + p.buildings.reduce((y, q) => y + q.assignedMen.reduce((z, n) => z + n, 0), 0), 0);
      expect(assigned(a), `племя ${T}: назначенные есть`).toBeGreaterThan(0);
      const t0 = tally(a, T);
      for (let i = 0; i < 7; i++) { day(a, ma); day(b, mb); } // число: сутки
      // запертые миссией провинции (E-5: AI2_ENV.locked) экономика своего ИИ не ведёт вовсе — они «заморожены», как у
      // оригинального ИИ; у игрока те же провинции живут. Это известное отличие (assumptions.md В-8), сравниваем остальные
      const live = (s: GameState, free: boolean) => JSON.stringify(s.save.game.realm.provinces.items
        .filter((p, i) => p.owner === T && AI2_ENV.locked(a, i) !== free));
      expect(live(b, true), `племя ${T}: провинции`).toBe(live(a, true));
      // заморожены: люди и постройки (запасы, стройки, школы) — как были (сдвигается только lastEmulateDay и т. п.)
      const frozen = (s: GameState) => JSON.stringify(s.save.game.realm.provinces.items
        .filter((p, i) => p.owner === T && AI2_ENV.locked(a, i)).map(p => [p.men, p.buildings]));
      expect(frozen(a), `племя ${T}: запертые миссией — заморожены`).toBe(frozen(s0));
      locked += s0.save.game.realm.provinces.items.filter((p, i) => p.owner === T && AI2_ENV.locked(s0, i)).length;
      expect(b.save.game.tribes[T], `племя ${T}: казна и мана`).toEqual(a.save.game.tribes[T]);
      expect(b.rng, `племя ${T}: ГСЧ`).toEqual(a.rng);
      expect(sub(tally(a, T), t0).some(x => x !== 0), `племя ${T}: за 7 суток хозяйство живёт`).toBe(true);
    }
    expect(locked, 'запертые миссией провинции своих племён есть (отличие В-8 видно)').toBeGreaterThan(0);
  }, 300_000);
});

describe('(е) годовой баланс: ресурсы своих племён меняются только в проходе и командами своего ИИ', () => {
  it('1 год, каталог A: остаток «где-то ещё» — 0 по каждому племени, ресурсу, казне и людям', async () => {
    const states = CHECK_SCENARIOS.find(x => x.id === 'каталог A')!.states;
    const T = (s: GameState) => OWN.map(t => tally(s, t));
    const bucket = { pass: OWN.map(zero), magic: OWN.map(zero), cmd: OWN.map(zero), think: OWN.map(zero), foreign: OWN.map(zero) };
    const year = { pass: OWN.map(zero), magic: OWN.map(zero), cmd: OWN.map(zero) };
    const mine = new Set<Command>();
    const bad: string[] = [];
    let prev: number[][] | null = null, day = 0, cmds = 0;
    const measure = (k: keyof typeof bucket, s: GameState, f: () => void) => {
      const before = T(s); f(); const after = T(s);
      OWN.forEach((_, i) => add(bucket[k][i], sub(after[i], before[i])));
    };
    await runArena({
      files, years: 1, ai: 'own', seed: 42,
      start(s, env) { for (const id of states) s = AI2_STATES.find(x => x.id === id)!.build(s, env); return s; },
      wrap(m: ModuleSet) {
        const think = m.ai.think.bind(m.ai);
        m.ai = { ...m.ai, think: (o, ctx) => {
          let r: Command[] = [];
          measure('think', o.state as GameState, () => { r = [...think(o, ctx)]; });
          if (OWN.includes(o.tribe)) for (const c of r) mine.add(c);
          return r;
        } };
        const pass = m.economy.provincesPass.bind(m.economy);
        m.economy = { ...m.economy, provincesPass: (s, ctx) => measure('pass', s, () => pass(s, ctx)) };
        const mp = m.magic.provincesPass?.bind(m.magic);
        if (mp) m.magic = { ...m.magic, provincesPass: (s, n, ctx) => measure('magic', s, () => mp(s, n, ctx)) };
        for (const a of ['economy', 'magic', 'realm', 'combat', 'missions', 'ai'] as const) {
          const mod = m[a] as { command?: (s: GameState, c: Command, ctx: Parameters<NonNullable<ModuleSet['economy']['command']>>[2]) => boolean };
          const run = mod.command?.bind(mod);
          if (!run) continue;
          (m as unknown as Record<string, unknown>)[a] = { ...m[a], command: (s: GameState, c: Command, ctx: Parameters<typeof run>[2]) => {
            let ok = false;
            measure(mine.has(c) ? 'cmd' : 'foreign', s, () => { ok = run(s, c, ctx); });
            if (ok && mine.has(c)) cmds++;
            return ok;
          } };
        }
      },
      onDay(s, _ev: readonly GameEvent[]) {
        const now = T(s);
        if (prev) OWN.forEach((t, i) => {
          const total = sub(now[i], prev![i]);
          const explained = zero();
          add(explained, bucket.pass[i]); add(explained, bucket.magic[i]); add(explained, bucket.cmd[i]);
          add(explained, bucket.think[i]); add(explained, bucket.foreign[i]);
          const rest = sub(total, explained);
          rest.forEach((x, k) => { if (x !== 0) bad.push(`день ${day}, племя ${t}, ${FIELDS[k]}: где-то ещё ${x}`); });
          bucket.think[i].forEach((x, k) => { if (x !== 0) bad.push(`день ${day}, племя ${t}, ${FIELDS[k]}: think ${x}`); });
          bucket.foreign[i].forEach((x, k) => { if (x !== 0) bad.push(`день ${day}, племя ${t}, ${FIELDS[k]}: команды не своего ИИ ${x}`); });
          add(year.pass[i], bucket.pass[i]); add(year.magic[i], bucket.magic[i]); add(year.cmd[i], bucket.cmd[i]);
        });
        for (const k of Object.keys(bucket) as (keyof typeof bucket)[]) bucket[k] = OWN.map(zero);
        mine.clear();
        prev = now; day++;
      },
    });
    expect(bad.slice(0, 20)).toEqual([]);
    expect(cmds).toBeGreaterThan(0);
    // проход и команды в деле: за год у каждого племени проход меняет еду и людей, команды (сброс) — запасы
    const lines = OWN.map((t, i) => `племя ${t}: проход ${FIELDS.map((f, k) => `${f} ${year.pass[i][k]}`).join(' ')}; ` +
      `пирамиды ${year.magic[i].join('/')}; команды ${year.cmd[i].join('/')}`);
    process.stderr.write(`баланс за год (каталог A):\n${lines.join('\n')}\n`);
    for (const i of OWN.keys()) expect(year.pass[i].some(x => x !== 0)).toBe(true);
    expect(year.cmd.some(r => r.some(x => x !== 0)), 'команды своего ИИ (сброс) что-то меняют').toBe(true);
  }, 600_000);
});
