// Критерии 3 и 8 этапа 8: бои «N на N» в порте против эталона кадр в кадр (куски Д1, З1).
// Записи — stages/8-combat/src/battles.py (кусок В): work/8-combat/battles/<B>/rep<k>/{meta.json, trace.jsonl}, старт —
// battles/<B>/start.tsg; враги ставились консолью в кадры записи — порт ставит их в те же кадры на те же клетки
// (tests/lib/battles.ts). Сравнение по каждому кадру трассы и каждому человеку: клетка, направление, режим, статус,
// действие (doing), HP, ST, опыт.
//
// Свободные параметры (их нет ни в трассе, ни в .tsg; у эталона их задаёт ГСЧ, который порт не воспроизводит):
// фаза анимации стояния каждого человека на кадр его появления (подбор из кандидатов, согласных с первым в трассе
// кадром логики человека — phaseCandidates, с учётом пропущенных кадров трассы) и сдвиг общего счётчика кадров (яд раз
// в 10 кадров; только где есть яд). Подбор — по первым 60 кадрам после появления каждой группы; дальше бой идёт сам.
//
// Причины, по которым бой расходится раньше конца записи (каждая доказывается, а не только «не раньше кадра»):
//  - ГСЧ, отскок не-бойца ближнего боя (лучник) от удара в Rest/Guard — MoveTo(x + trunc(9·Rnd − 4), …) (Man_TakeMeleeHit
//    0x8097860, mechanics §4.5): клетка случайна, ГСЧ порта и эталона разные (в трассе — первый кадр mode 0 у бойца без
//    приказа). Тест: всё совпадает до кадра удара (причина − 1).
//  - ГСЧ, «переминание» стоящего в Rest (FUN_0809c340 из cMan::Process, раз в 4 кадра: trunc(101·Rnd) = 0 → dir − 1;
//    mechanics §1.2): после боя победители стоят в Rest, и поворот на 1 у одной из сторон — чистый ГСЧ. Тест подставляет
//    исход эталона (направление из трассы) и проверяет, что больше ничего не расходится до конца записи; число
//    подстановок и их кадры — в выводе и в EXPECT.
//  - капитуляция: момент — счётчик trunc(20 + 31·Rnd) (ГСЧ); порт проверяет её ровно в кадре смены племени из трассы.
// Не объяснено (❓, scenarios.md С16): B4 р1 — в кадре 183 эталон не берёт результат осмотра «следить за целью»
// (FUN_08065b30, тип 6) у человека 284, порт берёт (запрос поставлен в 175, готов в 180). Тест доказывает, что это
// единственное расхождение до первой причины ГСЧ: при «не готов» у 284 в кадре 183 запись сходится до отскока @363.
// THEO_FULL — все повторы; обычный прогон — первый повтор каждого боя.
import { describe, expect, it } from 'vitest';
import { battleRecords, cloneSim, diff, fitPhases, frameOf, setPhase, simToSpawn, step, type Rec, type Sim } from './lib/battles.ts';
import { fightOf, liveOf } from '../src/combat/index.ts';

const FIT = 60; // число: окно подбора фаз после появления врагов, кадров
const LAST_ROW = 1; // число: последний кадр записи снимается во время выхода в Realm (поля пишутся) — не сравнивается
const REST = 6, STAND = 0xd, MOVE = 0; // число: mode 6 Rest, status 0xd стоит, mode 0 Move

/** Кадр первой «причины» в трассе: отскок (mode 0 у человека без приказа) или смена племени (капитуляция). */
function cause(rec: Rec): { frame: number; why: string } | null {
  const ids = [...rec.meta.own, ...rec.meta.foe].map(String);
  const tribe0 = new Map<string, number>();
  for (const r of rec.trace) {
    for (const id of ids) {
      const t = r.men[id];
      if (!t) continue;
      if (!tribe0.has(id)) tribe0.set(id, t.tribe);
      if (t.tribe !== tribe0.get(id)) return { frame: r.f, why: 'капитуляция' };
      if (r.f > rec.meta.frameOrder! && t.mode === MOVE) return { frame: r.f, why: 'отскок от удара (ГСЧ)' };
    }
  }
  return null;
}
const knockback = (rec: Rec): number | null => {
  for (const r of rec.trace) if (r.f > rec.meta.frameOrder! && Object.values(r.men).some(t => t.mode === MOVE)) return r.f;
  return null;
};

