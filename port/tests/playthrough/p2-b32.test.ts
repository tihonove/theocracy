// Этап 30, критерий 3 (хвост критерия 7, ❓ К1): бой в 32 БЕЗ подмостков — эталон (play2_oracle.py b32: Load c1/arr как есть —
// 24 воина игрока у входа 32, армия Axocopan своя → правый клик по 32 → боевой ИИ без приказов до «Battle situation end»)
// против порта от того же arr.tsg (b32/before.tsg): вход → кадры до конца боя. Сверка: длина боя в кадрах провинции (у эталона —
// флаги провинции по кадрам frames.jsonl: hostilesPresent 1 → 0 — свои перебиты, battleSituation 1 → 0 — конец боя после
// отсчёта окна итогов), исход (поражение: все свои мертвы, 32 у Axocopan), ГСЧ по кадрам (снимки памяти эталона).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isAlive, provinceMen } from './lib/control.ts';
import { apply, chunkRecord, frames, hasPlay, playDir, playState, playWorld, PLAY30, setPlaySource } from './lib/play.ts';

setPlaySource(PLAY30);
const PROV = 32, LIMIT = 9000; // число: Mirror of Kauni; предел кадров (e2e landing-game — тоже 9000)

interface Row { f: number; rng: { count: number }; prov: { battleSituation: number; hostilesPresent: number } }

