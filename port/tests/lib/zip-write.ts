// Тесты: собрать zip в памяти (stored / deflate, по желанию zip64 и комментарий). Только для тестов (node:zlib).
import { deflateRawSync } from 'node:zlib';
import { crc32 } from '../../src/platform/zip.ts';

export interface ZipInput { path: string; data: Uint8Array; method?: 0 | 8; utf8?: boolean; encrypted?: boolean }

export function makeZip(files: ZipInput[], opts: { zip64?: boolean; comment?: string; defaultMethod?: 0 | 8 } = {}): Uint8Array {
  const parts: Buffer[] = [], cen: Buffer[] = [];
  let off = 0;
  for (const f of files) {
    const method = f.method ?? opts.defaultMethod ?? 8;
    const body = method === 8 ? deflateRawSync(f.data) : Buffer.from(f.data);
    const name = Buffer.from(f.path, f.utf8 === false ? 'latin1' : 'utf8');
    const crc = crc32(f.data);
    const flags = (f.utf8 === false ? 0 : 0x800) | (f.encrypted ? 1 : 0);
    const loc = Buffer.alloc(30);
    loc.writeUInt32LE(0x04034b50, 0); loc.writeUInt16LE(20, 4); loc.writeUInt16LE(flags, 6); loc.writeUInt16LE(method, 8);
    loc.writeUInt32LE(crc, 14); loc.writeUInt32LE(body.length, 18); loc.writeUInt32LE(f.data.length, 22);
    loc.writeUInt16LE(name.length, 26);
    parts.push(loc, name, body);
    let extra = Buffer.alloc(0);
    if (opts.zip64) {
      extra = Buffer.alloc(28);
      extra.writeUInt16LE(1, 0); extra.writeUInt16LE(24, 2);
      extra.writeBigUInt64LE(BigInt(f.data.length), 4); extra.writeBigUInt64LE(BigInt(body.length), 12); extra.writeBigUInt64LE(BigInt(off), 20);
    }
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(opts.zip64 ? 45 : 20, 6); c.writeUInt16LE(flags, 8);
    c.writeUInt16LE(method, 10); c.writeUInt32LE(crc, 16);
    c.writeUInt32LE(opts.zip64 ? 0xffffffff : body.length, 20); c.writeUInt32LE(opts.zip64 ? 0xffffffff : f.data.length, 24);
    c.writeUInt16LE(name.length, 28); c.writeUInt16LE(extra.length, 30); c.writeUInt32LE(opts.zip64 ? 0xffffffff : off, 42);
    cen.push(c, name, extra);
    off += 30 + name.length + body.length;
  }
  const cd = Buffer.concat(cen);
  const tail: Buffer[] = [];
  if (opts.zip64) {
    const e64 = Buffer.alloc(56);
    e64.writeUInt32LE(0x06064b50, 0); e64.writeBigUInt64LE(44n, 4); e64.writeUInt16LE(45, 12); e64.writeUInt16LE(45, 14);
    e64.writeBigUInt64LE(BigInt(files.length), 24); e64.writeBigUInt64LE(BigInt(files.length), 32);
    e64.writeBigUInt64LE(BigInt(cd.length), 40); e64.writeBigUInt64LE(BigInt(off), 48);
    const loc = Buffer.alloc(20);
    loc.writeUInt32LE(0x07064b50, 0); loc.writeBigUInt64LE(BigInt(off + cd.length), 8); loc.writeUInt32LE(1, 16);
    tail.push(e64, loc);
  }
  const comment = Buffer.from(opts.comment ?? '');
  const e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0);
  e.writeUInt16LE(opts.zip64 ? 0xffff : files.length, 8); e.writeUInt16LE(opts.zip64 ? 0xffff : files.length, 10);
  e.writeUInt32LE(opts.zip64 ? 0xffffffff : cd.length, 12); e.writeUInt32LE(opts.zip64 ? 0xffffffff : off, 16);
  e.writeUInt16LE(comment.length, 20);
  const all = Buffer.concat([...parts, cd, ...tail, e, comment]);
  return new Uint8Array(all.buffer, all.byteOffset, all.byteLength);
}
