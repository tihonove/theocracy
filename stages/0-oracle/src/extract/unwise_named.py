"""Распаковка Wise-инсталлятора Theocracy (disc2/setup.EXE) с именами файлов.
Использование: python3 unwise_named.py setup.EXE outdir [журнал]
(журнал по умолчанию — outdir/_extract.log: «OK|BAD <размер> <путь>» на файл)

Формат (Wise Installation System, разобран на этом диске):
- PE-заглушка ~14 КБ, за последней секцией — архив («оверлей», здесь с 0x3a00).
- В архиве подряд лежат потоки raw deflate, за каждым — CRC32 (4 байта).
  Первый поток (со смещения ~170) — заставка, второй — сценарий установки.
- В сценарии запись «установить файл»:
  00 | flags u16 | start u32 | end u32 | dostime u32 | size u32 | 20 байт | crc32 u32 | путь\\0 ...
  start/end — смещения сжатых данных относительно базы (здесь 229192 от начала оверлея);
  база определяется подбором по первому файлу.
"""
import sys, zlib, struct, os, re

exe, outdir = sys.argv[1], sys.argv[2]
raw = open(exe, 'rb').read()

# оверлей = конец последней секции PE
pe = struct.unpack_from('<I', raw, 0x3c)[0]
nsec = struct.unpack_from('<H', raw, pe + 6)[0]
sec0 = pe + 24 + struct.unpack_from('<H', raw, pe + 20)[0]
overlay = max(sum(struct.unpack_from('<II', raw, sec0 + 40 * i + 16)[::-1]) for i in range(nsec))
data = raw[overlay:]
print('оверлей с', hex(overlay))


def inflate_at(pos, limit=4_000_000):
    o = zlib.decompressobj(-15)
    out = o.decompress(data[pos:pos + limit])
    return out, (len(data[pos:pos + limit]) - len(o.unused_data)) if o.eof else None


# первый поток: ищем в начале оверлея; второй (сценарий) — сразу за ним и его CRC32
first = None
for pos in range(4096):
    try:
        out, used = inflate_at(pos)
    except zlib.error:
        continue
    if used and len(out) > 16:
        first = (pos, used); break
if not first:
    sys.exit('не нашёл первый deflate-поток — это точно Wise-инсталлятор?')
s, _ = inflate_at(first[0] + first[1] + 4)
print('сценарий:', len(s), 'байт')

recs = []
for m in re.finditer(rb'%[A-Z_]+%\\[^\x00]+\x00', s):
    h = m.start() - 43
    if h < 0 or s[h] != 0:
        continue
    flags, start, end, dostime, size = struct.unpack_from('<HIIII', s, h + 1)
    crc = struct.unpack_from('<I', s, h + 39)[0]
    if not (0 < end - start < 100_000_000):
        continue
    recs.append((s[m.start():m.end() - 1].decode('cp1252'), start, end, size, crc))
print('записей:', len(recs))

# база: смещение, при котором первый файл распаковывается с верным CRC
p0, st0, en0, sz0, crc0 = recs[0]
base = None
for cand in range(0, 2_000_000):
    o = zlib.decompressobj(-15)
    try:
        out = o.decompress(data[cand:cand + (en0 - st0)])
    except zlib.error:
        continue
    if len(out) == sz0 and zlib.crc32(out) == crc0:
        base = cand - st0; break
print('база данных в оверлее:', base)

os.makedirs(outdir, exist_ok=True)
ok = bad = 0
seen = {}
with open(sys.argv[3] if len(sys.argv) > 3 else os.path.join(outdir, '_extract.log'), 'w') as log:
    for path, st, en, sz, crc in recs:
        rel = path.split('\\', 1)[1].replace('\\', '/') if '\\' in path else path
        var = path.split('\\', 1)[0].strip('%')
        rel = rel if var == 'MAINDIR' else f'_{var}/{rel}'
        try:
            o = zlib.decompressobj(-15)
            out = o.decompress(data[base + st: base + en])
            good = len(out) == sz and zlib.crc32(out) == crc
        except zlib.error:
            out, good = b'', False
        dst = os.path.join(outdir, rel)
        if dst in seen and seen[dst] != crc:
            dst += f'.dup{crc:08x}'
        seen[dst] = crc
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        with open(dst, 'wb') as f:
            f.write(out)
        ok += good; bad += not good
        log.write(f"{'OK ' if good else 'BAD'}\t{sz}\t{rel}\n")
print('ok:', ok, 'bad:', bad)
sys.exit(1 if bad else 0)
