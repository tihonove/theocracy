// Этап 42, реализатор А (кр. 9, 10): конец боя кадр в кадр.
// 1) Запрос пути командира строя с подчинёнными — без проверки «зажат» (FUN_0809c660 / FUN_0809c7b0 → FUN_08153360(…, 0)):
//    бой b32 этапа 30 расходился с эталоном с кадра 1799 (командир 462 получал отказ вместо жадного пути).
// 2) Бой против записи rndshim эталона (stages/42-battle-exact-2/src/rng_a.py: b32 и c2 этапа 30): ГСЧ каждого кадра,
//    люди и сервер шага 18 по полным снимкам (ГСЧ снимка = счёт эталона после вызовов кадра, т. е. уже с контрольной суммой
//    следующего — тело кадра закончено), конец боя (battleEnd) — в кадре, где у эталона battleSituation 1 → 0.
// 3) Журнал звуков: счётчик кадров провинции при выходе по концу боя (leftProvince.frames) — pf звуков конца боя и Realm.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { boxCheck, buildGrid, liveOf, postRequest, refreshOccupancy, RS, step } from '../src/combat/index.ts';
import { originalSound } from '../src/sound/index.ts';
import type { GameEvent } from '../src/core/index.ts';
import { countAfter, loadBattle, menDiff, portEnter, portFrame, portFrameNo, srvDiff, type OBattle } from './lib/rng-battles.ts';
import { workDir } from './lib/data.ts';
import { field, frame, put } from './lib/move.ts';

describe('FUN_0809c660 / FUN_0809c7b0: проверка «зажат» — не у строевого командира с подчинёнными (этап 42)', () => {
  const setup = (leading: number, members: boolean) => {
    const f = field(30, 30);
    const p = f.s.save.game.realm.provinces.items[f.province];
    const lead = put(f, 'Comm1', 30, 30);
    lead.formationLeading = leading;
    const ring = [0, 1, 2, 3, 4, 5, 6, 7].map(d => { const n = step(30, 30, d); return put(f, 'Swordsman', n.x, n.y); }); // число: 8 соседей
    if (members) { // createMan ставит командира отрядом без подчинённых — подчинённый из соседей
      p.men[0].singles = p.men[0].singles.filter(x => x !== ring[0]);
      p.men[0].groups.find(gr => gr.leader === lead)!.members.push(ring[0]);
    }
    const g = buildGrid(f.t);
    refreshOccupancy(g, p);
    postRequest(g, p, lead, { x: 30, y: 60 });
    return { p, lead };
  };
  it('строевой командир (vslot36 ≠ 0) с подчинёнными, зажатый со всех 8 сторон, — в очередь (жадный путь), не отказ', () => {
    const { p, lead } = setup(1, true);
    expect(boxCheck(p, lead)).toBe(false);
    expect(liveOf(lead).mv.rsState).toBe(RS.greedy);
    expect(p.combat!.queue).toEqual([lead.index]);
  });
  it('без подчинённых или нестроевой — проверка есть: зажат — сразу отказ (4)', () => {
    for (const [leading, members] of [[1, false], [0, true]] as const) {
      const { p, lead } = setup(leading, members);
      expect(boxCheck(p, lead)).toBe(true);
      expect(liveOf(lead).mv.rsState).toBe(RS.fail);
    }
  });
});

describe('журнал звуков: pf после выхода из провинции в этом же такте — счётчик кадров выхода (leftProvince.frames)', () => {
  it('звук такта выхода (конец боя) — с pf кадра выхода, а не прошлого', () => {
    const snd = originalSound({ lengthUs: () => 1_000_000 });
    const s = field(30, 30).s;
    s.screen = { kind: 'realm' };
    const ev = [{ type: 'leftProvince', province: 32, frames: 1458 }, { type: 'paused' }] as GameEvent[];
    snd.play(ev, s);
    snd.frame!(s, 0, { listener: null, terrain: () => null });
    expect(snd.log.map(l => l.pf)).toContain(1458); expect(snd.log.every(l => l.pf === 1458)).toBe(true); // число: кадр выхода (c2 этапа 30)
  });
  it('такт выхода по концу боя: фон по окну 800 (окно итогов закрыло боковую панель) — громкость, затем стоп петель', () => {
    const f = field(30, 30);
    const t = f.t;
    for (let y = 0; y < t.h; y++) t.flags[y * t.w + 4 + (y >> 1)] = 3; // число: столбец 4 — местность 3 (erdo): в правой полосе окна 640, не 800
    const snd = originalSound({ lengthUs: () => 1_000_000 });
    const s = f.s;
    s.edgeFramed = false; // бой — карта без рамки края; выход её снимает (step.ts leaveProvince) — фон кадра конца боя по карте боя
    const L = { listener: { view: 0, x: 0, y: 0, w: 640, h: 546 }, terrain: () => t }; // число: окно карты с панелью
    snd.frame!(s, 0, L);
    const n0 = snd.log.length;
    s.screen = { kind: 'realm' };
    delete s.edgeFramed;
    snd.play([{ type: 'battleEnd', province: f.province } as never, { type: 'leftProvince', province: f.province, frames: 2 }], s);
    snd.frame!(s, 0, { ...L, terrain: () => null });
    const tail = snd.log.slice(n0).map(l => `${l.pf} ${l.ev} ${l.file.split('/').pop()}`);
    expect(tail.filter(x => x.endsWith('erdo.wav'))).toEqual(['2 vol erdo.wav', '2 stop erdo.wav']); // число: кадр выхода
  });
  it('ядро: leftProvince несёт счётчик кадров провинции на момент выхода', () => {
    const f = field(30, 30);
    for (let k = 0; k < 3; k++) frame(f); // число: кадры
    const n = f.s.screen.kind === 'province' ? f.s.screen.frames : -1;
    frame(f, [{ type: 'leaveProvince' }]);
    expect(f.events.find(e => e.type === 'leftProvince')).toMatchObject({ province: f.province, frames: n });
  });
});

