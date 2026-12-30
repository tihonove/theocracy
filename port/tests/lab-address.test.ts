// Адрес лаборатории (src/lab/address.ts): разбор, сборка, умолчания, ошибки.
import { describe, expect, it } from 'vitest';
import { AddressError, DEFAULT_ADDRESS, formatAddress, parseAddress } from '../src/lab/address.ts';
import { PROVINCE_FRAME_US } from '../src/core/index.ts';

describe('адрес лаборатории', () => {
  it('пустой адрес — главная, умолчания', () => {
    expect(parseAddress('')).toEqual({ ...DEFAULT_ADDRESS, view: undefined, scale: undefined });
    expect(DEFAULT_ADDRESS.dt).toBe(PROVINCE_FRAME_US);
    expect(formatAddress({})).toBe('?state=init');
  });

  it('все поля: разбор и обратно — тот же адрес', () => {
    const q = '?view=table&state=oracle/s3-built@Y&t=120&dt=1000000&modules=economy=stub,ai=stub&game=pause&scale=6&speed=4&play=1&tribe=2';
    const a = parseAddress(q);
    expect(a).toEqual({
      view: 'table', state: 'oracle/s3-built@Y', t: 120, dt: 1000000, modules: { economy: 'stub', ai: 'stub' },
      game: 'pause', scale: 6, speed: 4, play: true, tribe: 2,
    });
    expect(formatAddress(a)).toBe(q);
    expect(parseAddress(formatAddress(a))).toEqual(a);
  });

  it('модули в каноническом порядке ASPECTS; закодированные символы понимаются', () => {
    const a = parseAddress('view=table&state=built%2Fstores-full&modules=ai%3Dstub%2Ceconomy%3Dstub');
    expect(a.state).toBe('built/stores-full');
    expect(formatAddress(a)).toBe('?view=table&state=built/stores-full&modules=economy=stub,ai=stub');
  });

  it('шкала зажимается в 1…100', () => {
    expect(parseAddress('scale=500').scale).toBe(100);
  });

  it('cmd=: слово, список и числа — разбор и обратно (этап 109: приказ order=stop)', () => {
    const q = '?state=init&cmd=54@menOrder:tribe=0,men=1643.,order=stop,code=20';
    const a = parseAddress(q);
    expect(a.cmds).toEqual([{ tick: 54, cmd: { type: 'menOrder', tribe: 0, men: [1643], order: 'stop', code: 20 } }]);
    expect(formatAddress(a)).toBe(q);
    expect(() => parseAddress('cmd=menOrder:order=a-b')).toThrow(AddressError);
  });

  it('ошибки понятны', () => {
    expect(() => parseAddress('t=-1')).toThrow(AddressError);
    expect(() => parseAddress('t=abc')).toThrow(/целое/);
    expect(() => parseAddress('speed=0')).toThrow(/вне/);
    expect(() => parseAddress('game=go')).toThrow(/run или pause/);
    expect(() => parseAddress('play=yes')).toThrow(/0 или 1/);
    expect(() => parseAddress('modules=foo=bar')).toThrow(/no aspect/);
  });
});
