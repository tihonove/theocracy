// Формулы ИИ державы (stages/11-ai/out/formulas.md; источник — stages/4-balance/out/balance/ai.md §2, §4, §7):
// потолок AIProvince_ArmyCap 0x8053d40, рост AIProvince_Grow 0x8053cd0, старт InitProvinces 0x8050de0, таймер
// переброски 0x8053da0, описание tribe%d.dsc EmpireAI_LoadDescr 0x8050610, миссионные провинции 0x8053b70, жадный
// выбор касты ArmyToMen 0x80519f0.
import { describe, expect, it } from 'vitest';
import type { AIProvince } from '../src/core/index.ts';
import { CASTES } from '../src/core/index.ts';
import {
  aiDescr, armyCap, armyQuality, grow, initProvince, isMissionLocked, MISSION_PROVINCES, NO_UNIT, noteUnits, pickCaste, sentUnits, transferTick, WEIGHT_CASTES,
} from '../src/ai/index.ts';
import { aiCtx, start } from './lib/ai.ts';

const ap = (o: Partial<AIProvince> = {}): AIProvince => ({ army: 0, armyRemainder: 0, days: 0, capitalArmy: 250, fadeDays: 230, realmUnit: NO_UNIT, transferTimer: 0, ...o });

describe('потолок армии (AIProvince_ArmyCap 0x8053d40, ai.md §4)', () => {
  it.each([
    // [capitalArmy, fadeDays, days, потолок] — ai.md §4 (пример Axocopan: 76 суток → 167; столица — 250; далёкая — 50)
    [250, 230, 0, 250], [250, 230, 76, 167], [250, 230, 47, 198], [250, 230, 188, 50], [250, 230, 400, 50],
    [200, 2000, 164, 183], [50, 0, 0, 50], [300, 1000, 213, 236],
  ])('cap %i/%i, %i суток → %i', (capitalArmy, fadeDays, days, cap) => {
    expect(armyCap(ap({ capitalArmy, fadeDays, days }))).toBe(cap);
  });
  it('fade = 0 при days ≠ 0 — 50 (в оригинале деление на 0; в Prophecy не бывает)', () => {
    expect(armyCap(ap({ fadeDays: 0, days: 5 }))).toBe(50);
  });
});

describe('старт и рост (InitProvinces 0x8050de0, AIProvince_Grow 0x8053cd0)', () => {
  it('старт: армия = потолок·80/100 (✅ save00.tsg: столица Axocopan 200, 158, 91, 40…)', () => {
    const p = ap();
    initProvince(p, 47, 250, 230);
    expect([p.days, p.army]).toEqual([47, 158]);
    initProvince(p, 0, 250, 230);
    expect(p.army).toBe(200);
  });
  it('рост: rem += army·Δt; army += rem/growth; rem %= growth (✅ save00: Δt = 1 → остаток = армия)', () => {
    const p = ap({ army: 200 });
    expect(grow(p, 1, 20800, 0)).toBe(0);
    expect([p.army, p.armyRemainder]).toEqual([200, 200]);
    const q = ap({ army: 133, days: 76 });
    grow(q, 365, 20800, 0); // ai.md «что проверить» п. 2: +2 за год
    expect(q.army).toBe(135);
    expect(q.armyRemainder).toBe((133 * 365) % 20800);
  });
  it('перенос и излишек сверх потолка', () => {
    const p = ap({ army: 248, days: 0 });
    expect(grow(p, 0, 20800, 10)).toBe(8);
    expect(p.army).toBe(250);
    const q = ap({ army: 100, days: 0 });
    expect(grow(q, 0, 20800, 8)).toBe(0);
    expect(q.army).toBe(108);
  });
});

describe('таймер переброски (AIProvince_TransferTimerTick 0x8053da0)', () => {
  it('нет отряда: −n, до нуля — «готово»', () => {
    const p = ap({ transferTimer: 12 });
    expect(transferTick(p, 5, 0)).toBe(true);
    expect(p.transferTimer).toBe(7);
    expect(transferTick(p, 5, 0)).toBe(true);
    expect(transferTick(p, 5, 0)).toBe(false);
    expect(p.transferTimer).toBe(0);
  });
  it('отряд есть — «занято»; отряда нет в мире — забыть', () => {
    const p = ap({ realmUnit: 3, transferTimer: 0 });
    expect(transferTick(p, 5, 4)).toBe(true);
    expect(p.realmUnit).toBe(3);
    expect(transferTick(p, 5, 2)).toBe(true);
    expect(p.realmUnit).toBe(NO_UNIT);
  });
  it('отряд погиб (Realm уже снял индекс) — шаг, который это замечает, таймер не трогает (✅ attack-neutral: Yaxuna 29 — 1527, long: Teotitlan 8 — 1438)', () => {
    const p = ap({ transferTimer: 1527 }); // NO_UNIT: Realm уже удалил отряд
    expect(transferTick(p, 5, 0, true)).toBe(true); // метка «отряд был» — только забыть
    expect(p.transferTimer).toBe(1527);
    expect(transferTick(p, 5, 0)).toBe(true);
    expect(p.transferTimer).toBe(1522);
  });
  it('метки живых отрядов — вне сохранения (s.aiSentUnits), noteUnits метит записи с отрядом', () => {
    const s = start(), ai = s.save.game.empireAI[1]!;
    ai.provinces[22].realmUnit = 0;
    noteUnits(s, ai);
    expect(sentUnits(s, 1)).toEqual([22]);
    expect(JSON.stringify(s.save)).not.toContain('aiSentUnits');
  });
});