/** Кадры эталона: первый кадр, где флаг сменился с 1 на 0 (снимки — не каждый кадр: берётся первый снимок с 0). */
export function oracleBattle(chunk: string): { enter: number; ownDead: number; end: number; rows: Row[] } {
  const rows = readFileSync(join(playDir(chunk), 'frames.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l) as Row);
  const first = (k: 'battleSituation' | 'hostilesPresent') => rows.find((r, i) => i > 0 && r.prov[k] === 0 && rows[i - 1].prov[k] === 1)?.f ?? -1;
  return { enter: rows[0].f, ownDead: first('hostilesPresent'), end: first('battleSituation'), rows };
}

/** Порт: Load «до» куска → вход в 32 → кадры до конца боя; ГСЧ после каждого кадра k (k — номер кадра провинции, как счётчик
 *  эталона: снимок эталона в кадре f берётся до его вызовов ГСЧ — равен порту после кадра f − 1). */
async function portBattle(chunk: string) {
  const s = playState(chunk, 'before.tsg');
  const w = await playWorld(s, [PROV]);
  apply(s, [{ type: 'enterProvince', province: PROV }], w); // вход и кадр 1 (такт входа — тоже кадр провинции, как у эталона)
  // этап 42: номер кадра — счётчик кадров провинции порта (после такта входа — 1), было k = такт после входа (на 1 меньше —
  // отсюда «c2 на кадр раньше», З-6: конец боя c2 у порта и эталона — кадр 1458)
  const rng = new Map<number, number>([[1, s.rng.main.count]]);
  let ownDead = -1, end = -1;
  for (let k = 2; k <= LIMIT && end < 0; k++) {
    const r = frames(s, 1, w);
    rng.set(k, s.rng.main.count);
    if (ownDead < 0 && !provinceMen(s.save.game.realm.provinces.items[PROV]).some(m => m.tribe === 0 && isAlive(m))) ownDead = k;
    if (r.ev.some(e => e.type === 'battleEnd')) end = k;
  }
  const o = oracleBattle(chunk);
  // снимок эталона в кадре f (счётчик f): в паузе cProvince::Do (cSyncSystem::Sleep после контрольной суммы кадра f + 1, до
  // `incl`) — порт после кадра f + 1; снимок посреди тела кадра f + 1 (снимки frames.jsonl — без проверки «ГСЧ не менялся») —
  // между портом после f + 1 и после f + 2 (этап 42: «совпал» — count в этих границах; было — равенство, отсюда доля 0,7…0,87)
  const hit = (r: Row) => { const a = rng.get(r.f), z = rng.get(r.f + 2); return a !== undefined && z !== undefined && a <= r.rng.count && r.rng.count <= z; };
  const share = (a: number, b: number) => { const rs = o.rows.filter(r => r.f >= a && r.f < b); return rs.length ? rs.filter(hit).length / rs.length : 0; };
  return { s, o, rng, ownDead, end, share, lastHit: o.rows.filter(hit).at(-1)?.f ?? -1 };
}

describe.skipIf(!hasPlay('b32', 'frames.jsonl'))('бой в 32 без подмостков (24 воина против армии Axocopan)', () => {
  it('исход и длина боя порта против эталона; ГСЧ по кадрам (мерка — c2, бой кадр в кадр)', async () => {
    const x = chunkRecord('b32').extra;
    expect(x.battleEnded).toBe(true);
    expect(x.ownersAfter[PROV]).toBe(1); // число: 32 осталась у Axocopan
    expect(Object.entries(x.end.by as Record<string, number>).filter(([k]) => k.startsWith('0:') && k.endsWith(':alive'))).toEqual([]); // свои — все мертвы
    // мерка: c2 (подмостки: армия 6) — бой кадр в кадр с эталоном (combat-rng-exact, rndshim этапа 26); здесь — по снимкам памяти
    const c2 = await portBattle('c2');
    const b = await portBattle('b32');
    const fmt = (r: typeof b) => `эталон: вход ${r.o.enter}, свои перебиты ${r.o.ownDead}, конец ${r.o.end}; порт: ${r.ownDead}, ${r.end}; ГСЧ входа ${r.rng.get(r.o.enter)}/${r.o.rows[0].rng.count}; доля снимков ГСЧ по 400 кадров: ${[0, 400, 800, 1200, 1600, 2000, 2400].map(a => r.share(a, a + 400).toFixed(2)).join(' ')}; последнее совпадение — ${r.lastHit}`;
    console.log(`c2: ${fmt(c2)}\nb32: ${fmt(b)}`);
    expect([b.o.enter, b.o.ownDead, b.o.end]).toEqual(B32.oracle);
    // этап 42 (Б-1 закрыт): свои перебиты в теле кадра 2308 — флаг hostilesPresent эталона считается в начале тела следующего
    // кадра (FUN_081d7e40, шаг 4), поэтому у эталона 1 → 0 в кадре 2309; конец боя — тот же кадр 2358
    expect([b.ownDead + 1, b.end]).toEqual([b.o.ownDead, b.o.end]);
    expect(b.rng.get(b.o.enter)).toBe(b.o.rows[0].rng.count); // ГСЧ входа = эталону (подготовка карты, армия людьми — этап 26)
    // доля совпавших снимков ГСЧ (снимки памяти frames.jsonl, не rndshim): кадр в кадр — у c2 и у b32 до конца боя; кадр в кадр по
    // каждому вызову ГСЧ — tests/b42-battle-end.test.ts (rndshim)
    for (const r of [c2, b]) for (let a = 0; a + 400 <= r.o.end; a += 400) expect(r.share(a, a + 400), `${a}`).toBeGreaterThan(0.95); // число: кадров в окне; доля
    expect(b.lastHit).toBeGreaterThanOrEqual(b.o.end - 2); // число: последнее совпадение — у конца боя (снимку f нужен порт после f + 2)
    expect(b.s.save.game.realm.provinces.items[PROV].owner).toBe(1); // число: Axocopan
    expect(c2.end - c2.o.end).toBe(0); // этап 42 (З-6): конец боя c2 — тот же кадр (было −1: номер кадра порта считался от такта после входа)
  }, 900_000);
});
/** Числа прогона (out/scenarios.md, «Бой в 32 без подмостков»). */
const B32 = { oracle: [34, 2309, 2358] }; // число: кадры провинции (вход, свои перебиты, конец)
