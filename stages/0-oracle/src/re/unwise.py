"""Распаковка потоков из Wise-инсталлятора: raw deflate + CRC32, подряд."""
import sys, zlib, struct, os
src, overlay_off, outdir = sys.argv[1], int(sys.argv[2], 0), sys.argv[3]
d = open(src, 'rb').read()[overlay_off:]
os.makedirs(outdir, exist_ok=True)
pos, n, idx = 170, len(d), []
while pos < n:
    o = zlib.decompressobj(-15)
    try:
        out = o.decompress(d[pos:pos + 64_000_000]); out += o.flush()
    except zlib.error:
        out = None
    if out is None or not o.eof:
        # пересинхронизация: ищем следующий валидный поток в ближайших байтах
        for skip in range(1, 64):
            o = zlib.decompressobj(-15)
            try:
                out = o.decompress(d[pos+skip:pos+skip+64_000_000])
                if o.eof: pos += skip; print(f'resync +{skip}'); break
            except zlib.error: pass
        else:
            print('stop at', pos, 'remaining', n - pos); break
    used = len(d[pos:pos + 64_000_000]) - len(o.unused_data)
    crc_ok = struct.unpack_from('<I', d, pos + used)[0] == zlib.crc32(out) if pos + used + 4 <= n else None
    fn = f'{len(idx):04d}.bin'
    open(os.path.join(outdir, fn), 'wb').write(out)
    idx.append((fn, pos, used, len(out), crc_ok))
    pos += used + (4 if crc_ok else 0)
with open(os.path.join(outdir, 'index.tsv'), 'w') as f:
    for r in idx: f.write('\t'.join(map(str, r)) + '\n')
print('streams:', len(idx), 'crc ok:', sum(1 for r in idx if r[4]), 'bytes out:', sum(r[3] for r in idx))
