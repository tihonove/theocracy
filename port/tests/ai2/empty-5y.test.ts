// Имя файла — историческое (этап 43: «пустой» свой ИИ); на него ссылаются документы этапа 43.
// Этап 43, критерий 3 (с этапа 44 — свой ИИ с правилами хозяйства): ai=own проходит партию Prophecy в 5 лет в Node без
// падений, со всеми настоящими модулями игры (PLAY_MODULES c ai=own). Без игрока — харнесс арены (scripts/arena-lib.ts):
// игрок только пускает время. Инварианты:
//   - свои племена 1…5 в первые сутки отдали ровно одну команду — разовую материализацию армии-числа (этап 44,
//     design.md §2.3: ослабление «ровно на сутки материализации», §2.2), потом — только команды игрока от своего племени
//     (правила хозяйства, stages/44-ai2-economy/out/design.md); ни одной «не исполнено» по шву ИИ;
//   - людей из воздуха нет: после суток материализации живых людей племён 1…5 (в провинциях, точках входа, отрядах) ни в
//     одни сутки не больше, чем накануне плюс родившиеся в их провинциях (с этапа 44 экономика ведёт провинции своего ИИ,
//     design.md §2.8), людей в памяти ИИ не больше; память автомата cEmpireAI своих племён после материализации — шаг 0,
//     армии 0 — до конца не меняется (армии числом не растут);
//   - племена 6, 7 — делегат: шаг автомата каждые сутки (как при ai=original), автомат ушёл с шага «начало»;
//   - детерминизм: два прогона — одинаковая сводка и одинаковые байты сохранения.
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { saveGame, type GameEvent, type GameState } from '../../src/core/index.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { comparable, runArena, tribeRow, type ArenaReport } from '../../scripts/arena-lib.ts';
import { dishonest } from '../../src/ai2/index.ts';

const files = diskFiles();
const YEARS = 5, OWN = [1, 2, 3, 4, 5], DELEGATED = [6, 7]; // число: лет; племена своего ИИ и делегата
const hash = (s: GameState) => createHash('sha256').update(saveGame(s)).digest('hex');

interface Watch {
  rep: ArenaReport; last: GameState; commands: Record<number, number>; grew: string[]; steps: Record<number, number>; aiUnhandled: GameEvent[]; days: number;
  /** Сутки (номер прогона), в которые свои племена отдали команды, и память своих племён после суток материализации. */
  cmdDays: Record<number, number[]>; matMemory: string | null; materialized: GameEvent[];
  /** Команды своих племён в первые сутки и нечестные команды после них. */
  first: Record<number, string[]>; dishonest: string[];
}

async function run(ai: string): Promise<Watch> {
  const commands: Record<number, number> = {}, steps: Record<number, number> = {}, grew: string[] = [], aiUnhandled: GameEvent[] = [];
  const cmdDays: Record<number, number[]> = {}, materialized: GameEvent[] = [], first: Record<number, string[]> = {}, bad: string[] = [];
  let last: GameState | null = null, prev: number[] | null = null, days = 0, matMemory: string | null = null;
  const rep = await runArena({
    files, years: YEARS, ai,
    wrap(m) {
      const think = m.ai.think.bind(m.ai);
      m.ai = { ...m.ai, think: (o, c) => {
        const r = think(o, c);
        commands[o.tribe] = (commands[o.tribe] ?? 0) + r.length;
        if (r.length && OWN.includes(o.tribe)) (cmdDays[o.tribe] ??= []).push(days);
        if (OWN.includes(o.tribe) && days === 0) (first[o.tribe] ??= []).push(...r.map(c => c.type));
        if (OWN.includes(o.tribe) && days > 0) for (const c of r) { const why = dishonest(c, o.tribe); if (why) bad.push(`день ${days}: ${why}`); }
        return r;
      } };
    },
    onDay(s, ev) {
      last = s;
      const born: Record<number, number> = {};
      for (const e of ev) {
        if (e.type === 'days') days += e.count;
        if (e.type === 'aiStep') steps[e.tribe] = (steps[e.tribe] ?? 0) + 1;
        if (e.type === 'unhandled' && e.command.type.startsWith('ai')) aiUnhandled.push(e);
        if (e.type === 'ai2Materialized') materialized.push(e);
        if (e.type === 'born') { const t = s.save.game.realm.provinces.items[e.province].owner; born[t] = (born[t] ?? 0) + e.count; }
      }
      const now = OWN.flatMap(t => { const r = tribeRow(s, t); return [r.people, r.aiMen]; });
      // сутки материализации (первые) не проверяются: в них армия-число становится людьми (design.md §2.3)
      if (prev && matMemory !== null) now.forEach((n, k) => {
        const lim = prev![k] + (k & 1 ? 0 : born[OWN[k >> 1]] ?? 0);
        if (n > lim) grew.push(`день ${s.save.game.realm.day}: племя ${OWN[k >> 1]} ${k & 1 ? 'память' : 'люди'} ${prev![k]} → ${n} (родилось ${born[OWN[k >> 1]] ?? 0})`);
      });
      if (matMemory === null && materialized.length === OWN.length) matMemory = JSON.stringify(OWN.map(t => s.save.game.empireAI[t]));
      prev = now;
    },
  });
  return { rep, last: last!, commands, grew, steps, aiUnhandled, days, cmdDays, matMemory, materialized, first, dishonest: bad };
}

