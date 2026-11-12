import { beforeAll, describe, expect, test } from 'vitest';
import { parseSdb, sdbNativeBuffer, sdbText } from '../src/formats/sdb.ts';
import { readGameFile, requireGameDir } from '../src/node/gamedata.ts';

beforeAll(() => { requireGameDir(); });

describe('.sdb (база строк)', () => {
  test('english.sdb: 1689 записей, ключи и тексты XOR 0x2A, флаг «имя файла»', () => {
    const s = parseSdb(readGameFile('data/locale/english.sdb'));
    expect(s.count).toBe(1689);
    expect(s.entries[0].key).toBe('NVL_help');
    expect(s.entries[0].text.startsWith('Number of days you have')).toBe(true);
    expect(s.entries.filter(e => e.isFileName)).toHaveLength(110);
    const m = s.entries.find(e => e.key === 'mission02_text_e0')!;
    expect(m.isFileName).toBe(true);
    expect(m.text).toBe('data/mission/text/english/misi002e.txt');
    expect(new Set(s.entries.map(e => e.key)).size).toBe(1689);
  });

  test('буфер как в cLocaleDataBase::Read: ключ\\0текст\\0, хвостовые пробелы → \\0', () => {
    const b = new Uint8Array([2, 0, 0, 0,
      1, 'a'.charCodeAt(0) ^ 0x2a, 0, 3, 0, 0, 0, ...[0x78, 0x20, 0x09].map(c => c ^ 0x2a),
      1, 'b'.charCodeAt(0) ^ 0x2a, 1, 1, 0, 0, 0, 0x79 ^ 0x2a]);
    const s = parseSdb(b);
    expect([...sdbNativeBuffer(s)]).toEqual([0x61, 0, 0x78, 0, 0, 0, 0x62, 0, 0x79, 0]);
    expect(sdbText(s, 'a')).toBe('x');
    expect(() => parseSdb(b.subarray(0, b.length - 1))).toThrow();
  });

  test('все 6 языков разбираются', () => {
    for (const l of ['english', 'french', 'german', 'italian', 'magyar', 'spanish'])
      expect(parseSdb(readGameFile(`data/locale/${l}.sdb`)).entries.at(-1)!.key, l).toBe('law_id');
  });
});