const DIR = (b: string) => join(workDir(), '42-battle-exact-2/a/rng', b);
const has = (b: string) => ['start.tsg', 'rnd.jsonl', 'trace.jsonl', 'meta.json'].every(f => existsSync(join(DIR(b), f)));

/** Порт против записи: первый кадр расхождения ГСЧ (count после кадра), людей и сервера шага 18 — по полным снимкам; кадр
 *  battleEnd порта; кадр конца боя у эталона (снимок battleSituation 1 → 0). */
async function battle(b: OBattle) {
  const ca = countAfter(b.calls);
  const p = await portEnter(b);
  const byF = new Map(b.trace.map(r => [r.f, r]));
  const last = b.trace.at(-1)!.f - 1;
  let rng = 0, men = 0, srv = 0, end = -1, full = 0;
  const why: string[] = [];
  for (;;) {
    const f = portFrameNo(p.s);
    if (f < 0) break;
    const o = ca.get(f);
    if (f <= last && !rng && o !== undefined && o !== p.s.rng.main.count + 1) { rng = f; why.push(`ГСЧ @${f}`); }
    const r = byF.get(f);
    if (r && f <= last && r.rng[0] === o) { // полный снимок: тело кадра f закончено (у эталона уже контрольная сумма f + 1)
      full++;
      if (!men) { const d = menDiff(p.s, b.prov, r); if (d.length) { men = f; why.push(`люди @${f}: ${d.slice(0, 3).join(' | ')}`); } }
      if (!srv) { const d = srvDiff(p.s, b.prov, r as never); if (d) { srv = f; why.push(`сервер @${f}`); } }
    }
    const e = portFrame(p);
    if (e.some(x => x.type === 'battleEnd')) end = portFrameNo(p.s) < 0 ? f + 1 : portFrameNo(p.s);
    if (f > last + 5) break; // число: запас кадров после конца записи
  }
  const rows = b.trace as unknown as { f: number; prov?: { battleSituation: number } }[];
  const oEnd = rows.find((r, i) => i > 0 && r.prov?.battleSituation === 0 && rows[i - 1].prov?.battleSituation === 1)?.f ?? -1;
  return { rng, men, srv, end, oEnd, full, rows: b.trace.length, why };
}

/** Бой → кадр конца у эталона (снимок battleSituation 1 → 0; c2 — 1458 как З-6, b32 — 2358 как Б-1). */
const EXPECT: Record<string, number> = { b32: 2358, c2p: 1458 }; // число: кадры провинции
describe.each(Object.entries(EXPECT).filter(([b]) => has(b)))('бой %s этапа 30 против записи rndshim: кадр в кадр до конца', (b, oEnd) => {
  it('ГСЧ каждого кадра, люди и сервер шага 18 (полные снимки) — без расхождений; конец боя — в кадре эталона', async () => {
    const r = await battle(loadBattle(DIR(b), 32)); // число: провинция 32
    console.log(`${b}: конец порт/эталон ${r.end}/${r.oEnd}; полных снимков ${r.full} из ${r.rows}; ${r.why.join('; ')}`);
    expect(r.oEnd).toBe(oEnd);
    expect([r.rng, r.men, r.srv]).toEqual([0, 0, 0]);
    expect(r.end).toBe(oEnd);
    expect(r.full).toBeGreaterThan(r.rows * 0.95); // число: неполных снимков (тело кадра без вызовов ГСЧ в конце) — меньше 5 %
  }, 900_000);
});
