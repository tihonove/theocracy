// Этап 77 (ord144): cProvince::Appear (vslot32 0x81d1a80, cProvince.c 23994) — человек, поставленный на карту при входе, получает
// «в лесу» +0xe8 := байт [0] клетки карты == 3 и в лесу при hideTime 0 (не каста 5) hideTime := 1 📖. Порт ставил +0xe8 только
// шагом (Step), и охрана, стоящая в лесу от входа, смотрела полным обзором (у эталона — ·VRADIUS_PERCENT_IN_FOREST: радиус
// осмотра 9 вместо 24, ✅ запись at137-1, этап 77; tests/commanders-77-oracle.test.ts). Здесь — без файлов сохранения: поле с
// лесом, вход (radarPrep — конец входа), Man_UpdateVision кадра.
import { describe, expect, it } from 'vitest';
import { enterHooks } from '../src/combat/enter.ts';
import { liveOf } from '../src/combat/live.ts';
import { updateVision } from '../src/combat/formulas.ts';
import { field, FOREST, put, setCell } from './lib/move.ts';
import { ctxOf } from './lib/economy.ts';

describe('cProvince::Appear при входе: «в лесу» +0xe8 и hideTime (этап 77)', () => {
  it('стоящий в лесу — inForest 1, hideTime 1, обзор ·40 %; на траве — 0 и полный обзор', () => {
    const f = field(20, 20);
    setCell(f, 3, 2, FOREST); // число: клетка карты (3, 2) — лес
    const inWood = put(f, 'Archer', 9, 6); // клетка людей (9, 6) — в клетке карты (3, 2) (manToMapCell)
    const onGrass = put(f, 'Archer', 30, 30);
    const ctx = ctxOf(f.s, f.params);
    enterHooks.radarPrep(f.s, f.province, { ...ctx, terrain: f.world.terrain } as never);
    const a = liveOf(inWood).rt, b = liveOf(onGrass).rt;
    expect([a.inForest, a.hideTime]).toEqual([1, 1]);
    expect([b.inForest, b.hideTime]).toEqual([0, 0]);
    const fa = { man: inWood, rt: a, leader: null, members: [] }, fb = { man: onGrass, rt: b, leader: null, members: [] };
    const full = updateVision(fb, true, true, f.params);
    expect(updateVision(fa, true, true, f.params)).toBe(Math.max(1, Math.trunc((full * f.params.VRADIUS_PERCENT_IN_FOREST) / 100)));
  });
});
