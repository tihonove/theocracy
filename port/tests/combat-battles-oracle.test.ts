// Критерии 3 и 8 этапа 8: бои «N на N» в порте против эталона кадр в кадр (куски Д1, З1, И).
// Записи — stages/8-combat/src/battles.py (кусок В): work/8-combat/battles/<B>/rep<k>/{meta.json, trace.jsonl}, старт —
// battles/<B>/start.tsg; досъёмка B4x (кусок И, battles_x.py) — тот же старт B4, в трассе ещё кадр анимации, запросы
// осмотра, очередь и цены шага 18, путь. Враги ставились консолью в кадры записи — порт ставит их в те же кадры на те же
// клетки (tests/lib/battles.ts). Сравнение по каждому кадру трассы и каждому человеку: клетка, направление, режим, статус,
// действие (doing), HP, ST, опыт; в B4x — ещё «глубокое»: кадр анимации, запрос осмотра (в очереди, задержка, готов,
// найденный), очередь сервера осмотра по порядку, цены DAT_0865aa84/88, цель погони targetX/Y, путь (с р8).
//
// Свободные параметры (их нет ни в трассе B1…B9, ни в .tsg; у эталона их задаёт ГСЧ, который порт не воспроизводит):
// фаза анимации стояния каждого человека на кадр его появления (подбор из кандидатов, согласных с первым в трассе
// кадром логики человека — phaseCandidates, с учётом пропущенных кадров трассы) и сдвиг общего счётчика кадров (яд раз
// в 10 кадров; только где есть яд). Подбор — по первым 60 кадрам после появления каждой группы; дальше бой идёт сам.
// В B4x подбора нет: фаза — кадр анимации из трассы (recordPhases).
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
// Бывший остаток B4 р1 @185 (человек 284) — ошибка порта, исправлена (кусок И): жадная прямая FUN_0814f540/FUN_08151a10
// пересчитывает план (FUN_0814eea0) только после шага в обход, порт пересчитывал каждый шаг. Доказано на B4x р7 и р11
// (враги в тот же кадр 134, что в B4 р1: трасса совпадает со старой до появления второй группы): путь 284 в кадре 183 у
// эталона [1,2,4,5,4,3] — теперь и у порта; ни задержка осмотра, ни 30 мс настенного времени тут ни при чём (в B4x число
// вызовов сервера осмотра в каждом кадре = порту).
// THEO_FULL — все повторы; обычный прогон — первый повтор каждого боя (и B4x р1).
import { describe, expect, it } from 'vitest';
import { battleRecords, cloneSim, diff, fitPhases, frameOf, hasAnim, recordPhases, setPhase, simToSpawn, step, type Rec, type Row, type Sim, type TMan } from './lib/battles.ts';
import { fightOf, liveOf, provLive } from '../src/combat/index.ts';
import type { Man } from '../src/core/index.ts';

const FIT = 60; // число: окно подбора фаз после появления врагов, кадров
const LAST_ROW = 1; // число: последний кадр записи снимается во время выхода в Realm (поля пишутся) — не сравнивается
const REST = 6, STAND = 0xd, MOVE = 0; // число: mode 6 Rest, status 0xd стоит, mode 0 Move
const HOME = 25; // число: провинция боёв (battles.py)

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
  /** в конце записи: живые свои и живые враги (не сдавшиеся — племя прежнее) */ own: number[]; foe: number[];
  /** B4x: первый кадр «глубокого» расхождения (осмотр, очередь, цены шага 18, цель, путь, кадр анимации) */ deep: number; deepWho: string; deepRows: number }

/** Расхождение — «переминание» (FUN_0809c340): человек стоит в Rest/0xd с обеих сторон, doing 0, та же клетка, отличается
 *  только направление, и ровно на 1. */
function isFidget(keys: string[], p: { dir: number; mode: number; status: number; doing: number }, t: { dir: number; mode: number; status: number; doing: number }): boolean {
  if (keys.length !== 1 || keys[0] !== 'dir') return false;
  if (p.mode !== REST || t.mode !== REST || p.status !== STAND || t.status !== STAND || p.doing || t.doing) return false;
  const d = (t.dir - p.dir) & 7; // число: направления по модулю 8
  return d === 1 || d === 7; // число: ±1
}

