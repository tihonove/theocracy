// cBattleAI::Process против эталона по кадрам (этап 17, кусок В2): записи боя с ГСЧ-шимом B1–B3
// (work/17-ai-tactics/battle/B*/: start.tsg, rnd.jsonl — каждый вызов ГСЧ с цепочкой вызывающих, trace.jsonl — люди по кадрам).
// Вход порта повторяет вход эталона (ГСЧ — состояние эталона перед SpawnArmy, PlaceWorkers и Init из rnd.jsonl; подготовку
// карты и радар порт не делает), затем повтор Process по снимкам trace (tests/lib/ai-tactics-replay.ts): число вызовов ГСЧ из
// Process по кадрам — пока у эталона не появился живой человек ИИ, которого у порта нет.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadGame, placeEntryMen, placeVoidMen, type Man } from '../src/core/index.ts';
import { aiDescr, placeWorkers, spawnArmy } from '../src/ai/index.ts';
import { battleInit, battleSetup } from '../src/ai/tactics/index.ts';
import { tacticsCtx } from './lib/ai-tactics.ts';
import { before, calls, replayProcess } from './lib/ai-tactics-replay.ts';
import { workDir } from './lib/data.ts';
import { flat } from './lib/realm-oracle.ts';

const PROV = 31; // число: Axocopan
const PROV_AI = 1; // число: племя Axocopan
const dir = (b: string) => join(workDir(), '17-ai-tactics/battle', b);
const has = (b: string) => ['start.tsg', 'rnd.jsonl', 'trace.jsonl'].every(f => existsSync(join(dir(b), f)));

const WORKER_CTORS = ['Farmer', 'Woodc', 'Miner', 'Kezmuves', 'Slave'].map(c => `cMan_${c}::cMan_${c}`);
interface TM { x: number; y: number; caste: number }
async function run(b: string) {
  const cs = calls(dir(b));
  const s = loadGame(new Uint8Array(readFileSync(join(dir(b), 'start.tsg'))));
  s.rng.main = before(cs, 'cEmpireAI::SpawnArmy')!;
  const ctx = await tacticsCtx(s, PROV);
  const ai = s.save.game.empireAI[1]!, d = aiDescr(ctx, 1)!; // число: Axocopan
  spawnArmy(s, ai, d, PROV, ctx);
  // PlaceWorkers (FUN_08051000 — в цепочке без имени): ГСЧ перед первым конструктором рабочего/раба (между — подготовка карты)
  const pw = before(cs, WORKER_CTORS);
  if (pw) Object.assign(s.rng.main, pw);
  placeWorkers(s, ai, d, PROV, ctx);
  battleSetup(s, PROV, ctx);
  placeVoidMen(s.save, PROV, ctx.terrain!(PROV)!, t => t < 8 && t !== s.save.game.playerTribe); // число: племена 0…7
  const initAt = before(cs, 'FUN_08061540')!; // CollectOwn
  const initOk = initAt.count === s.rng.main.count && initAt.x === s.rng.main.x;
  if (!initOk) console.log(b, 'init rng: эталон', initAt.count, 'порт', s.rng.main.count);
  if (!pw) Object.assign(s.rng.main, initAt); // рабочих нет — между SpawnArmy и Init только подготовка карты (не порт)
  battleInit(s, PROV, ctx);
  placeEntryMen(s.save, PROV, ctx.battleOps!(s, PROV)!);
  return { s, cs, ctx, initOk };
}

describe.each(['B1', 'B2', 'B3'].filter(has))('%s: Process по кадрам', b => {
  it('вход: ГСЧ перед Init = эталону; люди ИИ и игрока на кадре 1 — те же клетки', async () => {
    const { s, initOk } = await run(b);
    expect(initOk).toBe(b !== 'B1'); // B1: рабочих нет — ГСЧ перед Init подставлен (подготовка карты — не порт)
    const first = JSON.parse(readFileSync(join(dir(b), 'trace.jsonl'), 'utf8').split('\n').find(l => l.startsWith('{"f":') && !l.startsWith('{"f":0,')) ?? '{"men":{}}') as { f: number; men: Record<string, TM> };
    const p = s.save.game.realm.provinces.items[PROV];
    const men = [...flat(p.men[0]), ...flat(p.men[1])].filter(m => m.cur[0] > 0);
    const at = (v: number) => (v === 0xffff ? -1 : v); // число: 0xffff — без места (в записи −1)
    const ok = (m: Man) => { const o = first.men[String(m.index)]; return !!o && o.x === at(m.x) && o.y === at(m.y) && o.caste === m.caste; };
    const same = men.filter(ok).length;
    const bad = men.filter(m => !ok(m));
    if (bad.length) console.log(b, 'кадр', first.f, 'не там', bad.slice(0, 6).map(m => { const o = first.men[String(m.index)]; return `${m.index}:${m.tribe}:${m.caste}:${m.x},${m.y}/${o ? `${o.caste}:${o.x},${o.y}` : '-'}`; }).join(' '));
    expect(same).toBe(men.length);
  }, 120000);

  it('вызовы ГСЧ из Process по кадрам = эталону, пока состав живых людей ИИ тот же', async () => {
    const { s, cs, ctx } = await run(b);
    const { window, stop, got, exp } = replayProcess(s, PROV, ctx, cs, dir(b), PROV_AI);
    console.log(`${b}: окно — кадры 1…${window} (${stop}), кадров с вызовами Process ${exp.length}, вызовов ${exp.reduce((a, x) => a + x[1], 0)}`);
    const k = got.findIndex((g, i) => g[1] !== exp[i][1]); if (k >= 0) console.log(b, 'diff', JSON.stringify(got.slice(Math.max(0, k - 2), k + 3)), JSON.stringify(exp.slice(Math.max(0, k - 2), k + 3)));
    expect(window).toBeGreaterThan(0);
    expect(got).toEqual(exp);
  }, 300000);
});