describe('описание племени tribe%d.dsc (EmpireAI_LoadDescr 0x8050610, ai.md §2)', () => {
  const s = start(), ctx = aiCtx(s);
  const c = (n: string) => CASTES.indexOf(n);
  it('таблица ai.md §2: столица, армия столицы, затухание, рост, качество, % рабочих/рабов, дипломатия', () => {
    const rows = [1, 2, 3, 4, 5, 6, 7].map(t => { const d = aiDescr(ctx, t)!; return [t, d.capital, d.capitalArmy, d.fadeDays, d.growth, d.quality, d.workerPercent, d.slavePercent, d.diplomacyType]; });
    expect(rows).toEqual([
      [1, 22, 250, 230, 20800, 100, 25, 25, 1], [2, 36, 200, 300, 17820, 100, 15, 40, 0], [3, 6, 200, 2000, 50800, 100, 10, 40, 1],
      [4, 34, 230, 470, 13586, 100, 18, 35, 2], [5, 0, 300, 1000, 17500, 115, 40, 10, 2], [6, -1, 0, 0, 0, 200, 0, 0, 3],
      [7, -1, 50, 0, 4450, 100, 0, 60, 3],
    ]);
  });
  it('веса каст по касте (Axocopan: меч 65, копьё 88, лук 40, жрецы Moon/Star 2, Sun 1, шпион 2)', () => {
    const w = aiDescr(ctx, 1)!.weights;
    expect([w[c('Swordsman')], w[c('Spearman')], w[c('Archer')], w[c('JudasPriest')], w[c('JudasPriest2')], w[c('JudasPriest3')], w[c('Spy')]])
      .toEqual([65, 88, 40, 1, 2, 2, 2]);
    expect(WEIGHT_CASTES).toHaveLength(17);
  });
  it('нет файла — null; качество армии без ИИ — 100 (cTribe::GetArmyQuality 0x815b090)', () => {
    expect(aiDescr({ ...ctx, tribeDescr: undefined }, 1)).toBeNull();
    expect(armyQuality(false, aiDescr(ctx, 6))).toBe(100);
    expect(armyQuality(true, aiDescr(ctx, 6))).toBe(200);
  });
});

describe('миссионные провинции (AIProvince_IsMissionLocked 0x8053b70)', () => {
  it('номера из кода; не у игрока — заперта; у игрока — нет; миссия против — заперта', () => {
    expect([...MISSION_PROVINCES].sort((a, b) => a - b)).toEqual([2, 5, 11, 19, 23, 25, 26, 28, 38, 43]);
    const s = start();
    expect(isMissionLocked(s, 2, 11)).toBe(true);
    expect(isMissionLocked(s, 25, 11)).toBe(false); // провинция игрока
    expect(isMissionLocked(s, 22, 11)).toBe(false);
    expect(isMissionLocked(s, 22, 1, () => false)).toBe(true);
  });
});

describe('жадный выбор касты (ArmyToMen 0x80519f0, ai.md §7)', () => {
  it('состав идёт ровно по весам; при равенстве — меньшая каста', () => {
    const w = new Array(42).fill(0);
    w[26] = 2; w[1] = 1;
    const made = new Array(42).fill(0), seq: number[] = [];
    for (let i = 0; i < 6; i++) { const k = pickCaste(w, made); made[k]++; seq.push(k); }
    expect(seq).toEqual([26, 1, 26, 26, 1, 26]);
    expect(pickCaste(new Array(42).fill(0), made)).toBe(42);
  });
  it('Axocopan 193 солдата: 65 : 88 : 40 (+ жрецы и шпионы по весам)', () => {
    const s = start(), d = aiDescr(aiCtx(s), 1)!;
    const made = new Array(42).fill(0);
    for (let i = 0; i < 200; i++) made[pickCaste(d.weights, made)]++;
    expect([made[26], made[1], made[6]]).toEqual([65, 88, 40].map(x => Math.round((x * 200) / 200)));
  });
});