describe('свой ИИ: 5 лет Prophecy без игрока (ai=own, все модули игры)', () => {
  it('без падений; свои племена — материализация в первые сутки, потом команды игрока; людей из воздуха нет; 6, 7 ведёт делегат; два прогона — одно и то же', async () => {
    const t0 = Date.now();
    const a = await run('own');
    const ms = Date.now() - t0;
    expect(a.days).toBeGreaterThanOrEqual(YEARS * 365); // число: суток в году (calendar.ts DAYS_PER_YEAR)
    expect(a.rep.rows).toHaveLength(YEARS + 1);
    // свои племена: в первые сутки — одна команда, материализация; потом — только команды игрока; шов ИИ не жалуется
    for (const t of OWN) expect(a.first[t], `племя ${t}`).toEqual(['ai2Materialize']);
    for (const t of OWN) expect(a.cmdDays[t][0], `племя ${t}`).toBe(0); // число: сутки прогона — первые
    for (const t of OWN) expect(a.commands[t], `племя ${t}: решения хозяйства`).toBeGreaterThan(1);
    expect(a.dishonest).toEqual([]);
    expect(a.materialized.map(e => (e as { tribe: number }).tribe)).toEqual(OWN);
    expect(a.aiUnhandled).toEqual([]);
    // людей из воздуха нет; память автомата своих племён после материализации — шаг 0, армии 0, и дальше не меняется
    expect(a.grew).toEqual([]);
    expect(JSON.stringify(OWN.map(t => a.last.save.game.empireAI[t]))).toBe(a.matMemory);
    for (const t of OWN) {
      const ai = a.last.save.game.empireAI[t]!;
      expect(ai.state, `память ${t}`).toBe(0);
      expect(ai.provinces.every(p => p.army === 0 && p.armyRemainder === 0), `армии ${t}`).toBe(true);
    }
    for (const t of OWN) expect(a.rep.rows.at(-1)!.tribes[t].armyNumber, `армия числом ${t}`).toBe(0);
    // делегат: шаг автомата 6 и 7 каждые сутки — как при ai=original; у своих племён шагов нет
    const o = await run('original');
    for (const t of DELEGATED) {
      expect(a.steps[t], `шаги ${t}`).toBe(a.days);
      expect(o.steps[t], `шаги ${t} (original)`).toBe(o.days);
      expect(a.commands[t], `команды ${t}`).toBe(a.days); // aiEmpireStep раз в сутки
      expect(a.last.save.game.empireAI[t]!.state, `автомат ${t}`).not.toBe(0);
    }
    // шаг автомата своих племён — один раз, шаг 0 материализации; у оригинала — каждые сутки
    for (const t of OWN) { expect(a.steps[t] ?? 0).toBe(1); expect(o.steps[t]).toBe(o.days); }
    // детерминизм
    const b = await run('own');
    expect(comparable(b.rep)).toBe(comparable(a.rep));
    expect(hash(b.last)).toBe(hash(a.last));
    console.log(`ai2: ${YEARS} лет за ${ms} мс (с подсчётом инвариантов); исходы игрока: ${a.rep.outcomes.join('; ') || 'нет'}`);
  }, 400_000);
});
