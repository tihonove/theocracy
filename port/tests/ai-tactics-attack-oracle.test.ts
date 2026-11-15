// Нападающий боевой ИИ (этап 17, кусок В2) против записи K1 (work/17-ai-tactics/capture/K1: отряд Axocopan, 296 человек, ждёт
// в точке входа провинции игрока 25; Load → вход — «own groups: teams 3/2/1, target 1»). Порт: SetupBattleAI (точка входа ИИ →
// нападение, люди точки — в списки), ГСЧ эталона перед Init, Init с метками TD и волной к метке (CalculateAttacks, Place) —
// сравнение ГСЧ Init, групп, клеток всех людей на кадре 1; затем повтор Process по снимкам (tests/lib/ai-tactics-replay.ts).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadGame, placeEntryMen, placeVoidMen, type Building, type Man, type SimContext } from '../src/core/index.ts';
import { battleInit, battleSetup } from '../src/ai/tactics/index.ts';
import { tacticsCtx } from './lib/ai-tactics.ts';
import { calls, fn, replayProcess } from './lib/ai-tactics-replay.ts';
import { workDir } from './lib/data.ts';
import { flat } from './lib/realm-oracle.ts';

const PROV = 25, AI = 1; // число: провинция игрока, племя Axocopan
const INIT = 'FUN_0805f200'; // cBattleAI::Init
const dir = join(workDir(), '17-ai-tactics/capture/K1');
const has = ['in/save00.tsg', 'rnd.jsonl', 'trace.jsonl'].every(f => existsSync(join(dir, f)));

async function enter() {
  const cs = calls(dir);
  const i0 = cs.findIndex(c => c.pf === 0 && c.at.some(a => fn(a) === INIT));
  // конец Init: первый вызов кадра 0 после i0 вне Init и вне конструкторов (повышение — cMan_Comm1 в цепочке без Init)
  const i1 = cs.findIndex((c, i) => i > i0 && !c.at.some(a => fn(a) === INIT || a.includes('cMan_Comm1')));
  const s = loadGame(new Uint8Array(readFileSync(join(dir, 'in/save00.tsg'))));
  const ctx = await tacticsCtx(s, PROV);
  Object.assign(s.rng.main, { count: cs[i0 - 1].count, x: cs[i0 - 1].x >>> 0 });
  const battle = battleSetup(s, PROV, ctx);
  placeVoidMen(s.save, PROV, ctx.terrain!(PROV)!, t => t < 8 && t !== s.save.game.playerTribe); // число: племена 0…7
  const c0 = s.rng.main.count;
  battleInit(s, PROV, ctx);
  const used = s.rng.main.count - c0;
  placeEntryMen(s.save, PROV, ctx.battleOps!(s, PROV)!);
  return { s, ctx, cs, battle, used, want: cs[i1 - 1].count - cs[i0 - 1].count };
}

describe.skipIf(!has)('K1: нападающий ИИ — вход и Process', () => {
  it('SetupBattleAI: нападение из точки входa; Init: ГСЧ = эталону (435), группы 3/2/1 команд с целью 1, клетки кадра 1 — все', async () => {
    const { s, battle, used, want } = await enter();
    expect(battle).toBe(true);
    expect(s.battleAi!.defender).toBe(false);
    expect(used).toBe(want); // 110 Add + 296 CollectOwn + 7 SortPriests + 6·2 Place + 5·2 повышений
    expect(s.battleAi!.groups.map(g => [g.teams.length, g.target])).toEqual([[3, 1], [2, 1], [1, 1]]); // число: журнал «own groups»
    const first = JSON.parse(readFileSync(join(dir, 'trace.jsonl'), 'utf8').split('\n')[1]) as { f: number; men: Record<string, { x: number; y: number; caste: number }> };
    expect(first.f).toBe(1); // число: кадр 1
    const p = s.save.game.realm.provinces.items[PROV];
    const men = [...flat(p.men[0]), ...flat(p.men[AI])].filter(m => m.cur[0] > 0);
    const at = (v: number) => (v === 0xffff ? -1 : v); // число: 0xffff — без места (в записи −1)
    const ok = (m: Man) => { const o = first.men[String(m.index)]; return !!o && o.x === at(m.x) && o.y === at(m.y) && o.caste === m.caste; };
    expect(men.length).toBe(406); // число: 110 игрока + 296 ИИ
    expect(men.filter(m => !ok(m)).map(m => m.index)).toEqual([]);
  }, 120000);

  it('вызовы ГСЧ из Process по циклам автомата = эталону до первого цикла с пропущенным снимком, где эталон тратил ГСЧ', async () => {
    const { s, ctx, cs } = await enter();
    const { window, stop, got, exp, cycles, frames } = replayProcess(s, PROV, ctx, cs, dir, AI);
    const have = new Set(frames);
    const kc = cycles.findIndex(c => c[1] !== c[2]);
    const last = kc < 0 ? cycles.at(-1)! : cycles[kc - 1];
    console.log(`K1: окно — кадры 1…${window} (${stop}), вызовов Process ${exp.reduce((a, x) => a + x[1], 0)}; циклов ${cycles.length}, сходятся до кадра ${last[0]} (${last[2]} вызовов)`);
    expect(window).toBeGreaterThan(2000); // число: запись — кадры 0…2088
    expect(kc < 0 ? cycles.length : kc).toBeGreaterThanOrEqual(89); // число: чистых границ цикла совпало (кадры 1…1716)
    if (kc >= 0) {
      // объяснение расхождения: в этом цикле эталон тратил ГСЧ Process в кадре, снимка которого нет (порт исполняет то же
      // состояние на людях следующего снимка — K1: кадр 1732, состояние 5, один человек игрока погиб к кадру 1733)
      const from = cycles[kc - 1][0], to = cycles[kc][0];
      const lost = cs.filter(c => c.pf >= from && c.pf < to && !have.has(c.pf) && c.at.some(a => ['FUN_08060960'].includes(a.replace(/\+0x[0-9a-f]+$/, ''))));
      expect(lost.length).toBeGreaterThan(0);
    }
  }, 600000);

  it('захват (состояние 12, CaptureNext 0x80542d0): приказы «в здание» порта — те же люди и здания, что у эталона (destBld)', async () => {
    const { s, ctx, cs } = await enter();
    const orders: string[] = [], at: number[] = [];
    const wctx: SimContext = { ...ctx, battleOps: (st, p) => {
      const o = ctx.battleOps!(st, p)!;
      return { ...o, toBuilding: (m: Man, b: Building) => { orders.push(`${m.index}→${b.index}`); at.push(st.screen.kind === 'province' ? st.screen.frames : 0); o.toBuilding(m, b); } };
    } };
    replayProcess(s, PROV, wctx, cs, dir, AI);
    // эталон (records/capture-ai.json): захваты 474 Small Farm (№324, кадр 1006), 475 Small Barracks (№823, 1136), 477 Palace
    // (№881, 2058); destBld у человека — с кадров 1004 / 1133 / 2055, состояние 12 автомата эталона — в кадрах 1000 / 1130 / 2053
    // (снимок после него показывает 13): приказ дан там же, исполнен человеком позже
    expect(orders).toEqual(['324→474', '823→475', '881→477']);
    expect(at).toEqual([1000, 1130, 2053]); // число: кадры состояния 12
  }, 600000);
});
