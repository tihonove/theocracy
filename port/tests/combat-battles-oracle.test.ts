// Критерии 3 и 8 этапа 8: бои «N на N» в порте против эталона кадр в кадр (кусок Д1).
// Записи — stages/8-combat/src/battles.py (кусок В): work/8-combat/battles/<B>/rep<k>/{meta.json, trace.jsonl}, старт —
// battles/<B>/start.tsg; враги ставились консолью в кадры записи — порт ставит их в те же кадры на те же клетки
// (tests/lib/battles.ts). Сравнение по каждому кадру трассы и каждому человеку: клетка, направление, режим, статус,
// действие (doing), HP, ST, опыт.
//
// Свободные параметры (их нет ни в трассе, ни в .tsg; у эталона их задаёт ГСЧ, который порт не воспроизводит):
// фаза анимации стояния каждого человека на кадр появления врагов (подбор из кандидатов, согласных с первым в трассе
// кадром логики человека — phaseCandidates) и сдвиг общего счётчика кадров (яд раз в 10 кадров; только где есть яд).
// Подбор — по первым 60 кадрам после появления врагов; дальше бой идёт сам.
//
// Причины, по которым бой расходится раньше конца записи (объяснены, проверяются как «совпадает до причины»):
//  - ГСЧ: отскок не-бойца ближнего боя (лучник) от удара в Rest/Guard — MoveTo(x + trunc(9·Rnd − 4), …) (Man_TakeMeleeHit,
//    mechanics §4.5): клетка случайна, ГСЧ порта и эталона разные (в трассе — первый кадр mode 0 у бойца без приказа);
//  - капитуляция (кусок Д2: переход людей не сделан) и её момент — счётчик trunc(20 + 31·Rnd) (в трассе — смена племени).
// Не объяснено до конца (остаток, ❓): B2 rep3 и B4 (все повторы) расходятся раньше причины — у B2 rep3 двое врагов
// получают цель на кадр раньше (осмотр готов раньше: число вызовов сервера осмотра за кадр зависит от сравнения цен
// очередей пути и осмотра прошлого кадра, mechanics §1.1 шаг 18 — цена запросов пути у порта сверена не полностью),
// у B4 — путь к движущейся цели в толпе (грубый путь из одного шага вместо точного, человек встаёт на кадр). Смерти в B4
// при этом совпадают по кадрам (±1) у большинства. Для них тест держит нижнюю границу (регрессия), числа — scenarios.md.
// THEO_FULL — все повторы; обычный прогон — первый повтор каждого боя.
import { describe, expect, it } from 'vitest';
import { battleRecords, cloneSim, diff, fitPhases, frameOf, setPhase, simToSpawn, step, type Rec } from './lib/battles.ts';

const FIT = 60; // число: окно подбора фаз после появления врагов, кадров
const LAST_ROW = 1;
/** Остаток (см. шапку): кадр первого расхождения не раньше этого. */
const KNOWN: Readonly<Record<string, number>> = { 'B2/3': 147, 'B4/1': 185, 'B4/2': 264, 'B4/3': 250 }; // число: кадры первого расхождения (прогон 2026-11-13) // число: последний кадр записи снимается во время выхода в Realm (поля пишутся) — не сравнивается

/** Кадр первой «причины» в трассе: отскок (mode 0 у человека без приказа) или смена племени (капитуляция). */
function cause(rec: Rec): { frame: number; why: string } | null {
  const ids = [...rec.meta.own, ...rec.meta.foe].map(String);
  const tribe0 = new Map<string, number>();
  for (const r of rec.trace) {
    for (const id of ids) {
      const t = r.men[id];
      if (!t) continue;
      if (!tribe0.has(id)) tribe0.set(id, t.tribe);
      if (t.tribe !== tribe0.get(id)) return { frame: r.f, why: 'капитуляция (Д2)' };
      if (r.f > rec.meta.frameOrder! && t.mode === 0) return { frame: r.f, why: 'отскок от удара (ГСЧ)' }; // число: mode 0 — Move
    }
  }
  return null;
}

interface Result { first: number; last: number; mism: number; total: number; deathsPort: Record<string, number> }
async function run(rec: Rec): Promise<Result & { ph: number[] }> {
  const base = await simToSpawn(rec);
  const ids = [...rec.meta.own, ...rec.meta.foe];
  const last = rec.trace.at(-1)!.f - LAST_ROW;
  const { ids: fids, ph } = fitPhases(base, rec, ids, Math.min(last, rec.meta.frameOrder! + FIT));
  const sim = cloneSim(base);
  fids.forEach((id, i) => { if (ph[i] >= 0) setPhase(sim.men.get(id)!, ph[i]); });
  const byF = new Map(rec.trace.map(r => [r.f, r]));
  let first = last, mism = 0, total = 0;
  const deathsPort: Record<string, number> = {};
  while (frameOf(sim) < last) {
    step(sim);
    const f = frameOf(sim), row = byF.get(f);
    for (const id of ids) {
      const m = sim.men.get(id);
      if (m && m.cur[0] <= 0 && deathsPort[id] === undefined) deathsPort[id] = f;
      const t = row?.men[String(id)];
      if (!t || !m) continue;
      total++;
      if (diff(m, t).length) { mism++; if (f < first) first = f; }
    }
  }
  return { first, last, mism, total, deathsPort, ph };
}

const all = battleRecords();
const recs = process.env.THEO_FULL ? all : all.filter(r => r.meta.rep === 1);
describe.skipIf(!recs.length)('бои против эталона (критерии 3, 8): кадр в кадр до конца записи или до объяснённой причины', () => {
  it.each(recs.map(r => [`${r.meta.battle}/rep${r.meta.rep} ${r.meta.desc}`, r] as const))('%s', async (_n, rec) => {
    const r = await run(rec);
    const c = cause(rec);
    const deaths = Object.entries(rec.meta.deaths).map(([id, f]) => `${id}@${f}/${r.deathsPort[id] ?? '—'}`).join(' ');
    console.log(`${rec.meta.battle}/rep${rec.meta.rep}: кадры ${rec.meta.frameOrder}…${r.last}, первое расхождение ${r.first === r.last ? 'нет' : r.first}` +
      `, причина ${c ? `${c.why} @${c.frame}` : 'нет'}, несовпавших (кадр·человек) ${r.mism}/${r.total}; смерти эталон/порт ${deaths}; фазы ${r.ph.join(',')}`);
    const known = KNOWN[`${rec.meta.battle}/${rec.meta.rep}`];
    if (known !== undefined) expect(r.first).toBeGreaterThanOrEqual(known);
    else if (!c || c.frame > r.last) expect(r.first).toBe(r.last); // весь бой кадр в кадр
    else expect(r.first).toBeGreaterThanOrEqual(c.frame - 1); // совпадает до причины (кадр удара — на 1 раньше смены режима)
  }, 600_000);
});
