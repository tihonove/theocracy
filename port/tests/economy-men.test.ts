// Новый человек (cMan::cMan 0x8093df0 + Man_RecalcStats 0x80937f0) и обучение (Man_CloneAsCaste 0x81bed40): свойства каст —
// core/castes.gen.ts (таблица 0x84c9ee0 из бинарника, stages/7-economy/src/gen_castes.py), качество племени — Tribe.unkRect.
// Сверка с сохранениями эталона (port/states/oracle/*.json → work/5-core/saves/): ✅ — поле совпало у людей эталона.
import { describe, expect, it } from 'vitest';
import { CASTE_PROPS, loadGame, menOf, type Man, type SaveData } from '../src/core/index.ts';
import { C, cloneAsCaste, createMan, FIGHTER, recalcStats } from '../src/economy/index.ts';
import { oracleStates, stateFile } from './lib/oracle.ts';
import { ctxOf, hall, selap, start } from './lib/economy.ts';

const P = selap();
const saves = oracleStates().flatMap(st => (['X', 'W'] as const).filter(k => st.files[k]).map(k => ({ name: `${st.name}/${k}`, save: loadGame(stateFile(st, k)).save })));

/** max по формуле RecalcStats для человека сохранения (опыт, bonus, проценты командира — его; cur не трогаем). */
function predictedMax(s: SaveData, m: Man, leadPct?: number[]): number[] {
  const x: Man = { ...m, cur: m.cur.slice(), max: m.max.slice() };
  recalcStats(x, s.game.tribes[m.tribe].unkRect, P, leadPct);
  return x.max;
}
function* menWithLeader(s: SaveData): Generator<{ m: Man; lp?: number[] }> {
  for (const p of s.game.realm.provinces.items) for (const l of p.men) {
    for (const g of l.groups) { for (const m of g.members) yield { m, lp: g.leader.leadPct }; yield { m: g.leader }; }
    for (const m of l.singles) yield { m };
  }
}

describe('Man_RecalcStats против сохранений эталона', () => {
  it('сохранения эталона есть', () => { expect(saves.length).toBeGreaterThan(5); });
  it('max = min(⌊nov·q/100⌋ + (vet−nov)·xp/1000 … ·lp/100 + bonus, CAP): все люди игрока ✅; у прочих — только люди init.dat, которых игра не пересчитывала (редактор)', () => {
    const bad = new Set<string>();
    let n = 0;
    for (const { name, save } of saves) for (const { m, lp } of menWithLeader(save)) {
      if (!CASTE_PROPS[m.caste] || m.doing === 10) continue; // число: призрак
      n++;
      const want = predictedMax(save, m, lp);
      if (JSON.stringify(want) === JSON.stringify(m.max)) continue;
      expect(m.tribe, `${name} №${m.index} каста ${m.caste}: ${m.max} ≠ ${want}`).not.toBe(0);
      bad.add(`${m.tribe}:${m.caste}`);
    }
    expect(n).toBeGreaterThan(1000);
    // копейщики, мечники, Comm1, жрецы Душ племени 7 и герой 33 племени 4 — числа редактора init.dat (не пересчитаны) ❓
    expect([...bad].sort()).toEqual(['4:33', '7:1', '7:10', '7:24', '7:26']);
  });
  it('обзор, сопротивления, сфера — из свойств касты ✅', () => {
    for (const { save } of saves) for (const { m } of menWithLeader(save)) {
      const c = CASTE_PROPS[m.caste];
      if (!c || m.doing === 10) continue; // число: призрак
      expect([m.visionBase, m.magicRes[0], m.sphere]).toEqual([c.vision, c.resist, c.sphere]);
    }
  });
});

