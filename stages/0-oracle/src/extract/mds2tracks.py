"""Таблица дорожек из Alcohol .mds -> cdtracks.txt для dspshim (эмуляция CD-audio).
Строка: <номер> <тип audio|data> <LBA начала> <смещение в .mdf> <число секторов>"""
import sys, struct, os
d = open(sys.argv[1], 'rb').read()
mdf_size = os.path.getsize(sys.argv[2])
soff = struct.unpack_from('<I', d, 0x50)[0]
nblk = struct.unpack_from('<B', d, soff + 10)[0]
toff = struct.unpack_from('<I', d, soff + 0x14)[0]
tr = []
for i in range(nblk):
    b = d[toff + 80 * i: toff + 80 * i + 80]
    if 1 <= b[4] <= 99:
        tr.append((b[4], 'audio' if b[0] == 0xa9 else 'data',
                   struct.unpack_from('<I', b, 0x24)[0], struct.unpack_from('<Q', b, 0x28)[0]))
for j, (n, kind, lba, off) in enumerate(tr):
    end = tr[j + 1][3] if j + 1 < len(tr) else mdf_size
    print(n, kind, lba, off, (end - off) // 2352)
