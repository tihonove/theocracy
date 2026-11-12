// Свой разбор zip (src/platform/zip.ts): stored/deflate, zip64, имена, битые архивы.
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { blobSource, bytesSource, crc32, readZip, ZipError } from '../src/platform/zip.ts';
import { makeZip } from './lib/zip-write.ts';

const enc = (s: string) => new TextEncoder().encode(s);
const big = () => { const b = new Uint8Array(200_000); for (let i = 0; i < b.length; i++) b[i] = (i * 7 + (i >> 5)) & 0xff; return b; };

async function all(z: Uint8Array) {
  const es = await readZip(bytesSource(z));
  return Object.fromEntries(await Promise.all(es.map(async e => [e.path, await e.read()] as const)));
}

describe('zip', () => {
  it('crc32 — известное значение', () => { expect(crc32(enc('123456789'))).toBe(0xcbf43926); });

  it('stored и deflate, вложенные пути, utf-8 и CP437 имена, комментарий архива', async () => {
    const b = big();
    const z = makeZip([
      { path: 'Theocracy/DATA/Campaign/INIT.DAT', data: b, method: 8 },
      { path: 'Theocracy/data/selap.txt', data: enc('[x]\n'), method: 0 },
      { path: 'Theocracy/data/', data: new Uint8Array(0), method: 0 }, // каталог — пропускается
      { path: 'имя.txt', data: enc('u'), method: 0, utf8: true },
      { path: 'caf\x82.txt', data: enc('c'), method: 0, utf8: false },
    ], { comment: 'комментарий архива' });
    const r = await all(z);
    expect(Object.keys(r).sort()).toEqual(['Theocracy/DATA/Campaign/INIT.DAT', 'Theocracy/data/selap.txt', 'café.txt', 'имя.txt']);
    expect(r['Theocracy/DATA/Campaign/INIT.DAT']).toEqual(b);
    expect(new TextDecoder().decode(r['Theocracy/data/selap.txt'])).toBe('[x]\n');
    const es = await readZip(bytesSource(z));
    const e = es.find(x => x.method === 8)!;
    expect(e.size).toBe(b.length);
    expect(e.compressedSize).toBeLessThan(b.length);
  });

  it('zip64 (EOCD64 и доп. поле 0x0001)', async () => {
    const z = makeZip([{ path: 'a/data/x.raw', data: enc('xyz') }, { path: 'a/data/y.raw', data: big(), method: 0 }], { zip64: true });
    const r = await all(z);
    expect(new TextDecoder().decode(r['a/data/x.raw'])).toBe('xyz');
    expect(r['a/data/y.raw']).toEqual(big());
  });

  it('Blob как источник (как File в браузере)', async () => {
    const z = makeZip([{ path: 'q.txt', data: enc('Q') }]);
    const es = await readZip(blobSource(new Blob([z as Uint8Array<ArrayBuffer>])));
    expect(new TextDecoder().decode(await es[0].read())).toBe('Q');
  });

  it('архив системной утилиты zip (Info-ZIP), если есть', async () => {
    let has = true;
    try { execFileSync('zip', ['-v'], { stdio: 'ignore' }); } catch { has = false; }
    if (!has) return;
    const d = mkdtempSync(join(tmpdir(), 'theo-zip-'));
    try {
      mkdirSync(join(d, 'g/Data'), { recursive: true });
      writeFileSync(join(d, 'g/Data/a.bin'), big());
      writeFileSync(join(d, 'g/Data/b.txt'), 'b');
      execFileSync('zip', ['-qr', 'g.zip', 'g'], { cwd: d });
      const r = await all(new Uint8Array(readFileSync(join(d, 'g.zip'))));
      expect(r['g/Data/a.bin']).toEqual(big());
      expect(new TextDecoder().decode(r['g/Data/b.txt'])).toBe('b');
    } finally { rmSync(d, { recursive: true, force: true }); }
  });

  describe('битые и неподдерживаемые', () => {
    const good = () => makeZip([{ path: 'a.txt', data: big(), method: 8 }]);
    it('не zip', async () => {
      await expect(readZip(bytesSource(enc('hello')))).rejects.toThrow(/короче/);
      await expect(readZip(bytesSource(new Uint8Array(1000)))).rejects.toBeInstanceOf(ZipError);
    });
    it('обрезанный архив (нет конца)', async () => {
      await expect(readZip(bytesSource(good().subarray(0, good().length - 30)))).rejects.toThrow(/нет записи конца/);
    });
    it('центральный каталог за концом файла', async () => {
      const z = good().slice();
      const v = new DataView(z.buffer);
      v.setUint32(z.length - 22 + 16, z.length, true);
      await expect(readZip(bytesSource(z))).rejects.toThrow(/за концом/);
    });
    it('испорченные сжатые данные — ошибка при чтении записи', async () => {
      const z = good().slice();
      for (let i = 40; i < 200; i++) z[i] ^= 0x5a;
      const [e] = await readZip(bytesSource(z));
      await expect(e.read()).rejects.toBeInstanceOf(ZipError);
    });
    it('несовпадение CRC', async () => {
      const z = makeZip([{ path: 'a.txt', data: enc('abc'), method: 0 }]).slice();
      z[30 + 5] = 'X'.charCodeAt(0); // байт данных
      const [e] = await readZip(bytesSource(z));
      await expect(e.read()).rejects.toThrow(/CRC-32/);
    });
    it('нет локального заголовка', async () => {
      const z = good().slice();
      z[0] = 0;
      const [e] = await readZip(bytesSource(z));
      await expect(e.read()).rejects.toThrow(/локального заголовка/);
    });
    it('шифрование, неизвестный метод', async () => {
      const [e1] = await readZip(bytesSource(makeZip([{ path: 's.txt', data: enc('s'), method: 0, encrypted: true }])));
      await expect(e1.read()).rejects.toThrow(/зашифрованные/);
      const z = makeZip([{ path: 'm.txt', data: enc('m'), method: 0 }]).slice();
      const v = new DataView(z.buffer);
      const cd = v.getUint32(z.length - 22 + 16, true);
      v.setUint16(cd + 10, 14, true); // LZMA
      const [e2] = await readZip(bytesSource(z));
      await expect(e2.read()).rejects.toThrow(/метод сжатия 14/);
    });
    it('многотомный', async () => {
      const z = good().slice();
      new DataView(z.buffer).setUint16(z.length - 22 + 4, 1, true);
      await expect(readZip(bytesSource(z))).rejects.toThrow(/многотомный/);
    });
    it('запись каталога не на месте', async () => {
      const z = good().slice();
      const v = new DataView(z.buffer);
      v.setUint32(v.getUint32(z.length - 22 + 16, true), 0, true);
      await expect(readZip(bytesSource(z))).rejects.toThrow(/не на месте/);
    });
    it('zip64 без локатора', async () => {
      const z = good().slice();
      new DataView(z.buffer).setUint32(z.length - 22 + 16, 0xffffffff, true);
      await expect(readZip(bytesSource(z))).rejects.toThrow(/локатора/);
    });
  });
});
