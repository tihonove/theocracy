// Сверка маны пирамид со срезом эталона — stages/9-magic/out/records/mana.json (как снято — stages/9-magic/out/scenarios.md
// «Мана» и «Церемония»): m-inflow (inflow/rep1), m-sacrifice (sacrifice/rep1), m-ceremony (ceremony/rep1). Ожидаемые числа —
// только из среза. Начальное состояние собрано кодом по описанию записи (setup): малая пирамида Солнца и High Луны, пустые,
// manaClock 0; 10 рабов в малой; High Moon + жрец Луны с опытом 1000 и 450 драгоценностей. Сутки Realm — pyramidTick(86400).
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CASTE_COUNT, SECONDS_PER_DAY, type Building, type GameState } from '../src/core/index.ts';
import { canCeremony, canSacrifice, doCeremony, pyramidTick, startSacrifice } from '../src/magic/index.ts';
import { addPyramid, hall, manInside, selap, start, MOON, SUN } from './lib/magic.ts';

const P = selap();
const DAY = SECONDS_PER_DAY;
const here = dirname(fileURLToPath(import.meta.url));
type Row = [number, number, number, number, number, number, number, number, Record<string, [number, number]>?];
interface Pyr { name: string; manaClock: number; victims: Record<string, [number, number]>; sacrificePeriod: number }
interface Setup { sun: number; moon: number; pyramids: Record<string, Pyr>; mana: number[] }
interface ManSnap { xp: number; hp: number; mhp: number; magicRes: number[]; building: number; caste: number }
interface CerSnap { jewel: number; hasHigh: number[]; isHigh: number; man: ManSnap; mana: number[] }
interface Rec {
  'inflow/rep1': { setup: Setup; days: number; sunGain: number; moonGain: number; table: Row[] };
  'sacrifice/rep1': {
    setup: Setup; n: number; slaves: number[]; table: Row[];
    beforeSacrifice: { menInside: number; mana: number[]; pyr: Pyr };
    afterSacrifice: { menInside: number; mana: number[]; men: Record<string, { hp: number; building: number }>; pyr: Pyr };
  };
  'ceremony/rep1': { before: CerSnap; after: CerSnap; after3s: CerSnap; second: CerSnap };
}
const REC: Rec = JSON.parse(readFileSync(resolve(here, '../../stages/9-magic/out/records/mana.json'), 'utf8'));

const mana = (s: GameState) => s.save.game.tribes[s.save.game.playerTribe].mana.slice();
/** Пирамиды записи: малая Солнца (Sun Pyramid → Pyramc1) и High Луны (High Moon Pyramid → Pyramd2). */
function pyramids(setup: Setup) {
  const sunRec = setup.pyramids[setup.sun], moonRec = setup.pyramids[setup.moon];
  expect([sunRec.name, moonRec.name]).toEqual(['Sun Pyramid', 'High Moon Pyramid']);
  const s = start(), p = hall(s);
  s.save.game.tribes[0].mana = setup.mana.slice();
  const sun = addPyramid(p, 'Pyramc1'), moon = addPyramid(p, 'Pyramd2');
  sun.pyramid!.tail[2] = sunRec.manaClock; moon.pyramid!.tail[2] = moonRec.manaClock;
  return { s, p, sun, moon };
}
/** Очередь жертв пирамиды как в записи: {каста: [осталось, маны на голову]} (пустые касты не пишутся). */
function victims(b: Building): Record<string, [number, number]> {
  const out: Record<string, [number, number]> = {};
  for (let c = 0; c < CASTE_COUNT; c++) if (b.pyramid!.victimsLeft[c]) out[String(c)] = [b.pyramid!.victimsLeft[c], b.pyramid!.manaPerVictim[c]];
  return out;
}
/** Строка таблицы записи: сутки → мана пяти сфер (накопленная). */
const manaOf = (r: Row) => r.slice(3, 8) as number[];

describe('эталон m-inflow (mana.json inflow/rep1): приток пустых пирамид по суткам', () => {
  const rec = REC['inflow/rep1'];
  it(`малая Солнца +${rec.sunGain}, High Луны +${rec.moonGain} за ${rec.table.length - 1} сут.: мана по суткам как в записи`, () => {
    const { s, sun, moon } = pyramids(rec.setup);
    const port: number[][] = [mana(s)];
    for (let d = 1; d < rec.table.length; d++) { pyramidTick(s, sun, DAY, P); pyramidTick(s, moon, DAY, P); port.push(mana(s)); }
    expect(port).toEqual(rec.table.map(manaOf));
    const last = manaOf(rec.table.at(-1)!);
    expect([last[SUN], last[MOON]]).toEqual([rec.sunGain, rec.moonGain]);
  });
});

