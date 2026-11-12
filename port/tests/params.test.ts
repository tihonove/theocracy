// Модуль параметров: каждый параметр params.tsv доступен по имени с типом; значение = selap.txt поверх умолчаний;
// сверка с колонкой effective (stages/4-balance/out/balance/params.tsv, README.md там же).
import { describe, expect, it } from 'vitest';
import { defaultParams, PARAM_DEFS, PARAM_INFO, PARAM_KEYS, paramsFromSelap, SELAP_PATH, strtod, strtol, type ParamKey, type Params } from '../src/core/index.ts';
import { readParamsTsv } from '../scripts/gen-params.ts';
import { gameFile } from './lib/data.ts';

const rows = readParamsTsv();

describe('таблица параметров = params.tsv', () => {
  it('те же ключи, секции, типы, умолчания, в том же порядке (генератор запущен)', () => {
    expect(PARAM_DEFS.length).toBe(rows.length);
    rows.forEach((r, i) => {
      const [key, cls, type, def] = PARAM_DEFS[i];
      expect([key, cls, type, def]).toEqual([r.key, r.cls, r.type, Number(r.def)]);
    });
    expect(new Set(PARAM_KEYS).size).toBe(PARAM_KEYS.length);
  });
  it('PARAM_INFO по имени', () => {
    expect(PARAM_INFO.CORNSTRENGTH).toEqual({ key: 'CORNSTRENGTH', cls: 'Food', type: 'int', def: 200, status: 'P' });
    expect(PARAM_INFO.LIGHT_INTENSITY.type).toBe('double');
  });
});

describe('значения из selap.txt', () => {
  const p: Params = paramsFromSelap(gameFile(SELAP_PATH));

  it('каждый параметр совпал с колонкой effective', () => {
    const bad = rows.filter(r => p[r.key as ParamKey] !== Number(r.effective)).map(r => `${r.key}: ${p[r.key as ParamKey]} ≠ ${r.effective}`);
    expect(bad).toEqual([]);
    expect(Object.keys(p).length).toBe(rows.length);
  });

  it('доступ по имени с типом (примеры из balance/food.md, mana.md)', () => {
    expect(p.CORNSTRENGTH).toBe(60);
    expect(p.MEATSTRENGTH).toBe(120);
    expect(p.LIGHT_INTENSITY).toBe(2);
    expect(p.BOATHOUSE_MIN_DISTANCE).toBe(8); // в selap «8\t» — strtol
    // @ts-expect-error — неизвестного имени нет в типе
    expect(p.NO_SUCH_PARAM).toBeUndefined();
  });

  it('тип каждого параметра: int — целое в пределах long i386, double — конечное число; тип = колонка type params.tsv', () => {
    for (const r of rows) {
      const k = r.key as ParamKey, v = p[k];
      expect(PARAM_INFO[k].type, k).toBe(r.type);
      expect(Number.isFinite(v), k).toBe(true);
      if (r.type === 'int') { expect(Number.isInteger(v), k).toBe(true); expect(v | 0, k).toBe(v); }
    }
  });

  it('ключа нет в selap — значение по умолчанию', () => {
    const missing = rows.filter(r => r.selap === 'нет в selap');
    expect(missing.length).toBeGreaterThan(0);
    for (const r of missing) expect(p[r.key as ParamKey]).toBe(Number(r.def));
  });

  it('defaultParams — колонка default', () => {
    const d = defaultParams();
    for (const r of rows) expect(d[r.key as ParamKey]).toBe(Number(r.def));
  });
});

describe('strtol / strtod как в glibc', () => {
  it.each([['8\t', 8], [' 12', 12], ['-5', -5], ['+7x', 7], ['abc', 0], ['', 0], ['99999999999', 0x7fffffff], ['-99999999999', -0x80000000], ['3.9', 3]])('strtol(%j) = %d', (s, v) => {
    expect(strtol(s as string)).toBe(v);
  });
  it.each([['2', 2], ['0.5', 0.5], [' .25x', 0.25], ['1e3', 1000], ['-1.5E-1', -0.15], ['x', 0]])('strtod(%j) = %d', (s, v) => {
    expect(strtod(s as string)).toBe(v);
  });
});
