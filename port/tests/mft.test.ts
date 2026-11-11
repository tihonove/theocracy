import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from 'vitest';
import { parseMftHeader } from '../src/mft';

const data = process.env.GAME_DATA ?? resolve(__dirname, '../../install/data');

test('menu.mft: заголовок и таблица глифов', () => {
  const b = readFileSync(resolve(data, 'fonts/menu.mft'));
  const h = parseMftHeader(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  expect([1, 2]).toContain(h.version);
  expect(h.glyphs.every(g => g.code >= 33)).toBe(true);
  expect(h.glyphs.find(g => g.code === 65)!.width).toBeGreaterThan(0);
});