describe('эталон m-sacrifice (mana.json sacrifice/rep1): 10 рабов в малой пирамиде Солнца', () => {
  const rec = REC['sacrifice/rep1'];
  const setup = () => {
    const w = pyramids(rec.setup);
    const slaves = rec.slaves.map(() => manInside(w.s, w.p, w.sun, 'Slave'));
    return { ...w, slaves };
  };
  it('до жертвы: внутри n рабов, очередь пуста, часы жертв 0', () => {
    const { s, sun } = setup();
    expect([sun.menInside, victims(sun), mana(s)]).toEqual([rec.beforeSacrifice.menInside, rec.beforeSacrifice.pyr.victims, rec.beforeSacrifice.mana]);
    expect(rec.n).toBe(rec.slaves.length);
  });
  it('Sacrifice: в тот же кадр все рабы мертвы и вне здания, внутри 0, очередь {25: [n, 35]}, мана не изменилась', () => {
    const { s, p, sun, slaves } = setup();
    expect(canSacrifice(p, sun)).toBe(true);
    expect(startSacrifice(p, sun)).toBe(rec.n);
    const a = rec.afterSacrifice;
    expect(slaves.map(m => ({ hp: m.cur[0], building: m.building ?? 0 }))).toEqual(rec.slaves.map(i => ({ hp: a.men[i].hp, building: a.men[i].building })));
    expect([sun.menInside, victims(sun), mana(s)]).toEqual([a.menInside, a.pyr.victims, a.mana]);
  });
  it('мана и очередь по суткам (+70, +106, +105, +71, дальше только приток) — как в записи (SACRIFICE_STRICT)', () => {
    const { s, p, sun, moon } = setup();
    startSacrifice(p, sun);
    const port: [number[], Record<string, [number, number]>][] = [[mana(s), victims(sun)]];
    for (let d = 1; d < rec.table.length; d++) { pyramidTick(s, sun, DAY, P); pyramidTick(s, moon, DAY, P); port.push([mana(s), victims(sun)]); }
    expect(port).toEqual(rec.table.map(r => [manaOf(r), r[8] ?? {}]));
  });
});

describe('эталон m-ceremony (mana.json ceremony/rep1): High Moon, жрец Луны xp 1000, 450 драгоценностей', () => {
  const rec = REC['ceremony/rep1'];
  const snap = (s: GameState, m: ReturnType<typeof manInside>): CerSnap => ({
    jewel: s.save.game.tribes[0].jewel, hasHigh: s.save.game.tribes[0].hasHighPriest.slice(), isHigh: m.isHighPriest ?? 0, mana: mana(s),
    man: { xp: m.xp, hp: m.cur[0], mhp: m.max[0], magicRes: m.magicRes.slice(), building: m.building ?? 0, caste: m.caste },
  });
  /** Срез записи без того, что зависит от сохранения (хэндл здания; HP и сопротивление — «не изменились»). */
  const norm = (c: CerSnap, base: ManSnap) => ({
    jewel: c.jewel, hasHigh: c.hasHigh, isHigh: c.isHigh, mana: c.mana, caste: c.man.caste, xp: c.man.xp,
    sameBody: c.man.hp === base.hp && c.man.mhp === base.mhp && c.man.magicRes.join() === base.magicRes.join(),
  });
  const setup = () => {
    const s = start(), p = hall(s), b = addPyramid(p, 'Pyramd2');
    s.save.game.tribes[0].jewel = rec.before.jewel;
    s.save.game.tribes[0].mana = rec.before.mana.slice();
    const m = manInside(s, p, b, 'JudasPriest2', { xp: rec.before.man.xp, sphere: MOON, assign: false });
    return { s, p, b, m };
  };
  it('до → после → через 3 с → второй щелчок: драгоценности, флаги, опыт, тело — как в записи', () => {
    const { s, p, b, m } = setup();
    const base = snap(s, m).man;
    const port = [snap(s, m)];
    expect(canCeremony(s, p, b, P)).toBe(m);
    expect(doCeremony(s, p, b, P)).toBe(m);
    port.push(snap(s, m), snap(s, m));
    expect(canCeremony(s, p, b, P)).toBeNull();
    expect(doCeremony(s, p, b, P)).toBeNull();
    port.push(snap(s, m));
    expect(port.map(c => norm(c, base))).toEqual([rec.before, rec.after, rec.after3s, rec.second].map(c => norm(c, rec.before.man)));
  });
  // Расхождение ❓ (объяснено не до конца): Pyramid_DoCeremony 0x81ba2f0 зовёт у провинции +0x98 — cProvince::LeaveBuilding
  // 0x81d2ca0, если жрец в здании; порт выводит жреца. В записи жрец остался внутри (+0xe9 = 714 и через 3 с, +0x104 не
  // менялся) — LeaveBuilding возвращает 0 и человек остаётся, если cBuilding::GetLeavingPos 0x81b4360 не нашёл свободной клетки у двери
  // (вероятно, в съёмке так и было). Тест фиксирует оба факта: изменится порт или запись — тест укажет.
  it('❓ выход жреца из пирамиды: в записи — остался, порт — вышел (LeaveBuilding по коду)', () => {
    expect([rec.after.man.building, rec.after3s.man.building]).toEqual([rec.before.man.building, rec.before.man.building]);
    const { s, p, b, m } = setup();
    doCeremony(s, p, b, P);
    expect([m.building ?? 0, b.menInside]).toEqual([0, 0]);
  });
});