interface Fidget { f: number; id: number }
interface Result { first: number; firstWho: string; last: number; mism: number; total: number; deathsPort: Record<string, number>; ph: number[]; fidgets: Fidget[];
  /** в конце записи: живые свои и живые враги (не сдавшиеся — племя прежнее) */ own: number[]; foe: number[] }
interface Opts { /** «результат осмотра не готов» у человека перед кадром f (гипотеза для B4 р1) */ unready?: { f: number; id: number }[] }

/** Расхождение — «переминание» (FUN_0809c340): человек стоит в Rest/0xd с обеих сторон, doing 0, та же клетка, отличается
 *  только направление, и ровно на 1. */
function isFidget(keys: string[], p: { dir: number; mode: number; status: number; doing: number }, t: { dir: number; mode: number; status: number; doing: number }): boolean {
  if (keys.length !== 1 || keys[0] !== 'dir') return false;
  if (p.mode !== REST || t.mode !== REST || p.status !== STAND || t.status !== STAND || p.doing || t.doing) return false;
  const d = (t.dir - p.dir) & 7; // число: направления по модулю 8
  return d === 1 || d === 7; // число: ±1
}

async function prepared(rec: Rec): Promise<{ base: Sim; fids: number[]; ph: number[]; last: number }> {
  const base = await simToSpawn(rec);
  const last = rec.trace.at(-1)!.f - LAST_ROW;
  const { ids: fids, ph } = fitPhases(base, rec, [...rec.meta.own, ...rec.meta.foe], Math.min(last, rec.meta.frameOrder! + FIT));
  return { base, fids, ph, last };
}

function run(p: Awaited<ReturnType<typeof prepared>>, rec: Rec, o: Opts = {}): Result {
  const { base, fids, ph, last } = p;
  const ids = [...rec.meta.own, ...rec.meta.foe];
  const sim = cloneSim(base);
  fids.forEach((id, i) => { if (ph[i] >= 0) setPhase(sim.men.get(id)!, ph[i]); });
  const byF = new Map(rec.trace.map(r => [r.f, r]));
  let first = last, firstWho = '', mism = 0, total = 0;
  const deathsPort: Record<string, number> = {}, fidgets: Fidget[] = [];
  while (frameOf(sim) < last) {
    for (const u of o.unready ?? []) if (frameOf(sim) + 1 === u.f) fightOf(sim.men.get(u.id)!).look.ready = false;
    step(sim);
    const f = frameOf(sim), row = byF.get(f);
    for (const id of ids) {
      const m = sim.men.get(id);
      if (m && m.cur[0] <= 0 && deathsPort[id] === undefined) deathsPort[id] = f;
      const t = row?.men[String(id)];
      if (!t || !m) continue;
      total++;
      const d = diff(m, t);
      if (!d.length) continue;
      const rt = liveOf(m).rt;
      if (isFidget(d, { dir: m.dir, mode: rt.mode, status: rt.status, doing: m.doing }, t)) { m.dir = t.dir; fidgets.push({ f, id }); continue; } // подстановка исхода ГСЧ эталона
      mism++;
      if (f < first) { first = f; firstWho = `${id}:${d.join(',')}`; }
    }
  }
  const alive = (id: number, tribe: number) => { const m = sim.men.get(id); return !!m && m.cur[0] > 0 && m.doing !== 10 && m.tribe === tribe; }; // число: doing 10 — призрак
  const own = rec.meta.own.filter(id => alive(id, 0)), foe = rec.meta.foe.filter(id => alive(id, rec.trace.find(x => x.men[String(id)])!.men[String(id)].tribe));
  return { first, firstWho, last, mism, total, deathsPort, ph, fidgets, own, foe };
}

/** Ожидания по записям (прогон 2026-11-14, кусок З1). end — кадр в кадр до конца записи; fidgets — кадры подстановок
 *  «переминания» (ГСЧ); cause — совпадает до причины (отскок); B4 р1 — см. шапку. */
