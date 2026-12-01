// Этап 44, критерии 4 и 6 (stages/43-ai2-design/out/design.md §2.10, §2.4): прогон своего ИИ — партия Prophecy без игрока
// 1 год из состояний каталога A (голод, склады полны, нет школ, нет лесопилок, нет ферм — правила строят, сбрасывают, учат).
//   (а) think своих племён отдаёт только команды игрока от своего племени (кроме суток материализации — её здесь нет:
//       состояния уже материализованы); составная реализация ничего не отсеивает («не исполнено» с причиной ai2 — нет);
//   (б) think не меняет состояние (снимок сохранения до и после — первые 30 суток каждые сутки, дальше каждые 7);
//   (в) баланс людей: живые люди каждого своего племени по суткам — вчерашние + родившиеся − умершие; новый номер
//       человека — только у родившегося, исчезнувший — только умерший (в списках он есть, но мёртв); обучение номер
//       сохраняет (Man_CloneAsCaste); провинции владельцев не меняют;
//   (г) баланс ресурсов: каждая команда своего ИИ меняет запасы провинций и казну ровно по правилу команды — сброс
//       (trashResource) уменьшает запас своего ресурса в своей провинции на сброшенное (≤ amount), остальные (assignWorkers,
//       educate, build — цена не списывается при постановке, CreateAt) — ничего; всё прочее — суточный проход экономики (тот
//       же код, что у игрока: Emulate, EatHealBirth, этап 7);
//   замер: think на племя в среднем не больше 5 мс (критерий 6; порог не меняется).
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { isAlive, menOf, provinceStock, saveGame, type Command, type GameEvent, type GameState } from '../../src/core/index.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { runArena } from '../../scripts/arena-lib.ts';
import { AI2_STATES } from '../../states/built/ai2.ts';
import { dishonest } from '../../src/ai2/index.ts';
import { CHECK_SCENARIOS } from '../../scripts/ai2-scenarios-lib.ts';

const OWN = [1, 2, 3, 4, 5]; // число: свои племена
const THINK_MS = 5; // число: критерий 6 — think на племя в среднем, мс
const hash = (s: GameState) => createHash('sha256').update(saveGame(s)).digest('hex');
const aliveOf = (s: GameState, t: number): Set<number> => {
  const out = new Set<number>();
  for (const p of s.save.game.realm.provinces.items) for (const m of menOf(p.men[t] ?? { groups: [], singles: [] })) if (isAlive(m) && m.cur[0] > 0) out.add(m.index);
  return out;
};
const deadIn = (s: GameState, t: number): Set<number> => {
  const out = new Set<number>();
  for (const p of s.save.game.realm.provinces.items) for (const m of menOf(p.men[t] ?? { groups: [], singles: [] })) if (!(isAlive(m) && m.cur[0] > 0)) out.add(m.index);
  return out;
};
const resources = (s: GameState) => s.save.game.realm.provinces.items.map(p => provinceStock(p).join(',')).join(';') + '|' + s.save.game.tribes.map(t => t.jewel).join(',');

describe('честность и время своего ИИ (1 год, состояния каталога A)', () => {
  it('(а) только команды игрока своего племени; (б) think не меняет состояние; (в) люди и (г) ресурсы сходятся; think ≤ 5 мс', async () => {
    const states = CHECK_SCENARIOS.find(x => x.id === 'каталог A')!.states;
    const bad: string[] = [], changed: string[] = [], people: string[] = [], res: string[] = [];
    const types: Record<string, number> = {};
    let day = 0, ms = 0, calls = 0;
    let prev: Map<number, Set<number>> | null = null;
    let owners: number[] = [];
    await runArena({
      files: diskFiles(), years: 1, ai: 'own', seed: 42,
      start(s, env) { for (const id of states) s = AI2_STATES.find(x => x.id === id)!.build(s, env); return s; },
      wrap(m) {
        const think = m.ai.think.bind(m.ai);
        m.ai = { ...m.ai, think: (o, ctx) => {
          if (!OWN.includes(o.tribe)) return think(o, ctx);
          const check = day < 5 || day % 30 === 0; // число: снимки — первые 5 суток и раз в 30
          const before = check ? hash(o.state as GameState) : '';
          const t0 = performance.now();
          const r = think(o, ctx);
          ms += performance.now() - t0; calls++;
          if (check && hash(o.state as GameState) !== before) changed.push(`день ${day}: племя ${o.tribe}`);
          for (const c of r) { const why = dishonest(c, o.tribe); if (why) bad.push(`день ${day}: ${why}`); types[c.type] = (types[c.type] ?? 0) + 1; }
          return r;
        } };
        const econ = m.economy.command!.bind(m.economy);
        m.economy = { ...m.economy, command: (s, c: Command, ctx) => {
          const tribe = (c as { tribe?: number }).tribe;
          if (tribe === undefined || !OWN.includes(tribe)) return econ(s, c, ctx);
          const P = s.save.game.realm.provinces.items, i = (c as { province: number }).province;
          const before = resources(s), stockBefore = provinceStock(P[i]);
          const ok = econ(s, c, ctx);
          if (c.type === 'trashResource') {
            const after = provinceStock(P[i]), d = stockBefore[c.resource] - after[c.resource];
            const others = after.every((v, r) => r === c.resource || v === stockBefore[r]);
            if (!(d >= 0 && d <= c.amount && others)) res.push(`день ${day}: сброс ${JSON.stringify(c)} изменил ${stockBefore} → ${after}`);
          } else if (resources(s) !== before) res.push(`день ${day}: ${c.type} изменил запасы`);
          return ok;
        } };
      },
      onDay(s, ev: readonly GameEvent[]) {
        for (const e of ev) if (e.type === 'unhandled' && e.reason.startsWith('ai2:')) bad.push(`день ${day}: ${e.reason}`); // отсеяно обёрткой
        const P = s.save.game.realm.provinces.items;
        const now = new Map(OWN.map(t => [t, aliveOf(s, t)]));
        if (prev) {
          if (P.some((p, i) => p.owner !== owners[i])) people.push(`день ${day}: провинция сменила владельца`);
          for (const t of OWN) {
            const born = ev.filter(e => e.type === 'born' && P[e.province].owner === t).reduce((a, e) => a + (e as { count: number }).count, 0);
            const appeared = [...now.get(t)!].filter(i => !prev!.get(t)!.has(i));
            const gone = [...prev.get(t)!].filter(i => !now.get(t)!.has(i));
            const dead = deadIn(s, t);
            if (appeared.length !== born) people.push(`день ${day}: племя ${t} — новых ${appeared.length}, родилось ${born}`);
            const vanished = gone.filter(i => !dead.has(i));
            if (vanished.length) people.push(`день ${day}: племя ${t} — исчезли без смерти ${vanished.join(',')}`);
          }
        }
        prev = now; owners = P.map(p => p.owner); day++;
      },
    });
    expect(bad).toEqual([]);
    expect(changed).toEqual([]);
    expect(people).toEqual([]);
    expect(res).toEqual([]);
    // правила хозяйства в деле: расставляют, учат, строят, сбрасывают
    for (const t of ['assignWorkers', 'educate', 'build', 'trashResource']) expect(types[t] ?? 0, t).toBeGreaterThan(0);
    const avg = ms / calls;
    process.stderr.write(`think своего ИИ: ${calls} вызовов, в среднем ${avg.toFixed(3)} мс на племя\n`);
    expect(avg).toBeLessThanOrEqual(THINK_MS);
  }, 300_000);
});
