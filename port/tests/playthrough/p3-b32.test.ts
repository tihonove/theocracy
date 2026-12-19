// Этап 49, критерий 3: бой b32 без подмостков (как p2-b32 этапа 30) — против новой съёмки эталона (play3_oracle.py b32).
// Дальше — текст этапа 30.
// Этап 30, критерий 3 (хвост критерия 7, ❓ К1): бой в 32 БЕЗ подмостков — эталон (play2_oracle.py b32: Load c1/arr как есть —
// 24 воина игрока у входа 32, армия Axocopan своя → правый клик по 32 → боевой ИИ без приказов до «Battle situation end»)
// против порта от того же arr.tsg (b32/before.tsg): вход → кадры до конца боя. Сверка: длина боя в кадрах провинции (у эталона —
// флаги провинции по кадрам frames.jsonl: hostilesPresent 1 → 0 — свои перебиты, battleSituation 1 → 0 — конец боя после
// отсчёта окна итогов), исход (поражение: все свои мертвы, 32 у Axocopan), ГСЧ по кадрам (снимки памяти эталона).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isAlive, provinceMen } from './lib/control.ts';
import { apply, chunkRecord, frames, hasPlay, playDir, playState, playWorld, PLAY49, setPlaySource } from './lib/play.ts';

setPlaySource(PLAY49);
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
  apply(s, [{ type: 'enterProvince', province: PROV }], w);
  const rng = new Map<number, number>([[0, s.rng.main.count]]);
  let ownDead = -1, end = -1, flagOff = -1;
  for (let k = 1; k <= LIMIT && end < 0; k++) {
    const r = frames(s, 1, w);
    rng.set(k, s.rng.main.count);
    // флаг hostilesPresent порта (FUN_081d7e40, шаг 4 кадра — combat/battle.ts): кадр, в котором он впервые снят
    const hp = (s.save.game.realm.provinces.items[PROV] as { combat?: { battle?: { hostiles: boolean } } }).combat?.battle?.hostiles;
    if (flagOff < 0 && k > 1 && hp === false) flagOff = k;
    if (ownDead < 0 && !provinceMen(s.save.game.realm.provinces.items[PROV]).some(m => m.tribe === 0 && isAlive(m))) ownDead = k;
    if (r.ev.some(e => e.type === 'battleEnd')) end = k;
  }
  const o = oracleBattle(chunk);
  const hit = (r: Row) => rng.get(r.f - 1) === r.rng.count || rng.get(r.f) === r.rng.count; // снимок до или после вызовов кадра
  const share = (a: number, b: number) => { const rs = o.rows.filter(r => r.f >= a && r.f < b); return rs.length ? rs.filter(hit).length / rs.length : 0; };
  const hits = (a: number, b: number): [number, number] => { const rs = o.rows.filter(r => r.f >= a && r.f < b); return [rs.filter(hit).length, rs.length]; };
  return { s, o, rng, ownDead, end, flagOff, share, hits, lastHit: o.rows.filter(hit).at(-1)?.f ?? -1 };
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
    const fmt = (r: typeof b) => `эталон: вход ${r.o.enter}, свои перебиты ${r.o.ownDead}, конец ${r.o.end}; порт: ${r.ownDead}, ${r.end}; ГСЧ входа ${r.rng.get(r.o.enter - 1)}/${r.o.rows[0].rng.count}; доля снимков ГСЧ по 400 кадров: ${[0, 400, 800, 1200, 1600, 2000, 2400].map(a => r.share(a, a + 400).toFixed(2)).join(' ')}; последнее совпадение — ${r.lastHit}`;
    console.log(`c2: ${fmt(c2)}\nb32: ${fmt(b)}; флаг hostiles порта снят в кадре ${b.flagOff}; снимков с 2000: ${b.hits(2000, LIMIT).join(' из ')}`);
    expect([b.o.enter, b.o.ownDead, b.o.end]).toEqual(B32.oracle);
    expect([b.ownDead, b.end]).toEqual(B32.port);
    // этап 77, звено 1 (combat/move.ts requestRoute — путь строевого командира с отрядом без проверки «зажат», FUN_08153360 📖):
    // бой порта идёт за эталоном до конца. Флаг hostilesPresent порта снят в кадре o.ownDead − 1 — снимок эталона в кадре f
    // берётся до вызовов кадра f, т. е. видит флаг после кадра f − 1: совпало ✅ (порт «свои перебиты» — последний свой умер в
    // кадре 2307 после шага 4, флаг снимается шагом 4 следующего кадра). Конец боя на кадр раньше эталона — мерка c2 (ниже)
    expect(b.flagOff).toBe(b.o.ownDead - 1);
    expect(b.end - b.o.end).toBe(-1); // число: как c2 — battleEnd порта в кадре отсчёта 0
    expect(b.rng.get(b.o.enter - 1)).toBe(b.o.rows[0].rng.count); // ГСЧ входа = эталону (подготовка карты, армия людьми — этап 26)
    // доля совпавших снимков: c2 (кадр в кадр) — 0,84…0,87 до последних кадров; b32 до кадра 2000 — 0,70…0,80 (за эталоном).
    // Этап 77, звено 1: было — с 2000 доля 0,09 и 0 (последние ~300 кадров порт шёл своим ГСЧ), стало — 187 из 247 снимков до конца боя
    expect(c2.share(0, 1200)).toBeGreaterThan(0.8); // число: мерка кадр в кадр
    expect(b.share(0, 2000)).toBeGreaterThan(0.6); // число: за эталоном
    // разошлись: точное число совпавших снимков этой съёмки (у этапа 30 был порог доли < 0,1 по его снимкам — 0,09; доля
    // зависит от того, в какие кадры скрипт снял память, поэтому здесь не порог, а ровно столько; последнее совпадение — lastHit)
    expect(b.hits(2000, LIMIT)).toEqual(B32.hitsAfter2000);
    expect(b.lastHit).toBe(B32.lastHit);
    expect(b.s.save.game.realm.provinces.items[PROV].owner).toBe(1); // число: Axocopan
    expect(c2.end - c2.o.end).toBe(-1); // число: c2 — конец боя на кадр раньше эталона (событие battleEnd порта — в кадре отсчёта 0)
  }, 900_000);
});
/** Числа прогона (out/scenarios.md, «Бой в 32 без подмостков»). */
// этап 77, звено 1: порт было [2319, 2369] → стало [2307, 2357] (эталон 2309/2358: флаг и конец — кадр в кадр, см. тест);
// lastHit было 2218 → стало 2358 (= конец боя эталона); hitsAfter2000 было [31, 247] → стало [187, 247]
const B32 = { oracle: [35, 2309, 2358], port: [2307, 2357], lastHit: 2358, hitsAfter2000: [187, 247] }; // число: кадры провинции (новая съёмка: первый снимок входа — кадр 35, у этапа 30 — 34; последнее совпадение ГСЧ — по снимкам скрипта)