const EXPECT: Readonly<Record<string, { fidgets?: string[]; b4?: { first: number; who: string; unready: { f: number; id: number } } }>> = {
  'B2/3': { fidgets: ['317:298', '321:311'] }, // число: кадр:человек — после победы врагов (все свои мертвы @299) повороты 298 и 311
  'B5/2': { fidgets: ['233:280'] }, // число: после победы своего (@220) поворот 280 (у порта, у эталона — нет)
  'B5/3': { fidgets: ['214:280'] }, // число: после победы своего (@201) поворот 280 (у порта, у эталона — нет)
  'B4/1': { b4: { first: 185, who: '284:dir', unready: { f: 183, id: 284 } } }, // число: кадр расхождения, кадр и человек гипотезы
};

const all = battleRecords();
const recs = process.env.THEO_FULL ? all : all.filter(r => r.meta.rep === 1);
describe.skipIf(!recs.length)('бои против эталона (критерии 3, 8): кадр в кадр до конца записи или до доказанной причины', () => {
  it.each(recs.map(r => [`${r.meta.battle}/rep${r.meta.rep} ${r.meta.desc}`, r] as const))('%s', async (_n, rec) => {
    const p = await prepared(rec);
    const key = `${rec.meta.battle}/${rec.meta.rep}`, exp = EXPECT[key] ?? {};
    const r = run(p, rec);
    const c = cause(rec), kb = knockback(rec);
    const deaths = Object.entries(rec.meta.deaths).map(([id, f]) => `${id}@${f}/${r.deathsPort[id] ?? '—'}`).join(' ');
    console.log(`${key}: кадры ${rec.meta.frameOrder}…${r.last}, первое расхождение ${r.first === r.last ? 'нет' : `${r.first} (${r.firstWho})`}` +
      `, причина ${c ? `${c.why} @${c.frame}` : 'нет'}, переминаний подставлено ${r.fidgets.map(x => `${x.f}:${x.id}`).join(' ') || '0'}` +
      `, несовпавших (кадр·человек) ${r.mism}/${r.total}; смерти эталон/порт ${deaths}; живы в конце эталон/порт: свои ${rec.meta.survivors.own.join(',')}/${r.own.join(',')}` +
      `, враги ${rec.meta.survivors.foe.join(',')}/${r.foe.join(',')}; фазы ${r.ph.join(',')}`);
    expect(r.fidgets.map(x => `${x.f}:${x.id}`)).toEqual(exp.fidgets ?? []);
    if (exp.b4) {
      // ❓ остаток: расходится ровно здесь и ровно этот человек…
      expect([r.first, r.firstWho]).toEqual([exp.b4.first, exp.b4.who]);
      // …а если у него в кадре 183 результат осмотра не готов (как у эталона), запись сходится до первого отскока (ГСЧ)
      const h = run(p, rec, { unready: [exp.b4.unready] });
      console.log(`${key} при «осмотр 284 не готов @183»: первое расхождение ${h.first} (${h.firstWho}), отскок @${kb}; живы в конце свои ${h.own.join(',')}, враги ${h.foe.join(',')}`);
      expect(h.first).toBeGreaterThanOrEqual(kb! - 1);
      // смерти до отскока — те же кадры (исход до причины ГСЧ совпал)
      for (const [id, f] of Object.entries(rec.meta.deaths)) if (f < kb!) expect(h.deathsPort[id]).toBe(f);
      return;
    }
    if (kb === null) {
      expect(r.first).toBe(r.last); // весь бой кадр в кадр (с подстановкой «переминаний»)
      expect(r.deathsPort).toEqual(Object.fromEntries(Object.entries(rec.meta.deaths).map(([id, f]) => [id, f]))); // потери — те же люди в те же кадры
      if (!c || c.frame > r.last) expect([r.own, r.foe]).toEqual([rec.meta.survivors.own, rec.meta.survivors.foe]); // исход: кто жив в конце
    } else {
      expect(r.first).toBeGreaterThanOrEqual(kb - 1); // совпадает до отскока (кадр удара — на 1 раньше смены режима)
      for (const [id, f] of Object.entries(rec.meta.deaths)) if (f < kb) expect(r.deathsPort[id]).toBe(f); // смерти до причины — те же кадры
    }
  }, 900_000);
});