/** «Глубокое» сравнение кадра B4x: что у порта не так, как в памяти эталона (пусто — всё то же). Живые люди. */
function deepDiff(sim: Sim, row: Row, ids: number[]): string[] {
  const out: string[] = [];
  const pc = provLive(sim.s.save.game.realm.provinces.items[HOME]);
  if (row.rs !== undefined && ((pc.routeSpent ?? 0) !== row.rs || (pc.lookSpent ?? 0) !== row.la)) out.push(`цены rs/la ${pc.routeSpent}/${pc.lookSpent} ≠ ${row.rs}/${row.la}`);
  if (row.queue && (pc.looks ?? []).join() !== row.queue.join()) out.push(`очередь осмотра [${pc.looks}] ≠ [${row.queue}]`);
  for (const id of ids) {
    const m = sim.men.get(id), t = row.men[String(id)];
    if (!m || !t || t.hp <= 0) continue;
    const d = manDeep(m, t, pc.looks ?? []);
    if (d.length) out.push(`${id}:${d.join(',')}`);
  }
  return out;
}
function manDeep(m: Man, t: TMan, queue: number[]): string[] {
  const out: string[] = [];
  const mv = liveOf(m).mv, ft = fightOf(m), l = ft.look, tl = t.look;
  if (t.frame !== undefined && mv.frame !== t.frame) out.push('кадр анимации');
  if (tl) {
    const q = queue.includes(m.index) ? 1 : 0;
    if (q !== tl.q) out.push('в очереди осмотра');
    if (tl.q && l.delay !== tl.delay) out.push('задержка осмотра');
    if (+l.ready !== tl.ready) out.push('осмотр готов');
    if (tl.ready && l.found !== tl.found) out.push('найденный');
  }
  if (t.tgtX !== undefined && (ft.targetX !== t.tgtX || ft.targetY !== t.tgtY)) out.push('targetX/Y');
  if (t.route && (JSON.stringify(mv.route ?? null) !== JSON.stringify(t.route) || mv.routePos !== t.routePos || mv.routeLen !== t.routeLen)) out.push('путь');
  return out;
}

async function prepared(rec: Rec): Promise<{ base: Sim; fids: number[]; ph: number[]; last: number }> {
  const base = await simToSpawn(rec);
  const last = rec.trace.at(-1)!.f - LAST_ROW;
  const ids = [...rec.meta.own, ...rec.meta.foe];
  const { ids: fids, ph } = hasAnim(rec) ? recordPhases(base, rec, ids) : fitPhases(base, rec, ids, Math.min(last, rec.meta.frameOrder! + FIT));
  return { base, fids, ph, last };
}

function run(p: Awaited<ReturnType<typeof prepared>>, rec: Rec): Result {
  const { base, fids, ph, last } = p;
  const ids = [...rec.meta.own, ...rec.meta.foe];
  const sim = cloneSim(base);
  fids.forEach((id, i) => { if (ph[i] >= 0) setPhase(sim.men.get(id)!, ph[i]); });
  const byF = new Map(rec.trace.map(r => [r.f, r]));
  let first = last, firstWho = '', mism = 0, total = 0, deep = last, deepWho = '', deepRows = 0;
  const deathsPort: Record<string, number> = {}, fidgets: Fidget[] = [];
  while (frameOf(sim) < last) {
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
    if (row?.queue && deep === last && f < last) {
      deepRows++;
      const dd = deepDiff(sim, row, ids);
      if (dd.length) { deep = f; deepWho = dd.slice(0, 3).join(' | '); }
    }
  }
  const alive = (id: number, tribe: number) => { const m = sim.men.get(id); return !!m && m.cur[0] > 0 && m.doing !== 10 && m.tribe === tribe; }; // число: doing 10 — призрак
  const own = rec.meta.own.filter(id => alive(id, 0)), foe = rec.meta.foe.filter(id => alive(id, rec.trace.find(x => x.men[String(id)])!.men[String(id)].tribe));
  return { first, firstWho, last, mism, total, deathsPort, ph, fidgets, own, foe, deep, deepWho, deepRows };
}

/** Ожидания по записям (прогон 2026-11-14, кусок И). end — кадр в кадр до конца записи; fidgets — кадры подстановок
 *  «переминания» (ГСЧ); cause — совпадает до причины (отскок). */
const EXPECT: Readonly<Record<string, { fidgets?: string[] }>> = {
  'B2/3': { fidgets: ['317:298', '321:311'] }, // число: кадр:человек — после победы врагов (все свои мертвы @299) повороты 298 и 311
  'B5/2': { fidgets: ['233:280'] }, // число: после победы своего (@220) поворот 280 (у порта, у эталона — нет)
  'B5/3': { fidgets: ['214:280'] }, // число: после победы своего (@201) поворот 280 (у порта, у эталона — нет)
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
      `, враги ${rec.meta.survivors.foe.join(',')}/${r.foe.join(',')}; фазы ${hasAnim(rec) ? 'из записи' : 'подбор'} ${r.ph.join(',')}` +
      (r.deepRows ? `; глубокое (осмотр, очередь, цены шага 18, цель, путь, кадр анимации) — ${r.deep === r.last ? 'нет' : `${r.deep} (${r.deepWho})`} из ${r.deepRows} кадров` : ''));
    expect(r.fidgets.filter(x => kb === null || x.f < kb - 1).map(x => `${x.f}:${x.id}`)).toEqual(exp.fidgets ?? []); // после отскока бой не сверяется — и переминания там не в счёт
    if (r.deepRows) expect(r.deep).toBeGreaterThanOrEqual((kb ?? r.last) - 1); // B4x: сервер осмотра, очередь путей, цели и пути — как в памяти эталона до отскока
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