describe('createMan', () => {
  it('рождённые рабы эталона (новые номера между сохранениями) = createMan по всем полям, кроме номера, направления, сытости', () => {
    let checked = 0;
    const chain = oracleStates().filter(st => /^oracle\/s\d/.test(st.name) && st.files.X); // s0…s7 по порядку партии
    for (let k = 1; k < chain.length; k++) {
      const x = loadGame(stateFile(chain[k - 1], 'X')).save, w = loadGame(stateFile(chain[k], 'X'));
      const old = new Set(x.game.realm.provinces.items.flatMap(p => p.men.flatMap(menOf)).map(m => m.index));
      for (const [pi, p] of w.save.game.realm.provinces.items.entries()) for (const m of p.men.flatMap(menOf)) {
        if (old.has(m.index) || m.caste !== C.Slave || m.xp !== 0 || m.doing !== 0 || m.x !== 0xffff) continue; // число: «нет места»
        const s = start(); s.save = structuredClone(w.save);
        const n = createMan(s, s.save.game.realm.provinces.items[pi], C.Slave, m.tribe, 0, ctxOf(s));
        // patrol[1] (patrolIdx +0x18a) конструктор не пишет — мусор памяти (65, 86, 255…) ❓
        const strip = (a: Man) => ({ ...a, index: 0, dir: 0, food: 0, cur: a.cur.slice(0, 2), patrol: [a.patrol[0], ...a.patrol.slice(2)], work: undefined });
        // cur ATT/DEF у рабов 0; cur HP/ST — после голода/лечения меняются, сверяем max и долю
        expect(strip({ ...n, cur: m.cur, food: m.food })).toEqual(strip({ ...m }));
        expect(m.dir).toBeGreaterThanOrEqual(0); expect(m.dir).toBeLessThan(8); // число: направлений
        checked++;
      }
    }
    expect(checked).toBeGreaterThanOrEqual(8); // число: рождённые рабы s3…s7 (без места, живые)
  });
  it('новичок: раб племени 0 — (50, 8000, 0, 0), cur = max; сытость [130, 250], направление 0…7; в конец одиночек', () => {
    const s = start(), p = hall(s), ctx = ctxOf(s);
    for (let i = 0; i < 50; i++) {
      const m = createMan(s, p, C.Slave, 0, 0, ctx);
      expect(m.max).toEqual([50, 8000, 0, 0]);
      expect(m.cur).toEqual(m.max);
      expect(m.food).toBeGreaterThanOrEqual(130); expect(m.food).toBeLessThanOrEqual(250); // число: сытость
      expect(p.men[0].singles.at(-1)).toBe(m);
      expect([m.workBuilding, m.unk1a0, m.unk1fe[0]]).toEqual([0, 0x10001, 0xff]); // число: маска племени + «жив», 0xff
    }
  });
  it('качество племени: мечник племени 2 (q = 120/110/120/90) — 144/13200/48/27; лидерская каста — в отряды; Comm1 — проценты строя', () => {
    const s = start(), p = hall(s), ctx = ctxOf(s);
    expect(s.save.game.tribes[2].unkRect).toEqual([120, 110, 120, 90]);
    expect(createMan(s, p, C.Swordsman, 2, 0, ctx).max).toEqual([144, 13200, 48, 27]);
    const c = createMan(s, p, C.Comm1, 0, 0, ctx);
    expect(p.men[0].groups.at(-1)!.leader).toBe(c);
    expect([c.leadPct, c.formationLeading, c.heroId]).toEqual([[100, P.STAMINA_MUL_IN_FORMATION, P.ATTACK_MUL_IN_FORMATION, P.DEFENSE_MUL_IN_FORMATION], 1, C.Swordsman]);
    expect(createMan(s, p, 3, 0, 0, ctx).dir).toBe(4); // число: Shadow — dir 4
    expect(() => createMan(s, p, 9, 0, 0, ctx)).toThrow(); // число: касты 9 нет
  });
  it('ST_ATTACK_PERCENT < 100: att = maxAtt·k/100 + ((100−k)·maxAtt·st/maxSt)/100; maxSt = 0 — att = max', () => {
    const s = start(), p = hall(s), ctx = { ...ctxOf(s), params: { ...P, ST_ATTACK_PERCENT: 50 } };
    const m = createMan(s, p, C.Swordsman, 0, 0, ctx);
    expect(m.cur[2]).toBe(40);
    m.cur[1] = 6000; recalcStats(m, [100, 100, 100, 100], { ...P, ST_ATTACK_PERCENT: 50 });
    expect(m.cur[2]).toBe(20 + 10);
    m.max[1] = 0; m.cur[1] = 0;
    const z: Man = { ...m, casteField: 41 }; // число: Dog — ST новичка 10000; проверка ветки maxSt = 0 ниже
    recalcStats(z, [100, 0, 100, 100], P);
    expect(z.cur[2]).toBe(z.max[2]);
  });
});

describe('Man_CloneAsCaste (обучение)', () => {
  it('раб 44/50 → мечник: HP 120·44/50 = 105, опыт берёт только боец, номер старого, предметы переходят, старый — призрак', () => {
    const s = start(), p = hall(s), ctx = ctxOf(s);
    const slave = createMan(s, p, C.Slave, 0, 0, ctx);
    slave.cur[0] = 44; slave.xp = 500; slave.items = [{ type: 1, flag: 0, handle: 0 }];
    const idx = slave.index;
    const sw = cloneAsCaste(s, p, slave, C.Swordsman, ctx)!;
    expect(FIGHTER.has(C.Swordsman)).toBe(true);
    // max: 120 + (190 − 120)·500/1000 = 155; hp = 155·44/50 = 136
    expect([sw.max[0], sw.cur[0], sw.xp, sw.index, sw.items.length, slave.items.length, slave.doing]).toEqual([155, 136, 500, idx, 1, 0, 10]);
    const s2 = start(), p2 = hall(s2), c2 = ctxOf(s2);
    const sl = createMan(s2, p2, C.Slave, 0, 0, c2); sl.xp = 500; sl.cur[0] = 44;
    const f = cloneAsCaste(s2, p2, sl, C.Farmer, c2)!;
    expect([f.xp, f.max[0], f.cur[0]]).toEqual([0, 60, 52]); // не боец — опыт 0; 60·44/50 = 52
    expect(cloneAsCaste(s2, p2, sl, C.Farmer, c2)).toBeNull(); // мёртвого не клонируют
  });
});
